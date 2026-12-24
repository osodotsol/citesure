import { getEvidenceForSource } from "@/lib/evidence";
import type { GeminiContext } from "@/lib/gemini";
import { judgeClaims } from "@/lib/judge";
import type { ProcessingEvent } from "@/lib/model";
import { createResolveContext, resolveReference } from "@/lib/resolve";
import type { ResolveContext } from "@/lib/resolve/types";
import type { RunDeps } from "./index";

/**
 * One pacer and one cache per server process, so runs at the same time respect
 * each database's limits together. The cache holds public paper records only.
 */
let processContext: ReturnType<typeof createResolveContext> | undefined;

export type LiveOptions = {
  runId: string;
  signal?: AbortSignal;
  log?: (event: ProcessingEvent) => void;
  /** Tests replace the network here. */
  resolveContext?: ResolveContext;
  geminiContext?: GeminiContext;
};

/** The real databases and the real judge. */
export function createLiveDeps({
  runId,
  signal,
  log,
  resolveContext,
  geminiContext,
}: LiveOptions): RunDeps {
  processContext ??= createResolveContext();
  const providers = { ...(resolveContext ?? processContext), signal };
  return {
    log,
    resolve: (reference, chosenCandidateId) =>
      resolveReference(reference, providers, chosenCandidateId),
    getEvidence: (source) => getEvidenceForSource(source, providers),
    judge: (items) =>
      judgeClaims(items, {
        ...geminiContext,
        signal,
        onAttempt: ({ model, ok, ms, kind, status }) =>
          log?.({
            at: new Date().toISOString(),
            runId,
            stage: "judging",
            outcome: ok ? "ok" : "retry",
            provider: model,
            ms,
            ...(kind ? { code: status === undefined ? kind : `${kind}_${status}` } : {}),
          }),
      }),
  };
}
