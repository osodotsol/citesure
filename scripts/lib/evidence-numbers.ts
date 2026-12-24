import fs from "node:fs";
import path from "node:path";
import {
  countRequests,
  judgeValidity,
  summarizeJudged,
  type JudgeCaseResult,
} from "../../bench/scripts/lib/judge-metrics";
import { parseLabelReview } from "../../bench/scripts/lib/label-review";
import { isRunValid, summarizeTimes, type TimedRun } from "../../bench/scripts/lib/run-time";
import { loadSupportCorpus, type JudgedLabel, type SupportCase } from "../../bench/scripts/lib/support-cases";
import {
  countLabel,
  isFabricatedFlagged,
  isGenuineFalseAlarm,
  isSplitValid,
  type ResolverResultFields,
} from "../../bench/scripts/lib/validity";
import { groundJudgment } from "../../lib/ground";
import type { EvidencePassage } from "../../lib/model";

export type Split = "dev" | "test";
const SPLITS: Split[] = ["dev", "test"];

/** One number, recomputed from the raw rows of an evidence file. */
export type EvidenceNumber = {
  claim: string;
  /** Null for files without a dev/test split. */
  split: Split | null;
  value: string;
  /** The summary stored in the same file; null when the file has none for this number. */
  reported: string | null;
};

export type EvidenceReport = {
  file: string;
  command: string;
  /** `not_run`: the file is missing or says `valid: false`, so no number may be shown. */
  status: "ok" | "not_run";
  /** Claims in this file, known even when it was not run. */
  claims: string[];
  hasSplits: boolean;
  /** Date and commit recorded by the run. */
  run?: string;
  numbers: EvidenceNumber[];
  /** Raw rows that contradict the corpus or the file itself. */
  problems: string[];
  /** What could not be recomputed. */
  notes: string[];
};

type Json = Record<string, unknown>;
type Computed = Pick<EvidenceReport, "numbers" | "problems" | "notes"> & { run?: string };

const readJson = (file: string) => JSON.parse(fs.readFileSync(file, "utf8")) as Json;

function runLabel(date: unknown, commit: unknown): string {
  return `${String(date).slice(0, 10)}, commit ${String(commit).slice(0, 7)}`;
}

/** Problems when the rows are not exactly the corpus cases, each once. */
function idProblems(split: Split, rows: { id: string }[], expected: string[]): string[] {
  const seen = rows.map((row) => row.id);
  const same = [...seen].sort().join() === [...expected].sort().join();
  return same ? [] : [`${split}: the cases in the file are not the cases in bench/corpus`];
}

// ---------------------------------------------------------------- resolve-bench

type ResolveExpected = { identity: string; accuracy: string; differs?: string[] };
type ManifestCase = { id: string; expected: ResolveExpected };
type Category = "genuine" | "fabricated" | "altered" | "ambiguous" | "tolerated";
type Manifest = Record<Category, Record<Split, ManifestCase[]>> & {
  relabels?: { id: string; before: ResolveExpected }[];
};
type ResolveRow = {
  id: string;
  actual: ResolverResultFields & {
    differs: string[];
    requiredProviders: string[];
    providerOutcomes: { provider: string; status: string }[];
  };
};
type ResolveSplit = { valid: boolean; results: ResolveRow[] } & Record<string, unknown>;

export const FALSE_ALARMS_BEFORE = "Genuine flagged by mistake, before one label was changed after the test";
const RESOLVE_CLAIMS = [
  "Genuine references found",
  "Genuine flagged by mistake",
  FALSE_ALARMS_BEFORE,
  "Fabricated references flagged",
  "Altered references flagged",
  "Altered flagged for the right reason",
  "Harmless differences flagged by mistake",
  "Ambiguous references reported as ambiguous",
];

