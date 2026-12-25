import { describe, expect, it } from "vitest";
import { buildReportData, evidenceLine } from "@/components/report-data";
import type { Check } from "@/lib/model";
import { readRealSamples } from "@/lib/real-samples";
import { makeCheck, makePassage } from "./helpers";

const planted = readRealSamples().find((item) => item.planted)!;

describe("evidenceLine", () => {
  it("names only the sources, day and model in the saved run", () => {
    expect(evidenceLine(planted.checks)).toBe(
      "Abstracts from OpenAlex, retrieved 24 Dec 2026 UTC. Judged by gemini-3.5-flash-lite. Full text not checked.",
    );
  });
  it("lists each source and model once, and a range when the days differ", () => {
    const check = (provider: "arxiv" | "crossref", retrievedAt: string, judgeModel: string): Check =>
      makeCheck({ passages: [{ ...makePassage(), provider, retrievedAt }], judgeModel });
    expect(
      evidenceLine([
        check("crossref", "2026-12-25T00:10:00.000Z", "model-a"),
        check("arxiv", "2026-12-24T23:50:00.000Z", "model-b"),
        check("crossref", "2026-12-25T00:20:00.000Z", "model-a"),
      ]),
    ).toBe("Abstracts from Crossref and arXiv, retrieved 24 Dec 2026 to 25 Dec 2026 UTC. Judged by model-a and model-b. Full text not checked.");
  });
  it("claims no source or judge when nothing was read", () => {
    expect(evidenceLine([makeCheck({ passages: [], judgeModel: undefined })])).toBe("No abstract was read. Full text not checked.");
  });
});

describe("buildReportData", () => {
  it("is JSON with every check, and says when the run is partial", () => {
    const generatedAt = "2026-12-25T12:00:00.000Z";
    const whole = JSON.parse(buildReportData(planted.parse, planted.checks, { run: { planned: planted.checks.length }, label: planted.label, generatedAt }));
    expect(whole).toMatchObject({ label: planted.label, generatedAt, partial: false, checks: planted.checks });
    const cut = JSON.parse(buildReportData(planted.parse, planted.checks.slice(0, 1), { run: { planned: 5, cancelled: true }, generatedAt }));
    expect(cut).toMatchObject({ partial: true, partialReasons: ["The run was cancelled: 1 of 5 citations have a result."] });
  });
});
