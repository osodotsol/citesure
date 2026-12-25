import { LIVE_PAUSED_MESSAGE } from "@/lib/limits";
import { describe, expect, it, vi } from "vitest";
import type { Check, ParseResult, RunCheck, RunEvent, RunRequest } from "@/lib/model";
import { encodeEvent } from "@/lib/run/ndjson";
import { groupByClaim, noneSupports } from "@/lib/rules/group";
import {
  buildRunRequest,
  chooseCandidate,
  createLiveRun,
  finishedChecks,
  idsForReference,
  liveProgress,
  liveRunReducer,
  planChecks,
  retryableIds,
  unfinishedIds,
  type LiveRun,
  type LiveRunAction,
} from "@/lib/session/live-run";
import { runLiveChecks } from "@/lib/session/run-client";
import { makeCheck } from "./helpers";
import { makeReference } from "./run-helpers";

/** Sentence 1 cites references 1 and 2; sentence 2 cites reference 1 twice; sentence 3 is an orphan. */
const parse: ParseResult = {
  references: [makeReference(1), makeReference(2), makeReference(3)],
  claims: [
    { id: "clm_1", text: "One.", span: [0, 1], citationIds: ["cit_1"] },
    { id: "clm_2", text: "Two.", span: [1, 2], citationIds: ["cit_2", "cit_3"] },
    { id: "clm_3", text: "Three.", span: [2, 3], citationIds: ["cit_4"] },
  ],
  citations: [
    { id: "cit_1", marker: "[1, 2]", claimId: "clm_1", referenceIds: ["ref_1", "ref_2"], span: [0, 1] },
    { id: "cit_2", marker: "[1]", claimId: "clm_2", referenceIds: ["ref_1"], span: [1, 2] },
    { id: "cit_3", marker: "[1]", claimId: "clm_2", referenceIds: ["ref_1"], span: [1, 2] },
    { id: "cit_4", marker: "[9]", claimId: "clm_3", referenceIds: [], span: [2, 3] },
  ],
  issues: [],
  stats: { chars: 3, references: 3, citations: 4, claims: 3 },
};
const plan = planChecks(parse);
const resultFor = (item: RunCheck, overrides: Partial<Check> = {}) =>
  makeCheck({ id: item.id, claimId: item.claimId, referenceId: item.referenceId, ...overrides });
const failed: Partial<Check> = {
  stage: "couldnt_check",
  attention: "couldnt_check",
  support: { label: "cannot_assess", reason: "", quotes: [] },
  error: { code: "F15", retryable: true },
};
const done = (check: Check): LiveRunAction => ({ type: "event", event: { type: "check_done", check } });
const play = (actions: LiveRunAction[], run = createLiveRun(parse)) => actions.reduce(liveRunReducer, run);
const start = (ids = plan.map((item) => item.id), discard = false): LiveRunAction => ({ type: "start", ids, discard });
const finish = (cancelled = false): LiveRunAction => ({ type: "finish", cancelled });

describe("planChecks", () => {
  it("makes one check per sentence and reference, without repeats or orphans", () => {
    expect(plan).toEqual([
      { id: "chk_1", claimId: "clm_1", referenceId: "ref_1" },
      { id: "chk_2", claimId: "clm_1", referenceId: "ref_2" },
      { id: "chk_3", claimId: "clm_2", referenceId: "ref_1" },
    ]);
  });
  it("sends only the references and sentences the checks need", () => {
    const request = buildRunRequest(parse, [plan[1]]);
    expect(request.references.map((item) => item.id)).toEqual(["ref_2"]);
    expect(request.claims.map((item) => item.id)).toEqual(["clm_1"]);
  });
});

