import fs from "node:fs";
import path from "node:path";
import { oppositeErrors, withAuthorLabels, BENCH_JUDGE_MODEL, type JudgeCaseResult } from "../../bench/scripts/lib/judge-metrics";
import { authorLabels } from "../../bench/scripts/lib/label-review";
import { PROTOCOL_FILES, sha256, type RunRecord } from "../../bench/scripts/lib/protocol";
import { JUDGE_SYSTEM_PROMPT } from "../../lib/judge/prompt";
import { sumProblems } from "../evidence-sums.mjs";
import { readFinalRuns, readRuns, type EvidenceReport, type Split } from "./evidence-numbers";
import { classCount, RESULT_CLASSES, type ResultClass } from "./result-classes";

export const RUN_FOLDER = "evidence/runs/2026-12-25-5567bb1/";
export const PROOF_LABEL = "Replay of saved run 2026-12-25 (commit 5567bb1). Live lookups are not repeated.";
const SPLITS: Split[] = ["dev", "test"];

type JudgeRun = Record<Split, { results: JudgeCaseResult[] }>;

/** Which lookup misses belong to which class, by the words in `evidence-numbers.ts`. */
const MISSES: Record<string, string[]> = {
  "genuine-found": ["genuine reference not found"],
  "genuine-not-flagged": ["genuine reference flagged by mistake"],
  "fabricated-flagged": ["fabricated reference not flagged"],
  "altered-flagged": ["planted mistake not flagged"],
  "altered-right-reason": ["planted mistake not flagged", "flagged, but not for the planted mistake"],
  harmless: ["harmless difference flagged by mistake"],
  ambiguous: ["several matches not reported"],
};

/** Ids of the wrong cases of one class. A dropped quote names its case once for each quote. */
function wrongCases(root: string, report: EvidenceReport, item: ResultClass, split: Split, author = false): string[] {
  if (item.bench === "resolve") {
    return report.misses.filter((miss) => miss.split === split && MISSES[item.id].includes(miss.what)).map(({ id }) => id);
  }
  const { results } = (JSON.parse(fs.readFileSync(path.join(root, report.file), "utf8")) as JudgeRun)[split];
  const sheet = fs.readFileSync(path.join(root, "docs", "LABEL-REVIEW.md"), "utf8");
  const rows = author || item.id === "judge-author" ? withAuthorLabels(results, authorLabels(sheet)) : results;
  const wrong = rows.filter((row) => row.final !== row.expected);
  if (item.id === "supported-when-shown") return wrong.filter((row) => row.final === "supported").map(({ id }) => id);
  if (item.id === "mix-ups") return oppositeErrors(rows).map(({ id }) => id);
  if (item.id === "quotes") return rows.flatMap(({ id, quotes }) => Array<string>(quotes.dropped).fill(id));
  return wrong.map(({ id }) => id);
}

const COUNT_WORDS = (count: { correct: number; total: number }) => `${count.correct}/${count.total}`;

/**
 * Replay the final run from its saved files and compare it with the committed
 * pass rules. Those rules set no minimum score, so this never says that a score
 * is good. It says whether the run may count and whether everything the rules
 * ask for is reported, every wrong case included.
 */
export function proveFinalRun(root: string, log: (line: string) => void): boolean {
  const broken: string[] = [];
  const rule = (ok: boolean, name: string) => {
    if (!ok) broken.push(name);
    log(`${ok ? "✔" : "✘"} ${name}`);
  };

  log(PROOF_LABEL);
  log("");
  log("The pass rules are evidence/PROTOCOL-resolve.txt and evidence/PROTOCOL-judge.txt.");
  log("They set no minimum score. They fix which run counts, how it is graded and what must be reported.");
  log("");

  const runs = readRuns(root);
  const reports = Object.fromEntries(
    readFinalRuns(root).map((report) => [report.command.endsWith("judge") ? "judge" : "resolve", report]),
  ) as Record<ResultClass["bench"], EvidenceReport>;

  log("Rules for the run");
  rule(sumProblems(path.join(root, "evidence")).length === 0, "saved files match evidence/SHA256SUMS");
  for (const bench of ["resolve", "judge"] as const) {
    const report = reports[bench];
    const run = runs.find(({ file }) => file === report.file);
    const inFolder = report.status === "ok" && report.file.startsWith(RUN_FOLDER);
    rule(inFolder, `${bench}: the saved run is the first valid one under the rules`);
    if (!run) continue;
    const json = JSON.parse(fs.readFileSync(path.join(root, run.file), "utf8")) as { run: RunRecord; commit: string };
    rule(json.run.protocol?.commit === json.commit, `${bench}: it ran on the commit that added the rules`);
    rule(run.problems.length === 0, `${bench}: rules unchanged since, and at most 20% of requests failed in each split`);
    const same = report.numbers.every(({ value, reported }) => reported === null || reported === value);
    rule(same && report.numbers.length > 0, `${bench}: counts recomputed from the saved rows equal the saved counts`);
  }
  const rules = fs.readFileSync(path.join(root, "evidence", PROTOCOL_FILES["judge-bench"]), "utf8");
  rule(rules.includes(sha256(JUDGE_SYSTEM_PROMPT)), "judge: the prompt is the one named in the rules");
  const models = [...new Set(reports.judge.judge?.flatMap((table) => table.models))];
  rule(models.join() === BENCH_JUDGE_MODEL, `judge: only ${BENCH_JUDGE_MODEL} answered`);
  const agreement = RESULT_CLASSES.find(({ id }) => id === "judge-original")!;
  const sizes = SPLITS.map((split) => classCount(reports.judge, agreement, agreement.claim, split)?.total);
  rule(sizes.join() === "17,17", "judge: 34 claims, 17 in dev and 17 in test");

  log("");
  log("Results, as correct/items. Rule for each: dev and test apart, every wrong case listed by id.");
  RESULT_CLASSES.forEach((item, index) => {
    const report = reports[item.bench];
    const line = (claim: string, author: boolean, listed: boolean) => {
      const parts = SPLITS.map((split) => {
        const count = classCount(report, item, claim, split);
        const wrong = count && listed ? wrongCases(root, report, item, split, author) : [];
        return { split, count, wrong, complete: count !== undefined && (!listed || wrong.length === count.total - count.correct) };
      });
      const wrong = [...new Set(parts.flatMap((part) => part.wrong))];
      return {
        complete: parts.every((part) => part.complete),
        text: parts.map(({ split, count }) => `${split} ${(count ? COUNT_WORDS(count) : "missing").padEnd(7)}`).join("  "),
        wrong: listed ? `  wrong: ${wrong.length > 0 ? wrong.join(", ") : "none"}` : "",
      };
    };
    const main = line(item.claim, false, true);
    // The earlier label of one genuine case is reported as a count only, as the rules ask.
    const also = item.also && line(item.also.claim, true, item.bench === "judge");
    const met = main.complete && (also?.complete ?? true);
    if (!met) broken.push(item.name);
    log(`${met ? "✔" : "✘"} ${`${index + 1}.`.padEnd(4)}${item.name.padEnd(42)}${main.text}${main.wrong}`);
    if (also) log(`      ${`(${item.also!.label})`.padEnd(42)}${also.text}${also.wrong}`);
  });

  log("");
  log(broken.length === 0 ? "ALL PASS RULES MET" : `PASS RULES NOT MET: ${broken.join("; ")}`);
  return broken.length === 0;
}
