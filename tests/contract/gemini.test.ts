import { http, HttpResponse, delay } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_GEMINI_MODELS,
  generateJson,
  ModelHealth,
  parseModelChain,
  type GeminiAttempt,
  type GeminiContext,
} from "@/lib/gemini";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const server = setupServer();
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const completed = (text: string) => ({
  id: "int_1",
  status: "completed",
  steps: [
    { type: "thought", content: [{ type: "text", text: "ignored" }] },
    { type: "model_output", content: [{ type: "text", text }] },
  ],
});

function setup(overrides: Partial<GeminiContext> = {}) {
  const attempts: GeminiAttempt[] = [];
  const context: GeminiContext = {
    env: { GEMINI_API_KEY: "test-key", GEMINI_MODELS: "gemini-a,gemini-b" },
    busyBackoffMs: [1, 1, 1],
    health: new ModelHealth(),
    onAttempt: (attempt) => attempts.push(attempt),
    ...overrides,
  };
  return { attempts, context };
}
const request = { system: "Rules.", data: { claim: "DRAFT TEXT" }, schema: { type: "object" } };
const modelOf = async (req: Request) => ((await req.json()) as { model: string }).model;

describe("Gemini client contract", () => {
  it("sends a private, schema-bound request with the key in a header only", async () => {
    let seen: { url: string; key: string | null; body: Record<string, unknown> } | undefined;
    server.use(
      http.post(ENDPOINT, async ({ request: req }) => {
        seen = {
          url: req.url,
          key: req.headers.get("x-goog-api-key"),
          body: (await req.json()) as Record<string, unknown>,
        };
        return HttpResponse.json(completed('{"ok":true}'));
      }),
    );
    const result = await generateJson(request, setup().context);
    expect(result).toEqual({ text: '{"ok":true}', model: "gemini-a" });
    expect(seen?.url).toBe(ENDPOINT);
    expect(seen?.key).toBe("test-key");
    expect(JSON.stringify(seen?.body)).not.toContain("test-key");
    expect(seen?.body).toMatchObject({
      store: false,
      generation_config: { temperature: 0 },
      system_instruction: "Rules.",
      input: JSON.stringify(request.data),
      response_format: { mime_type: "application/json", schema: request.schema },
    });
  });

  it.each([
    ["500", () => HttpResponse.json({}, { status: 500 }), "http_error"],
    ["404", () => HttpResponse.json({}, { status: 404 }), "http_error"],
    ["a malformed body", () => HttpResponse.text("not json"), "bad_response"],
    ["an unfinished reply", () => HttpResponse.json({ status: "incomplete", steps: [] }), "bad_response"],
    ["a network error", () => HttpResponse.error(), "network"],
  ] as const)("moves to the next model after %s", async (_name, reply, kind) => {
    server.use(
      http.post(ENDPOINT, async ({ request: req }) =>
        (await modelOf(req)) === "gemini-a" ? reply() : HttpResponse.json(completed("{}")),
      ),
    );
    const { attempts, context } = setup();
    expect((await generateJson(request, context)).model).toBe("gemini-b");
    expect(attempts.map((item) => item.kind)).toEqual([kind, undefined]);
  });

  const busyReplies = [
    ["429", 429, {}, "rate_limited"],
    ["503", 503, {}, "overloaded"],
    ["an overload message", 500, { error: { message: "The model is overloaded." } }, "overloaded"],
  ] as const;

  it.each(busyReplies)("retries %s until the model has been busy three times, then moves on", async (_name, status, body, kind) => {
    server.use(
      http.post(ENDPOINT, async ({ request: req }) =>
        (await modelOf(req)) === "gemini-a"
          ? HttpResponse.json(body, { status })
          : HttpResponse.json(completed("{}")),
      ),
    );
    const { attempts, context } = setup();
    expect((await generateJson(request, context)).model).toBe("gemini-b");
    expect(attempts.map((item) => [item.model, item.kind])).toEqual([
      ...Array(3).fill(["gemini-a", kind]),
      ["gemini-b", undefined],
    ]);
  });

  it("stays on the first model when it recovers", async () => {
    let calls = 0;
    server.use(
      http.post(ENDPOINT, () => {
        calls += 1;
        return calls < 3
          ? HttpResponse.json({}, { status: 503 })
          : HttpResponse.json(completed("{}"));
      }),
    );
    expect((await generateJson(request, setup().context)).model).toBe("gemini-a");
    expect(calls).toBe(3);
  });

  it("fails as F15 only after every model is still busy", async () => {
    server.use(http.post(ENDPOINT, () => HttpResponse.json({}, { status: 503 })));
    const { attempts, context } = setup();
    await expect(generateJson(request, context)).rejects.toMatchObject({
      code: "F15",
      kind: "overloaded",
    });
    expect(attempts.map((item) => item.model)).toEqual([
      ...Array(3).fill("gemini-a"),
      ...Array(3).fill("gemini-b"),
    ]);
  });

  it("waits 2 s, then 4 s, before the third busy reply makes it move on", async () => {
    // No HTTP layer here: Node's client sets its own 4 s timers.
    const fetchImpl = async (_url: unknown, init?: RequestInit) =>
      (JSON.parse(String(init?.body)) as { model: string }).model === "gemini-a"
        ? new Response("{}", { status: 503 })
        : Response.json(completed("{}"));
    const realSetTimeout = globalThis.setTimeout;
    const waits: number[] = [];
    const spy = vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void, ms = 0) => {
      const backoff = [2_000, 4_000, 8_000].includes(ms);
      if (backoff) waits.push(ms);
      return realSetTimeout(run, backoff ? 0 : ms);
    }) as typeof setTimeout);
    try {
      await generateJson(request, setup({ busyBackoffMs: undefined, fetchImpl }).context);
    } finally {
      spy.mockRestore();
    }
    expect(waits).toEqual([2_000, 4_000]);
  });

  it("skips a model for 60 seconds after three busy replies in a row", async () => {
    let now = 0;
    const health = new ModelHealth(() => now);
    let aIsBusy = true;
    server.use(
      http.post(ENDPOINT, async ({ request: req }) =>
        aIsBusy && (await modelOf(req)) === "gemini-a"
          ? HttpResponse.json({}, { status: 429 })
          : HttpResponse.json(completed("{}")),
      ),
    );
    const { attempts, context } = setup({ health });
    await generateJson(request, context);
    expect(attempts.map((item) => item.model)).toEqual(["gemini-a", "gemini-a", "gemini-a", "gemini-b"]);

    attempts.length = 0;
    now = 59_999;
    await generateJson(request, context);
    expect(attempts.map((item) => item.model)).toEqual(["gemini-b"]);

    // After the skip the last working model is still asked first, for five minutes.
    attempts.length = 0;
    now = 60_000;
    await generateJson(request, context);
    expect(attempts.map((item) => item.model)).toEqual(["gemini-b"]);

    attempts.length = 0;
    aIsBusy = false;
    now = 5 * 60_000;
    expect((await generateJson(request, context)).model).toBe("gemini-a");
  });

  it("sends nothing and fails as F15 while every model is skipped", async () => {
    server.use(http.post(ENDPOINT, () => HttpResponse.json({}, { status: 503 })));
    const { attempts, context } = setup();
    await expect(generateJson(request, context)).rejects.toMatchObject({ kind: "overloaded" });
    const sent = attempts.length;
    await expect(generateJson(request, context)).rejects.toMatchObject({
      code: "F15",
      kind: "all_skipped",
    });
    expect(attempts).toHaveLength(sent);
  });

  it("reports the model Google says answered, not the one asked for", async () => {
    server.use(
      http.post(ENDPOINT, () =>
        HttpResponse.json({ ...completed("{}"), model: "models/gemini-small" }),
      ),
    );
    expect((await generateJson(request, setup().context)).model).toBe("gemini-small");
  });

  it("stops waiting and does not try another model when cancelled", async () => {
    server.use(http.post(ENDPOINT, () => HttpResponse.json({}, { status: 503 })));
    const cancel = new AbortController();
    const { attempts, context } = setup({
      busyBackoffMs: [60_000],
      signal: cancel.signal,
      onAttempt: (attempt) => {
        attempts.push(attempt);
        cancel.abort();
      },
    });
    await expect(generateJson(request, context)).rejects.toMatchObject({ name: "AbortError" });
    expect(attempts).toHaveLength(1);
  });

  it("fails as F15 after a timeout on every model, without leaking text", async () => {
    server.use(
      http.post(ENDPOINT, async () => {
        await delay(200);
        return HttpResponse.json(completed("{}"));
      }),
    );
    const { attempts, context } = setup({ timeoutMs: 10 });
    await expect(generateJson(request, context)).rejects.toMatchObject({
      code: "F15",
      kind: "timeout",
    });
    expect(attempts).toHaveLength(2);
    expect(JSON.stringify(attempts)).not.toContain("DRAFT TEXT");
  });

  it("fails without calling the network when the key is missing", async () => {
    await expect(generateJson(request, setup({ env: {} }).context)).rejects.toMatchObject({
      kind: "no_key",
    });
  });
});

describe("parseModelChain", () => {
  it("uses GEMINI_MODELS in order and falls back to the default chain", () => {
    expect(parseModelChain(" gemini-b, gemini-a,gemini-b,,Not A Model")).toEqual([
      "gemini-b",
      "gemini-a",
    ]);
    expect(parseModelChain(undefined)).toEqual(DEFAULT_GEMINI_MODELS);
    expect(parseModelChain("  ")).toEqual(DEFAULT_GEMINI_MODELS);
  });
});