describe("liveRunReducer", () => {
  it("is complete when every check is done, partial when one failed", () => {
    expect(play([start(), ...plan.map((item) => done(resultFor(item))), finish()]).status).toBe("complete");
    const partial = play([start(), done(resultFor(plan[0])), done(resultFor(plan[1], failed)), done(resultFor(plan[2])), finish()]);
    expect(partial.status).toBe("partial");
    expect(retryableIds(partial)).toEqual(["chk_2"]);
  });

  it("F21: cancel keeps finished cards and leaves the rest to resume", () => {
    const run = play([start(), done(resultFor(plan[1])), finish(true)]);
    expect(run.status).toBe("cancelled");
    expect(run.pending).toEqual({});
    expect(finishedChecks(run).map((check) => check.id)).toEqual(["chk_2"]);
    expect(unfinishedIds(run)).toEqual(["chk_1", "chk_3"]);
    expect(play([start(["chk_1", "chk_3"])], run).checks.chk_2).toBeDefined();
  });

  it("ignores repeated, unknown and mismatched results", () => {
    const run = play([start(), done(resultFor(plan[0]))]);
    const again = resultFor(plan[0], { updatedAt: "2027-01-01T00:00:00Z" });
    expect(liveRunReducer(run, done(again))).toBe(run);
    expect(liveRunReducer(run, done(makeCheck({ id: "chk_99" })))).toBe(run);
    expect(liveRunReducer(run, done(resultFor(plan[1], { claimId: "clm_2" })))).toBe(run);
  });

  it("F19: marks a recheck that gives a different result, but not a retried failure", () => {
    const first = play([start(), ...plan.map((item) => done(resultFor(item))), finish()]);
    const notConfirmed: Partial<Check> = {
      attention: "review",
      support: { label: "not_confirmed", reason: "", quotes: [] },
    };
    const changed = play([start(["chk_1"]), done(resultFor(plan[0], notConfirmed)), finish()], first);
    expect(changed.checks.chk_1.support.label).toBe("not_confirmed");
    expect(changed.changedFrom.chk_1.support.label).toBe("supported");
    const same = play([start(["chk_1"]), done(resultFor(plan[0])), finish()], first);
    expect(same.changedFrom).toEqual({});

    const failure = play([start(), done(resultFor(plan[0], failed)), finish()]);
    expect(play([start(["chk_1"]), done(resultFor(plan[0]))], failure).changedFrom).toEqual({});
  });

  it("does not call a result changed after an edit or a chosen paper", () => {
    const ambiguous: Partial<Check> = {
      attention: "review",
      identity: "ambiguous",
      support: { label: "cannot_assess", reason: "", quotes: [] },
    };
    const first = play([start(), ...plan.map((item) => done(resultFor(item, ambiguous))), finish()]);
    const chosen = play([start(["chk_1"], true), done(resultFor(plan[0])), finish()], first);
    expect(chosen.checks.chk_1.identity).toBe("found");
    expect(chosen.changedFrom).toEqual({});
    // An older mark goes too.
    const marked = play([start(["chk_1"]), done(resultFor(plan[0])), finish()], first);
    expect(marked.changedFrom.chk_1.identity).toBe("ambiguous");
    expect(liveRunReducer(marked, start(["chk_1"], true)).changedFrom).toEqual({});
  });

  it("counts only the checks a retry or resume asked for", () => {
    const first = play([start(), done(resultFor(plan[0])), done(resultFor(plan[1])), done(resultFor(plan[2], failed)), finish()]);
    const retry = liveRunReducer(first, start(["chk_3"]));
    expect(liveProgress(retry)).toEqual({
      finding: { done: 0, total: 1 },
      evidence: { done: 0, total: 1 },
      claims: { done: 0, total: 1 },
    });
    expect(liveProgress(liveRunReducer(retry, done(resultFor(plan[2])))).claims).toEqual({ done: 1, total: 1 });
  });

  it("keeps the old result when a plain recheck is cancelled, drops it after an edit", () => {
    const first = play([start(), ...plan.map((item) => done(resultFor(item))), finish()]);
    expect(unfinishedIds(play([start(["chk_1"]), finish(true)], first))).toEqual([]);
    const ids = idsForReference(first, "ref_1");
    expect(ids).toEqual(["chk_1", "chk_3"]);
    expect(unfinishedIds(play([start(ids, true), finish(true)], first))).toEqual(ids);
  });

  it("applies a chosen paper to every check of that reference, and clears it again", () => {
    const chosen = chooseCandidate(createLiveRun(parse), "ref_1", "src_x");
    expect(chosen.items.map((item) => item.chosenCandidateId)).toEqual(["src_x", undefined, "src_x"]);
    expect(chooseCandidate(chosen, "ref_1", undefined).items).toEqual(plan);
  });

  it("keeps the tracker still while a paused run continues", () => {
    const working = play([start(), { type: "event", event: { type: "check_progress", checkId: "chk_1", stage: "judging" } }]);
    const paused = liveRunReducer(working, {
      type: "event",
      event: { type: "paused", unfinishedCheckIds: plan.map((item) => item.id) },
    });
    expect(paused.continuing).toBe(true);
    expect(liveProgress(paused)).toEqual(liveProgress(working));
    // The continuation looks the paper up again.
    const again = liveRunReducer(paused, { type: "event", event: { type: "check_progress", checkId: "chk_1", stage: "resolving" } });
    expect(liveProgress(again)).toEqual(liveProgress(working));
    // A recheck does start from the beginning.
    expect(liveRunReducer(again, start(["chk_1"])).pending).toEqual({ chk_1: "queued" });
    expect(liveRunReducer(paused, done(resultFor(plan[0]))).continuing).toBe(false);
    expect(liveRunReducer(paused, finish()).continuing).toBe(false);
  });

  it("counts papers once in the tracker (R8)", () => {
    const run = play([
      start(),
      { type: "event", event: { type: "check_progress", checkId: "chk_1", stage: "judging" } },
      done(resultFor(plan[1])),
    ]);
    expect(liveProgress(run)).toEqual({
      finding: { done: 2, total: 2 },
      evidence: { done: 2, total: 2 },
      claims: { done: 1, total: 3 },
    });
  });
});

