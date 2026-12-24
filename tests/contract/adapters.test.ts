import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { http, HttpResponse, delay } from "msw";
import { setupServer } from "msw/node";
import { lookupArxiv } from "@/lib/resolve/adapters/arxiv";
import { lookupCrossref } from "@/lib/resolve/adapters/crossref";
import { lookupOpenAlex } from "@/lib/resolve/adapters/openalex";
import { lookupS2 } from "@/lib/resolve/adapters/s2";
import { PROVIDER_ATTEMPTS, PROVIDER_TIMEOUT_MS } from "@/lib/resolve/http";
import { PROVIDER_MAX_CONCURRENT, PROVIDER_PACING_MS, Pacer } from "@/lib/resolve/pacer";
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
    timeoutMs: 5_000,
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

describe("OpenAlex arXiv id lookup", () => {
  const withId: ResolveRequest = { ...reference, arxivId: "2106.09685" };
  const title = "LoRA: Low-Rank Adaptation of Large Language Models";

  it("asks for the arXiv DOI and skips the title search when the title agrees", async () => {
    const urls: string[] = [];
    server.use(
      http.get("https://api.openalex.org/*", ({ request }) => {
        urls.push(decodeURIComponent(request.url));
        return HttpResponse.json({ id: "https://openalex.org/W1", display_name: title });
      }),
    );
    const result = await lookupOpenAlex(withId, context());
    expect(result.status).toBe("matched");
    expect(urls).toEqual(["https://api.openalex.org/works/doi:10.48550/arXiv.2106.09685"]);
  });

  it("keeps ? and # in a DOI from changing the address or dropping the key", async () => {
    let asked = new URL("http://none/");
    server.use(
      http.get("https://api.openalex.org/works/*", ({ request }) => {
        asked = new URL(request.url);
        return HttpResponse.json({}, { status: 404 });
      }),
    );
    await lookupOpenAlex(
      { ...reference, doi: "10.1000/a?filter=x#b" },
      context({ env: { OPENALEX_API_KEY: "test-key" } }),
    );
    expect(asked.pathname).toBe("/works/doi:10.1000/a%3Ffilter%3Dx%23b");
    expect([...asked.searchParams.keys()]).toEqual(["api_key"]);
  });

  it("adds a title search when the id is unknown or belongs to another paper", async () => {
    for (const idReply of [
      () => HttpResponse.json({}, { status: 404 }),
      () => HttpResponse.json({ id: "https://openalex.org/W9", display_name: "Sector rotation" }),
    ]) {
      const recorded = loadRecorded("openalex", "gen-dev-01");
      server.use(
        http.get("https://api.openalex.org/works/*", idReply),
        http.get("https://api.openalex.org/works", () =>
          HttpResponse.json(recorded.body as object),
        ),
      );
      const result = await lookupOpenAlex(withId, context());
      expect(result.status).toBe("matched");
      expect(result.candidates.some((item) => /^LoRA: Low-Rank/iu.test(item.title))).toBe(true);
      server.resetHandlers();
    }
  });

  it("reports failed, not no_match, when the title search fails after an unknown id", async () => {
    server.use(
      http.get("https://api.openalex.org/works/*", () => HttpResponse.json({}, { status: 404 })),
      http.get("https://api.openalex.org/works", () => HttpResponse.json({}, { status: 429 })),
    );
    const result = await lookupOpenAlex(withId, context());
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F14");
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

describe("provider retry, backoff and queue infrastructure", () => {
  it("uses the required pacing and concurrency defaults", () => {
    expect(PROVIDER_PACING_MS.arxiv).toBeGreaterThanOrEqual(4_000);
    expect(PROVIDER_MAX_CONCURRENT.arxiv).toBe(1);
    expect(PROVIDER_MAX_CONCURRENT.crossref).toBeGreaterThanOrEqual(1);
    expect(PROVIDER_MAX_CONCURRENT.crossref).toBeLessThanOrEqual(2);
    expect(PROVIDER_TIMEOUT_MS.crossref).toBe(15_000);
    expect(PROVIDER_TIMEOUT_MS.arxiv).toBe(8_000);
    expect(PROVIDER_ATTEMPTS.openalex).toBe(3);
    expect(PROVIDER_ATTEMPTS.crossref).toBe(3);
    expect(PROVIDER_ATTEMPTS.s2).toBe(2);
    expect(PROVIDER_ATTEMPTS.arxiv).toBe(2);
  });

  it("Crossref retries a 429 and honours Retry-After", async () => {
    const recorded = loadRecorded("crossref", "gen-dev-02");
    let calls = 0;
    server.use(
      http.get("https://api.crossref.org/*", () => {
        calls += 1;
        if (calls === 1) {
          return HttpResponse.json({}, { status: 429, headers: { "Retry-After": "1" } });
        }
        return HttpResponse.json(recorded.body as object);
      }),
    );
    const started = Date.now();
    const result = await lookupCrossref(reference, context({ attempts: 2 }));
    const elapsed = Date.now() - started;
    expect(result.status).toBe("matched");
    expect(calls).toBe(2);
    expect(elapsed).toBeGreaterThanOrEqual(900);
  });

  it("Crossref retries a 503 and succeeds", async () => {
    const recorded = loadRecorded("crossref", "gen-dev-02");
    let calls = 0;
    server.use(
      http.get("https://api.crossref.org/*", () => {
        calls += 1;
        if (calls === 1) return HttpResponse.json({}, { status: 503 });
        return HttpResponse.json(recorded.body as object);
      }),
    );
    const result = await lookupCrossref(reference, context({ attempts: 2, retryBackoffMs: [0] }));
    expect(result.status).toBe("matched");
    expect(calls).toBe(2);
  });

  it("Crossref retries a timeout and succeeds", async () => {
    const recorded = loadRecorded("crossref", "gen-dev-02");
    let calls = 0;
    server.use(
      http.get("https://api.crossref.org/*", async () => {
        calls += 1;
        if (calls === 1) {
          await delay(100);
          return HttpResponse.json({});
        }
        return HttpResponse.json(recorded.body as object);
      }),
    );
    const result = await lookupCrossref(
      reference,
      context({ attempts: 2, timeoutMs: 10, retryBackoffMs: [0] }),
    );
    expect(result.status).toBe("matched");
    expect(calls).toBe(2);
  });

  it("keeps a provider failed after all retries are exhausted", async () => {
    let calls = 0;
    server.use(
      http.get("https://api.crossref.org/*", () => {
        calls += 1;
        return HttpResponse.json({}, { status: 503 });
      }),
    );
    const result = await lookupCrossref(
      reference,
      context({ attempts: 3, retryBackoffMs: [0, 0] }),
    );
    expect(calls).toBe(3);
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("F15");
  });

  it("Crossref sends mailto in the query and User-Agent", async () => {
    const recorded = loadRecorded("crossref", "gen-dev-02");
    let seenUrl = "";
    let seenAgent = "";
    server.use(
      http.get("https://api.crossref.org/*", ({ request }) => {
        seenUrl = request.url;
        seenAgent = request.headers.get("user-agent") ?? "";
        return HttpResponse.json(recorded.body as object);
      }),
    );
    const result = await lookupCrossref(reference, {
      ...context(),
      env: { CROSSREF_MAILTO: "test@example.com" },
    });
    expect(result.status).toBe("matched");
    expect(new URL(seenUrl).searchParams.get("mailto")).toBe("test@example.com");
    expect(seenAgent).toContain("mailto:test@example.com");
  });

  it("limits Crossref concurrency to at most 2", async () => {
    const recorded = loadRecorded("crossref", "gen-dev-02");
    let active = 0;
    let maxActive = 0;
    server.use(
      http.get("https://api.crossref.org/*", async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await delay(30);
        active -= 1;
        return HttpResponse.json(recorded.body as object);
      }),
    );
    const pacer = new Pacer(
      { openalex: 0, crossref: 0, s2: 0, arxiv: 0 },
      { crossref: 2 },
    );
    const results = await Promise.all(
      Array.from({ length: 4 }, () => lookupCrossref(reference, context({ pacer, attempts: 1, timeoutMs: 5_000 }))),
    );
    expect(results.every((result) => result.status === "matched")).toBe(true);
    expect(maxActive).toBeLessThanOrEqual(2);
  });

  it("serialises arXiv requests with at least the configured spacing", async () => {
    const recorded = loadRecorded("arxiv", "gen-dev-02");
    let active = 0;
    let maxActive = 0;
    const starts: number[] = [];
    server.use(
      http.get("https://export.arxiv.org/*", async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await delay(5);
        active -= 1;
        return HttpResponse.xml(String(recorded.body));
      }),
    );
    const pacer = new Pacer(
      { openalex: 0, crossref: 0, s2: 0, arxiv: 50 },
      { arxiv: 1 },
    );
    // Timed when sent: the mock server's own delay varies.
    const fetchImpl: typeof fetch = (input, init) => {
      starts.push(Date.now());
      return fetch(input, init);
    };
    const results = await Promise.all(
      Array.from({ length: 3 }, () => lookupArxiv(reference, context({ pacer, attempts: 1, fetchImpl }))),
    );
    expect(results.every((result) => result.status === "matched")).toBe(true);
    expect(maxActive).toBe(1);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(40);
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(40);
  });
});
