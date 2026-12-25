import fs from "node:fs";
import path from "node:path";
import { parseLabelReview, reviewStatement } from "../../bench/scripts/lib/label-review";
import type { Check } from "../../lib/model";
import type { RealSample } from "../../lib/samples";
import { finalMisses } from "../../components/proof-misses";
import { readEvidence, readFinalRuns, type EvidenceReport, type Split } from "./evidence-numbers";
import { classCount, RESULT_CLASSES } from "./result-classes";

export const STATS_START = "<!-- stats:start -->";
export const STATS_END = "<!-- stats:end -->";
export const NOT_RUN = "not yet run";

function valueOf(report: EvidenceReport, claim: string, split: Split | null): string {
  if (report.status === "not_run") return NOT_RUN;
  const found = report.numbers.find((item) => item.claim === claim && item.split === split);
  // A number that cannot be recomputed must never be replaced by the stored one.
  if (!found) throw new Error(`${report.file}: "${claim}" cannot be recomputed; run npm run verify`);
  return found.value;
}

export type StatsRow = { claim: string; values: string[]; command: string; file: string };
export type StatsTable = { head: string[]; rows: StatsRow[] };

function tableOf(reports: EvidenceReport[], splits: (Split | null)[], head: string[]): StatsTable {
  return {
    head,
    rows: reports.flatMap((report) =>
      report.claims.map((claim) => ({
        claim,
        values: splits.map((split) => valueOf(report, claim, split)),
        command: report.command,
        file: report.file,
      })),
    ),
  };
}

/** Everything README.md and the Proof page show, recomputed from evidence/. */
export function readStats(root: string) {
  const working = readEvidence(root);
  const final = readFinalRuns(root);
  const review = parseLabelReview(fs.readFileSync(path.join(root, "docs", "LABEL-REVIEW.md"), "utf8"));
  const runs = [...final, ...working].flatMap(({ file, run }) => (run ? [`${file.replace("evidence/", "")}: ${run}`] : []));
  const splitTable = (reports: EvidenceReport[]) => tableOf(reports, ["dev", "test"], ["Claim", "Dev", "Test"]);
  return {
    final: splitTable(final),
    finalDone: final.some((report) => report.status === "ok"),
    working: splitTable(working.filter((report) => report.hasSplits)),
    whole: tableOf(working.filter((report) => !report.hasSplits), [null], ["Claim", "Number"]),
    misses: [...final, ...working].flatMap(({ file, misses }) => misses.map((miss) => ({ ...miss, file }))),
    notes: [...final, ...working].flatMap(({ file, notes }) => notes.map((note) => ({ file, note }))),
    judge: [...final, ...working].flatMap(({ file, judge }) => (judge ? [{ file, tables: judge }] : [])),
    labels: reviewStatement(review),
    runs,
  };
}

export const WORKING_RUNS = "Earlier working runs (before pass rules)";
const details = (title: string, parts: string[]) =>
  `<details>\n<summary>${title}</summary>\n\n${parts.join("\n\n")}\n\n</details>`;

function markdown({ head, rows }: StatsTable): string {
  const cells = rows.map(({ claim, values, command, file }) => [
    claim,
    ...values,
    `\`${command}\``,
    `[${path.basename(file)}](${file})`,
  ]);
  const heads = [...head, "Command", "File"];
  return [heads, heads.map(() => "---"), ...cells].map((row) => `| ${row.join(" | ")} |`).join("\n");
}

/** The text between the markers. Every number is recomputed from evidence/. */
export function renderStats(root: string): string {
  const stats = readStats(root);
  return [
    details("Every number of the final run", [
      ...(stats.finalDone
        ? ["Final runs, under [pass rules](evidence/README.md) committed first:", markdown(stats.final)]
        : [`Final runs, under [pass rules](evidence/README.md) committed first: **${NOT_RUN}**.`]),
      `Judge labels: ${stats.labels}`,
    ]),
    details(WORKING_RUNS, [
      "Not a final benchmark. These show how the code behaved on the day of each run.",
      markdown(stats.working),
      "Reading drafts, and time on one computer. These have no dev and test split:",
      markdown(stats.whole),
      ...(stats.runs.length > 0 ? [`Runs, final ones included: ${stats.runs.join("; ")}.`] : []),
    ]),
  ].join("\n\n");
}

/** "2 of 21": supported checks in the saved runs on real passages, without the demo draft. */
export function realSampleSupport(root: string): string {
  const checks = ["lora", "proteins"].flatMap((name) => {
    const file = path.join(root, "samples", `${name}.json`);
    return (JSON.parse(fs.readFileSync(file, "utf8")) as { checks: Check[] }).checks;
  });
  return `${checks.filter((check) => check.support?.label === "supported").length} of ${checks.length}`;
}

