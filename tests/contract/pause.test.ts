import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/runs/route";
import { CITATIONS_PER_RUN } from "@/lib/limits";
import type { ParseResult, RunEvent, RunRequest } from "@/lib/model";
import { RUN_TIME_LIMIT_MS, type RunDeps } from "@/lib/run";
import { readEvents } from "@/lib/run/ndjson";
import {
  buildRunRequest,
  createLiveRun,
  finishedChecks,
  liveProgress,
  liveRunReducer,
  type LiveRun,
} from "@/lib/session/live-run";
import { runLiveChecks } from "@/lib/session/run-client";
import { fakeDeps, foundPaper, makeRunRequest, supportedOutcome } from "../unit/run-helpers";

const live = vi.hoisted(() => ({ deps: undefined as unknown, signals: [] as AbortSignal[] }));
vi.mock("@/lib/run/live", () => ({
  createLiveDeps: ({ signal }: { signal: AbortSignal }) => {
    live.signals.push(signal);
    return live.deps;
  },
}));

const COUNT = 60;
const { references, claims, checks: items } = makeRunRequest(
  Array.from({ length: COUNT }, (_, index): [number, number] => [index + 1, index + 1]),
);
const parse: ParseResult = {
  references,
  claims: claims.map((claim, index) => ({ ...claim, citationIds: [`cit_${index + 1}`] })),
  citations: claims.map((claim, index) => ({
    id: `cit_${index + 1}`,
    marker: `[${index + 1}]`,
    claimId: claim.id,
    referenceIds: [references[index].id],
    span: [0, 1],
  })),
  issues: [],
  stats: { chars: COUNT, references: COUNT, citations: COUNT, claims: COUNT },
};

/** Paper lookups and judging that take this long, on the fake clock. */
function slowDeps(ms: number, judgeMs = 0): RunDeps {
  return fakeDeps({
    judge: async (items) => {
      await new Promise((resolve) => setTimeout(resolve, judgeMs));
      return new Map(items.map((item) => [item.checkId, supportedOutcome(item)]));
    },
    resolve: async (reference) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
      return foundPaper(reference);
    },
  }).deps;
}

/** The real browser client talking to the real route. */
async function runInBrowser() {
  const runs: { sent: string[]; events: Promise<RunEvent[]> }[] = [];
  const actions: string[] = [];
  const tracker: number[][] = [];
  let state: LiveRun = liveRunReducer(createLiveRun(parse), { type: "start", ids: items.map((item) => item.id) });
  const fetchImpl: typeof fetch = async (_url, init) => {
    const response = await POST(new Request("http://localhost/api/runs", { method: "POST", body: init?.body }));
    const [forClient, forTest] = response.body!.tee();
    const collect = async () => {
      const events: RunEvent[] = [];
      for await (const event of readEvents(forTest)) events.push(event);
      return events;
    };
    const { checks } = JSON.parse(String(init?.body)) as RunRequest;
    runs.push({ sent: checks.map((check) => check.id), events: collect() });
    return new Response(forClient);
  };
  let finished = false;
  const done = runLiveChecks({
    items,
    buildRequest: (batch) => buildRunRequest(parse, batch),
    dispatch: (action) => {
      actions.push(action.type);
      state = liveRunReducer(state, action);
      const { finding, evidence, claims: judged } = liveProgress(state);
      tracker.push([finding.done, evidence.done, judged.done]);
    },
    signal: new AbortController().signal,
    fetchImpl,
  }).then(() => (finished = true));
  for (let second = 0; second < 1_200 && !finished; second += 5) await vi.advanceTimersByTimeAsync(5_000);
  await done;
  return { state, actions, tracker, runs: await Promise.all(runs.map(async (run) => ({ ...run, events: await run.events }))) };
}

beforeEach(() => {
  // One paused draft asks for the rest many times on the fake clock.
  vi.stubEnv("RATE_RUNS_PER_HOUR", "1000");
  live.signals.length = 0;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("a run that needs longer than the server allows", () => {
  it("pauses at 270 s and the browser finishes all 60 references by itself", async () => {
    expect(RUN_TIME_LIMIT_MS).toBe(270_000);
    // At 270 s three checks are with the judge, past "Finding papers".
    live.deps = slowDeps(20_000, 15_000);
    const { state, actions, tracker, runs } = await runInBrowser();

    expect(runs.length).toBeGreaterThan(1);
    const [first, second] = runs;
    const done = first.events.flatMap((event) => (event.type === "check_done" ? [event.check.id] : []));
    expect(done.length).toBeGreaterThan(0);
    const pause = first.events.at(-1);
    expect(pause).toEqual({
      type: "paused",
      unfinishedCheckIds: first.sent.filter((id) => !done.includes(id)),
    });
    // Nothing finished is asked for, or answered, twice.
    const rest = items.map((item) => item.id).filter((id) => !done.includes(id));
    expect(first.sent).toHaveLength(CITATIONS_PER_RUN);
    expect(second.sent).toEqual(rest.slice(0, CITATIONS_PER_RUN));
    const answered = runs.flatMap((run) =>
      run.events.flatMap((event) => (event.type === "check_done" ? [event.check.id] : [])),
    );
    expect(answered).toHaveLength(COUNT);
    expect(new Set(answered).size).toBe(COUNT);
    expect(finishedChecks(state)).toHaveLength(COUNT);
    expect(state).toMatchObject({ status: "complete", error: undefined });
    expect(actions).not.toContain("reconnecting");
    const pausedAt = tracker[first.events.length - 1];
    expect(pausedAt[0]).toBeGreaterThan(pausedAt[2]);
    for (let i = 1; i < tracker.length; i += 1) {
      tracker[i].forEach((count, step) => expect(count).toBeGreaterThanOrEqual(tracker[i - 1][step]));
    }
    // Requests a paused run left open are cancelled.
    expect(live.signals.every((signal) => signal.aborted)).toBe(true);
  });

  it("stops with an error when a whole run finishes nothing", async () => {
    live.deps = slowDeps(400_000);
    const { state, runs } = await runInBrowser();
    expect(runs).toHaveLength(1);
    expect(state.status).toBe("partial");
    expect(state.error).toContain("results so far are kept");
  });
});
