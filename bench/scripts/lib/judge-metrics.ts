import { createHash } from "node:crypto";
import { JUDGE_BATCH_SIZE, type CandidateQuote } from "../../../lib/judge";
import type { GeminiAttempt } from "../../../lib/gemini";
import { quoteDropRate, type QuoteStats } from "../../../lib/ground";
import type { ReviewAnswer } from "./label-review";
import { JUDGED_LABELS, type JudgedLabel, type SupportCase } from "./support-cases";
import { countLabel } from "./validity";

/** What the user would see: a label after quote checks, or no result at all. */
export type FinalLabel = JudgedLabel | "couldnt_check";
const FINAL_LABELS: FinalLabel[] = [...JUDGED_LABELS, "couldnt_check"];

/** The only model the judge benchmark uses (evidence/PROTOCOL-judge.txt). */
export const BENCH_JUDGE_MODEL = "gemini-3.5-flash-lite";

export type JudgeCaseResult = {
  id: string;
  paperId: string;
  expected: JudgedLabel;
  /** The model's label before the quote checks; null when it gave no usable answer. */
  modelLabel: JudgedLabel | null;
  final: FinalLabel;
  downgradedBy?: string;
  reason?: string;
  errorCode?: string;
  model?: string;
  /** The model's own quotes before the checks, so `npm run verify` can repeat them. */
  modelQuotes?: CandidateQuote[];
  quotes: QuoteStats;
};

/**
 * Order cases by a hash of their id. The file groups cases by label, and a
 * batch that holds one label could hint at the answer.
 */
export function shuffleCases(cases: SupportCase[]): SupportCase[] {
  const key = (item: SupportCase) => createHash("sha256").update(item.id).digest("hex");
  return [...cases].sort((left, right) => key(left).localeCompare(key(right)));
}

export function summarizeJudged(results: JudgeCaseResult[]) {
  const count = (test: (result: JudgeCaseResult) => boolean) => results.filter(test).length;
  const total = (label: JudgedLabel) => count((result) => result.expected === label);
  const shownSupported = count((result) => result.final === "supported");
  return {
    cases: results.length,
    correct: countLabel(count((result) => result.final === result.expected), results.length),
    /** Of the cases with this label, how many got it. No result counts as wrong. */
    correctPerLabel: Object.fromEntries(
      JUDGED_LABELS.map((label) => [
        label,
        countLabel(
          count((result) => result.expected === label && result.final === label),
          total(label),
        ),
      ]),
    ),
    /** FR8: of the times "supported" was shown, how often it was right. */
    supportedShownCorrectly: countLabel(
      count((result) => result.final === "supported" && result.expected === "supported"),
      shownSupported,
    ),
    /** Rows are the expected label, columns the final result. */
    confusion: Object.fromEntries(
      JUDGED_LABELS.map((expected) => [
        expected,
        Object.fromEntries(
          FINAL_LABELS.map((final) => [
            final,
            count((result) => result.expected === expected && result.final === final),
          ]),
        ),
      ]),
    ),
    downgradedByQuoteChecks: count((result) => result.downgradedBy !== undefined),
    quotes: quoteDropRate(results.map((result) => result.quotes)),
  };
}

/**
 * A request is one batch, counted after its retries, model fallback and repair.
 * It failed if any of its cases ended without a result. Results must be in the
 * order they were sent.
 */
export function countRequests(results: JudgeCaseResult[]): { requests: number; failed: number } {
  let requests = 0;
  let failed = 0;
  for (let index = 0; index < results.length; index += JUDGE_BATCH_SIZE) {
    requests += 1;
    const batch = results.slice(index, index + JUDGE_BATCH_SIZE);
    if (batch.some((result) => result.final === "couldnt_check")) failed += 1;
  }
  return { requests, failed };
}

export function judgeValidity(keyPresent: boolean, requests: number, failed: number, models: (string | undefined)[] = []) {
  const warnings: string[] = [];
  if (!keyPresent) warnings.push("GEMINI_API_KEY is missing");
  if (requests === 0) warnings.push("no requests were made");
  else if (failed / requests > 0.2) warnings.push(`${failed}/${requests} requests failed (limit 20%)`);
  const others = [...new Set(models)].filter((model) => model !== undefined && model !== BENCH_JUDGE_MODEL);
  if (others.length > 0) warnings.push(`answered by another model: ${others.join(", ")}`);
  return { valid: warnings.length === 0, warnings };
}

/** Cases where the judge said the opposite of the label: the worst kind of mistake. */
export function oppositeErrors(results: JudgeCaseResult[]): JudgeCaseResult[] {
  return results.filter(
    ({ expected, final }) =>
      (expected === "supported" && final === "contradicted") || (expected === "contradicted" && final === "supported"),
  );
}

/** The same results graded with the author's label where the author disagreed. */
export function withAuthorLabels(results: JudgeCaseResult[], corrections: ReadonlyMap<string, JudgedLabel>) {
  return results.map((result) => ({ ...result, expected: corrections.get(result.id) ?? result.expected }));
}

/** Tries and failure causes for each model, such as `"overloaded (503)": 2`. */
export function summarizeAttempts(attempts: GeminiAttempt[]) {
  const models: Record<string, { tries: number; failed: number; causes: Record<string, number> }> = {};
  for (const { model, ok, kind, status } of attempts) {
    const entry = (models[model] ??= { tries: 0, failed: 0, causes: {} });
    entry.tries += 1;
    if (ok) continue;
    entry.failed += 1;
    const cause = status === undefined ? String(kind) : `${kind} (${status})`;
    entry.causes[cause] = (entry.causes[cause] ?? 0) + 1;
  }
  return models;
}

/** One split's report; labels the author agreed with are kept apart from the rest. */
export function buildSplitReport(
  results: JudgeCaseResult[],
  review: ReadonlyMap<string, ReviewAnswer>,
  keyPresent: boolean,
  corrections: ReadonlyMap<string, JudgedLabel> = new Map(),
) {
  const { requests, failed } = countRequests(results);
  const answered = (answer: ReviewAnswer) =>
    results.filter((result) => review.get(result.id) === answer);
  const agreed = answered("agree");
  const corrected = withAuthorLabels(results, corrections);
  return {
    ...judgeValidity(keyPresent, requests, failed, results.map((result) => result.model)),
    requests,
    failedRequests: failed,
    /** With the original labels. */
    all: summarizeJudged(results),
    /** With the author's label where the author disagreed. */
    authorReviewed: summarizeJudged(corrected),
    oppositeErrors: {
      originalLabels: oppositeErrors(results).map(({ id, expected, final }) => ({ id, expected, final })),
      authorReviewedLabels: oppositeErrors(corrected).map(({ id, expected, final }) => ({ id, expected, final })),
    },
    authorAgreed: summarizeJudged(agreed),
    rest: summarizeJudged(results.filter((result) => !agreed.includes(result))),
    authorDisagreed: answered("disagree").map((result) => result.id),
    results,
  };
}
