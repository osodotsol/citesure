import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildTimedDraft, summarizeTimes, timeRun, type TimedRun } from "@/bench/scripts/lib/run-time";
import type { RunRequest } from "@/lib/model";
import { parseDraft } from "@/lib/parse";
import { runChecks, type RunDeps } from "@/lib/run";
import { encodeEvent } from "@/lib/run/ndjson";
import { planChecks } from "@/lib/session/live-run";
import { fakeDeps } from "./run-helpers";

const root = path.resolve(__dirname, "..", "..");
const read = (...parts: string[]) => fs.readFileSync(path.join(root, ...parts), "utf8").replace(/\r\n/gu, "\n");
const { cases } = JSON.parse(read("bench", "corpus", "support", "cases.json"));
const { genuine } = JSON.parse(read("bench", "corpus", "refs", "manifest.json"));
const build = () =>
  parseDraft(buildTimedDraft(read("samples", "drafts", "proteins.txt"), cases, [...genuine.dev, ...genuine.test]));

const serve = (deps: RunDeps) => async (request: RunRequest) => {
  let body = "";
  await runChecks(request, { runId: "run_1", deps, emit: (event) => (body += encodeEvent(event)) });
  return new Response(body);
};

describe("bench:run-time", () => {
  it("builds a draft with exactly 30 citations of 23 readable references", async () => {
    const parse = await build();
    expect(planChecks(parse)).toHaveLength(30);
    expect(parse.references).toHaveLength(23);
    expect(parse.references.every((reference) => reference.readable)).toBe(true);
    expect(parse.issues).toEqual([]);
  });

  it("times a run and counts requests, results and models", async () => {
    const parse = await build();
    const run = await timeRun(parse, planChecks(parse), serve(fakeDeps().deps));
    expect(run).toMatchObject({
      citations: 30, references: 23, requests: 1, finished: 30, failed: 0, judgeModels: { "gemini-small": 30 }, valid: true,
    });
    expect(run.firstResultMs).toBeLessThanOrEqual(run.totalMs);
  });

  it("is not valid when more than 20% of checks failed", async () => {
    const parse = await build();
    const run = await timeRun(parse, planChecks(parse), serve(fakeDeps({ judge: async () => new Map() }).deps));
    expect(run).toMatchObject({ failed: 30, failureCodes: { F16: 30 }, valid: false });
  });

  it("summarises valid runs only", () => {
    const run = (totalMs: number, valid = true) => ({ totalMs, valid }) as TimedRun;
    expect(summarizeTimes([run(90), run(100), run(10, false), run(200)])).toEqual({ validRuns: 3, medianMs: 100, slowestMs: 200 });
    expect(summarizeTimes([run(10, false)])).toBeNull();
  });
});
