import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseLabelReview,
  REVIEW_DISCLAIMER,
  reviewStatement,
  type ReviewAnswer,
} from "@/bench/scripts/lib/label-review";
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

describe("review wording", () => {
  it("states the ticked result in the README", () => {
    expect(fs.readFileSync(path.join(root, "README.md"), "utf8")).toContain(
      reviewStatement(parseLabelReview(sheet)),
    );
  });

  const answers = (agree: number, disagree: number, open = 0) =>
    new Map<string, ReviewAnswer>(
      [
        ...Array<ReviewAnswer>(agree).fill("agree"),
        ...Array<ReviewAnswer>(disagree).fill("disagree"),
        ...Array<ReviewAnswer>(open).fill("unreviewed"),
      ].map((answer, index) => [String(index), answer]),
    );

  it("gives the author's counts and the disclaimer once every case is ticked", () => {
    expect(reviewStatement(answers(19, 1))).toBe(
      "20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification.",
    );
  });

  it("never claims a finished review while boxes are blank", () => {
    expect(reviewStatement(answers(0, 0, 20))).toBe("Author review incomplete: 0 of 20 cases ticked.");
    expect(reviewStatement(answers(18, 1, 1))).toContain("19 of 20");
    expect(reviewStatement(new Map())).toContain("incomplete");
  });

  it.each([
    "README.md",
    "docs/LABEL-REVIEW.md",
    "app/(pages)/proof/page.tsx",
    "app/(pages)/how-it-works/page.tsx",
    "components/proof-misses.ts",
    "bench/scripts/judge-bench.ts",
    "bench/scripts/lib/judge-metrics.ts",
  ])("%s uses counts that match the ticks, and never says verified or independent", (file) => {
    const statement = reviewStatement(parseLabelReview(sheet));
    // Quoted abstracts are other people's words, so they are skipped. JSX wraps
    // sentences over lines, so whitespace is collapsed before matching.
    const text = fs
      .readFileSync(path.join(root, file), "utf8")
      .replace(/^>.*$/gmu, "")
      .replace(/\s+/gu, " ");
    const claims = /reviewed by|\d+ (?:dis)?agreed/iu;
    expect(text.replaceAll(statement, "")).not.toMatch(claims);
    expect(text.replaceAll(REVIEW_DISCLAIMER, "")).not.toMatch(
      /(?:human|author|label|review)[^.]{0,80}\b(?:verified|independent)|\b(?:verified|independent)[^.]{0,80}(?:human|author|label|review)/iu,
    );
  });
});
