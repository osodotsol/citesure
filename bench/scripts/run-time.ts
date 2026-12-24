/**
 * Time one 30-citation run through the real route and services, as the browser
 * would run it. Internet time between browser and server is not included.
 *
 * Run with `npm run bench:run-time` (needs OPENALEX_API_KEY and GEMINI_API_KEY
 * in .env.local). Each call adds one run to bench/results/run-time.json: lookups
 * are cached inside a process, so a second run in the same one would look faster
 * than it is. Never edit the results by hand.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { POST } from "../../app/api/runs/route";
import { parseDraft } from "../../lib/parse";
import { planChecks } from "../../lib/session/live-run";
import { buildTimedDraft, summarizeTimes, TIMED_CITATIONS, timeRun, type TimedRun } from "./lib/run-time";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...parts: string[]) => fs.readFileSync(path.join(root, ...parts), "utf8").replace(/\r\n/gu, "\n");
const OUTPUT = path.join(root, "bench", "results", "run-time.json");

type Recorded = TimedRun & { generatedAt: string; commit: string | null };

function getCommit(): string | null {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

async function main() {
  const missing = ["OPENALEX_API_KEY", "GEMINI_API_KEY"].filter((name) => !process.env[name]);
  if (missing.length > 0) throw new Error(`Missing in .env.local: ${missing.join(", ")}`);

  const { cases } = JSON.parse(read("bench", "corpus", "support", "cases.json"));
  const { genuine } = JSON.parse(read("bench", "corpus", "refs", "manifest.json"));
  const parse = await parseDraft(
    buildTimedDraft(read("samples", "drafts", "proteins.txt"), cases, [...genuine.dev, ...genuine.test]),
  );
  const items = planChecks(parse);
  if (items.length !== TIMED_CITATIONS) throw new Error(`expected ${TIMED_CITATIONS} citations, got ${items.length}`);

  console.log(`Checking ${items.length} citations…`);
  // The route logs one line per stage; only the summary matters here.
  const info = console.info;
  console.info = () => undefined;
  const run = await timeRun(parse, items, (request) =>
    POST(new Request("http://localhost/api/runs", { method: "POST", body: JSON.stringify(request) })),
  ).finally(() => (console.info = info));

  const commit = getCommit();
  const previous: Recorded[] = fs.existsSync(OUTPUT) ? JSON.parse(fs.readFileSync(OUTPUT, "utf8")).runs : [];
  const runs: Recorded[] = [...previous, { generatedAt: new Date().toISOString(), commit, ...run }];
  // Runs of older code are kept but not mixed into the summary.
  const summary = summarizeTimes(runs.filter((item) => item.commit === commit));
  fs.writeFileSync(
    OUTPUT,
    `${JSON.stringify({ script: "bench/scripts/run-time.ts", summaryCommit: commit, summary, runs }, null, 2)}\n`,
    "utf8",
  );

  const seconds = (ms: number | null) => (ms === null ? "none" : `${(ms / 1000).toFixed(1)} s`);
  console.log(`total ${seconds(run.totalMs)}, first result ${seconds(run.firstResultMs)}, ${run.requests} request(s)`);
  console.log(`${run.finished}/${run.citations} finished, ${run.failed} failed`, run.failureCodes, run.judgeModels);
  if (!run.valid) {
    console.log("NOT VALID: do not report this time.");
    process.exitCode = 1;
  }
  if (summary) console.log(`this commit: median ${seconds(summary.medianMs)} over ${summary.validRuns} valid run(s)`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
