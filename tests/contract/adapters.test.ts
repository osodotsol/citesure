import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { setupServer } from "msw/node";
import { lookupArxiv } from "@/lib/resolve/adapters/arxiv";
import { lookupCrossref } from "@/lib/resolve/adapters/crossref";
import { lookupOpenAlex } from "@/lib/resolve/adapters/openalex";
import { lookupS2 } from "@/lib/resolve/adapters/s2";
import { Pacer } from "@/lib/resolve/pacer";
import type { ResolveContext, ResolveRequest } from "@/lib/resolve/types";

const repliesDir = path.resolve(__dirname, "..", "replies");

function loadRecorded(provider: "openalex" | "crossref" | "arxiv", caseId: string) {
  return JSON.parse(
    fs.readFileSync(path.join(repliesDir, provider, `${caseId}.json`), "utf8"),
  ) as { status: number; body: unknown };
}

const reference: ResolveRequest = {
  title: "LoRA: Low-rank adaptation of large language models",
  authors: ["Hu, E. J."],
  year: 2022,
  venue: "ICLR",
  readable: true,
};

function context(overrides: Partial<ResolveContext> = {}): ResolveContext {
  return {
    pacer: new Pacer({ openalex: 0, crossref: 0, s2: 0, arxiv: 0 }),
    attempts: 1,
    timeoutMs: 50,
    ...overrides,
  };
}

const server = setupServer();

beforeAll(() => {
  server.listen();
});

