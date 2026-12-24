/**
 * Run the real pipeline on two passages from public papers and one demo draft
 * with three planted errors, and write the results to samples/. Sends the
 * drafts' sentences to Gemini.
 *
 * Run with `npm run samples:generate` (needs OPENALEX_API_KEY and
 * GEMINI_API_KEY in .env.local), or name drafts to run only those:
 * `npm run samples:generate -- planted`. Never edit the output by hand. A sample is
 * written only when at least 80% of its checks finished; an older file is kept
 * otherwise.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createLiveDeps } from "../../lib/run/live";
import { plantedOutcomes } from "../../lib/samples";
import { runSample, type SampleDraft } from "./lib/sample-run";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = "bench/scripts/generate-samples.ts";
const REQUIRED_KEYS = ["OPENALEX_API_KEY", "GEMINI_API_KEY"] as const;

/**
 * lora and proteins are quoted word for word; only PDF line breaks and broken
 * characters are repaired. planted is constructed: its sentences are adapted
 * from the cited abstracts and the NeurIPS paper, and its references are copied
 * from bench/corpus/refs.
 */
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
  {
    id: "planted",
    name: "Model tuning draft",
    source: {
      title: "The Primacy of Magnitude in Low-Rank Adaptation (NeurIPS 2025)",
      url: "https://papers.neurips.cc/paper_files/paper/2025/file/0010665e949927b74faf6e3ada6d7f72-Paper-Conference.pdf",
    },
    planted: [
      { kind: "wrong_year", referenceIndex: 2, corpusId: "alt-dev-07" },
      { kind: "reversed_claim", referenceIndex: 3, corpusId: "gen-dev-06" },
      { kind: "fabricated_reference", referenceIndex: 4, corpusId: "fab-dev-02" },
    ],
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

  const wanted = process.argv.slice(2);
  const unknown = wanted.filter((id) => !DRAFTS.some((draft) => draft.id === id));
  if (unknown.length > 0) throw new Error(`No such draft: ${unknown.join(", ")}`);
  const drafts = DRAFTS.filter((draft) => wanted.length === 0 || wanted.includes(draft.id));

  // One after the other: both use the same free-tier Gemini limit.
  for (const meta of drafts) {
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
      for (const { error, caught } of plantedOutcomes(sample)) {
        console.log(`  planted ${error.kind} [${error.referenceIndex}]: ${caught ? "caught" : "MISSED"}`);
      }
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
