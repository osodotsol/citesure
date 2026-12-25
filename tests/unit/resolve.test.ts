import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { toResolveRequest } from "@/bench/scripts/lib/request";
import { LruCache } from "@/lib/resolve/cache";
import { fetchProvider, parseRetryAfter } from "@/lib/resolve/http";
import { Pacer } from "@/lib/resolve/pacer";
import {
  differsFields,
  matchCandidates,
  normalizeTitle,
  scoreCandidate,
  surnameOf,
  titleSimilarity,
} from "@/lib/resolve/matching";
import { resolveReference } from "@/lib/resolve";
import type { ProviderCandidate, ResolveRequest } from "@/lib/resolve/types";
import type { Reference } from "@/lib/model";
import { extractFields } from "@/lib/parse/references";

function ref(overrides: Partial<Reference> & Pick<Reference, "title" | "authors">): Reference {
  return {
    id: "ref_1",
    index: 1,
    raw: "Raw.",
    year: 2020,
    venue: "ICLR",
    parsedBy: "code",
    readable: true,
    ...overrides,
  };
}

function candidate(overrides: Partial<ProviderCandidate> & Pick<ProviderCandidate, "title" | "authors">): ProviderCandidate {
  return {
    provider: "openalex",
    providerId: "W1",
    url: "https://openalex.org/W1",
    year: 2020,
    venue: "ICLR",
    ...overrides,
  };
}

