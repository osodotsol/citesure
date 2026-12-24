import { describe, expect, it, vi } from "vitest";
import {
  ABSTRACT_QUOTAS,
  AbstractRecordSchema,
  collectSplit,
  fetchAbstract,
  type GenuineCase,
} from "@/bench/scripts/lib/abstracts";
import manifest from "@/bench/corpus/refs/manifest.json";
import { Pacer } from "@/lib/resolve/pacer";

const LONG = Array.from({ length: 60 }, (_, index) => `word${index}`);

function item(index: number): GenuineCase {
  return {
    id: `gen-${index}`,
    raw: `Smith, J., & Jones, A. (2020). Paper number ${index} about careful testing. arXiv preprint arXiv:2001.0000${index}.`,
  };
}

/** Fake OpenAlex keyed by arXiv id; `abstracts[id]` is the word list to return. */
function context(abstracts: Record<string, string[] | undefined>) {
  const fetchImpl = vi.fn(async (url: string) => {
    const index = url.match(/2001\.0000(\d)/u)?.[1];
    if (!url.includes("openalex.org/works/") || !index) return new Response("{}", { status: 404 });
    const words = abstracts[`gen-${index}`];
    return new Response(
      JSON.stringify({
        id: `https://openalex.org/W${index}`,
        doi: `https://doi.org/10.48550/arxiv.2001.0000${index}`,
        display_name: `Paper number ${index} about careful testing`,
        authorships: [{ author: { display_name: "Jane Smith" } }],
        publication_year: 2020,
        abstract_inverted_index: words
          ? Object.fromEntries(words.map((word, position) => [word, [position]]))
          : null,
      }),
    );
  });
  const pacer = new Pacer({ openalex: 0, crossref: 0, s2: 0, arxiv: 0 });
  return { fetchImpl, pacer, attempts: 1, env: {} };
}

describe("abstract corpus", () => {
  it("asks for 15 papers and the manifest has enough in each split", () => {
    expect(ABSTRACT_QUOTAS.dev + ABSTRACT_QUOTAS.test).toBe(15);
    expect(manifest.genuine.dev.length).toBeGreaterThanOrEqual(ABSTRACT_QUOTAS.dev);
    expect(manifest.genuine.test.length).toBeGreaterThanOrEqual(ABSTRACT_QUOTAS.test);
  });

  it("builds a valid record and detects edited text", async () => {
    const outcome = await fetchAbstract(item(1), "dev", context({ "gen-1": LONG }));
    if (!("record" in outcome)) throw new Error("expected a record");
    expect(outcome.record.passage.text).toBe(LONG.join(" "));
    expect(outcome.record.split).toBe("dev");
    const edited = structuredClone(outcome.record);
    edited.passage.text += " extra";
    expect(AbstractRecordSchema.safeParse(edited).success).toBe(false);
  });

  it("skips missing and stub abstracts and fills the quota from the next papers", async () => {
    const outcomes = await collectSplit(
      [1, 2, 3, 4, 5].map(item),
      "test",
      2,
      new Set(),
      context({ "gen-2": ["Too", "short"], "gen-3": LONG, "gen-4": LONG, "gen-5": LONG }),
    );
    expect(outcomes.map((outcome) => [outcome.paperId, "record" in outcome])).toEqual([
      ["gen-1", false],
      ["gen-2", false],
      ["gen-3", true],
      ["gen-4", true],
    ]);
  });

  it("does not fetch again when existing files already meet the quota", async () => {
    const stub = context({ "gen-1": LONG, "gen-2": LONG });
    const outcomes = await collectSplit([1, 2].map(item), "dev", 1, new Set(["gen-1"]), stub);
    expect(outcomes).toEqual([]);
    expect(stub.fetchImpl).not.toHaveBeenCalled();
  });
});
