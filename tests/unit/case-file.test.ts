import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildCaseFile, lastClause } from "@/components/case-file-data";
import { readRealSamples } from "@/lib/real-samples";

const root = path.resolve(__dirname, "..", "..");
const planted = readRealSamples().find((item) => item.planted)!;
const textOf = (segments: { text: string }[]) => segments.map(({ text }) => text).join("");

describe("buildCaseFile", () => {
  it("shows the saved result for reference [3], word for word", () => {
    const data = buildCaseFile(planted)!;
    const check = planted.checks.find((item) => item.support.label === "contradicted")!;
    const claim = planted.parse.claims.find((item) => item.id === check.claimId)!;
    expect(textOf(data.sentence)).toBe(claim.text);
    expect(data.sentence.filter((item) => item.highlighted).map((item) => item.text)).toEqual(["[3]"]);
    expect(textOf(data.quote)).toBe(check.support.quotes[0].text);
    expect(check.passages[0].text).toContain(textOf(data.quote));
    expect(data.sourceTitle).toBe(check.source!.title);
    expect(data.rows.map((row) => row.answer)).toEqual(["Yes", "Yes", "Contradicted"]);
    expect(data.attention).toBe("needs_attention");
  });

  it("gives nothing when the run did not catch the reversed sentence", () => {
    const missed = structuredClone(planted);
    for (const check of missed.checks) if (check.support.label === "contradicted") check.support.label = "not_confirmed";
    expect(buildCaseFile(missed)).toBeNull();
    expect(buildCaseFile({ ...planted, planted: undefined })).toBeNull();
  });

  it("highlights the last clause of the quote, or all of it", () => {
    expect(lastClause("As x grows, y falls.")).toEqual([
      { text: "As x grows, ", highlighted: false },
      { text: "y falls.", highlighted: true },
    ]);
    expect(lastClause("Y falls.")).toEqual([{ text: "Y falls.", highlighted: true }]);
  });
});

describe("the saved words are never typed into the page", () => {
  it("keeps them out of the source files", () => {
    const sources = ["components/case-file.tsx", "components/case-file-data.ts", "app/(pages)/page.tsx"].map((file) =>
      fs.readFileSync(path.join(root, file), "utf8"),
    );
    expect(sources.join("\n")).not.toMatch(/federated|fine-tuning|widens|narrows|SLoRA/iu);
  });
});

describe("the animation", () => {
  const css = fs.readFileSync(path.join(root, "components", "case-file.module.css"), "utf8");
  it("changes only transform, opacity and colours, and only when motion is allowed", () => {
    const frames = css.slice(css.indexOf("@keyframes"));
    const moved = new Set([...frames.matchAll(/([\w-]+):/gu)].map(([, name]) => name));
    expect([...moved].sort()).toEqual(["background-color", "opacity", "text-decoration-color", "transform"]);
    const rules = css.slice(0, css.indexOf("@keyframes"));
    expect(rules.indexOf("animation-name")).toBeGreaterThan(rules.indexOf("prefers-reduced-motion: no-preference"));
  });
});