describe("matching", () => {
  it("normalises titles and computes similarity", () => {
    expect(normalizeTitle("  Attention—is all you need! ")).toBe("attention is all you need");
    expect(titleSimilarity("Attention is all you need", "Attention is all you need")).toBe(1);
    expect(titleSimilarity("Attention is all you need", "Attention is all we need")).toBeGreaterThan(0.75);
    expect(titleSimilarity("Attention is all you need", "Random other title")).toBeLessThan(0.25);
    expect(
      titleSimilarity("LoRA learns less and forgets less", "LoRA forgets less and learns less"),
    ).toBeLessThan(0.92);
  });

  it("flags a wrong first author even when a co-author surname is shared", () => {
    const reference = ref({
      title: "Attention is all you need",
      authors: ["Smith, A.", "Vaswani, A."],
    });
    const work = candidate({
      title: "Attention is all you need",
      authors: ["Ashish Vaswani", "Noam Shazeer"],
    });
    const score = scoreCandidate(reference, work);
    expect(score.authorOverlap).toBe(1);
    expect(differsFields(reference, work, score)).toContain("authors");
    const verdict = matchCandidates(reference, [work]);
    expect(verdict.kind).toBe("differs");
    if (verdict.kind === "differs") expect(verdict.differs).toContain("authors");
  });

  it("accepts a cited surname as any token of the matched first author's name", () => {
    const cases = [
      { cited: "Nam, H.-W.", matched: "Nam Hyeon-Woo" },
      { cited: "Kim, J.", matched: "Kim Ji-Hoon" },
      { cited: "Wang, W.", matched: "Wang Wei" },
      { cited: "Smith-Jones, A.", matched: "Anna Smith-Jones" },
    ];
    for (const item of cases) {
      const reference = ref({ title: "A title", authors: [item.cited] });
      const work = candidate({ title: "A title", authors: [item.matched] });
      const score = scoreCandidate(reference, work);
      expect(differsFields(reference, work, score)).not.toContain("authors");
      expect(matchCandidates(reference, [work]).kind).toBe("matches");
    }
  });

  it("extracts surnames from APA and full names", () => {
    expect(surnameOf("Vaswani, A.")).toBe("vaswani");
    expect(surnameOf("Ashish Vaswani")).toBe("vaswani");
    expect(surnameOf("OpenAI")).toBe("openai");
  });

  it("scores a matching candidate", () => {
    const reference = ref({ title: "Attention is all you need", authors: ["Vaswani, A."] });
    const work = candidate({
      title: "Attention is all you need",
      authors: ["Ashish Vaswani"],
    });
    expect(scoreCandidate(reference, work)).toEqual({
      title: 1,
      authorOverlap: 1,
      yearDelta: 0,
    });
  });

  it("returns matches for a strong candidate", () => {
    const reference = ref({ title: "Attention is all you need", authors: ["Vaswani, A."], year: 2017 });
    const work = candidate({
      title: "Attention is all you need",
      authors: ["Ashish Vaswani"],
      year: 2017,
    });
    const verdict = matchCandidates(reference, [work]);
    expect(verdict.kind).toBe("matches");
    if (verdict.kind === "matches") expect(verdict.candidate.title).toBe("Attention is all you need");
  });

  it("returns differs for a strong title with wrong authors/year", () => {
    const reference = ref({ title: "Attention is all you need", authors: ["Vaswani, A."], year: 2017 });
    const work = candidate({
      title: "Attention is all you need",
      authors: ["Someone Else"],
      year: 2020,
    });
    const verdict = matchCandidates(reference, [work]);
    expect(verdict.kind).toBe("differs");
    if (verdict.kind === "differs") {
      expect(verdict.differs).toEqual(expect.arrayContaining(["authors", "year"]));
    }
  });

  it("returns differs for a close title with matching authors and year", () => {
    const reference = ref({ title: "LoRA: Low-rank adaptation of large language models", authors: ["Hu, E. J."], year: 2022 });
    const work = candidate({
      title: "LoRA: Low-rank adaptation of multilingual language models",
      authors: ["Edward J. Hu"],
      year: 2022,
    });
    const verdict = matchCandidates(reference, [work]);
    expect(verdict.kind).toBe("differs");
    if (verdict.kind === "differs") expect(verdict.differs).toContain("title");
  });

  it("returns ambiguous for two close candidates", () => {
    const reference = ref({ title: "Attention is all you need", authors: ["Vaswani, A."], year: 2017 });
    const first = candidate({ title: "Attention is all you need", authors: ["Ashish Vaswani"], year: 2017, providerId: "W1", doi: "10.1/x" });
    const second = candidate({
      title: "Attention is all you need",
      authors: ["Ashish Vaswani"],
      year: 2017,
      providerId: "W2",
      provider: "crossref",
      doi: "10.1/y",
    });
    const verdict = matchCandidates(reference, [first, second]);
    expect(verdict.kind).toBe("ambiguous");
    if (verdict.kind === "ambiguous") expect(verdict.candidates).toHaveLength(2);
  });

  describe("same-title records by unrelated authors (post hoc rule)", () => {
    const { postHoc, ambiguous } = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "../../bench/corpus/refs/manifest.json"), "utf8"),
    );
    // Titles, authors, years, venues and DOIs as OpenAlex returned them on 24 Dec 2026.
    const title = "Accurate structure prediction of biomolecular interactions with AlphaFold 3";
    const nature = candidate({ title, authors: ["Josh Abramson", "Jonas Adler"], year: 2024, venue: "Nature", providerId: "W4396721167", doi: "10.1038/s41586-024-07487-w" });
    const unrelated = candidate({ title, authors: ["Hao Zhang"], year: 2026, venue: undefined, providerId: "W7155363579", doi: "10.55277/researchhub.zto7x62j" });
    const addendum = candidate({ title: `Addendum: ${title}`, authors: ["Josh Abramson"], year: 2024, venue: "Nature", providerId: "W4404755712", doi: "10.1/addendum" });
    const alphaFold = toResolveRequest(postHoc.dev[0].raw);

    it("post-dev-01: finds AlphaFold 3 in Nature, whatever the order", () => {
      for (const works of [[nature, unrelated, addendum], [addendum, unrelated, nature]]) {
        const verdict = matchCandidates(alphaFold, works);
        expect(verdict).toMatchObject({ kind: "matches", candidate: { providerId: "W4396721167" } });
      }
    });

    it("stays ambiguous when two records share an author, or none does", () => {
      const preprint = { ...nature, providerId: "W3", doi: "10.1/preprint", venue: undefined };
      expect(matchCandidates(alphaFold, [nature, preprint, unrelated]).kind).toBe("ambiguous");
      const other = { ...unrelated, providerId: "W4", doi: "10.1/other" };
      expect(matchCandidates(alphaFold, [unrelated, other]).kind).toBe("ambiguous");
    });

    it("stays ambiguous when the venue is missing from the reference or the record", () => {
      expect(matchCandidates({ ...alphaFold, venue: undefined }, [nature, unrelated]).kind).toBe("ambiguous");
      expect(matchCandidates(alphaFold, [{ ...nature, venue: undefined }, unrelated]).kind).toBe("ambiguous");
    });

    it("cannot change the ambiguous corpus cases: none names a venue", () => {
      for (const item of [...ambiguous.dev, ...ambiguous.test]) {
        expect(toResolveRequest(item.raw).venue).toBeUndefined();
      }
    });

    it.each(ambiguous.dev as { id: string; raw: string }[])("$id stays ambiguous on its recorded replies", async ({ id, raw }) => {
      const fetchImpl = async (url: string) => {
        const provider = ["openalex", "crossref", "arxiv"].find((name) => url.includes(name));
        const reply = JSON.parse(
          fs.readFileSync(path.resolve(__dirname, `../replies/${provider}/${id}.json`), "utf8"),
        ) as { status: number; body: unknown };
        const body = typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body);
        return new Response(body, { status: reply.status });
      };
      const result = await resolveReference(toResolveRequest(raw), { fetchImpl, attempts: 1, env: {} });
      expect(result.identity).toBe("ambiguous");
    });
  });

  it("returns no match for weak candidates", () => {
    const reference = ref({ title: "Attention is all you need", authors: ["Vaswani, A."], year: 2017 });
    const work = candidate({ title: "A different paper", authors: ["Someone Else"], year: 1990 });
    expect(matchCandidates(reference, [work]).kind).toBe("no_match");
  });

  it("deduplicates candidates by DOI and arXiv id", () => {
    const reference = ref({ title: "Attention is all you need", authors: ["Vaswani, A."], year: 2017 });
    const first = candidate({ title: "Attention is all you need", authors: ["Ashish Vaswani"], year: 2017, doi: "10.1/x" });
    const second = candidate({
      title: "Attention is all you need",
      authors: ["Ashish Vaswani"],
      year: 2017,
      doi: "10.1/x",
      provider: "crossref",
    });
    const verdict = matchCandidates(reference, [first, second]);
    expect(verdict.kind).toBe("matches");
  });

  it("reports differing fields", () => {
    const reference = ref({ title: "A title", authors: ["Smith, J."], year: 2020, venue: "ICLR" });
    const work = candidate({ title: "Another title", authors: ["Jones, A."], year: 2021, venue: "NeurIPS" });
    const score = scoreCandidate(reference, work);
    expect(differsFields(reference, work, score)).toEqual(["title", "authors", "venue"]);
  });
});

