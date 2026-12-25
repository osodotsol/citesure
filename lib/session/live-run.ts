import {
  type Check,
  type CheckStage,
  type Claim,
  type ParseResult,
  type RunCheck,
  type RunEvent,
  type RunRequest,
} from "@/lib/model";
import { canRetry } from "@/lib/rules/attention";

/**
 * The browser's record of a real run. It lives in memory only: nothing here is
 * written to storage, and closing the tab or Clear session removes it.
 */
export type LiveRun = {
  status: "running" | "complete" | "partial" | "cancelled";
  items: RunCheck[];
  /** The latest finished result for each check. */
  checks: Record<string, Check>;
  /** Checks asked for in the current run; the tracker counts only these. */
  asked: string[];
  /** Checks asked for in the current run that have not finished, with their stage. */
  pending: Record<string, CheckStage>;
  /** Results a recheck replaced with a different one (F19). */
  changedFrom: Record<string, Check>;
  /** Results being rechecked, kept to tell whether the new one differs. */
  before: Record<string, Check>;
  reconnecting: boolean;
  /** The server paused at its time limit and the rest is being asked for again. */
  continuing: boolean;
  error?: string;
  /** The server refused with HTTP 429, so the page offers the saved sample. */
  limited?: boolean;
};

export type LiveRunAction =
  | { type: "start"; ids: string[]; discard?: boolean }
  | { type: "event"; event: RunEvent }
  | { type: "reconnecting" }
  | { type: "finish"; cancelled: boolean; error?: string; limited?: boolean };

/** One check for every reference a sentence cites, in reading order. */
export function planChecks(parse: ParseResult): RunCheck[] {
  const citations = new Map(parse.citations.map((citation) => [citation.id, citation]));
  const pairs = parse.claims.flatMap((claim) => {
    const referenceIds = claim.citationIds.flatMap((id) => citations.get(id)?.referenceIds ?? []);
    return [...new Set(referenceIds)].map((referenceId) => ({ claimId: claim.id, referenceId }));
  });
  return pairs.map((pair, index) => ({ id: `chk_${index + 1}`, ...pair }));
}

export function createLiveRun(parse: ParseResult): LiveRun {
  return {
    status: "running",
    items: planChecks(parse),
    checks: {},
    asked: [],
    pending: {},
    changedFrom: {},
    before: {},
    reconnecting: false,
    continuing: false,
  };
}

/** Finished results in reading order. */
export function finishedChecks(run: LiveRun): Check[] {
  return run.items.flatMap((item) => run.checks[item.id] ?? []);
}

/** Checks with no result: cancelled, or cut off with the connection. */
export function unfinishedIds(run: LiveRun): string[] {
  return run.items.filter((item) => !run.checks[item.id]).map((item) => item.id);
}

export function retryableIds(run: LiveRun): string[] {
  return finishedChecks(run).filter(canRetry).map((check) => check.id);
}

/** Every check that uses this reference: they share one lookup (R8). */
export function idsForReference(run: LiveRun, referenceId: string): string[] {
  return run.items.filter((item) => item.referenceId === referenceId).map((item) => item.id);
}

/** Use the paper the user picked for every check that cites this reference (F08). */
export function chooseCandidate(
  run: LiveRun,
  referenceId: string,
  chosenCandidateId: string | undefined,
): LiveRun {
  return {
    ...run,
    items: run.items.map((item) => {
      if (item.referenceId !== referenceId) return item;
      const { id, claimId } = item;
      return { id, claimId, referenceId, ...(chosenCandidateId ? { chosenCandidateId } : {}) };
    }),
  };
}

function without<T>(record: Record<string, T>, ids: string[]): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([id]) => !ids.includes(id)));
}

function differs(left: Check, right: Check): boolean {
  return (
    left.identity !== right.identity ||
    left.accuracy.status !== right.accuracy.status ||
    left.support.label !== right.support.label
  );
}

const STAGE_ORDER: CheckStage[] = ["queued", "resolving", "evidence", "judging", "verifying"];

