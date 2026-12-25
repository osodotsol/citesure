import type { Check, ParseResult } from "@/lib/model";
import { PROVIDER_NAMES } from "@/lib/presentation";
import { partialReasons, type ReportRun } from "@/lib/report";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const listOf = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** Where the abstracts of these results came from, and who judged them. Read from the results only. */
export function evidenceLine(checks: Check[]): string {
  const passages = checks.flatMap((check) => check.passages);
  const sources = [...new Set(passages.map((passage) => PROVIDER_NAMES[passage.provider]))];
  const times = passages.map((passage) => Date.parse(passage.retrievedAt)).filter((time) => !Number.isNaN(time));
  const days = [...new Set(times.sort((left, right) => left - right).map((time) => day.format(time)))];
  const when = days.length > 1 ? `${days[0]} to ${days[days.length - 1]}` : days[0];
  const models = [...new Set(checks.flatMap((check) => check.judgeModel ?? []))];
  return [
    sources.length > 0 ? `Abstracts from ${listOf(sources)}${when ? `, retrieved ${when} UTC` : ""}.` : "No abstract was read.",
    ...(models.length > 0 ? [`Judged by ${listOf(models)}.`] : []),
    "Full text not checked.",
  ].join(" ");
}

/** Everything in the session's results, for the JSON download. */
export function buildReportData(
  parse: ParseResult,
  checks: Check[],
  { run, label, generatedAt }: { run: ReportRun; label?: string; generatedAt: string },
): string {
  const partial = partialReasons(checks, run);
  return JSON.stringify(
    { title: "CiteSure report", label, generatedAt, partial: partial.length > 0, partialReasons: partial, note: evidenceLine(checks), ...parse, checks },
    null,
    2,
  );
}
