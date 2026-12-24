import { http, HttpResponse, delay } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  DEFAULT_GEMINI_MODELS,
  generateJson,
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
    rateLimitBackoffMs: [1, 1],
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
    ["503", () => HttpResponse.json({}, { status: 503 }), "http_error"],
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

  it("retries a 429 on the same model, then moves on", async () => {
    server.use(
      http.post(ENDPOINT, async ({ request: req }) =>
        (await modelOf(req)) === "gemini-a"
          ? HttpResponse.json({}, { status: 429 })
          : HttpResponse.json(completed("{}")),
      ),
    );
    const { attempts, context } = setup();
    await generateJson(request, context);
    expect(attempts.map((item) => item.model)).toEqual([
      "gemini-a",
      "gemini-a",
      "gemini-a",
      "gemini-b",
    ]);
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
