/**
 * Measure the support judge on the labelled corpus, dev and test separately.
 * Sends only public abstracts and our own test claims to Gemini.
 *
 * Run with `npm run bench:judge` (needs GEMINI_API_KEY in .env.local).
 * Output: bench/results/judge-bench.json. Never edit that file by hand.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseModelChain, type GeminiAttempt } from "../../lib/gemini";
import { PROMPT_VERSION } from "../../lib/judge";
import type { Split } from "./lib/abstracts";
import { buildSplitReport, shuffleCases, summarizeAttempts } from "./lib/judge-metrics";
import { runJudgeCases } from "./lib/judge-run";
import { parseLabelReview, reviewStatement } from "./lib/label-review";
import { loadSupportCorpus } from "./lib/support-cases";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const outputPath = path.join(root, "bench", "results", "judge-bench.json");
const SPLITS: Split[] = ["dev", "test"];

function getCommit(): string | null {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

async function main() {
  const { cases, abstracts } = loadSupportCorpus(root);
  const review = parseLabelReview(fs.readFileSync(path.join(root, "docs", "LABEL-REVIEW.md"), "utf8"));
  const keyPresent = Boolean(process.env.GEMINI_API_KEY);

  const reports = await Promise.all(
    SPLITS.map(async (split) => {
      const attempts: GeminiAttempt[] = [];
      const ordered = shuffleCases(cases.filter((item) => item.split === split));
      const results = await runJudgeCases(ordered, abstracts, {
        onAttempt: (attempt) => attempts.push(attempt),
      });
      return { ...buildSplitReport(results, review, keyPresent), models: summarizeAttempts(attempts), attempts };
    }),
  );
  const [dev, test] = reports;

  const output = {
    generatedAt: new Date().toISOString(),
    commit: getCommit(),
    script: "bench/scripts/judge-bench.ts",
    promptVersion: PROMPT_VERSION,
    models: parseModelChain(process.env.GEMINI_MODELS),
    geminiKeyPresent: keyPresent,
    valid: reports.every((report) => report.valid),
    labelReview: reviewStatement(review),
    dev,
    test,
  };
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");

  for (const [index, split] of SPLITS.entries()) {
    const report = reports[index];
    for (const [model, { tries, failed, causes }] of Object.entries(report.models)) {
      if (failed > 0) console.log(`${split}: ${model} failed ${failed}/${tries} tries ${JSON.stringify(causes)}`);
    }
    if (!report.valid) {
      console.warn(`!!! ${split}: INVALID: ${report.warnings.join("; ")}. Numbers hidden; do not report them.`);
      continue;
    }
    const { all, authorAgreed, rest } = report;
    const perLabel = Object.entries(all.correctPerLabel).map(([label, value]) => `${label} ${value}`);
    console.log(`${split}: correct ${all.correct} (${perLabel.join(", ")})`);
    console.log(`  "supported" shown correctly ${all.supportedShownCorrectly}`);
    console.log(`  quotes dropped ${all.quotes.dropped}/${all.quotes.returned}`);
    console.log(`  author-agreed labels: correct ${authorAgreed.correct}; the rest: correct ${rest.correct}`);
    if (report.authorDisagreed.length > 0) {
      console.log(`  labels the author disagreed with: ${report.authorDisagreed.join(", ")}`);
    }
    console.table(all.confusion);
  }
  console.log(output.labelReview);
  console.log(`wrote ${path.relative(root, outputPath)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
