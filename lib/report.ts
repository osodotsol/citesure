import type { Check, ParseResult } from "@/lib/model";
import {
  attentionLabel,
  attentionReason,
  formatDetails,
  formatFound,
  formatRetrievedAt,
  formatSupport,
  notCheckedNote,
  passageSourceLine,
  summarizeChecks,
} from "@/lib/presentation";

export type ReportOptions = {
  label?: string;
  generatedAt?: string;
};

function row(label: string, value: string, detail?: string): string {
  return `- **${label}:** ${value}${detail ? ` — ${detail}` : ""}`;
}

/** Markdown report built in the browser from the session's checks. */
export function buildMarkdownReport(
  parse: ParseResult,
  checks: Check[],
  options: ReportOptions = {},
): string {
  const lines: string[] = ["# CiteSure report", ""];
  if (options.label) lines.push(`_${options.label}_`, "");
  if (options.generatedAt) lines.push(`Generated: ${options.generatedAt}`, "");
  lines.push(summarizeChecks(parse, checks), "");

  const claimsById = new Map(parse.claims.map((claim) => [claim.id, claim]));
  const referencesById = new Map(parse.references.map((reference) => [reference.id, reference]));

  checks.forEach((check, index) => {
    const claim = claimsById.get(check.claimId);
    const reference = referencesById.get(check.referenceId);
    const found = formatFound(check);
    const details = formatDetails(check);
    const support = formatSupport(check);

    lines.push(`## ${index + 1}. ${check.attention ? attentionLabel(check.attention) : "Unfinished"}`, "");
    lines.push(`_${attentionReason(check)}_`, "");
    if (claim) lines.push(`**Sentence:** ${claim.text}`, "");
    if (reference) lines.push(`**Reference:** ${reference.raw}`, "");
    lines.push(row("Found", found.value, found.detail));
    lines.push(row("Details", details.value, details.detail));
    lines.push(row("Supported", support.value, support.detail));
    if (check.judgeModel) lines.push(row("Judged by", check.judgeModel));
    for (const passage of check.passages) {
      lines.push(
        row(
          "Evidence",
          `${passageSourceLine(passage)}; retrieved ${formatRetrievedAt(passage.retrievedAt)}`,
          passage.text,
        ),
      );
    }
    lines.push(row("What we didn’t read", notCheckedNote(check)));
    lines.push("");
  });

  const warnings = parse.issues.filter((issue) => issue.code === "F06" || issue.code === "F07");
  if (warnings.length > 0) {
    lines.push("## Warnings", "");
    for (const issue of warnings) lines.push(`- ${issue.message}`);
    lines.push("");
  }

  return lines.join("\n");
}