function resolveNumbers(root: string, json: Json): Computed {
  const manifest = readJson(path.join(root, "bench/corpus/refs/manifest.json")) as unknown as Manifest;
  const before = new Map((manifest.relabels ?? []).map((item) => [item.id, item.before]));
  const problems: string[] = [];
  const numbers = SPLITS.flatMap((split): EvidenceNumber[] => {
    const data = json[split] as ResolveSplit;
    const rows = new Map(data.results.map((row) => [row.id, row.actual]));
    const categories: Category[] = ["genuine", "fabricated", "altered", "ambiguous", "tolerated"];
    const ids = categories.flatMap((category) => manifest[category][split].map((item) => item.id));
    const wrongIds = idProblems(split, data.results, ids);
    problems.push(...wrongIds);
    if (wrongIds.length > 0) return [];

    // Labels come from the corpus, not from the copy inside the results file.
    const count = (
      category: Category,
      test: (actual: ResolveRow["actual"], expected: ResolveExpected, id: string) => boolean,
    ) => {
      const cases = manifest[category][split];
      return countLabel(cases.filter((item) => test(rows.get(item.id)!, item.expected, item.id)).length, cases.length);
    };

    let requests = 0;
    const failures: Record<string, number> = {};
    for (const { requiredProviders, providerOutcomes } of rows.values()) {
      requests += requiredProviders.length;
      for (const { provider, status } of providerOutcomes) {
        if (status === "failed" && requiredProviders.includes(provider)) {
          failures[provider] = (failures[provider] ?? 0) + 1;
        }
      }
    }
    if (isSplitValid(json.openAlexKeyPresent === true, requests, failures) !== data.valid) {
      problems.push(`${split}: "valid" does not match the failures in the file`);
    }

    const values = [
      count("genuine", (actual) => actual.identity === "found"),
      count("genuine", (actual, expected) => expected.accuracy === "matches" && isGenuineFalseAlarm(actual)),
      count(
        "genuine",
        (actual, expected, id) => (before.get(id) ?? expected).accuracy === "matches" && isGenuineFalseAlarm(actual),
      ),
      count("fabricated", isFabricatedFlagged),
      count("altered", isGenuineFalseAlarm),
      count(
        "altered",
        (actual, expected) =>
          actual.identity === "found" &&
          actual.accuracy === "differs" &&
          (expected.differs ?? []).every((field) => actual.differs.includes(field)),
      ),
      count(
        "tolerated",
        (actual) => actual.identity !== "found" || !["matches", "minor_differences"].includes(actual.accuracy),
      ),
      count("ambiguous", (actual) => actual.identity === "ambiguous"),
    ];
    const stored = (countKey: string, totalKey: string) => `${data[countKey]}/${data[totalKey]}`;
    const reported = [
      stored("genuineFound", "genuineTotal"),
      stored("falseAlarms", "genuineTotal"),
      split === "test" ? (json.testMetricsBeforeRelabels as { falseAlarms: string }).falseAlarms : null,
      stored("fabricatedFlaggedCount", "fabricatedTotal"),
      stored("alteredDetectedCount", "alteredTotal"),
      stored("alteredDetectedRightReasonCount", "alteredTotal"),
      stored("toleratedFalseAlarms", "toleratedTotal"),
      stored("ambiguousHandledCount", "ambiguousTotal"),
    ];
    return RESOLVE_CLAIMS.map((claim, index) => ({ claim, split, value: values[index], reported: reported[index] }));
  });
  return { numbers, problems, notes: [], run: runLabel(json.generatedAt, json.commit) };
}

// ------------------------------------------------------------------ judge-bench

type JudgeSplit = {
  valid: boolean;
  all: ReturnType<typeof summarizeJudged>;
  authorAgreed: ReturnType<typeof summarizeJudged>;
  results: JudgeCaseResult[];
};

const JUDGE_CLAIMS = [
  "AI judge gave the labelled answer",
  "The same, using the author’s label where the author disagreed",
  "The same, only labels the author agreed with",
  "“Supported” was right when shown",
  "Model quotes dropped because they are not in the abstract",
];