describe("references written as full names", () => {
  it("does not flag authors or venue for \"First Last, First Last ... In ICLR\"", () => {
    const fields = extractFields(
      "Edward J. Hu, Yelong Shen, Shean Wang, and Weizhu Chen. Lora: Low-rank adaptation of large language models. In ICLR, 2022.",
    );
    const work = candidate({
      title: "LoRA: Low-Rank Adaptation of Large Language Models",
      authors: ["J. Edward Hu", "Yelong Shen", "Wang, Lu", "Weizhu Chen"],
      year: 2022,
      venue: "International Conference on Learning Representations",
    });
    const verdict = matchCandidates(ref({ ...fields }), [work]);
    expect(verdict).toMatchObject({ kind: "matches", differs: [] });
  });
});

describe("Pacer", () => {
  it("waits per provider with configurable intervals", async () => {
    vi.useFakeTimers();
    const pacer = new Pacer({ openalex: 10, crossref: 20, s2: 30, arxiv: 40 });
    const first = pacer.wait("openalex");
    await vi.advanceTimersByTimeAsync(0);
    await expect(first).resolves.toBeUndefined();
    const second = pacer.wait("openalex");
    await vi.advanceTimersByTimeAsync(10);
    await expect(second).resolves.toBeUndefined();
    vi.useRealTimers();
  });

  it("enforces the per-provider concurrency limit", async () => {
    const pacer = new Pacer({ openalex: 0, crossref: 0, s2: 0, arxiv: 0 }, { arxiv: 1 });
    let active = 0;
    let maxActive = 0;
    const task = () =>
      pacer.run("arxiv", async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 10));
        active -= 1;
        return "ok";
      });
    await Promise.all([task(), task(), task()]);
    expect(maxActive).toBe(1);
  });
});

