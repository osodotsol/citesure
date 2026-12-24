import fs from "node:fs";
import path from "node:path";
import { parseLabelReview, reviewStatement } from "../../bench/scripts/lib/label-review";
import type { Check } from "../../lib/model";
import { readEvidence, type EvidenceReport, type Split } from "./evidence-numbers";

export const STATS_START = "<!-- stats:start -->";
export const STATS_END = "<!-- stats:end -->";
export const NOT_RUN = "not yet run";

const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");

function valueOf(report: EvidenceReport, claim: string, split: Split | null): string {
  if (report.status === "not_run") return NOT_RUN;
  const found = report.numbers.find((item) => item.claim === claim && item.split === split);
  // A number that cannot be recomputed must never be replaced by the stored one.
  if (!found) throw new Error(`${report.file}: "${claim}" cannot be recomputed; run npm run verify`);
  return found.value;
}

/** The text between the markers. Every number is recomputed from evidence/. */
export function renderStats(root: string): string {
  const reports = readEvidence(root);
  const source = ({ command, file }: EvidenceReport) => [`\`${command}\``, `[${path.basename(file)}](${file})`];
  const split = reports.filter((report) => report.hasSplits);
  const whole = reports.filter((report) => !report.hasSplits);
  const review = parseLabelReview(fs.readFileSync(path.join(root, "docs", "LABEL-REVIEW.md"), "utf8"));
  const runs = reports.flatMap(({ file, run }) => (run ? [`${path.basename(file)}: ${run}`] : []));
  return [
    "Working runs, before pass rules were written. Not a final benchmark.",
    table(
      ["Claim", "Dev", "Test", "Command", "File"],
      split.flatMap((report) =>
        report.claims.map((claim) => [
          claim,
          valueOf(report, claim, "dev"),
          valueOf(report, claim, "test"),
          ...source(report),
        ]),
      ),
    ),
    "These have no dev and test split:",
    table(
      ["Claim", "Number", "Command", "File"],
      whole.flatMap((report) =>
        report.claims.map((claim) => [claim, valueOf(report, claim, null), ...source(report)]),
      ),
    ),
    `Judge labels: ${reviewStatement(review)}`,
    ...(runs.length > 0 ? [`Runs: ${runs.join("; ")}.`] : []),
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

/** Fill a README template. Fails on missing markers or an unknown placeholder. */
export function renderReadme(template: string, root: string): string {
  const text = template.replace(/\r\n/gu, "\n");
  const start = text.indexOf(STATS_START);
  const end = text.indexOf(STATS_END);
  if (start === -1 || end < start) throw new Error("the stats markers are missing or in the wrong order");
  const filled =
    `${text.slice(0, start + STATS_START.length)}\n\n${renderStats(root)}\n\n${text.slice(end)}`.replaceAll(
      "{{real-sample-support}}",
      realSampleSupport(root),
    );
  const unknown = filled.match(/\{\{[^}]*\}\}/u);
  if (unknown) throw new Error(`unknown placeholder ${unknown[0]}`);
  return filled;
}
