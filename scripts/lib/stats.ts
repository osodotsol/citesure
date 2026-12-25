import fs from "node:fs";
import path from "node:path";
import { parseLabelReview, reviewStatement } from "../../bench/scripts/lib/label-review";
import type { Check } from "../../lib/model";
import type { RealSample } from "../../lib/samples";
import { readEvidence, readFinalRuns, type EvidenceReport, type Split } from "./evidence-numbers";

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

export const WORKING_RUNS = "Working runs, before pass rules were written. Not a final benchmark.";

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
    ...(stats.finalDone
      ? ["Final runs, under [pass rules](evidence/README.md) committed first:", markdown(stats.final)]
      : [`Final runs, under [pass rules](evidence/README.md) committed first: **${NOT_RUN}**.`]),
    WORKING_RUNS,
    markdown(stats.working),
    "These have no dev and test split:",
    markdown(stats.whole),
    `Judge labels: ${stats.labels}`,
    ...(stats.runs.length > 0 ? [`Runs: ${stats.runs.join("; ")}.`] : []),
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

/** Fill a README template. Fails on missing markers or an unknown placeholder. */
export function renderReadme(template: string, root: string): string {
  const text = template.replace(/\r\n/gu, "\n");
  const start = text.indexOf(STATS_START);
  const end = text.indexOf(STATS_END);
  if (start === -1 || end < start) throw new Error("the stats markers are missing or in the wrong order");
  const filled = `${text.slice(0, start + STATS_START.length)}\n\n${renderStats(root)}\n\n${text.slice(end)}`
    .replaceAll("{{real-sample-support}}", realSampleSupport(root))
    .replaceAll("{{samples-table}}", samplesTable(root));
  const unknown = filled.match(/\{\{[^}]*\}\}/u);
  if (unknown) throw new Error(`unknown placeholder ${unknown[0]}`);
  return filled;
}