describe("parseRetryAfter", () => {
  it("parses seconds and HTTP dates, ignoring invalid values", () => {
    expect(parseRetryAfter("2")).toBe(2000);
    expect(parseRetryAfter("0")).toBe(0);
    expect(parseRetryAfter("not-a-date")).toBeUndefined();
    expect(parseRetryAfter(null)).toBeUndefined();
    const future = new Date(Date.now() + 5_000).toUTCString();
    const parsed = parseRetryAfter(future);
    expect(parsed).toBeGreaterThanOrEqual(0);
    expect(parsed).toBeLessThanOrEqual(5_000);
  });
});

describe("LruCache", () => {
  it("evicts the least recently used entry", () => {
    const cache = new LruCache<number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    expect(cache.get("a")).toBe(1);
    cache.set("c", 3);
    expect(cache.has("b")).toBe(false);
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
    expect(cache.size).toBe(2);
  });
});

describe("LruCache privacy", () => {
  it("holds no reference title, only a salted hash of it", () => {
    const [first, second] = [new LruCache<number>(2), new LruCache<number>(2)];
    for (const cache of [first, second]) cache.set("crossref:title:sentinel title", 1);
    const keysOf = (cache: LruCache<number>) => [...(cache as unknown as { store: Map<string, number> }).store.keys()];
    expect(JSON.stringify([keysOf(first), Object.keys(first)])).not.toContain("sentinel");
    expect(keysOf(first)).not.toEqual(keysOf(second));
  });
});

describe("fetchProvider", () => {
  it("returns 404 responses for adapters to interpret", async () => {
    const fetchImpl = vi.fn(async () => new Response("not found", { status: 404 }));
    const response = await fetchProvider("https://example.test", {
      provider: "openalex",
      fetchImpl,
      attempts: 1,
    });
    expect(response.status).toBe(404);
  });

  it("retries 429 responses and then fails", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }));
    const promise = fetchProvider("https://example.test", {
      provider: "crossref",
      fetchImpl,
      attempts: 2,
    });
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(promise).resolves.toMatchObject({ status: 429 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("times out and fails after retries", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    const promise = fetchProvider("https://example.test", {
      provider: "s2",
      fetchImpl,
      attempts: 1,
      timeoutMs: 10,
    });
    const assertion = expect(promise).rejects.toMatchObject({ kind: "timeout" });
    await vi.advanceTimersByTimeAsync(20);
    await assertion;
    vi.useRealTimers();
  });
});

