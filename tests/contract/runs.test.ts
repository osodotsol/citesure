import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { maxDuration, POST } from "@/app/api/runs/route";
import type { RunEvent, RunRequest } from "@/lib/model";
import { readEvents } from "@/lib/run/ndjson";

const GEMINI = "https://generativelanguage.googleapis.com/v1beta/interactions";
const TITLE = "Attention is all you need";
const ABSTRACT = "We propose the Transformer based solely on attention mechanisms";
const CLAIM = "UNIQUE_CLAIM_SENTINEL the Transformer uses only attention [1].";

const work = {
  id: "https://openalex.org/W1",
  doi: "https://doi.org/10.48550/arxiv.1706.03762",
  display_name: TITLE,
  authorships: [{ author: { display_name: "Ashish Vaswani" } }],
  publication_year: 2017,
  abstract_inverted_index: Object.fromEntries(ABSTRACT.split(" ").map((word, index) => [word, [index]])),
};
const judgeReply = async (request: Request) => {
  const { input } = (await request.json()) as { input: string };
  const { items } = JSON.parse(input) as { items: { checkId: string }[] };
  const reply = {
    items: items.map(({ checkId }) => ({
      checkId,
      label: "supported",
      reason: "The abstract states it.",
      evidence: [{ passageId: "p1", sentence: "based solely on attention mechanisms", stance: "supports" }],
    })),
  };
  return HttpResponse.json({
    status: "completed",
    model: "gemini-small",
    steps: [{ type: "model_output", content: [{ type: "text", text: JSON.stringify(reply) }] }],
  });
};
const server = setupServer(
  http.get("https://api.openalex.org/works/*", () => HttpResponse.json(work)),
  http.get("https://api.crossref.org/works", () => HttpResponse.json({ message: { items: [] } })),
  http.post(GEMINI, ({ request }) => judgeReply(request)),
);

const body: RunRequest = {
  aiNoticeAccepted: true,
  references: [
    {
      id: "ref_1", index: 1, raw: "UNIQUE_REF_SENTINEL Vaswani, A. (2017). Attention is all you need.",
      title: TITLE, authors: ["Vaswani, A."], year: 2017, arxivId: "1706.03762", parsedBy: "code", readable: true,
    },
  ],
  claims: [{ id: "clm_1", text: CLAIM, span: [0, 10], citationIds: ["cit_1"] }],
  checks: [{ id: "chk_1", claimId: "clm_1", referenceId: "ref_1" }],
};
const post = (payload: unknown, signal?: AbortSignal) =>
  POST(
    new Request("http://localhost/api/runs", {
      method: "POST",
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
      signal,
    }),
  );
async function eventsOf(response: Response): Promise<RunEvent[]> {
  const events: RunEvent[] = [];
  for await (const event of readEvents(response.body!)) events.push(event);
  return events;
}

const written: string[] = [];
beforeAll(() => server.listen({ onUnhandledRequest: "error" } as never));
beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("GEMINI_MODELS", "gemini-large,gemini-small");
  written.length = 0;
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void written.push(JSON.stringify(args)));
  }
});
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

describe("POST /api/runs contract", () => {
  it("streams NDJSON through the real pipeline and names the model that judged", async () => {
    expect(maxDuration).toBe(300);
    const response = await post(body);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/x-ndjson");
    expect(response.headers.get("cache-control")).toContain("no-store");
    const events = await eventsOf(response);
    expect(events.map((event) => event.type)).toEqual([
      "run_started", "check_progress", "check_progress", "check_progress", "check_progress", "check_done", "run_done",
    ]);
    const done = events.find((event) => event.type === "check_done");
    expect(done?.check).toMatchObject({
      identity: "found",
      support: { label: "supported" },
      judgeModel: "gemini-small",
      attention: "looks_fine",
    });
  });

  it("logs no draft, reference, abstract or key", async () => {
    await eventsOf(await post(body));
    expect(written.length).toBeGreaterThan(0);
    expect(written.join("\n")).not.toMatch(/SENTINEL|Attention is all|attention mechanisms|test-key/u);
  });

  it("turns a busy AI service into a retryable couldnt_check, never a verdict", async () => {
    server.use(http.post(GEMINI, () => HttpResponse.json({}, { status: 400 })));
    const events = await eventsOf(await post(body));
    expect(events.find((event) => event.type === "check_done")?.check).toMatchObject({
      stage: "couldnt_check",
      support: { label: "cannot_assess" },
      error: { code: "F15", retryable: true },
    });
    expect(events.at(-1)).toMatchObject({ type: "run_done", summary: { partial: true } });
  });

  it("stops asking databases and Gemini when the browser disconnects", async () => {
    let judged = 0;
    server.use(http.post(GEMINI, ({ request }) => ((judged += 1), judgeReply(request))));
    const response = await post(body);
    const reader = response.body!.getReader();
    await reader.read();
    await reader.cancel();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(judged).toBe(0);
  });

  it.each([
    ["bad JSON", "{", 400, "INVALID_REQUEST"],
    ["no accepted notice", { ...body, aiNoticeAccepted: undefined }, 400, "NOTICE_REQUIRED"],
    ["evidence from the browser", { ...body, passages: ["x"] }, 400, "INVALID_REQUEST"],
    ["an oversized body", "x".repeat(500_001), 413, "RUN_TOO_LARGE"],
  ])("rejects %s", async (_name, payload, status, code) => {
    const response = await post(payload);
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
  });
});
