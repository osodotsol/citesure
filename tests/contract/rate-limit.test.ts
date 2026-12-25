import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RunRequest } from "@/lib/model";
import { LIVE_PAUSED_MESSAGE } from "@/lib/limits";
import { makeRunRequest } from "../unit/run-helpers";

const started = vi.hoisted(() => ({ runs: 0 }));
vi.mock("@/lib/run", async (original) => ({
  ...(await original<typeof import("@/lib/run")>()),
  runChecks: async () => void (started.runs += 1),
}));

const IP = "203.0.113.77";
const logged: string[] = [];
let parse: (request: Request) => Promise<Response>;
let runs: (request: Request) => Promise<Response>;

beforeEach(async () => {
  // A new limiter for each test: the routes share one per process.
  vi.resetModules();
  ({ POST: parse } = await import("@/app/api/parse/route"));
  ({ POST: runs } = await import("@/app/api/runs/route"));
  started.runs = 0;
  logged.length = 0;
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void logged.push(args.join(" ")));
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const request = (body: unknown, ip = IP) =>
  new Request("http://localhost/api", { method: "POST", headers: { "x-forwarded-for": ip }, body: JSON.stringify(body) });
const body = (checks = 1): RunRequest => makeRunRequest(Array.from({ length: checks }, (_, index) => [index + 1, index + 1]));

async function expectPaused(response: Response, code: string) {
  expect(response.status).toBe(429);
  expect(response.headers.get("cache-control")).toContain("no-store");
  await expect(response.json()).resolves.toEqual({ error: { code, message: LIVE_PAUSED_MESSAGE } });
  expect(logged.at(-1)).toBe(JSON.stringify({ code }));
  expect(logged.join()).not.toContain(IP);
}

describe("HTTP 429 from our own routes", () => {
  it("refuses the 7th run in an hour and starts no work for it", async () => {
    for (let index = 0; index < 6; index += 1) expect((await runs(request(body()))).status).toBe(200);
    const refused = await runs(request(body()));
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(3_500);
    await expectPaused(refused, "RATE_VISITOR");
    expect(started.runs).toBe(6);
    expect((await runs(request(body(), "203.0.113.78"))).status).toBe(200);
  });

  it("refuses a run with more than 40 citations", async () => {
    await expectPaused(await runs(request(body(41))), "RATE_CITATIONS");
    expect((await runs(request(body(40)))).status).toBe(200);
  });

  it("does not count a request it rejects as invalid", async () => {
    for (let index = 0; index < 8; index += 1) expect((await runs(request({}))).status).toBe(400);
    expect((await runs(request(body()))).status).toBe(200);
  });

  it("refuses both routes while LIVE_RUNS=off", async () => {
    vi.stubEnv("LIVE_RUNS", "off");
    await expectPaused(await runs(request(body())), "LIVE_OFF");
    await expectPaused(await parse(request({ text: "Text [1]." })), "LIVE_OFF");
    expect(started.runs).toBe(0);
  });

  it("limits reading drafts and shares the daily cap", async () => {
    vi.stubEnv("RATE_PARSES_PER_HOUR", "1");
    expect((await parse(request({ text: "Text [1]." }))).status).toBe(200);
    await expectPaused(await parse(request({ text: "Text [1]." })), "RATE_VISITOR");
    vi.stubEnv("RATE_RUNS_PER_DAY", "1");
    expect((await runs(request(body()))).status).toBe(200);
    await expectPaused(await parse(request({ text: "Text [1]." }, "203.0.113.79")), "RATE_DAY");
  });
});
