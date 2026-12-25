import { afterEach, describe, expect, it, vi } from "vitest";
import { errorResponse, jsonResponse, limitResponse } from "@/lib/api-response";
import { CITATIONS_PER_RUN, LIVE_PAUSED_MESSAGE } from "@/lib/limits";

afterEach(() => vi.restoreAllMocks());

describe("API replies", () => {
  it("are never cached, whatever headers are added", async () => {
    const reply = jsonResponse({ a: 1 }, 201, { "cache-control": "public", "x-a": "b" });
    expect(reply.status).toBe(201);
    expect(reply.headers.get("cache-control")).toBe("no-store, no-transform");
    expect(reply.headers.get("x-a")).toBe("b");
    await expect(reply.json()).resolves.toEqual({ a: 1 });
    expect(errorResponse(400, "X", "Text").headers.get("cache-control")).toContain("no-store");
  });

  it("a refusal is a 429 with the paused message, and logs its code only", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const reply = limitResponse({ allowed: false, code: "RATE_VISITOR", retryAfterS: 90 });
    expect(reply.status).toBe(429);
    expect(reply.headers.get("retry-after")).toBe("90");
    await expect(reply.json()).resolves.toEqual({ error: { code: "RATE_VISITOR", message: LIVE_PAUSED_MESSAGE } });
    expect(limitResponse({ allowed: false, code: "LIVE_OFF" }).headers.has("retry-after")).toBe(false);
    expect(warn.mock.calls).toEqual([['{"code":"RATE_VISITOR"}'], ['{"code":"LIVE_OFF"}']]);
  });
});

describe("limits shared with the browser", () => {
  it("has the agreed size and wording", () => {
    expect(CITATIONS_PER_RUN).toBe(40);
    expect(LIVE_PAUSED_MESSAGE).toBe(
      "Live checks are paused to protect the free quota. Open the saved sample or try later.",
    );
  });
});