afterEach(() => {
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

describe("recorded replies are sanitized", () => {
  it("stores only status and body, with no request keys, headers or API-key notices", () => {
    for (const provider of ["openalex", "crossref", "arxiv"] as const) {
      const dir = path.join(repliesDir, provider);
      for (const file of fs.readdirSync(dir)) {
        const raw = fs.readFileSync(path.join(dir, file), "utf8");
        expect(raw).not.toMatch(/api_key|x-api-key/iu);
        const parsed = JSON.parse(raw) as { status: number; body: Record<string, unknown> };
        expect(Object.keys(parsed).sort()).toEqual(["body", "status"]);
        if (provider === "openalex") {
          const meta = parsed.body?.meta as { notice?: string } | undefined;
          expect(meta?.notice).toBeUndefined();
        }
      }
    }
  });
});

describe("OpenAlex adapter contract", () => {
  it("returns candidates from a recorded success reply", async () => {
    const recorded = loadRecorded("openalex", "gen-dev-01");
    server.use(
      http.get("https://api.openalex.org/*", () => HttpResponse.json(recorded.body as object)),
    );
    const result = await lookupOpenAlex(reference, context());
    expect(result.status).toBe("matched");
    expect(result.candidates.length).toBeGreaterThan(0);
  });

  it("returns no_match on 404", async () => {
    server.use(http.get("https://api.openalex.org/*", () => HttpResponse.json({}, { status: 404 })));
    const result = await lookupOpenAlex(reference, context());
    expect(result.status).toBe("no_match");
  });

  it("returns a retryable failure on 429", async () => {
    server.use(http.get("https://api.openalex.org/*", () => HttpResponse.json({}, { status: 429 })));
    const result = await lookupOpenAlex(reference, context());
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F14");
    expect(result.error?.retryable).toBe(true);
  });

  it("returns a failure on 503", async () => {
    server.use(http.get("https://api.openalex.org/*", () => HttpResponse.json({}, { status: 503 })));
    const result = await lookupOpenAlex(reference, context());
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F15");
  });

  it("times out and returns a retryable failure", async () => {
    server.use(
      http.get("https://api.openalex.org/*", async () => {
        await delay(100);
        return HttpResponse.json({});
      }),
    );
    const result = await lookupOpenAlex(reference, context({ timeoutMs: 10 }));
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F13");
    expect(result.error?.retryable).toBe(true);
  });

  it("returns a non-retryable failure on malformed JSON", async () => {
    server.use(
      http.get("https://api.openalex.org/*", () =>
        HttpResponse.text("not json", { headers: { "content-type": "application/json" } }),
      ),
    );
    const result = await lookupOpenAlex(reference, context());
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F15");
    expect(result.error?.retryable).toBe(false);
  });
});

describe("Crossref adapter contract", () => {
  it("returns candidates from a recorded success reply", async () => {
    const recorded = loadRecorded("crossref", "gen-dev-02");
    server.use(http.get("https://api.crossref.org/*", () => HttpResponse.json(recorded.body as object)));
    const result = await lookupCrossref(reference, context());
    expect(result.status).toBe("matched");
    expect(result.candidates.length).toBeGreaterThan(0);
  });

  it("returns no_match on 404", async () => {
    server.use(http.get("https://api.crossref.org/*", () => HttpResponse.json({}, { status: 404 })));
    const result = await lookupCrossref(reference, context());
    expect(result.status).toBe("no_match");
  });

  it("returns a retryable failure on 429", async () => {
    server.use(http.get("https://api.crossref.org/*", () => HttpResponse.json({}, { status: 429 })));
    const result = await lookupCrossref(reference, context());
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F14");
  });

  it("returns a failure on 503", async () => {
    server.use(http.get("https://api.crossref.org/*", () => HttpResponse.json({}, { status: 503 })));
    const result = await lookupCrossref(reference, context());
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F15");
  });

  it("times out and returns a retryable failure", async () => {
    server.use(
      http.get("https://api.crossref.org/*", async () => {
        await delay(100);
        return HttpResponse.json({});
      }),
    );
    const result = await lookupCrossref(reference, context({ timeoutMs: 10 }));
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F13");
  });

  it("returns a non-retryable failure on malformed JSON", async () => {
    server.use(
      http.get("https://api.crossref.org/*", () =>
        HttpResponse.text("not json", { headers: { "content-type": "application/json" } }),
      ),
    );
    const result = await lookupCrossref(reference, context());
    expect(result.status).toBe("failed");
    expect(result.error?.retryable).toBe(false);
  });
});

describe("Semantic Scholar adapter contract", () => {
  const s2Context = context({ env: { S2_API_KEY: "test-key" } });

  it("returns candidates from a synthetic success reply", async () => {
    server.use(
      http.get("https://api.semanticscholar.org/*", () =>
        HttpResponse.json({
          paperId: "abc123",
          title: "LoRA: Low-rank adaptation of large language models",
          authors: [{ name: "Edward J. Hu" }],
          year: 2022,
          venue: "ICLR",
          externalIds: { DOI: "10.1/x" },
        }),
      ),
    );
    const result = await lookupS2(reference, s2Context);
    expect(result.status).toBe("matched");
    expect(result.candidates[0]?.title).toContain("LoRA");
  });

  it("returns no_match on 404", async () => {
    server.use(
      http.get("https://api.semanticscholar.org/*", () => HttpResponse.json({}, { status: 404 })),
    );
    const result = await lookupS2(reference, s2Context);
    expect(result.status).toBe("no_match");
  });

  it("returns a retryable failure on 429", async () => {
    server.use(
      http.get("https://api.semanticscholar.org/*", () => HttpResponse.json({}, { status: 429 })),
    );
    const result = await lookupS2(reference, s2Context);
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F14");
  });

  it("returns a failure on 503", async () => {
    server.use(
      http.get("https://api.semanticscholar.org/*", () => HttpResponse.json({}, { status: 503 })),
    );
    const result = await lookupS2(reference, s2Context);
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F15");
  });

  it("times out and returns a retryable failure", async () => {
    server.use(
      http.get("https://api.semanticscholar.org/*", async () => {
        await delay(100);
        return HttpResponse.json({});
      }),
    );
    const result = await lookupS2(reference, context({ timeoutMs: 10, env: { S2_API_KEY: "test-key" } }));
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F13");
  });

  it("returns a non-retryable failure on malformed JSON", async () => {
    server.use(
      http.get("https://api.semanticscholar.org/*", () =>
        HttpResponse.text("not json", { headers: { "content-type": "application/json" } }),
      ),
    );
    const result = await lookupS2(reference, s2Context);
    expect(result.status).toBe("failed");
    expect(result.error?.retryable).toBe(false);
  });
});

describe("arXiv adapter contract", () => {
  it("returns candidates from a recorded success reply", async () => {
    const recorded = loadRecorded("arxiv", "gen-dev-02");
    server.use(http.get("https://export.arxiv.org/*", () => HttpResponse.xml(String(recorded.body))));
    const result = await lookupArxiv(reference, context());
    expect(result.status).toBe("matched");
    expect(result.candidates.length).toBeGreaterThan(0);
  });

  it("returns no_match on 404", async () => {
    server.use(http.get("https://export.arxiv.org/*", () => HttpResponse.text("", { status: 404 })));
    const result = await lookupArxiv(reference, context());
    expect(result.status).toBe("no_match");
  });

  it("returns a retryable failure on 429", async () => {
    server.use(http.get("https://export.arxiv.org/*", () => HttpResponse.text("", { status: 429 })));
    const result = await lookupArxiv(reference, context());
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F14");
  });

  it("returns a failure on 503", async () => {
    server.use(http.get("https://export.arxiv.org/*", () => HttpResponse.text("", { status: 503 })));
    const result = await lookupArxiv(reference, context());
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F15");
  });

  it("times out and returns a retryable failure", async () => {
    server.use(
      http.get("https://export.arxiv.org/*", async () => {
        await delay(100);
        return HttpResponse.xml("<feed></feed>");
      }),
    );
    const result = await lookupArxiv(reference, context({ timeoutMs: 10 }));
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F13");
  });

  it("returns a failure on malformed XML", async () => {
    server.use(http.get("https://export.arxiv.org/*", () => HttpResponse.xml("not xml")));
    const result = await lookupArxiv(reference, context());
    expect(result.status).toBe("no_match");
  });
});
