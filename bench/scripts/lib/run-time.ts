import type { Check, ParseResult, RunCheck, RunRequest } from "../../../lib/model";
import { canRetry } from "../../../lib/rules/attention";
import { buildRunRequest, createLiveRun, finishedChecks, liveRunReducer } from "../../../lib/session/live-run";
import { runLiveChecks } from "../../../lib/session/run-client";

export const TIMED_CITATIONS = 30;
const MAX_FAILED_SHARE = 0.2;

type Claim = { paperId: string; claim: string };
type Paper = { id: string; raw: string };

/**
 * A draft with 30 citations: the protein passage (9 citations of 8 papers), then
 * benchmark claims about other papers, each paper once before any repeats.
 */
export function buildTimedDraft(proteinDraft: string, claims: Claim[], papers: Paper[]): string {
  const [body, list] = proteinDraft.split(/\n\s*References\s*\n/u);
  if (!list) throw new Error("the protein passage has no reference list");
  const existing = [...list.matchAll(/^\d+\. /gmu)].length;
  const seen = new Set<string>();
  const firsts = claims.filter((item) => !seen.has(item.paperId) && seen.add(item.paperId));
  const repeats = claims.filter((item) => !firsts.includes(item));
  const chosen = [...firsts, ...repeats].slice(0, TIMED_CITATIONS - 9);
  const paperIds = [...new Set(chosen.map((item) => item.paperId))];
  const numberOf = (paperId: string) => existing + 1 + paperIds.indexOf(paperId);
  const sentences = chosen.map((item) => `${item.claim.replace(/\.$/u, "")} [${numberOf(item.paperId)}].`);
  const entries = paperIds.map((paperId) => {
    const paper = papers.find((candidate) => candidate.id === paperId);
    if (!paper) throw new Error(`${paperId} is not in the reference corpus`);
    return `${numberOf(paperId)}. ${paper.raw}`;
  });
  return `${body.trim()}\n\n${sentences.join(" ")}\n\nReferences\n\n${[list.trim(), ...entries].join("\n")}\n`;
}

/** A run is worth timing only when every check finished and at most 20% failed. */
export function isRunValid(run: { citations: number; finished: number; failed: number }): boolean {
  return run.finished === run.citations && run.failed / run.citations <= MAX_FAILED_SHARE;
}

export type TimedRun = {
  citations: number;
  references: number;
  totalMs: number;
  /** Null when no result arrived. */
  firstResultMs: number | null;
  /** More than 1 when the server paused or the connection dropped. */
  requests: number;
  finished: number;
  failed: number;
  failureCodes: Record<string, number>;
  judgeModels: Record<string, number>;
  /** False when a check is missing or more than 20% failed: the time then says little. */
  valid: boolean;
};

function tally(values: (string | undefined)[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const value of values) if (value) counts[value] = (counts[value] ?? 0) + 1;
  return counts;
}

/** Time the browser's own client against `post`, which stands in for the network. */
export async function timeRun(
  parse: ParseResult,
  items: RunCheck[],
  post: (request: RunRequest) => Promise<Response>,
): Promise<TimedRun> {
  const started = performance.now();
  let firstResultMs: number | null = null;
  let requests = 0;
  let state = liveRunReducer(createLiveRun(parse), { type: "start", ids: items.map((item) => item.id) });
  await runLiveChecks({
    items,
    buildRequest: (batch) => buildRunRequest(parse, batch),
    dispatch: (action) => {
      if (action.type === "event" && action.event.type === "check_done") {
        firstResultMs ??= Math.round(performance.now() - started);
      }
      state = liveRunReducer(state, action);
    },
    signal: new AbortController().signal,
    fetchImpl: async (_url, init) => {
      requests += 1;
      return post(JSON.parse(String(init?.body)) as RunRequest);
    },
  });
  const checks: Check[] = finishedChecks(state);
  const failed = checks.filter(canRetry);
  return {
    citations: items.length,
    references: new Set(items.map((item) => item.referenceId)).size,
    totalMs: Math.round(performance.now() - started),
    firstResultMs,
    requests,
    finished: checks.length,
    failed: failed.length,
    failureCodes: tally(failed.map((check) => check.error?.code)),
    judgeModels: tally(checks.map((check) => check.judgeModel)),
    valid: isRunValid({ citations: items.length, finished: checks.length, failed: failed.length }),
  };
}

/** Median and slowest of the valid runs; null when there are none. */
export function summarizeTimes(runs: TimedRun[]) {
  const times = runs.filter((run) => run.valid).map((run) => run.totalMs).sort((a, b) => a - b);
  if (times.length === 0) return null;
  const middle = Math.floor(times.length / 2);
  const median = times.length % 2 ? times[middle] : Math.round((times[middle - 1] + times[middle]) / 2);
  return { validRuns: times.length, medianMs: median, slowestMs: times[times.length - 1] };
}
