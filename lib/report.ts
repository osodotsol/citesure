import type { Check, ParseResult } from "@/lib/model";
import {
  RESULT_QUESTIONS,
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

export type ReportRun = {
  /** Checks the whole draft needs. */
  planned: number;
  cancelled?: boolean;
  running?: boolean;
};

export type ReportOptions = {
  /** Left out when every planned check is in the report. */
  run?: ReportRun;
  label?: string;
  generatedAt?: string;
};

/** Why these results are not the whole answer; empty for a complete run. */
export function partialReasons(checks: Check[], run?: ReportRun): string[] {
  const reasons: string[] = [];
  if (run && checks.length < run.planned) {
    const why = run.cancelled ? "The run was cancelled" : "The run did not finish";
    reasons.push(`${why}: ${checks.length} of ${run.planned} citations have a result.`);
  }
  if (run?.running) reasons.push("Some citations were still being checked.");
  const failed = checks.filter((check) => check.stage === "couldnt_check").length;
  if (failed > 0) reasons.push(`${failed} of ${checks.length} couldn’t be checked because a service failed.`);
  return reasons;
}

/** What the evidence behind these results can and cannot show. */
export function limitsLine(checks: Check[]): string {
  const passages = checks.some((check) => check.evidenceScope === "full_text_snippets");
  const read = passages ? "abstracts and the passages shown" : "abstracts only";
  return (
    `**Limits:** support was judged from ${read}, never the full paper. ` +
    "“Not confirmed” does not mean the paper doesn’t say it. CiteSure can be wrong, so read the source before you change a citation."
  );
}

function row(label: string, value: string, detail?: string): string {
  // The three results are questions, which need no colon.
  return `- **${label}${label.endsWith("?") ? "" : ":"}** ${value}${detail ? `${value.endsWith(".") ? "" : "."} ${detail}` : ""}`;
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
  const partial = partialReasons(checks, options.run);
  if (partial.length > 0) lines.push(`**PARTIAL REPORT.** ${partial.join(" ")}`, "");
  lines.push(summarizeChecks(parse, checks), "", limitsLine(checks), "");

  const claimsById = new Map(parse.claims.map((claim) => [claim.id, claim]));
  const referencesById = new Map(parse.references.map((reference) => [reference.id, reference]));

  checks.forEach((check, index) => {
    const claim = claimsById.get(check.claimId);
    const reference = referencesById.get(check.referenceId);
    const found = formatFound(check);
    const details = formatDetails(check);
    const support = formatSupport(check);

    lines.push(`## ${index + 1}. ${check.attention ? attentionLabel(check.attention) : "Unfinished"}`, "");
    lines.push(`_${attentionReason(check, reference)}_`, "");
    if (claim) lines.push(`**Sentence:** ${claim.text}`, "");
    if (reference) lines.push(`**Reference:** ${reference.raw}`, "");
    lines.push(row(RESULT_QUESTIONS.found, found.value, found.detail));
    lines.push(row(RESULT_QUESTIONS.details, details.value, details.detail));
    lines.push(row(RESULT_QUESTIONS.support, support.value, support.detail));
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
    lines.push(row("Not checked", notCheckedNote(check)));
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
