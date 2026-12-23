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

  it("returns metadata_only when no provider has an abstract", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const result = await getEvidenceForSource(source, context(fetchImpl));
    expect(result).toEqual({ passages: [], evidenceScope: "metadata_only" });
  });
});
