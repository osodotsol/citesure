/**
 * Run the real pipeline on two passages from public papers and write the
 * results to samples/. Sends the passages' sentences to Gemini.
 *
 * Run with `npm run samples:generate` (needs OPENALEX_API_KEY and
 * GEMINI_API_KEY in .env.local). Never edit the output by hand. A sample is
 * written only when at least 80% of its checks finished; an older file is kept
 * otherwise.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createLiveDeps } from "../../lib/run/live";
import { runSample, type SampleDraft } from "./lib/sample-run";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = "bench/scripts/generate-samples.ts";
const REQUIRED_KEYS = ["OPENALEX_API_KEY", "GEMINI_API_KEY"] as const;

/** Quoted word for word; only PDF line breaks and broken characters are repaired. */
const DRAFTS: Omit<SampleDraft, "draft">[] = [
  {
    id: "lora",
    name: "Language model tuning passage",
    source: {
      title: "The Primacy of Magnitude in Low-Rank Adaptation (NeurIPS 2025)",
      url: "https://papers.neurips.cc/paper_files/paper/2025/file/0010665e949927b74faf6e3ada6d7f72-Paper-Conference.pdf",
    },
  },
  {
    id: "proteins",
    name: "Protein structure passage",
    source: {
      title: "NeuralPLexer3 (NeurIPS 2025)",
      url: "https://papers.neurips.cc/paper_files/paper/2025/file/0010031a1b4910aa67edbda26a705518-Paper-Conference.pdf",
    },
  },
];

function getCommit(): string | null {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

async function main() {
  const missing = REQUIRED_KEYS.filter((name) => !process.env[name]);
  if (missing.length > 0) throw new Error(`Missing in .env.local: ${missing.join(", ")}`);

  // One after the other: both use the same free-tier Gemini limit.
  for (const meta of DRAFTS) {
    try {
      const draft = fs
        .readFileSync(path.join(root, "samples", "drafts", `${meta.id}.txt`), "utf8")
        .replace(/\r\n/gu, "\n")
        .trim();
      const sample = await runSample(
        { ...meta, draft },
        {
          deps: createLiveDeps({ runId: `sample_${meta.id}` }),
          now: () => new Date(),
          commit: getCommit(),
          script: SCRIPT,
          onProgress: (line) => console.log(line),
        },
      );
      const json = `${JSON.stringify(sample, null, 2)}\n`;
      if (REQUIRED_KEYS.some((name) => json.includes(process.env[name]!))) {
        throw new Error(`${meta.id}: the output contains an API key; nothing written`);
      }
      const output = path.join("samples", `${meta.id}.json`);
      fs.writeFileSync(path.join(root, output), json, "utf8");
      console.log(
        `wrote ${output}: ${sample.checks.length} checks in ${Math.round(sample.run.durationMs / 1000)} s, ` +
          `${sample.run.passes} pass(es), judged by ${sample.run.judgeModels.join(", ") || "no model"}`,
      );
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
