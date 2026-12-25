import path from "node:path";
import { describe, expect, it } from "vitest";
import { finalMisses } from "@/components/proof-misses";
import { readFinalRuns } from "@/scripts/lib/evidence-numbers";

const root = path.resolve(__dirname, "..", "..");

describe("finalMisses", () => {
  it("lists the final run's misses under both label versions, each once and in plain words", () => {
    const misses = finalMisses(root);
    const ids = misses.map(({ id }) => id);
    expect(ids).toEqual(expect.arrayContaining(readFinalRuns(root).flatMap((run) => run.misses.map(({ id }) => id))));
    // The author's label for this case is partially supported; the judge said supported.
    expect(ids).toContain("sup-dev-03");
    expect(new Set(ids).size).toBe(ids.length);
    for (const { sentence } of misses) expect(sentence).toMatch(/^It .+\.$/u);
  });

  it("falls back to the file's own words for a case without a sentence, and drops nothing", () => {
    const [report] = readFinalRuns(root);
    const added = { ...report, misses: [{ id: "fab-test-01", split: "test" as const, what: "fabricated reference not flagged" }] };
    expect(finalMisses(root, [added])).toEqual([
      { id: "fab-test-01", split: "test", sentence: "fabricated reference not flagged." },
    ]);
  });
});