export function liveRunReducer(run: LiveRun, action: LiveRunAction): LiveRun {
  switch (action.type) {
    case "start": {
      const replaced = action.ids.flatMap((id) => run.checks[id] ?? []);
      return {
        ...run,
        status: "running",
        asked: action.ids,
        pending: Object.fromEntries(action.ids.map((id) => [id, "queued" as const])),
        // Only a plain recheck can "change" a result. A retried failure had none, and
        // after an edit or a chosen paper the question itself is different.
        before: {
          ...without(run.before, action.ids),
          ...Object.fromEntries(
            replaced
              .filter((check) => check.stage === "done" && !action.discard)
              .map((check) => [check.id, check]),
          ),
        },
        changedFrom: action.discard ? without(run.changedFrom, action.ids) : run.changedFrom,
        // An edited reference makes the old results wrong, so they are not kept.
        checks: action.discard ? without(run.checks, action.ids) : run.checks,
        reconnecting: false,
        continuing: false,
        error: undefined,
        limited: false,
      };
    }
    case "event": {
      const { event } = action;
      if (event.type === "check_progress") {
        if (!(event.checkId in run.pending)) return run;
        // A continued run starts unfinished checks again; the tracker must not jump back.
        const known = run.pending[event.checkId];
        const stage = STAGE_ORDER.indexOf(event.stage) > STAGE_ORDER.indexOf(known) ? event.stage : known;
        return {
          ...run,
          reconnecting: false,
          pending: { ...run.pending, [event.checkId]: stage },
        };
      }
      if (event.type === "check_done") {
        const { check } = event;
        const item = run.items.find((candidate) => candidate.id === check.id);
        // A repeated result, or one for a check we did not ask for, is ignored.
        if (
          !item ||
          !(check.id in run.pending) ||
          item.claimId !== check.claimId ||
          item.referenceId !== check.referenceId
        ) {
          return run;
        }
        const before = run.before[check.id];
        return {
          ...run,
          reconnecting: false,
          continuing: false,
          checks: { ...run.checks, [check.id]: check },
          pending: without(run.pending, [check.id]),
          before: without(run.before, [check.id]),
          changedFrom:
            before && differs(before, check)
              ? { ...run.changedFrom, [check.id]: before }
              : without(run.changedFrom, [check.id]),
        };
      }
      if (event.type === "paused") return { ...run, continuing: true };
      return run;
    }
    case "reconnecting":
      return { ...run, reconnecting: true };
    case "finish": {
      const complete = unfinishedIds(run).length === 0 && retryableIds(run).length === 0;
      return {
        ...run,
        status: action.cancelled ? "cancelled" : complete ? "complete" : "partial",
        pending: {},
        reconnecting: false,
        continuing: false,
        error: action.error,
        limited: action.limited ?? false,
      };
    }
  }
}

/** Only the references and sentences these checks need are sent. */
export function buildRunRequest(parse: ParseResult, items: RunCheck[]): RunRequest {
  const claimIds = new Set(items.map((item) => item.claimId));
  const referenceIds = new Set(items.map((item) => item.referenceId));
  return {
    aiNoticeAccepted: true,
    references: parse.references.filter((reference) => referenceIds.has(reference.id)),
    claims: parse.claims.filter((claim: Claim) => claimIds.has(claim.id)),
    checks: items,
  };
}

export type LiveProgress = Record<"finding" | "evidence" | "claims", { done: number; total: number }>;

/**
 * Tracker counts for the current run: papers for the first two steps, citations
 * for the last. A retry or resume counts only the checks it asked for.
 */
export function liveProgress(run: LiveRun): LiveProgress {
  const past = (id: string, stages: CheckStage[]) =>
    id in run.pending ? stages.includes(run.pending[id]) : id in run.checks;
  const asked = run.items.filter((item) => run.asked.includes(item.id));
  const papers = [...new Set(asked.map((item) => item.referenceId))];
  const papersPast = (stages: CheckStage[]) =>
    papers.filter((referenceId) =>
      asked.some((item) => item.referenceId === referenceId && past(item.id, stages)),
    ).length;
  return {
    finding: { done: papersPast(["evidence", "judging", "verifying"]), total: papers.length },
    evidence: { done: papersPast(["judging", "verifying"]), total: papers.length },
    claims: { done: asked.filter((item) => past(item.id, [])).length, total: asked.length },
  };
}
