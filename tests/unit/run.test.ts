import { describe, expect, it, vi } from "vitest";
import type { JudgeItem } from "@/lib/judge";
import { RunEventSchema, RunRequestSchema } from "@/lib/model";
import { encodeEvent, readEvents } from "@/lib/run/ndjson";
import { createJudgeBatcher } from "@/lib/run/batcher";
import {
  collectRun,
  fakeDeps,
  foundPaper,
  makeRunRequest,
  supportedOutcome,
  tick,
} from "./run-helpers";

const pairs = (count: number) =>
  Array.from({ length: count }, (_, index): [number, number] => [index + 1, index + 1]);

describe("runChecks", () => {
  it("emits valid events: started, progress, one result per check, done", async () => {
    const { deps } = fakeDeps();
    const { events, checks } = await collectRun(makeRunRequest(pairs(5)), deps);
    for (const event of events) expect(RunEventSchema.safeParse(event).error).toBeUndefined();
    expect(events[0]).toEqual({ type: "run_started", runId: "run_1", total: 5 });
    expect(checks.map((check) => check.id).sort()).toEqual(["chk_1", "chk_2", "chk_3", "chk_4", "chk_5"]);
    expect(checks.every((check) => check.judgeModel === "gemini-small")).toBe(true);
    const stages = events.flatMap((event) =>
      event.type === "check_progress" && event.checkId === "chk_1" ? [event.stage] : [],
    );
    expect(stages).toEqual(["resolving", "evidence", "judging", "verifying"]);
    expect(events.at(-1)).toMatchObject({
      type: "run_done",
      summary: { total: 5, partial: false, byAttention: { looks_fine: 5, review: 0 }, byIdentity: { found: 5 } },
    });
  });

  it("never runs more than three checks at once", async () => {
    let active = 0;
    let most = 0;
    const { deps } = fakeDeps({
      resolve: async (reference) => {
        active += 1;
        most = Math.max(most, active);
        await tick(3);
        return foundPaper(reference);
      },
      judge: async (items) => {
        await tick(3);
        active -= items.length;
        return new Map(items.map((item) => [item.checkId, supportedOutcome(item)]));
      },
    });
    const { checks } = await collectRun(makeRunRequest(pairs(10)), deps);
    expect(checks).toHaveLength(10);
    expect(most).toBe(3);
  });

  it("R8: looks a shared reference up once and judges each claim", async () => {
    const { deps } = fakeDeps();
    const resolve = vi.spyOn(deps, "resolve");
    const getEvidence = vi.spyOn(deps, "getEvidence");
    const judged: string[] = [];
    const judge = deps.judge;
    deps.judge = (items) => {
      judged.push(...items.map((item) => item.claim));
      return judge(items);
    };
    const { checks } = await collectRun(makeRunRequest([[1, 1], [2, 1], [3, 1], [4, 1]]), deps);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(getEvidence).toHaveBeenCalledTimes(1);
    expect(judged.sort()).toEqual([1, 2, 3, 4].map((n) => `SECRET claim ${n}.`));
    expect(new Set(checks.map((check) => check.source?.id)).size).toBe(1);
  });

  it("R7: judges each reference of one claim separately", async () => {
    const { deps } = fakeDeps({
      resolve: async (reference) =>
        reference.id === "ref_2"
          ? {
              identity: "not_found",
              accuracy: { status: "not_applicable", differs: [] },
              providerOutcomes: [
                { provider: "openalex", status: "no_match" },
                { provider: "crossref", status: "no_match" },
              ],
            }
          : foundPaper(reference),
    });
    const { checks } = await collectRun(makeRunRequest([[1, 1], [1, 2]]), deps);
    const byRef = new Map(checks.map((check) => [check.referenceId, check]));
    expect(byRef.get("ref_1")).toMatchObject({ claimId: "clm_1", support: { label: "supported" } });
    expect(byRef.get("ref_2")).toMatchObject({ claimId: "clm_1", identity: "not_found" });
    expect(byRef.get("ref_2")?.judgeModel).toBeUndefined();
  });

  it("puts claims that reach the judge together in one request", async () => {
    const sizes: number[] = [];
    const { deps } = fakeDeps();
    const judge = deps.judge;
    deps.judge = (items) => {
      sizes.push(items.length);
      return judge(items);
    };
    await collectRun(makeRunRequest(pairs(6)), deps);
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBe(6);
    expect(sizes.length).toBeLessThan(6);
  });

  it("R5: a judge failure is couldnt_check and makes the run partial", async () => {
    const { deps } = fakeDeps({
      judge: async (items) =>
        new Map(items.map((item) => [item.checkId, { status: "failed", error: { code: "F15", retryable: true } }])),
    });
    const { events, checks } = await collectRun(makeRunRequest(pairs(2)), deps);
    expect(checks.every((check) => check.stage === "couldnt_check" && check.error?.retryable)).toBe(true);
    expect(events.at(-1)).toMatchObject({ type: "run_done", summary: { partial: true } });
  });

  it("stops at once when cancelled and emits nothing more", async () => {
    const cancel = new AbortController();
    const { deps } = fakeDeps();
    const resolve = vi.spyOn(deps, "resolve");
    const { events, checks } = await collectRun(makeRunRequest(pairs(12)), deps, {
      signal: cancel.signal,
      onEvent: (event) => {
        if (event.type === "check_done") cancel.abort();
      },
    });
    expect(checks).toHaveLength(1);
    expect(events.at(-1)?.type).toBe("check_done");
    expect(resolve.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("F22: one crash keeps the other results and ends with run_error", async () => {
    const { deps, logs } = fakeDeps({
      resolve: async (reference) => {
        if (reference.id === "ref_2") throw new Error("SECRET crash detail");
        return foundPaper(reference);
      },
    });
    const { events, checks } = await collectRun(makeRunRequest(pairs(4)), deps);
    expect(checks).toHaveLength(3);
    expect(events.at(-1)).toMatchObject({ type: "run_error", code: "F22" });
    expect(JSON.stringify([events.at(-1), logs])).not.toContain("SECRET");
  });

  it("logs codes and timings, never claims, references or source text", async () => {
    const { deps, logs } = fakeDeps();
    await collectRun(makeRunRequest(pairs(3)), deps);
    expect(logs.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs)).not.toMatch(/SECRET|attention mechanisms/u);

    // The browser chooses the ids, so they are not logged either.
    const odd = makeRunRequest(pairs(1));
    odd.checks[0].id = "SECRET id";
    const second = fakeDeps();
    await collectRun(odd, second.deps);
    expect(second.logs.map((event) => event.checkId)).toContain("check_1");
    expect(JSON.stringify(second.logs)).not.toContain("SECRET");
  });
});

describe("RunRequestSchema", () => {
  const valid = makeRunRequest([[1, 1]]);
  it.each([
    ["no accepted notice", { ...valid, aiNoticeAccepted: false }],
    ["no checks", { ...valid, checks: [] }],
    ["over 80 checks", makeRunRequest(pairs(81))],
    ["an unknown reference", { ...valid, references: [] }],
    ["repeated check ids", { ...valid, checks: [valid.checks[0], valid.checks[0]] }],
    ["a verdict from the browser", { ...valid, checks: [{ ...valid.checks[0], support: "supported" }] }],
  ])("rejects %s", (_name, body) => {
    expect(RunRequestSchema.safeParse(body).success).toBe(false);
  });
  it("accepts 80 checks", () => {
    expect(RunRequestSchema.safeParse(makeRunRequest(pairs(80))).success).toBe(true);
  });
});

describe("createJudgeBatcher", () => {
  const item = (id: string): JudgeItem => ({ checkId: id, claim: "c", passages: [{ ...PASSAGE }] });
  const PASSAGE = {
    id: "psg_1", sourceId: "src_1", kind: "abstract" as const, text: "t",
    provider: "openalex" as const, url: "https://openalex.org", retrievedAt: "2026-12-24T00:00:00Z",
  };

  it("does not wait forever for a slow check", async () => {
    const judge = vi.fn(async (items: JudgeItem[]) => new Map(items.map((i) => [i.checkId, supportedOutcome(i)])));
    const batcher = createJudgeBatcher({ judge, approaching: () => 1, maxWaitMs: 5 });
    await expect(batcher.judge(item("chk_1"))).resolves.toMatchObject({ status: "judged" });
    expect(judge).toHaveBeenCalledTimes(1);
  });

  it("passes a rejection to every waiting check, and fails a missing answer as F16", async () => {
    const failing = createJudgeBatcher({ judge: async () => Promise.reject(new Error("x")), approaching: () => 0 });
    await expect(failing.judge(item("chk_1"))).rejects.toThrow("x");
    const empty = createJudgeBatcher({ judge: async () => new Map(), approaching: () => 0 });
    await expect(empty.judge(item("chk_1"))).resolves.toMatchObject({ error: { code: "F16" } });
  });
});

describe("NDJSON", () => {
  const stream = (chunks: Uint8Array[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(chunk));
        controller.close();
      },
    });
  const read = async (chunks: Uint8Array[]) => {
    const events = [];
    for await (const event of readEvents(stream(chunks))) events.push(event);
    return events;
  };
  const event = { type: "run_error" as const, code: "F22", message: "Naïve — ✓" };

  it("reads events split anywhere, even inside a character, and drops a cut-off last line", async () => {
    const bytes = new TextEncoder().encode(encodeEvent(event) + encodeEvent(event) + '{"type":"run_');
    const single = [...bytes].map((byte) => Uint8Array.of(byte));
    expect(await read(single)).toEqual([event, event]);
  });

  it("throws on a complete line that is not an event", async () => {
    await expect(read([new TextEncoder().encode('{"type":"other"}\n')])).rejects.toThrow();
  });
});
