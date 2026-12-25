/**
 * Measure the support judge on the labelled corpus, dev and test separately.
 * Sends only public abstracts and our own test claims to Gemini.
 *
 * Run with `npm run bench:judge` (needs GEMINI_API_KEY in .env.local).
 * Output: evidence/runs/<date>-<commit>/ and bench/results/judge-bench.json.
 * Never edit either by hand. The rules are in evidence/PROTOCOL-judge.txt.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { GeminiAttempt } from "../../lib/gemini";
import { PROMPT_VERSION, type RawJudgeReply } from "../../lib/judge";
import { JUDGE_SYSTEM_PROMPT } from "../../lib/judge/prompt";
import type { Split } from "./lib/abstracts";
import { BENCH_JUDGE_MODEL, buildSplitReport, shuffleCases, summarizeAttempts, type JudgeCaseResult } from "./lib/judge-metrics";
import { runJudgeCases } from "./lib/judge-run";
import { authorLabels, parseLabelReview, reviewStatement } from "./lib/label-review";
import { sha256 } from "./lib/protocol";
import { beginRun } from "./lib/record-run";
import { loadSupportCorpus } from "./lib/support-cases";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const outputPath = path.join(root, "bench", "results", "judge-bench.json");
const SPLITS: Split[] = ["dev", "test"];

const run = beginRun(root, "judge-bench");
/** Kept outside main, so replies that did arrive are saved when the script stops early. */
const saved: Record<Split, RawJudgeReply[]> = { dev: [], test: [] };

async function main() {
  const { cases, abstracts } = loadSupportCorpus(root);
  const sheet = fs.readFileSync(path.join(root, "docs", "LABEL-REVIEW.md"), "utf8");
  const review = parseLabelReview(sheet);
  const keyPresent = Boolean(process.env.GEMINI_API_KEY);

  const env = { GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODELS: BENCH_JUDGE_MODEL };

  const reports: (ReturnType<typeof buildSplitReport> & {
    models: ReturnType<typeof summarizeAttempts>;
    attempts: GeminiAttempt[];
    rawReplies: RawJudgeReply[];
  })[] = [];
  // One split at a time, to stay within the free tier's rate limit.
  for (const split of SPLITS) {
    const attempts: GeminiAttempt[] = [];
    const ordered = shuffleCases(cases.filter((item) => item.split === split));
    const results: JudgeCaseResult[] = await runJudgeCases(ordered, abstracts, {
      env,
      onAttempt: (attempt) => attempts.push(attempt),
      onReply: (reply) => saved[split].push(reply),
    });
    reports.push({
      ...buildSplitReport(results, review, keyPresent, authorLabels(sheet)),
      models: summarizeAttempts(attempts),
      attempts,
      rawReplies: saved[split],
    });
  }
  const [dev, test] = reports;
  const valid = reports.every((report) => report.valid);

  const output = {
    generatedAt: run.generatedAt,
    commit: run.commit,
    script: "bench/scripts/judge-bench.ts",
    promptVersion: PROMPT_VERSION,
    promptSha256: sha256(JUDGE_SYSTEM_PROMPT),
    models: [BENCH_JUDGE_MODEL],
    geminiKeyPresent: keyPresent,
    valid,
    labelReview: reviewStatement(review),
    dev,
    test,
  };
  const file = run.save(output, valid ? "valid" : "invalid");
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
    console.log(`${split}, original labels: correct ${all.correct} (${perLabel.join(", ")})`);
    console.log(`${split}, author-reviewed labels: correct ${report.authorReviewed.correct}`);
    console.log(`  supported and contradicted mixed up: ${JSON.stringify(report.oppositeErrors)}`);
    console.log(`  "supported" shown correctly ${all.supportedShownCorrectly}`);
    console.log(`  quotes dropped ${all.quotes.dropped}/${all.quotes.returned}`);
    console.log(`  author-agreed labels: correct ${authorAgreed.correct}; the rest: correct ${rest.correct}`);
    if (report.authorDisagreed.length > 0) {
      console.log(`  labels the author disagreed with: ${report.authorDisagreed.join(", ")}`);
    }
    console.table(all.confusion);
  }
  console.log(output.labelReview);
  console.log(`wrote ${file} and ${path.relative(root, outputPath)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  console.error(`wrote ${run.save({ rawReplies: saved }, "failed")}`);
  process.exitCode = 1;
});