/** One row for each saved sample, with the date and commit its own file records. */
export function samplesTable(root: string): string {
  const rows = ["planted", "lora", "proteins"].map((id) => {
    const file = `samples/${id}.json`;
    const sample = JSON.parse(fs.readFileSync(path.join(root, file), "utf8")) as RealSample;
    const source = `[${sample.source.title}](${sample.source.url})`;
    const kind = sample.planted
      ? `adapted from the cited abstracts and ${source}, with ${sample.planted.length} planted errors`
      : `a passage quoted from ${source}`;
    return [
      `[${sample.name}](${file})`,
      kind,
      String(sample.checks.length),
      `${sample.generatedAt.slice(0, 10)} ${sample.generatedAt.slice(11, 16)} UTC`,
      `\`${String(sample.commit).slice(0, 7)}\``,
      sample.run.judgeModels.map((model) => `\`${model}\``).join(", "),
    ];
  });
  const head = ["Sample", "What it is", "Citations", "Real run on", "Commit", "Judged by"];
  return [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");
}

const mdTable = (head: string[], rows: string[][]) =>
  [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");

/** One row for each class of the final run, with items and correct answers for dev and test. */
export function resultsTable(root: string): string {
  const final = readFinalRuns(root);
  const rows = RESULT_CLASSES.map((item) => {
    const report = final.find(({ command }) => command.endsWith(item.bench))!;
    const counts = (claim: string) => {
      const [dev, test] = (["dev", "test"] as const).map((split) => classCount(report, item, claim, split));
      return dev && test ? { dev, test } : null;
    };
    const main = counts(item.claim);
    const also = item.also && counts(item.also.claim);
    const note = also
      ? ` ${item.also!.label[0].toUpperCase()}${item.also!.label.slice(1)}: ${also.dev.correct}/${also.dev.total} and ${also.test.correct}/${also.test.total}.`
      : "";
    return [
      item.name,
      main ? `${main.dev.total} / ${main.test.total}` : NOT_RUN,
      main ? `**${main.dev.correct} / ${main.test.correct}**` : NOT_RUN,
      `${item.means}${note}`,
      report.status === "ok" ? `[${path.basename(report.file)}](${report.file})` : NOT_RUN,
    ];
  });
  return mdTable(["Class", "Items, dev / test", "Correct, dev / test", "What it means", "Receipt"], rows);
}

/** Every case the final run got wrong, in plain words. */
export function missesList(root: string): string {
  return finalMisses(root)
    .map(({ id, split, sentence }) => `- \`${id}\` (${split}): ${sentence}`)
    .join("\n");
}

export const TEST_RUN_FILE = "evidence/test-run.json";
type TestRun = {
  generatedAt: string;
  unitAndContract: { files: number; passed: number; total: number };
  browser: { passed: number; total: number };
};

function testNumbers(root: string): Record<string, string> {
  const run = JSON.parse(fs.readFileSync(path.join(root, TEST_RUN_FILE), "utf8")) as TestRun;
  const total = run.unitAndContract.passed + run.browser.passed;
  return {
    "tests-badge": `[![Tests: ${total} passed](https://img.shields.io/badge/tests-${total}_passed-blue)](${TEST_RUN_FILE})`,
    "tests-unit": String(run.unitAndContract.passed),
    "tests-browser": String(run.browser.passed),
    "tests-date": run.generatedAt.slice(0, 10),
  };
}

/** "3 Needs attention, 0 Review, ...": how a saved run came out. */
export function sampleOutcome(root: string, id: string): string {
  const { checks } = JSON.parse(fs.readFileSync(path.join(root, "samples", `${id}.json`), "utf8")) as { checks: Check[] };
  const levels = [["needs_attention", "Needs attention"], ["review", "Review"], ["looks_fine", "Looks fine"], ["couldnt_check", "Couldn’t check"]];
  return levels.map(([level, label]) => `${checks.filter((check) => check.attention === level).length} ${label}`).join(", ");
}

const GENERATED = /Generated by `npm run stats` from \[evidence\/\]\(evidence\/README\.md\) on (\d{4}-\d{2}-\d{2})\./u;

/** The day written in a generated README, so that a check can write it again and compare. */
export function generatedOn(readme: string): string {
  const day = readme.match(GENERATED)?.[1];
  if (!day) throw new Error("does not say when npm run stats wrote it");
  return day;
}

/** Fill a README template. Fails on missing markers or an unknown placeholder. */
export function renderReadme(template: string, root: string, day: string): string {
  const text = template.replace(/\r\n/gu, "\n");
  const start = text.indexOf(STATS_START);
  const end = text.indexOf(STATS_END);
  if (start === -1 || end < start) throw new Error("the stats markers are missing or in the wrong order");
  const block = [
    resultsTable(root),
    `Generated by \`npm run stats\` from [evidence/](evidence/README.md) on ${day}. Run \`npm run verify\` to recompute.`,
    `**What it got wrong**\n\n${missesList(root)}`,
    `**Labels.** ${readStats(root).labels}`,
    renderStats(root),
  ].join("\n\n");
  let filled = `${text.slice(0, start + STATS_START.length)}\n\n${block}\n\n${text.slice(end)}`
    .replaceAll("{{real-sample-support}}", realSampleSupport(root))
    .replaceAll("{{samples-table}}", samplesTable(root))
    .replace(/\{\{outcome-(\w+)\}\}/gu, (_, id: string) => sampleOutcome(root, id));
  // What `npm run verify` printed, saved with `npm run captures`.
  if (filled.includes("{{capture-verify}}")) {
    const capture = fs.readFileSync(path.join(root, "docs", "screenshots", "11-verify-ok.txt"), "utf8");
    filled = filled.replaceAll("{{capture-verify}}", () => capture.replace(/\r\n/gu, "\n").trim());
  }
  if (filled.includes("{{tests-")) {
    for (const [name, value] of Object.entries(testNumbers(root))) filled = filled.replaceAll(`{{${name}}}`, value);
  }
  const unknown = filled.match(/\{\{[^}]*\}\}/u);
  if (unknown) throw new Error(`unknown placeholder ${unknown[0]}`);
  return filled;
}