describe("resolveReference", () => {
  const reference: ResolveRequest = {
    title: "Attention is all you need",
    authors: ["Vaswani, A."],
    year: 2017,
    venue: "NeurIPS",
    readable: true,
  };

  it("returns found when a provider matches", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "https://openalex.org/W1",
          display_name: "Attention is all you need",
          authorships: [{ author: { display_name: "Ashish Vaswani" } }],
          publication_year: 2017,
          primary_location: { source: { display_name: "NeurIPS" } },
          doi: "https://doi.org/10.1/x",
        }),
        { status: 200 },
      ),
    );
    const result = await resolveReference(reference, {
      providers: ["openalex"],
      fetchImpl,
      pacer: new Pacer({ openalex: 0 }),
    });
    expect(result.identity).toBe("found");
    expect(result.source?.title).toBe("Attention is all you need");
    expect(result.accuracy.status).toBe("matches");
    expect(result.providerOutcomes).toEqual([{ provider: "openalex", status: "matched" }]);
  });

  it("returns not_found when every provider answers with no match", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 404 }));
    const result = await resolveReference(reference, {
      providers: ["openalex", "crossref"],
      fetchImpl,
      pacer: new Pacer({ openalex: 0, crossref: 0 }),
    });
    expect(result.identity).toBe("not_found");
    expect(result.providerOutcomes).toEqual([
      { provider: "openalex", status: "no_match" },
      { provider: "crossref", status: "no_match" },
    ]);
  });

  it("returns lookup_failed when a provider fails and none match", async () => {
    const fetchImpl = vi.fn(async () => new Response("boom", { status: 503 }));
    const result = await resolveReference(reference, {
      providers: ["openalex"],
      fetchImpl,
      pacer: new Pacer({ openalex: 0 }),
      attempts: 1,
    });
    expect(result.identity).toBe("lookup_failed");
    expect(result.error?.retryable).toBe(true);
    expect(result.providerOutcomes).toEqual([{ provider: "openalex", status: "failed" }]);
  });

  it("allows not_found when an optional provider fails", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("arxiv.org")) return new Response("boom", { status: 503 });
      return new Response("{}", { status: 404 });
    });
    const result = await resolveReference(reference, {
      providers: ["openalex", "crossref", "arxiv"],
      fetchImpl,
      pacer: new Pacer({ openalex: 0, crossref: 0, arxiv: 0 }),
      attempts: 1,
    });
    expect(result.identity).toBe("not_found");
    expect(result.providerOutcomes).toEqual([
      { provider: "openalex", status: "no_match" },
      { provider: "crossref", status: "no_match" },
    ]);
    expect(result.providerFailures).toEqual([
      expect.objectContaining({ provider: "arxiv", required: false, code: "F15" }),
    ]);
    expect(result.databasesSearched).toEqual(["openalex", "crossref"]);
  });

  it("blocks not_found when a required provider fails", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("openalex.org")) return new Response("boom", { status: 503 });
      return new Response("{}", { status: 404 });
    });
    const result = await resolveReference(reference, {
      providers: ["openalex", "crossref", "arxiv"],
      fetchImpl,
      pacer: new Pacer({ openalex: 0, crossref: 0, arxiv: 0 }),
      attempts: 1,
    });
    expect(result.identity).toBe("lookup_failed");
    expect(result.providerOutcomes).toEqual([
      { provider: "openalex", status: "failed" },
      { provider: "crossref", status: "no_match" },
      { provider: "arxiv", status: "no_match" },
    ]);
    expect(result.providerFailures?.[0]).toMatchObject({
      provider: "openalex",
      required: true,
    });
  });

  describe("with an arXiv id", () => {
    const withId: ResolveRequest = { ...reference, venue: undefined, arxivId: "1706.03762" };
    const work = (overrides: Record<string, unknown> = {}) => ({
      id: "https://openalex.org/W1",
      display_name: "Attention is all you need",
      authorships: [{ author: { display_name: "Ashish Vaswani" } }],
      publication_year: 2017,
      doi: "https://doi.org/10.48550/arxiv.1706.03762",
      ...overrides,
    });
    const arxivFeed = `<feed><title>query</title><entry><id>http://arxiv.org/abs/1706.03762v7</id><title>Attention is all you need</title><published>2017-06-12T00:00:00Z</published><author><name>Ashish Vaswani</name></author></entry></feed>`;
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    const run = (request: ResolveRequest, reply: (url: string) => Response) => {
      const urls: string[] = [];
      const fetchImpl = vi.fn(async (url: string) => {
        urls.push(url);
        return reply(url);
      });
      return resolveReference(request, {
        providers: ["openalex", "crossref", "arxiv"],
        fetchImpl,
        pacer: new Pacer({ openalex: 0, crossref: 0, arxiv: 0 }),
        attempts: 1,
      }).then((result) => ({ result, urls }));
    };

    it("resolves through the OpenAlex arXiv DOI without calling arXiv", async () => {
      const { result, urls } = await run(withId, (url) =>
        url.includes("openalex.org") ? json(work()) : json({}, 404),
      );
      expect(urls[0]).toBe("https://api.openalex.org/works/doi:10.48550/arXiv.1706.03762");
      expect(urls.some((url) => url.includes("export.arxiv.org"))).toBe(false);
      expect(result.identity).toBe("found");
      expect(result.accuracy.status).toBe("matches");
      expect(result.source?.provider).toBe("openalex");
      expect(result.databasesSearched).toEqual(["openalex", "crossref"]);
    });

    it("falls back to the arXiv API when OpenAlex does not have the preprint", async () => {
      const { result, urls } = await run(withId, (url) => {
        if (url.includes("export.arxiv.org")) return new Response(arxivFeed);
        if (url.includes("openalex.org/works?")) return json({ results: [] });
        return json({}, 404);
      });
      expect(urls.some((url) => url.includes("id_list=1706.03762"))).toBe(true);
      expect(result.identity).toBe("found");
      expect(result.source?.provider).toBe("arxiv");
      expect(result.providerOutcomes).toContainEqual({ provider: "arxiv", status: "matched" });
    });

    it("asks arXiv when OpenAlex merged the preprint into a later journal version", async () => {
      const { result } = await run({ ...withId, venue: "arXiv" }, (url) => {
        if (url.includes("export.arxiv.org")) return new Response(arxivFeed);
        if (url.includes("openalex.org")) {
          return json(
            work({
              doi: "https://doi.org/10.1/journal",
              publication_year: 2021,
              primary_location: { source: { display_name: "Some Journal" } },
            }),
          );
        }
        return json({}, 404);
      });
      expect(result.identity).toBe("found");
      expect(result.accuracy.status).toBe("matches");
      expect(result.source?.provider).toBe("arxiv");
    });

    it("never lets an arXiv failure block not_found", async () => {
      const { result } = await run(withId, (url) =>
        url.includes("export.arxiv.org") ? new Response("boom", { status: 503 }) : json({}, 404),
      );
      expect(result.identity).toBe("not_found");
      expect(result.requiredProviders).toEqual(["openalex", "crossref"]);
      expect(result.providerOutcomes.map((outcome) => outcome.provider)).toEqual([
        "openalex",
        "crossref",
      ]);
      expect(result.providerFailures).toEqual([
        expect.objectContaining({ provider: "arxiv", required: false }),
      ]);
    });

    it("does not accept another paper that owns the cited id", async () => {
      const { result } = await run(withId, (url) => {
        if (url.includes("openalex.org/works/")) {
          return json(
            work({ display_name: "Sector rotation by factor model", authorships: [] }),
          );
        }
        if (url.includes("openalex.org")) return json({ results: [] });
        return url.includes("export.arxiv.org") ? new Response("<feed></feed>") : json({}, 404);
      });
      expect(result.identity).toBe("not_found");
    });

    it("stays lookup_failed when OpenAlex fails and nothing matches (R9)", async () => {
      const { result } = await run(withId, (url) => {
        if (url.includes("openalex.org")) return new Response("boom", { status: 503 });
        return url.includes("export.arxiv.org") ? new Response("<feed></feed>") : json({}, 404);
      });
      expect(result.identity).toBe("lookup_failed");
      expect(result.providerOutcomes).toContainEqual({ provider: "openalex", status: "failed" });
    });
  });

  it("excludes Semantic Scholar when no key is configured", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 404 }));
    const result = await resolveReference(reference, {
      fetchImpl,
      pacer: new Pacer({ openalex: 0, crossref: 0, arxiv: 0 }),
      env: {},
    });
    expect(result.providerOutcomes.map((outcome) => outcome.provider)).not.toContain("s2");
  });

  it("returns not_checked for unreadable references", async () => {
    const result = await resolveReference(
      { title: undefined, authors: [], readable: false },
      { providers: ["openalex"], fetchImpl: vi.fn() },
    );
    expect(result.identity).toBe("not_checked");
    expect(result.providerOutcomes).toEqual([]);
  });
});
