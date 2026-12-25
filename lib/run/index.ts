import type { EvidenceResult } from "@/lib/evidence";
import type { JudgeItem, JudgeOutcome } from "@/lib/judge";
import {
  AttentionSchema,
  IdentitySchema,
  type Check,
  type CheckStage,
  type ProcessingEvent,
  type Reference,
  type RunCheck,
  type RunEvent,
  type RunRequest,
  type RunSummary,
  type SourceRecord,
} from "@/lib/model";
import type { ResolveResult } from "@/lib/resolve";
import { assembleCheck } from "@/lib/rules/assemble";
import { checkTransition } from "@/lib/rules/transitions";
import { createJudgeBatcher } from "./batcher";

export const MAX_CONCURRENT_CHECKS = 3;

/** A run stops itself here, 30 s before the route's 300 s limit would cut it off. */
export const RUN_TIME_LIMIT_MS = 270_000;

/** The pipeline stages, passed in so the run logic can be tested without a network. */
export type RunDeps = {
  resolve: (reference: Reference, chosenCandidateId?: string) => Promise<ResolveResult>;
  getEvidence: (source: SourceRecord) => Promise<EvidenceResult>;
  judge: (items: JudgeItem[]) => Promise<Map<string, JudgeOutcome>>;
  /** Receives codes and timings only, never draft or source text. */
  log?: (event: ProcessingEvent) => void;
};

export type RunOptions = {
  runId: string;
  deps: RunDeps;
  emit: (event: RunEvent) => void;
  signal?: AbortSignal;
  /** Stop and emit "paused" after this long. Left out, the run has no limit. */
  timeLimitMs?: number;
};

function queuedCheck(item: RunCheck): Check {
  return {
    id: item.id,
    claimId: item.claimId,
    referenceId: item.referenceId,
    stage: "queued",
    identity: "not_checked",
    accuracy: { status: "not_applicable", differs: [] },
    evidenceScope: "none",
    passages: [],
    support: { label: "cannot_assess", reason: "", quotes: [] },
    providerOutcomes: [],
    updatedAt: new Date().toISOString(),
  };
}

export function summarizeRun(checks: Check[], total: number, durationMs: number): RunSummary {
  const tally = <K extends string>(keys: readonly K[], of: (check: Check) => K | undefined) =>
    Object.fromEntries(
      keys.map((key) => [key, checks.filter((check) => of(check) === key).length]),
    ) as Record<K, number>;
  return {
    total,
    byAttention: tally(AttentionSchema.options, (check) => check.attention),
    byIdentity: tally(IdentitySchema.options, (check) => check.identity),
    durationMs,
    partial: checks.length < total || checks.some((check) => check.stage === "couldnt_check"),
  };
}

/**
 * Run the requested checks, three at a time, and emit each result as it
 * finishes. Checks that cite the same reference share one lookup and one
 * abstract (R8); support is judged for each claim separately (R7). After
 * `signal` fires nothing more is emitted. An unexpected error in one check does
 * not stop the others: the run then ends with run_error instead of run_done.
 * At `timeLimitMs` the run ends with paused, which lists every check without a
 * result, including those under way. The caller must then cancel the work its
 * `deps` still have open.
 */
