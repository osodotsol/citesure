import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/parse/route";
import { ParseResultSchema } from "@/lib/model";

function post(body: unknown): Promise<Response> {
  return POST(
    new Request("http://localhost/api/parse", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

const draft = [
  "Transformers replace recurrence with self-attention [1].",
  "Pre-trained models improve many tasks [2].",
  "",
  "References",
  "",
  "[1] Vaswani, A., Shazeer, N., & Polosukhin, I. (2017). Attention is all you need. Advances in Neural Information Processing Systems. arXiv:1706.03762.",
  "[2] Devlin, J., Chang, M.-W., Lee, K., & Toutanova, K. (2019). BERT: Pre-training of deep bidirectional transformers for language understanding. Proceedings of NAACL-HLT. https://doi.org/10.18653/v1/N19-1423.",
].join("\n");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AI reading of unreadable entries", () => {
  // The code parser finds no title in entry 2.
  const unreadable = draft.replace(/\[2\] Devlin[^\n]*/u, "[2] ???");

  it("sends nothing to Gemini until the notice is accepted", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 500 }));
    for (const aiNoticeAccepted of [undefined, false]) {
      expect((await post({ text: unreadable, aiNoticeAccepted })).status).toBe(200);
    }
    expect(fetchSpy).not.toHaveBeenCalled();

    const response = await post({ text: unreadable, aiNoticeAccepted: true });
    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalled();
    // Only the unreadable entry leaves the server, never the draft.
    for (const [, init] of fetchSpy.mock.calls) {
      const { input } = JSON.parse(String(init?.body)) as { input: string };
      expect(JSON.parse(input)).toEqual({ reference: "[2] ???".slice(4) });
    }
    expect((await response.json()).references[1].readable).toBe(false);
    vi.unstubAllEnvs();
  });
});

describe("POST /api/parse contract", () => {
  it("returns a schema-valid ParseResult for a valid draft", async () => {
    const response = await post({ text: draft });
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(ParseResultSchema.safeParse(json).success).toBe(true);
    expect(json.stats).toEqual({
      chars: draft.length,
      references: 2,
      citations: 2,
      claims: 2,
    });
    expect(json.references[0].title).toBe("Attention is all you need");
    expect(json.references[1].doi).toBe("10.18653/v1/N19-1423");
    expect(json.citations.map((citation: { marker: string }) => citation.marker)).toEqual([
      "[1]",
      "[2]",
    ]);
  });

  it("rejects empty and whitespace-only text as F01", async () => {
    for (const text of ["", "   \n\t"]) {
      const response = await post({ text });
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        error: { code: "F01", message: "Paste your draft to begin." },
      });
    }
  });

  it("rejects text over 60,000 characters", async () => {
    const response = await post({ text: "x".repeat(60_001) });
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error.code).toBe("TEXT_TOO_LONG");
    expect(json.error.message).toContain("60,000");
  });

  it("rejects malformed JSON and missing text fields", async () => {
    for (const body of ["{not json", "{}", { text: 42 }, { text: draft, extra: true }]) {
      const response = await post(body);
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        error: { code: "INVALID_REQUEST" },
      });
    }
  });

  it("never logs the draft text", async () => {
    const sentinel = "UNIQUE_DRAFT_SENTINEL_9f3a";
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await post({ text: `${draft}\n${sentinel}` });
    expect(response.status).toBe(200);
    for (const spy of [log, warn, error]) {
      for (const call of spy.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(sentinel);
      }
    }
  });

  it("stays under 10 seconds for a 60,000-character draft", async () => {
    const padding = "\n\n" + "Background text. ".repeat(3_000);
    const longDraft = `${draft}${padding}`;
    expect(longDraft.length).toBeLessThanOrEqual(60_000);
    const started = performance.now();
    const response = await post({ text: longDraft });
    const elapsed = performance.now() - started;
    expect(response.status).toBe(200);
    expect(elapsed).toBeLessThan(10_000);
  });
});
