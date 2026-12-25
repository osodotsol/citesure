import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildSplitReport, shuffleCases } from "@/bench/scripts/lib/judge-metrics";
import { runJudgeCases } from "@/bench/scripts/lib/judge-run";
import { authorLabels, parseLabelReview } from "@/bench/scripts/lib/label-review";
import { PROTOCOL_FILES } from "@/bench/scripts/lib/protocol";
import { beginRun } from "@/bench/scripts/lib/record-run";
import { loadSupportCorpus } from "@/bench/scripts/lib/support-cases";
import { ModelHealth } from "@/lib/gemini";
import type { RawJudgeReply } from "@/lib/judge";
import { computeSums, SUMS_FILE } from "@/scripts/evidence-sums.mjs";
import { readFinalRuns, readRuns } from "@/scripts/lib/evidence-numbers";
import { readStats, renderStats } from "@/scripts/lib/stats";
import { verifyEvidence } from "@/scripts/lib/verify";
import { copyEvidenceRoot } from "./evidence-root";

let copy: ReturnType<typeof copyEvidenceRoot>;
let root: string;
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", ...args], { cwd: root, stdio: "pipe" });
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
const commit = (message: string) => {
  git("add", "-A");
  git("commit", "-qm", message);
};
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));

beforeEach(() => {
  copy = copyEvidenceRoot();
  root = copy.root;
  // Start without the real rules and runs, whatever the repository holds today.
  fs.rmSync(path.join(root, "evidence", "runs"), { recursive: true, force: true });
  for (const file of Object.values(PROTOCOL_FILES)) fs.rmSync(path.join(root, "evidence", file), { force: true });
  git("init", "-q");
  write("lib/code.ts", "1");
  commit("code");
  // Copying files and starting git can pass the default 10 s while the browser tests run too.
}, 30_000);
afterEach(() => copy.cleanup());

const at = (minute: number) => new Date(Date.UTC(2026, 11, 25, 9, minute));

describe("beginRun", () => {
  it("is not a final run without committed rules", () => {
    write("evidence/PROTOCOL-judge.txt", "written but not committed");
    const { run } = read(beginRun(root, "judge-bench", at(0)).save({}, "valid"));
    expect(run).toMatchObject({ status: "valid", protocol: null, followsProtocol: false });
    expect(run.notes.join()).toContain("no pass rules");
  });

  it("follows the protocol on a clean tree, and keeps every run and its status", () => {
    write("evidence/PROTOCOL-judge.txt", "rules");
    commit("rules");
    const first = beginRun(root, "judge-bench", at(0)).save({ a: 1 }, "failed");
    const second = beginRun(root, "judge-bench", at(0)).save({ a: 2 }, "valid");
    expect(first).toMatch(/^evidence\/runs\/2026-12-25-[0-9a-f]{7}\/judge-bench\.json$/u);
    expect(second).toBe(first.replace(".json", "-2.json"));
    expect(read(first)).toMatchObject({ a: 1, run: { status: "failed", followsProtocol: true, notes: [] } });
    // The first run's own output does not make the tree unclean for the second.
    expect(read(second).run.followsProtocol).toBe(true);
    expect(fs.readFileSync(path.join(root, "evidence", SUMS_FILE), "utf8")).toContain(first.replace("evidence/", ""));
  });

  it("notices uncommitted files and code committed after the rules", () => {
    write("evidence/PROTOCOL-judge.txt", "rules");
    commit("rules");
    write("lib/code.ts", "2");
    expect(read(beginRun(root, "judge-bench", at(0)).save({}, "valid")).run.notes).toEqual(["the tree had uncommitted changes"]);
    commit("late change");
    expect(read(beginRun(root, "judge-bench", at(1)).save({}, "valid")).run.notes.join()).toContain("changed after the rules");
  });
});