describe("runLiveChecks", () => {
  type Reply = { events: RunEvent[]; drop?: boolean } | Response | Error;
  const summary = {
    type: "run_done" as const,
    summary: {
      total: 1, durationMs: 1, partial: false,
      byAttention: { needs_attention: 0, couldnt_check: 0, review: 0, looks_fine: 1 },
      byIdentity: { found: 1, ambiguous: 0, not_found: 0, lookup_failed: 0, not_checked: 0 },
    },
  };
  const result = (item: RunCheck): RunEvent => ({ type: "check_done", check: resultFor(item) });

  async function run(replies: Reply[], items = plan, abortAfter?: number) {
    const cancel = new AbortController();
    const sent: RunRequest[] = [];
    let state: LiveRun = liveRunReducer(createLiveRun(parse), start(items.map((item) => item.id)));
    const actions: LiveRunAction[] = [];
    const fetchImpl = vi.fn(async (_url: unknown, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body)));
      const reply = replies[sent.length - 1];
      if (reply instanceof Error) throw reply;
      if (reply instanceof Response) return reply;
      return new Response(reply.events.map(encodeEvent).join(""));
    }) as unknown as typeof fetch;
    await runLiveChecks({
      items,
      buildRequest: (batch) => buildRunRequest(parse, batch),
      dispatch: (action) => {
        actions.push(action);
        state = liveRunReducer(state, action);
        if (actions.length === abortAfter) cancel.abort();
      },
      signal: cancel.signal,
      fetchImpl,
      reconnectDelayMs: 0,
    });
    return { state, sent: sent.map((request) => request.checks.map((check) => check.id)), actions };
  }

  it("finishes a complete run in one request", async () => {
    const { state, sent } = await run([{ events: [...plan.map(result), summary] }]);
    expect(sent).toEqual([["chk_1", "chk_2", "chk_3"]]);
    expect(state.status).toBe("complete");
  });

  it.each([
    ["the stream ends early", { events: [result(plan[1])] }],
    ["the network fails", new Error("network")],
  ] as [string, Reply][])("F23: when %s it asks again once, only for unfinished checks", async (_name, first) => {
    const left = first instanceof Error ? plan : [plan[0], plan[2]];
    const { state, sent, actions } = await run([first, { events: [...left.map(result), summary] }]);
    expect(sent[1]).toEqual(left.map((item) => item.id));
    expect(actions.some((action) => action.type === "reconnecting")).toBe(true);
    expect(state.status).toBe("complete");
  });

  it("gives up after the second drop and keeps what finished", async () => {
    const { state, sent } = await run([{ events: [result(plan[0])] }, { events: [result(plan[1])] }]);
    expect(sent).toHaveLength(2);
    expect(state.status).toBe("partial");
    expect(state.error).toContain("connection dropped");
    expect(unfinishedIds(state)).toEqual(["chk_3"]);
  });

  it("shows the server's message and does not repeat a rejected request", async () => {
    const { state, sent } = await run([
      Response.json({ error: { code: "RUN_TOO_LARGE", message: "Too large." } }, { status: 413 }),
    ]);
    expect(sent).toHaveLength(1);
    expect(state.error).toBe("Too large.");
  });

  it("marks a run our own limit refused, keeps results and does not ask again", async () => {
    const refused = () =>
      Response.json({ error: { code: "RATE_VISITOR", message: LIVE_PAUSED_MESSAGE } }, { status: 429 });
    const { state, sent } = await run([refused()]);
    expect(sent).toHaveLength(1);
    expect(state).toMatchObject({ status: "partial", error: LIVE_PAUSED_MESSAGE, limited: true });
    expect(liveRunReducer(state, { type: "start", ids: ["chk_1"] }).limited).toBe(false);
  });

  it("F22: keeps results after run_error", async () => {
    const { state } = await run([
      { events: [result(plan[0]), { type: "run_error", code: "F22", message: "Broke." }] },
    ]);
    expect(state).toMatchObject({ status: "partial", error: "Broke." });
    expect(Object.keys(state.checks)).toEqual(["chk_1"]);
  });

  it("stops when cancelled and sends nothing more", async () => {
    const { state, sent } = await run([{ events: plan.map(result) }], plan, 1);
    expect(sent).toHaveLength(1);
    expect(state.status).toBe("cancelled");
    expect(Object.keys(state.checks)).toEqual(["chk_1"]);
  });

  it("splits more than 40 citations into several runs", async () => {
    const many = Array.from({ length: 45 }, (_, index) => ({ ...plan[0], id: `chk_${index + 1}` }));
    const { sent } = await run(
      [{ events: [...many.slice(0, 40).map(result), summary] }, { events: [...many.slice(40).map(result), summary] }],
      many,
    );
    expect(sent.map((ids) => ids.length)).toEqual([40, 5]);
  });
});

describe("R7 grouping", () => {
  const partly = makeCheck({ support: { ...makeCheck().support, label: "partially_supported" } });
  const not = makeCheck({ support: { label: "not_confirmed", reason: "", quotes: [] } });
  it("groups by sentence and keeps the order", () => {
    const groups = groupByClaim([makeCheck({ id: "a", claimId: "x" }), makeCheck({ id: "b", claimId: "y" }), makeCheck({ id: "c", claimId: "x" })]);
    expect(groups.map((group) => group.checks.map((check) => check.id))).toEqual([["a", "c"], ["b"]]);
  });
  it.each([
    ["every reference finished, none backs it", [not, not], 2, true],
    ["one backs it", [makeCheck(), not], 2, false],
    ["one backs part of it", [partly, not], 2, false],
    ["one is still running", [not], 2, false],
    ["the sentence has one reference", [not], 1, false],
  ])("note: %s", (_name, checks, cited, expected) => {
    expect(noneSupports(checks, cited)).toBe(expected);
  });
});
