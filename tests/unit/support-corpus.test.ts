import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSupportCorpus } from "@/bench/scripts/lib/support-cases";

const { cases, abstracts } = loadSupportCorpus(path.resolve(__dirname, "..", ".."));

describe("support-label corpus", () => {
  it("has the agreed number of cases per label, split evenly", () => {
    const count = (label: string, split: string) =>
      cases.filter((item) => item.label === label && item.split === split).length;
    for (const split of ["dev", "test"]) {
      expect(count("supported", split)).toBe(5);
      expect(count("partially_supported", split)).toBe(4);
      expect(count("not_confirmed", split)).toBe(5);
      expect(count("contradicted", split)).toBe(3);
    }
  });

  it("has unique ids that agree with the split and label", () => {
    expect(new Set(cases.map((item) => item.id)).size).toBe(cases.length);
    for (const item of cases) {
      const [prefix, split] = item.id.split("-");
      expect(split).toBe(item.split);
      expect(item.label.startsWith(prefix)).toBe(true);
    }
  });

  it("uses every abstract", () => {
    expect(new Set(cases.map((item) => item.paperId))).toEqual(new Set(abstracts.keys()));
  });
});