/** Run the real judge benchmark code against a fake Gemini that is wrong about some cases. */
async function judgeRun(minute: number, wrong: string[] = []) {
  const { cases, abstracts } = loadSupportCorpus(root);
  const run = beginRun(root, "judge-bench", at(minute));
  const splits: Record<string, object> = {};
  const sheet = fs.readFileSync(path.join(root, "docs", "LABEL-REVIEW.md"), "utf8");
  for (const split of ["dev", "test"] as const) {
    const ordered = shuffleCases(cases.filter((item) => item.split === split));
    const rawReplies: RawJudgeReply[] = [];
    let garbled = false;
    const results = await runJudgeCases(ordered, abstracts, {
      env: { GEMINI_API_KEY: "test-key", GEMINI_MODELS: "gemini-3.5-flash-lite" },
      health: new ModelHealth(),
      onReply: (reply) => rawReplies.push(reply),
      fetchImpl: async (_url, init) => {
        const { items } = JSON.parse(JSON.parse(String(init?.body)).input) as { items: { checkId: string; passages: { text: string }[] }[] };
        const reply = {
          items: items.map(({ checkId, passages }) => {
            const item = ordered[Number(checkId.slice(4)) - 1];
            const label = wrong.includes(item.id) ? (item.label === "supported" ? "contradicted" : "supported") : item.label;
            const quote = { passageId: "p1", sentence: passages[0].text.slice(0, 60).replace(/\s\S*$/u, "") };
            return { checkId, label, reason: "Because.", evidence: [{ ...quote, stance: label === "contradicted" ? "contradicts" : "supports" }] };
          }),
        };
        // The first reply is unreadable, so a repair request is part of the record.
        const text = garbled ? JSON.stringify(reply) : "not json";
        garbled = true;
        return Response.json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text }] }] });
      },
    });
    splits[split] = { ...buildSplitReport(results, parseLabelReview(sheet), true, authorLabels(sheet)), rawReplies };
  }
  return run.save({ geminiKeyPresent: true, valid: true, ...splits }, "valid");
}
const verify = () => {
  const lines: string[] = [];
  const ok = verifyEvidence(root, (line) => lines.push(line), { details: true, published: false });
  return { ok, text: lines.join("\n") };
};
/** Change a saved run and its hash, as a careful forger would. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function forge(file: string, change: (json: any) => void) {
  const json = read(file);
  change(json);
  write(file, JSON.stringify(json));
  write(`evidence/${SUMS_FILE}`, computeSums(path.join(root, "evidence")));
}

describe("a judge run in evidence/runs", () => {
  beforeEach(() => {
    write("evidence/PROTOCOL-judge.txt", "rules");
    commit("rules");
  });

  it("is graded again from the raw replies, repair included, and becomes the final run", async () => {
    const file = await judgeRun(0, ["con-test-01"]);
    const { ok, text } = verify();
    expect(text).not.toContain("VERIFY FAILED");
    expect(ok).toBe(true);
    expect(text).toContain(`test: Supported and contradicted mixed up: 1/8`);
    expect(text).toContain(`[${file}]`);
    const judge = readFinalRuns(root).find((report) => report.command.includes("judge"))!;
    expect(judge).toMatchObject({ status: "ok", file });
    expect(judge.misses).toEqual([{ id: "con-test-01", split: "test", what: "labelled contradicted, judged supported" }]);
    const stats = readStats(root);
    expect(stats.finalDone).toBe(true);
    expect(stats.final.rows.find((row) => row.claim === "Fabricated references flagged")?.values).toEqual(["not yet run", "not yet run"]);
    expect(renderStats(root)).toContain("committed first:\n\n| Claim");
  });

  it("fails when a result was changed but the raw reply was not", async () => {
    const file = await judgeRun(0, ["con-test-01"]);
    forge(file, (json) => {
      const row = json.test.results.find((item: { id: string }) => item.id === "con-test-01");
      row.modelLabel = row.final = "contradicted";
    });
    expect(verify().text).toContain("con-test-01: the saved replies give supported, the results say contradicted");
  });

  it("counts the first valid run, never a better repeat", async () => {
    const first = await judgeRun(0, ["con-test-01"]);
    await judgeRun(5);
    expect(readRuns(root)).toHaveLength(2);
    expect(readFinalRuns(root).find((report) => report.command.includes("judge"))?.file).toBe(first);
  });

  it("fails when the rules changed after the run or the file was moved", async () => {
    const file = await judgeRun(0);
    write("evidence/PROTOCOL-judge.txt", "easier rules");
    const moved = file.replace("2026-12-25", "2026-12-24");
    write(moved, fs.readFileSync(path.join(root, file), "utf8"));
    write(`evidence/${SUMS_FILE}`, computeSums(path.join(root, "evidence")));
    const { ok, text } = verify();
    expect(ok).toBe(false);
    expect(text).toContain("the pass rules changed after this run");
    expect(text).toContain("the folder name does not match");
  });
});

describe("without any final run", () => {
  it("says not yet run", () => {
    expect(readStats(root).finalDone).toBe(false);
    expect(renderStats(root)).toContain("committed first: **not yet run**.");
  });
});
