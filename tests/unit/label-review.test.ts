import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseLabelReview } from "@/bench/scripts/lib/label-review";
import { loadSupportCorpus } from "@/bench/scripts/lib/support-cases";

const root = path.resolve(__dirname, "..", "..");
const sheet = fs.readFileSync(path.join(root, "docs", "LABEL-REVIEW.md"), "utf8");
const { cases, abstracts } = loadSupportCorpus(root);
const section = (agree: string, disagree: string) =>
  `# Title\n\n## sup-dev-01\n\n- [${agree}] Agree\n- [${disagree}] Disagree. Correct label:\n`;

describe("parseLabelReview", () => {
  it("reads agree, disagree and untouched boxes", () => {
    expect(parseLabelReview(section("x", " ")).get("sup-dev-01")).toBe("agree");
    expect(parseLabelReview(section(" ", "X")).get("sup-dev-01")).toBe("disagree");
    expect(parseLabelReview(section(" ", " ")).get("sup-dev-01")).toBe("unreviewed");
  });

  it("rejects two ticks, missing boxes and repeated cases", () => {
    expect(() => parseLabelReview(section("x", "x"))).toThrow(/both boxes/u);
    expect(() => parseLabelReview("## sup-dev-01\n\n- [ ] Agree\n")).toThrow(/missing/u);
    expect(() => parseLabelReview(section(" ", " ") + section(" ", " "))).toThrow(/twice/u);
  });
});

describe("docs/LABEL-REVIEW.md", () => {
  const byId = new Map(cases.map((item) => [item.id, item]));

  it("covers 20 cases, 10 per split, with every label", () => {
    const reviewed = [...parseLabelReview(sheet).keys()].map((id) => byId.get(id));
    expect(reviewed).toHaveLength(20);
    expect(reviewed.filter((item) => item?.split === "dev")).toHaveLength(10);
    expect(reviewed.filter((item) => item?.split === "test")).toHaveLength(10);
    expect(new Set(reviewed.map((item) => item?.label)).size).toBe(4);
  });

  it("shows each case's own claim and label, with text copied exactly from its abstract", () => {
    for (const block of sheet.split(/^## (?=(?:sup|par|not|con)-)/mu).slice(1)) {
      const item = byId.get(block.split("\n", 1)[0].trim());
      if (!item) throw new Error("unknown case in the review sheet");
      expect(block).toContain(`**Claim:** ${item.claim}`);
      expect(block).toContain(`\`${item.label}\``);
      const quotes = [...block.matchAll(/^> (.+)$/gmu)].map((match) => match[1].trim());
      expect(quotes.length).toBeGreaterThan(0);
      for (const quote of quotes) {
        expect(abstracts.get(item.paperId)?.passage.text).toContain(quote);
      }
    }
  });
});
