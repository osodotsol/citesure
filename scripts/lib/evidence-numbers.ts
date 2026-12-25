import fs from "node:fs";
import path from "node:path";
import {
  countRequests,
  judgeValidity,
  oppositeErrors,
  shuffleCases,
  summarizeJudged,
  withAuthorLabels,
  type JudgeCaseResult,
} from "../../bench/scripts/lib/judge-metrics";
import { gradeReplies } from "../../bench/scripts/lib/judge-run";
import { authorLabels, parseLabelReview } from "../../bench/scripts/lib/label-review";
import { PROTOCOL_FILES, sha256, type RunRecord } from "../../bench/scripts/lib/protocol";
import { isRunValid, summarizeTimes, type TimedRun } from "../../bench/scripts/lib/run-time";
import { loadSupportCorpus, type SupportCase } from "../../bench/scripts/lib/support-cases";
import {
  countLabel,
  isFabricatedFlagged,
  isGenuineFalseAlarm,
  isSplitValid,
  type ResolverResultFields,
} from "../../bench/scripts/lib/validity";
import { groundJudgment } from "../../lib/ground";
import type { RawJudgeReply } from "../../lib/judge";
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
  /** Cases with a wrong result. */
  misses: Miss[];
  /** The judge's answers by label; only for judge files. */
  judge?: JudgeTable[];
};

export type JudgeTable = {
  split: Split;
  labels: "original" | "author-reviewed";
  models: string[];
  correctPerLabel: Record<string, string>;
  /** Rows are the label, columns the result shown. */
  confusion: Record<string, Record<string, number>>;
};

export type Miss = { id: string; split: Split; what: string };

type Json = Record<string, unknown>;
type Computed = Pick<EvidenceReport, "numbers" | "problems" | "notes"> & {
  run?: string;
  misses?: Miss[];
  judge?: JudgeTable[];
};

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

const namesEveryMistake = (actual: ResolveRow["actual"], expected: ResolveExpected) =>
  actual.identity === "found" &&
  actual.accuracy === "differs" &&
  (expected.differs ?? []).every((field) => actual.differs.includes(field));
const isHarmlessFlagged = (actual: ResolveRow["actual"]) =>
  actual.identity !== "found" || !["matches", "minor_differences"].includes(actual.accuracy);

