import { describe, expect, it, vi } from "vitest";
import type { SourceRecord } from "@/lib/model";
import { getEvidenceForSource } from "@/lib/evidence";
import { rebuildOpenAlexAbstract, stripJats } from "@/lib/evidence/text";
import { Pacer } from "@/lib/resolve/pacer";

const source: SourceRecord = {
  id: "src_1",
  provider: "openalex",
  providerId: "W1",
  url: "https://openalex.org/W1",
  title: "Attention is all you need",
  authors: ["Ashish Vaswani"],
  year: 2017,
  score: { title: 1, authorOverlap: 1, yearDelta: 0 },
};

function context(fetchImpl: ReturnType<typeof vi.fn>) {
  return {
    fetchImpl,
    pacer: new Pacer({ openalex: 0, crossref: 0, s2: 0, arxiv: 0 }),
    env: {},
  };
}

describe("evidence text", () => {
  it("rebuilds an OpenAlex inverted index", () => {
    expect(
      rebuildOpenAlexAbstract({
        This: [0],
        is: [1],
        a: [2],
        test: [3],
      }),
    ).toBe("This is a test");
    expect(rebuildOpenAlexAbstract(undefined)).toBeUndefined();
    expect(rebuildOpenAlexAbstract({})).toBeUndefined();
  });

  it("strips JATS tags and entities", () => {
    expect(
      stripJats(
        "<jats:p>Hello &lt;world&gt;, this is &amp; a &quot;test&quot;.</jats:p>",
      ),
    ).toBe('Hello <world>, this is & a "test".');
  });
});

describe("getEvidenceForSource", () => {
  it("returns none when there is no source", async () => {
    await expect(getEvidenceForSource(undefined)).resolves.toEqual({
      passages: [],
      evidenceScope: "none",
    });
  });

  it("rebuilds an OpenAlex abstract", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: "https://openalex.org/W1",
          abstract_inverted_index: {
            Attention: [0],
            is: [1],
            all: [2],
            you: [3],
            need: [4],
          },
        }),
        { status: 200 },
      ),
    );
    const result = await getEvidenceForSource(source, context(fetchImpl));
    expect(result.evidenceScope).toBe("abstract_only");
    expect(result.passages).toHaveLength(1);
    expect(result.passages[0]).toMatchObject({
      kind: "abstract",
      provider: "openalex",
      text: "Attention is all you need",
      sourceId: source.id,
    });
  });

  it("falls back to Semantic Scholar when OpenAlex has no abstract", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "https://openalex.org/W1" }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ abstract: "A Semantic Scholar abstract.", url: "https://semanticscholar.org/paper/1" }), {
          status: 200,
        }),
      );
    const result = await getEvidenceForSource(source, {
      ...context(fetchImpl),
      env: { S2_API_KEY: "test-key" },
    });
    expect(result.evidenceScope).toBe("abstract_only");
    expect(result.passages[0]?.provider).toBe("s2");
    expect(result.passages[0]?.text).toBe("A Semantic Scholar abstract.");
  });

  it("falls back to arXiv when OpenAlex and S2 have no abstract", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "https://openalex.org/W1" }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          `<feed><entry><id>https://arxiv.org/abs/1706.03762</id><summary>An arXiv abstract.</summary></entry></feed>`,
          { status: 200 },
        ),
      );
    const result = await getEvidenceForSource(
      {
        ...source,
        provider: "arxiv",
        providerId: "1706.03762",
        url: "https://arxiv.org/abs/1706.03762",
      },
      context(fetchImpl),
    );
    expect(result.evidenceScope).toBe("abstract_only");
    expect(result.passages[0]?.provider).toBe("arxiv");
    expect(result.passages[0]?.text).toBe("An arXiv abstract.");
  });

  it("falls back to Crossref and strips JATS", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "https://openalex.org/W1" }), { status: 200 }))
      .mockResolvedValueOnce(new Response("<feed></feed>", { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            message: {
              abstract: "<jats:p>A Crossref abstract.</jats:p>",
              URL: "https://doi.org/10.1/x",
            },
          }),
          { status: 200 },
        ),
      );
    const result = await getEvidenceForSource(
      { ...source, doi: "10.1/x" },
      { ...context(fetchImpl), attempts: 1 },
    );
    expect(result.evidenceScope).toBe("abstract_only");
    expect(result.passages[0]?.provider).toBe("crossref");
    expect(result.passages[0]?.text).toBe("A Crossref abstract.");
  });

  it("asks OpenAlex for the arXiv DOI of an arXiv source", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      expect(url).toBe("https://api.openalex.org/works/doi:10.48550/arXiv.1706.03762");
      return new Response(JSON.stringify({ abstract_inverted_index: { Attention: [0] } }));
    });
    const result = await getEvidenceForSource(
      { ...source, provider: "arxiv", providerId: "1706.03762", url: "https://arxiv.org/abs/1706.03762" },
      context(fetchImpl),
    );
    expect(result.passages[0]?.text).toBe("Attention");
  });

  describe("title-search fallbacks", () => {
    const replies = (title: string) => async (url: string) => {
      if (url.includes("openalex.org/works?")) {
        return new Response(
          JSON.stringify({ results: [{ display_name: title, abstract_inverted_index: { OpenAlex: [0] } }] }),
        );
      }
      if (url.includes("semanticscholar.org")) {
        return new Response(JSON.stringify({ data: [{ title, abstract: "S2" }] }));
      }
      if (url.includes("export.arxiv.org")) {
        return new Response(
          `<feed><title>Query</title><entry><title>${title}</title><summary>arXiv</summary></entry></feed>`,
        );
      }
      return new Response(JSON.stringify({ message: { items: [{ title: [title], abstract: "Crossref" }] } }));
    };
    // No DOI, no arXiv id, not an OpenAlex record: every provider must search by title.
    const untraceable: SourceRecord = { ...source, provider: "crossref", url: "https://example.org" };
    const env = { S2_API_KEY: "test-key" };

    it("never uses the abstract of a different paper", async () => {
      const fetchImpl = vi.fn(replies("Attention is not all you need in vision"));
      const result = await getEvidenceForSource(untraceable, { ...context(fetchImpl), env });
      expect(fetchImpl).toHaveBeenCalledTimes(4);
      expect(result).toEqual({ passages: [], evidenceScope: "metadata_only" });
    });

    it("uses the abstract when the titles agree", async () => {
      for (const provider of ["openalex", "s2", "arxiv", "crossref"] as const) {
        const host = { openalex: "openalex", s2: "semanticscholar", arxiv: "arxiv", crossref: "crossref" }[provider];
        const reply = replies("Attention Is All You Need");
        const fetchImpl = vi.fn(async (url: string) =>
          url.includes(`${host}.org`) ? reply(url) : new Response("{}", { status: 404 }),
        );
        const result = await getEvidenceForSource(untraceable, { ...context(fetchImpl), env });
        expect(result.passages[0]?.provider).toBe(provider);
      }
    });
  });

  it("reports a retryable error when a database failed and no text was found (R5)", async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      new Response("{}", { status: url.includes("openalex.org") ? 429 : 404 }),
    );
    const result = await getEvidenceForSource(source, { ...context(fetchImpl), attempts: 1 });
    expect(result).toEqual({
      passages: [],
      evidenceScope: "metadata_only",
      error: { code: "F14", retryable: true },
    });
  });

  it("returns metadata_only when no provider has an abstract", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const result = await getEvidenceForSource(source, context(fetchImpl));
    expect(result).toEqual({ passages: [], evidenceScope: "metadata_only" });
  });
});