export async function runChecks(request: RunRequest, options: RunOptions): Promise<void> {
  const { runId, deps, signal } = options;
  const started = Date.now();
  const claims = new Map(request.claims.map((claim) => [claim.id, claim]));
  const references = new Map(request.references.map((reference) => [reference.id, reference]));
  const finished: Check[] = [];
  // The browser chose the ids, so the log uses each check's position instead.
  const logId = new Map(request.checks.map((check, index) => [check.id, `check_${index + 1}`]));
  let crashed = false;
  let paused = false;
  const stopped = () => paused || Boolean(signal?.aborted);

  const emit = (event: RunEvent) => {
    if (!stopped()) options.emit(event);
  };
  const log = (event: Pick<ProcessingEvent, "stage" | "outcome" | "ms" | "checkId" | "code">) =>
    deps.log?.({ at: new Date().toISOString(), runId, ...event });

  // R8: one lookup and one abstract per reference in this run.
  const lookups = new Map<string, Promise<ResolveResult>>();
  const evidences = new Map<string, Promise<EvidenceResult>>();
  const shared = <T>(store: Map<string, Promise<T>>, key: string, load: () => Promise<T>) => {
    let pending = store.get(key);
    if (!pending) {
      pending = load();
      store.set(key, pending);
    }
    return pending;
  };

  let approaching = 0;
  const batcher = createJudgeBatcher({ judge: deps.judge, approaching: () => approaching });

  async function runCheck(item: RunCheck): Promise<void> {
    const working = queuedCheck(item);
    let stageStarted = Date.now();
    const finishStage = (code?: string) => {
      log({
        stage: working.stage,
        outcome: code ? "fail" : "ok",
        checkId: logId.get(item.id),
        ms: Date.now() - stageStarted,
        ...(code ? { code } : {}),
      });
      stageStarted = Date.now();
    };
    const move = (to: CheckStage) => {
      signal?.throwIfAborted();
      if (paused) throw new Error("paused");
      const transition = checkTransition(working, to);
      if (!transition.allowed) throw new Error(transition.code);
      working.stage = to;
    };
    const progress = (to: CheckStage) => {
      move(to);
      emit({ type: "check_progress", checkId: item.id, stage: to });
    };

    approaching += 1;
    let arrived = false;
    const arrive = () => {
      if (arrived) return;
      arrived = true;
      approaching -= 1;
    };
    try {
      progress("resolving");
      const reference = references.get(item.referenceId)!;
      const key = `${item.referenceId}|${item.chosenCandidateId ?? ""}`;
      const resolved = await shared(lookups, key, () =>
        deps.resolve(reference, item.chosenCandidateId),
      );
      finishStage(resolved.error?.code);
      working.identity = resolved.identity;

      let evidence: EvidenceResult | undefined;
      let judged: JudgeOutcome | undefined;
      const { source } = resolved;
      if (resolved.identity === "found" && source) {
        progress("evidence");
        evidence = await shared(evidences, source.id, () => deps.getEvidence(source));
        finishStage(evidence.error?.code);
        working.evidenceScope = evidence.evidenceScope;
        if (evidence.passages.length > 0) {
          progress("judging");
          arrive();
          judged = await batcher.judge({
            checkId: item.id,
            claim: claims.get(item.claimId)!.text,
            passages: evidence.passages,
          });
          finishStage(judged.status === "failed" ? judged.error.code : undefined);
          if (judged.status === "judged") progress("verifying");
        }
      }

      const { check, quoteStats } = assembleCheck({
        id: item.id,
        claimId: item.claimId,
        referenceId: item.referenceId,
        resolved,
        evidence,
        judged,
      });
      // F18: the card shows the downgrade; the log only records that it happened.
      if (working.stage === "verifying") finishStage(quoteStats.dropped > 0 ? "F18" : undefined);
      move(check.stage);
      finished.push(check);
      emit({ type: "check_done", check });
    } finally {
      arrive();
      batcher.settle();
    }
  }

  emit({ type: "run_started", runId, total: request.checks.length });
  const queue = [...request.checks];
  const worker = async () => {
    for (let item = queue.shift(); item && !stopped(); item = queue.shift()) {
      try {
        await runCheck(item);
      } catch {
        if (stopped()) return;
        crashed = true;
        log({ stage: "run", outcome: "fail", checkId: logId.get(item.id), ms: 0, code: "F22" });
      }
    }
  };
  const work = Promise.all(Array.from({ length: MAX_CONCURRENT_CHECKS }, worker));
  if (options.timeLimitMs === undefined) {
    await work;
  } else {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<"limit">((resolve) => {
      timer = setTimeout(() => resolve("limit"), options.timeLimitMs);
    });
    const ended = await Promise.race([work, limit]);
    clearTimeout(timer);
    const done = new Set(finished.map((check) => check.id));
    const unfinishedCheckIds = request.checks.map((check) => check.id).filter((id) => !done.has(id));
    if (ended === "limit" && unfinishedCheckIds.length > 0) {
      emit({ type: "paused", unfinishedCheckIds });
      paused = true;
      log({ stage: "run", outcome: "retry", ms: Date.now() - started, code: "PAUSED" });
      return;
    }
  }

  if (crashed) {
    emit({
      type: "run_error",
      code: "F22",
      message: "Something broke on our side; results so far are kept.",
    });
    return;
  }
  emit({
    type: "run_done",
    summary: summarizeRun(finished, request.checks.length, Date.now() - started),
  });
}