/** The label the author wrote next to a ticked Disagree box. */
export function authorLabels(sheet: string): Map<string, JudgedLabel> {
  const labels = new Map<string, JudgedLabel>();
  for (const section of sheet.split(/^## /mu).slice(1)) {
    const label = section.match(/^- \[[xX]\] Disagree\. Correct label:\s*`(\w+)`/mu)?.[1];
    if (label) labels.set(section.split(/\s/u, 1)[0], label as JudgedLabel);
  }
  return labels;
}

/**
 * Grade one saved answer again. With the model's quotes, the quote checks run
 * again from the abstract. Without them, only the saved result can be used.
 */
function regrade(row: JudgeCaseResult, item: SupportCase, passage: EvidencePassage): { row: JudgeCaseResult; problem?: string } {
  const graded: JudgeCaseResult = { ...row, expected: item.label };
  if (row.modelLabel === null) {
    return row.final === "couldnt_check"
      ? { row: graded }
      : { row: graded, problem: `${row.id}: has a result but no model answer` };
  }
  if (row.modelQuotes) {
    const { support, quoteStats } = groundJudgment(
      { label: row.modelLabel, reason: "", quotes: row.modelQuotes, model: "", promptVersion: "" },
      [passage],
    );
    graded.final = support.label as JudgeCaseResult["final"];
    graded.quotes = quoteStats;
    return graded.final === row.final
      ? { row: graded }
      : { row: graded, problem: `${row.id}: the quote checks now give ${graded.final}, not ${row.final}` };
  }
  const expected = row.downgradedBy ? "not_confirmed" : row.modelLabel;
  return row.final === expected
    ? { row: graded }
    : { row: graded, problem: `${row.id}: result ${row.final} does not follow from the model's label ${row.modelLabel}` };
}

function judgeNumbers(root: string, json: Json): Computed {
  const { cases, abstracts } = loadSupportCorpus(root);
  const sheet = fs.readFileSync(path.join(root, "docs", "LABEL-REVIEW.md"), "utf8");
  const review = parseLabelReview(sheet);
  const corrections = authorLabels(sheet);
  const problems: string[] = [];
  let withoutQuotes = false;

  const numbers = SPLITS.flatMap((split): EvidenceNumber[] => {
    const data = json[split] as JudgeSplit;
    const byId = new Map(cases.filter((item) => item.split === split).map((item) => [item.id, item]));
    const wrongIds = idProblems(split, data.results, [...byId.keys()]);
    problems.push(...wrongIds);
    if (wrongIds.length > 0) return [];

    const rows = data.results.map((saved) => {
      const item = byId.get(saved.id)!;
      if (saved.modelLabel !== null && !saved.modelQuotes) withoutQuotes = true;
      const { row, problem } = regrade(saved, item, abstracts.get(item.paperId)!.passage);
      if (problem) problems.push(problem);
      return row;
    });
    const { requests, failed } = countRequests(rows);
    if (judgeValidity(json.geminiKeyPresent === true, requests, failed).valid !== data.valid) {
      problems.push(`${split}: "valid" does not match the failures in the file`);
    }
    const all = summarizeJudged(rows);
    const agreed = summarizeJudged(rows.filter((row) => review.get(row.id) === "agree"));
    const corrected = summarizeJudged(
      rows.map((row) => ({ ...row, expected: corrections.get(row.id) ?? row.expected })),
    );
    const dropped = (summary: typeof all) => `${summary.quotes.dropped}/${summary.quotes.returned}`;
    const values: [string, string | null][] = [
      [all.correct, data.all.correct],
      [corrected.correct, null],
      [agreed.correct, data.authorAgreed.correct],
      [all.supportedShownCorrectly, data.all.supportedShownCorrectly],
      [dropped(all), dropped(data.all)],
    ];
    return values.map(([value, reported], index) => ({ claim: JUDGE_CLAIMS[index], split, value, reported }));
  });
  const notes = withoutQuotes
    ? [
        "this run did not save Gemini's raw replies. Answers are graded again from the model label saved for each case; the quote checks cannot be repeated, and quote counts are sums of saved counts",
      ]
    : [];
  return { numbers, problems, notes, run: runLabel(json.generatedAt, json.commit) };
}

// ------------------------------------------------------- parse-accuracy, run-time

type Counted = { correct: number; total: number };

function parseNumbers(_root: string, json: Json): Computed {
  const documents = json.perDocument as { entries: Counted; markers: Counted }[];
  const sum = (key: "entries" | "markers") =>
    countLabel(
      documents.reduce((total, item) => total + item[key].correct, 0),
      documents.reduce((total, item) => total + item[key].total, 0),
    );
  const stored = (key: string) => {
    const { correct, total } = json[key] as Counted;
    return countLabel(correct, total);
  };
  return {
    numbers: [
      { claim: PARSE_CLAIMS[0], split: null, value: sum("entries"), reported: stored("entrySplitAccuracy") },
      { claim: PARSE_CLAIMS[1], split: null, value: sum("markers"), reported: stored("markerLinkAccuracy") },
    ],
    problems: [],
    notes: ["the file stores counts per draft, so these are sums of those counts"],
    run: runLabel(json.generatedAt, json.commit),
  };
}
const PARSE_CLAIMS = ["Reference entries split correctly (small test drafts)", "Citation markers linked correctly (same drafts)"];

const TIME_CLAIMS = ["Timed runs of 30 citations that were valid", "Median time of the valid runs", "Slowest valid run"];
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function timeNumbers(_root: string, json: Json): Computed {
  const all = json.runs as (TimedRun & { generatedAt: string; commit: string })[];
  const problems = all.flatMap((run) =>
    isRunValid(run) === run.valid ? [] : [`${run.generatedAt}: "valid" does not match the counts of this run`],
  );
  const runs = all
    .filter((run) => run.commit === json.summaryCommit)
    .map((run) => ({ ...run, valid: isRunValid(run) }));
  const summary = summarizeTimes(runs);
  const stored = json.summary as ReturnType<typeof summarizeTimes>;
  if (!summary || !stored) return { numbers: [], problems: [...problems, "the summary and the runs disagree"], notes: [] };
  return {
    numbers: [
      {
        claim: TIME_CLAIMS[0],
        split: null,
        value: countLabel(summary.validRuns, runs.length),
        reported: countLabel(stored.validRuns, runs.length),
      },
      { claim: TIME_CLAIMS[1], split: null, value: seconds(summary.medianMs), reported: seconds(stored.medianMs) },
      { claim: TIME_CLAIMS[2], split: null, value: seconds(summary.slowestMs), reported: seconds(stored.slowestMs) },
    ],
    problems,
    notes: [],
    run: runLabel(runs[0].generatedAt, json.summaryCommit),
  };
}

// -------------------------------------------------------------------------------

const FILES = [
  { file: "resolve-bench.json", command: "npm run bench:resolve", claims: RESOLVE_CLAIMS, hasSplits: true, compute: resolveNumbers },
  { file: "judge-bench.json", command: "npm run bench:judge", claims: JUDGE_CLAIMS, hasSplits: true, compute: judgeNumbers },
  { file: "parse-accuracy.json", command: "npm run bench:parse", claims: PARSE_CLAIMS, hasSplits: false, compute: parseNumbers },
  { file: "run-time.json", command: "npm run bench:run-time", claims: TIME_CLAIMS, hasSplits: false, compute: timeNumbers },
];

/** Recompute every headline number from the files in evidence/. */
export function readEvidence(root: string): EvidenceReport[] {
  return FILES.map(({ file, command, claims, hasSplits, compute }): EvidenceReport => {
    const base = { file: `evidence/${file}`, command, claims, hasSplits };
    const full = path.join(root, "evidence", file);
    const json = fs.existsSync(full) ? readJson(full) : undefined;
    // run-time.json has no `valid`; its summary is null when no run was valid.
    if (!json || json.valid === false || json.summary === null) {
      return { ...base, status: "not_run", numbers: [], problems: [], notes: [] };
    }
    try {
      return { ...base, status: "ok", ...compute(root, json) };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ...base, status: "ok", numbers: [], problems: [`cannot be read: ${message}`], notes: [] };
    }
  });
}