function resolveNumbers(root: string, json: Json): Computed {
  const manifest = readJson(path.join(root, "bench/corpus/refs/manifest.json")) as unknown as Manifest;
  const before = new Map((manifest.relabels ?? []).map((item) => [item.id, item.before]));
  const problems: string[] = [];
  const misses: Miss[] = [];
  const numbers = SPLITS.flatMap((split): EvidenceNumber[] => {
    const data = json[split] as ResolveSplit;
    const rows = new Map(data.results.map((row) => [row.id, row.actual]));
    const categories: Category[] = ["genuine", "fabricated", "altered", "ambiguous", "tolerated"];
    const ids = categories.flatMap((category) => manifest[category][split].map((item) => item.id));
    const wrongIds = idProblems(split, data.results, ids);
    problems.push(...wrongIds);
    if (wrongIds.length > 0) return [];

    const wrong: Record<Category, (actual: ResolveRow["actual"], expected: ResolveExpected) => string | false> = {
      genuine: (actual, expected) =>
        (actual.identity !== "found" && "genuine reference not found") ||
        (expected.accuracy === "matches" && isGenuineFalseAlarm(actual) && "genuine reference flagged by mistake"),
      fabricated: (actual) => !isFabricatedFlagged(actual) && "fabricated reference not flagged",
      altered: (actual, expected) =>
        (!isGenuineFalseAlarm(actual) && "planted mistake not flagged") ||
        (!namesEveryMistake(actual, expected) && "flagged, but not for the planted mistake"),
      ambiguous: (actual) => actual.identity !== "ambiguous" && "several matches not reported",
      tolerated: (actual) => isHarmlessFlagged(actual) && "harmless difference flagged by mistake",
    };
    for (const category of categories) {
      for (const { id, expected } of manifest[category][split]) {
        const what = wrong[category](rows.get(id)!, expected);
        if (what) misses.push({ id, split, what });
      }
    }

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
      count("altered", namesEveryMistake),
      count("tolerated", isHarmlessFlagged),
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
  return { numbers, problems, notes: [], misses, run: runLabel(json.generatedAt, json.commit) };
}

// ------------------------------------------------------------------ judge-bench

type JudgeSplit = {
  valid: boolean;
  all: ReturnType<typeof summarizeJudged>;
  /** Missing in runs before 25 December 2026. */
  authorReviewed?: ReturnType<typeof summarizeJudged>;
  authorAgreed: ReturnType<typeof summarizeJudged>;
  results: JudgeCaseResult[];
  /** Saved since 25 December 2026. */
  rawReplies?: RawJudgeReply[];
};

const JUDGE_CLAIMS = [
  "AI judge gave the labelled answer",
  "The same, using the author’s label where the author disagreed",
  "The same, only labels the author agreed with",
  "“Supported” was right when shown",
  "“Supported” was right when shown, using the author’s label",
  "Supported and contradicted mixed up",
  "Supported and contradicted mixed up, using the author’s label",
  "Model quotes dropped because they are not in the abstract",
];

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

/** Read every saved reply again, exactly as the judge did, and compare with the saved results. */
function replay(
  data: JudgeSplit,
  sent: SupportCase[],
  abstracts: ReturnType<typeof loadSupportCorpus>["abstracts"],
): { row: JudgeCaseResult; problem?: string }[] {
  const saved = new Map(data.results.map((row) => [row.id, row]));
  const essence = ({ modelLabel, final, model, quotes, downgradedBy }: JudgeCaseResult) =>
    JSON.stringify([modelLabel, final, model, quotes.returned, quotes.dropped, downgradedBy]);
  return gradeReplies(sent, abstracts, data.rawReplies!).map((row) =>
    essence(row) === essence(saved.get(row.id)!)
      ? { row }
      : { row, problem: `${row.id}: the saved replies give ${row.final}, the results say ${saved.get(row.id)!.final}` },
  );
}

function judgeNumbers(root: string, json: Json): Computed {
  const { cases, abstracts } = loadSupportCorpus(root);
  const sheet = fs.readFileSync(path.join(root, "docs", "LABEL-REVIEW.md"), "utf8");
  const review = parseLabelReview(sheet);
  const corrections = authorLabels(sheet);
  const problems: string[] = [];
  let withoutQuotes = false;
  const misses: Miss[] = [];
  const judge: JudgeTable[] = [];

  const numbers = SPLITS.flatMap((split): EvidenceNumber[] => {
    const data = json[split] as JudgeSplit;
    const byId = new Map(cases.filter((item) => item.split === split).map((item) => [item.id, item]));
    const wrongIds = idProblems(split, data.results, [...byId.keys()]);
    problems.push(...wrongIds);
    if (wrongIds.length > 0) return [];

    const regraded = data.rawReplies
      ? replay(data, shuffleCases([...byId.values()]), abstracts)
      : data.results.map((saved) => {
          withoutQuotes ||= saved.modelLabel !== null && !saved.modelQuotes;
          const item = byId.get(saved.id)!;
          return regrade(saved, item, abstracts.get(item.paperId)!.passage);
        });
    const rows = regraded.map(({ row }) => row);
    problems.push(...regraded.flatMap(({ problem }) => problem ?? []));
    for (const row of rows) {
      const says = (label: string) => label.replaceAll("_", " ");
      if (row.final !== row.expected) {
        misses.push({ id: row.id, split, what: `labelled ${says(row.expected)}, judged ${says(row.final)}` });
      }
    }
    const { requests, failed } = countRequests(rows);
    if (judgeValidity(json.geminiKeyPresent === true, requests, failed, rows.map((row) => row.model)).valid !== data.valid) {
      problems.push(`${split}: "valid" does not match the failures in the file`);
    }
    const all = summarizeJudged(rows);
    const agreed = summarizeJudged(rows.filter((row) => review.get(row.id) === "agree"));
    const authorRows = withAuthorLabels(rows, corrections);
    const corrected = summarizeJudged(authorRows);
    const models = [...new Set(rows.flatMap((row) => row.model ?? []))];
    for (const [labels, { correctPerLabel, confusion }] of [["original", all], ["author-reviewed", corrected]] as const) {
      judge.push({ split, labels, models, correctPerLabel, confusion });
    }
    const opposite = (results: JudgeCaseResult[]) =>
      countLabel(
        oppositeErrors(results).length,
        results.filter(({ expected }) => expected === "supported" || expected === "contradicted").length,
      );
    const dropped = (summary: typeof all) => `${summary.quotes.dropped}/${summary.quotes.returned}`;
    const values: [string, string | null][] = [
      [all.correct, data.all.correct],
      [corrected.correct, data.authorReviewed?.correct ?? null],
      [agreed.correct, data.authorAgreed.correct],
      [all.supportedShownCorrectly, data.all.supportedShownCorrectly],
      [corrected.supportedShownCorrectly, data.authorReviewed?.supportedShownCorrectly ?? null],
      [opposite(rows), null],
      [opposite(authorRows), null],
      [dropped(all), dropped(data.all)],
    ];
    return values.map(([value, reported], index) => ({ claim: JUDGE_CLAIMS[index], split, value, reported }));
  });
  const notes = withoutQuotes
    ? [
        "this run did not save Gemini's raw replies. Answers are graded again from the model label saved for each case; the quote checks cannot be repeated, and quote counts are sums of saved counts",
      ]
    : [];
  return { numbers, problems, notes, misses, judge, run: runLabel(json.generatedAt, json.commit) };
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

type FileSpec = (typeof FILES)[number];

function readReport(root: string, relative: string, { command, claims, hasSplits, compute }: FileSpec): EvidenceReport {
  const base = { file: relative, command, claims, hasSplits, misses: [] };
  const full = path.join(root, relative);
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
}

/** Recompute every headline number from the working runs in evidence/. */
export function readEvidence(root: string): EvidenceReport[] {
  return FILES.map((spec) => readReport(root, `evidence/${spec.file}`, spec));
}

// ------------------------------------------------------------------ evidence/runs

export type DatedRun = {
  file: string;
  name: string;
  generatedAt: string;
  record: RunRecord;
  /** Null for a run that failed, was invalid, or has no headline numbers. */
  report: EvidenceReport | null;
  problems: string[];
};

/** Every run in evidence/runs, oldest first, with its numbers recomputed. */
export function readRuns(root: string): DatedRun[] {
  const runs = path.join(root, "evidence", "runs");
  if (!fs.existsSync(runs)) return [];
  return fs
    .readdirSync(runs, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file.endsWith(".json"))
    .map((file): DatedRun => {
      const relative = `evidence/runs/${file}`;
      const json = readJson(path.join(root, relative));
      const record = json.run as RunRecord;
      const generatedAt = String(json.generatedAt);
      const name = path.basename(file, ".json").replace(/-\d+$/u, "");
      const problems: string[] = [];
      if (path.dirname(file) !== `${generatedAt.slice(0, 10)}-${String(json.commit).slice(0, 7)}`) {
        problems.push("the folder name does not match the date and commit in the file");
      }
      if (record.followsProtocol !== (record.protocol !== null && record.notes.length === 0)) {
        problems.push('"followsProtocol" does not match the notes in the file');
      }
      if (record.protocol) {
        const rules = path.join(root, "evidence", PROTOCOL_FILES[name] ?? "");
        const same = PROTOCOL_FILES[name] && fs.existsSync(rules) && sha256(fs.readFileSync(rules, "utf8")) === record.protocol.sha256;
        if (!same) problems.push("the pass rules changed after this run");
      }
      const spec = FILES.find((item) => item.file === `${name}.json`);
      const report = spec && record.status === "valid" ? readReport(root, relative, spec) : null;
      if (report?.status === "not_run") problems.push("marked valid, but its results say otherwise");
      return { file: relative, name, generatedAt, record, report, problems: [...problems, ...(report?.problems ?? [])] };
    })
    .sort((left, right) => left.generatedAt.localeCompare(right.generatedAt) || left.file.localeCompare(right.file));
}

/**
 * The final run of each benchmark that has pass rules. Only the first valid run
 * under the rules counts, so a better repeat can never replace it.
 */
export function readFinalRuns(root: string): EvidenceReport[] {
  const runs = readRuns(root);
  return FILES.filter((spec) => PROTOCOL_FILES[path.basename(spec.file, ".json")]).map((spec) => {
    const counted = runs.find(
      ({ name, record }) => `${name}.json` === spec.file && record.followsProtocol && record.status === "valid",
    );
    return (
      counted?.report ?? {
        file: "evidence/runs/",
        command: spec.command,
        claims: spec.claims,
        hasSplits: spec.hasSplits,
        status: "not_run",
        numbers: [],
        problems: [],
        notes: [],
        misses: [],
      }
    );
  });
}
