import type { JudgeItem, JudgeOutcome } from "@/lib/judge";
import type { ProcessingEvent, Reference, RunEvent, RunRequest } from "@/lib/model";
import type { ResolveResult } from "@/lib/resolve";
import { runChecks, type RunDeps } from "@/lib/run";
import { makeCheck, makePassage, SUPPORT_QUOTE_TEXT } from "./helpers";

export function makeReference(n: number, overrides: Partial<Reference> = {}): Reference {
  return {
    id: `ref_${n}`,
    index: n,
    raw: `Author, A. (2017). SECRET reference ${n}.`,
    title: `SECRET reference ${n}`,
    authors: ["Author, A."],
    year: 2017,
    parsedBy: "code",
    readable: true,
    ...overrides,
  };
}

/** One check per [claim, reference] pair, such as [[1, 1], [1, 2]]. */
export function makeRunRequest(pairs: [number, number][]): RunRequest {
  const unique = (values: number[]) => [...new Set(values)];
  return {
    aiNoticeAccepted: true,
    references: unique(pairs.map(([, reference]) => reference)).map((n) => makeReference(n)),
    claims: unique(pairs.map(([claim]) => claim)).map((n) => ({
      id: `clm_${n}`,
      text: `SECRET claim ${n}.`,
      span: [0, 1],
      citationIds: [],
    })),
    checks: pairs.map(([claim, reference], index) => ({
      id: `chk_${index + 1}`,
      claimId: `clm_${claim}`,
      referenceId: `ref_${reference}`,
    })),
  };
}

export const foundPaper = (reference: Reference): ResolveResult => ({
  identity: "found",
  source: { ...makeCheck().source!, id: `src_${reference.id}` },
  accuracy: { status: "matches", differs: [] },
  providerOutcomes: [{ provider: "openalex", status: "matched" }],
});

export const supportedOutcome = (item: JudgeItem): JudgeOutcome => ({
  status: "judged",
  judgment: {
    label: "supported",
    reason: "Stated.",
    quotes: [{ passageId: item.passages[0].id, sentence: SUPPORT_QUOTE_TEXT, stance: "supports" }],
    model: "gemini-small",
    promptVersion: "judge-v1",
  },
});

export const tick = (ms = 1) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Fake stages that succeed; override any of them. */
export function fakeDeps(overrides: Partial<RunDeps> = {}) {
  const logs: ProcessingEvent[] = [];
  const deps: RunDeps = {
    resolve: async (reference) => foundPaper(reference),
    getEvidence: async (source) => ({
      passages: [makePassage({ id: `psg_${source.id}`, sourceId: source.id })],
      evidenceScope: "abstract_only",
    }),
    judge: async (items) => new Map(items.map((item) => [item.checkId, supportedOutcome(item)])),
    log: (event) => logs.push(event),
    ...overrides,
  };
  return { deps, logs };
}

export async function collectRun(
  request: RunRequest,
  deps: RunDeps,
  options: { signal?: AbortSignal; onEvent?: (event: RunEvent) => void } = {},
) {
  const events: RunEvent[] = [];
  await runChecks(request, {
    runId: "run_1",
    deps,
    signal: options.signal,
    emit: (event) => {
      events.push(event);
      options.onEvent?.(event);
    },
  });
  const checks = events.flatMap((event) => (event.type === "check_done" ? [event.check] : []));
  return { events, checks };
}
