import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildSplitReport,
  countRequests,
  judgeValidity,
  shuffleCases,
  summarizeAttempts,
  summarizeJudged,
  type JudgeCaseResult,
} from "@/bench/scripts/lib/judge-metrics";
import { runJudgeCases } from "@/bench/scripts/lib/judge-run";
import { loadSupportCorpus } from "@/bench/scripts/lib/support-cases";
import { fakeGemini } from "./judge-helpers";

const result = (overrides: Partial<JudgeCaseResult> = {}): JudgeCaseResult => ({
  id: "sup-dev-01",
  paperId: "gen-dev-01",
  expected: "supported",
  modelLabel: "supported",
  final: "supported",
  quotes: { returned: 1, dropped: 0 },
  ...overrides,
});

describe("summarizeJudged", () => {
  const summary = summarizeJudged([
    result(),
    result({ final: "not_confirmed", downgradedBy: "R4", quotes: { returned: 1, dropped: 1 } }),
    result({ expected: "contradicted" }),
    result({ expected: "contradicted", final: "couldnt_check", modelLabel: null, quotes: { returned: 0, dropped: 0 } }),
  ]);

  it("counts n/N per label, with failures counted as wrong", () => {
    expect(summary.correct).toBe("1/4");
    expect(summary.correctPerLabel).toEqual({
      supported: "1/2",
      partially_supported: "0/0",
      not_confirmed: "0/0",
      contradicted: "0/2",
    });
    expect(summary.supportedShownCorrectly).toBe("1/2");
  });

  it("builds the confusion matrix and the quote drop rate", () => {
    expect(summary.confusion.supported).toMatchObject({ supported: 1, not_confirmed: 1 });
    expect(summary.confusion.contradicted).toMatchObject({ supported: 1, couldnt_check: 1 });
    expect(summary.downgradedByQuoteChecks).toBe(1);
    expect(summary.quotes).toEqual({ returned: 3, dropped: 1, rate: 1 / 3 });
  });
});

describe("validity", () => {
  it("counts a batch of four as failed when any case has no result", () => {
    const failed = result({ final: "couldnt_check" });
    expect(countRequests([failed, failed, result(), result(), result()])).toEqual({
      requests: 2,
      failed: 1,
    });
  });

  it("needs a key, at least one request, and at most 20% failures", () => {
    expect(judgeValidity(true, 5, 1).valid).toBe(true);
    expect(judgeValidity(true, 5, 2).valid).toBe(false);
    expect(judgeValidity(false, 5, 0).valid).toBe(false);
    expect(judgeValidity(true, 0, 0).valid).toBe(false);
  });
});

describe("buildSplitReport", () => {
  it("keeps author-agreed cases apart and lists disagreements", () => {
    const report = buildSplitReport(
      [result({ id: "a" }), result({ id: "b", final: "not_confirmed" }), result({ id: "c" })],
      new Map([["a", "agree"], ["b", "disagree"], ["c", "unreviewed"]]),
      true,
    );
    expect(report.authorAgreed.correct).toBe("1/1");
    expect(report.rest.correct).toBe("1/2");
    expect(report.all.correct).toBe("2/3");
    expect(report.authorDisagreed).toEqual(["b"]);
  });
});

describe("summarizeAttempts", () => {
  it("counts each failure cause per model", () => {
    const failed = { model: "gemini-a", ok: false, ms: 1 };
    expect(
      summarizeAttempts([
        { ...failed, kind: "overloaded", status: 503 },
        { ...failed, kind: "overloaded", status: 503 },
        { ...failed, kind: "timeout" },
        { model: "gemini-b", ok: true, ms: 1 },
      ]),
    ).toEqual({
      "gemini-a": { tries: 3, failed: 3, causes: { "overloaded (503)": 2, timeout: 1 } },
      "gemini-b": { tries: 1, failed: 0, causes: {} },
    });
  });
});

describe("shuffleCases", () => {
  it("is repeatable and never sends a batch with only one label", () => {
    const { cases } = loadSupportCorpus(path.resolve(__dirname, "..", ".."));
    for (const split of ["dev", "test"]) {
      const ordered = shuffleCases(cases.filter((item) => item.split === split));
      expect(shuffleCases([...ordered].reverse())).toEqual(ordered);
      for (let index = 0; index + 4 <= ordered.length; index += 4) {
        const labels = ordered.slice(index, index + 4).map((item) => item.label);
        expect(new Set(labels).size).toBeGreaterThan(1);
      }
    }
  });
});

describe("runJudgeCases", () => {
  const { cases, abstracts } = loadSupportCorpus(path.resolve(__dirname, "..", ".."));
  const two = cases.filter((item) => ["sup-dev-04", "con-dev-02"].includes(item.id));

  it("applies the quote checks and never sends the case id or label", async () => {
    const { sent, context } = fakeGemini([
      {
        items: [
          {
            checkId: "chk_1",
            label: "supported",
            reason: "Stated.",
            evidence: [
              {
                passageId: "p1",
                sentence: "LoRA mitigates forgetting more than common regularization techniques",
                stance: "supports",
              },
            ],
          },
          {
            checkId: "chk_2",
            label: "contradicted",
            reason: "Reversed.",
            evidence: [{ passageId: "p1", sentence: "LoRA is always worse.", stance: "contradicts" }],
          },
        ],
      },
    ]);
    const results = await runJudgeCases(two, abstracts, context);
    expect(results.map((item) => [item.id, item.modelLabel, item.final])).toEqual([
      ["sup-dev-04", "supported", "supported"],
      ["con-dev-02", "contradicted", "not_confirmed"],
    ]);
    expect(results[1]).toMatchObject({ downgradedBy: "R4", quotes: { returned: 1, dropped: 1 } });
    expect(results[1].modelQuotes).toMatchObject([{ sentence: "LoRA is always worse.", stance: "contradicts" }]);
    for (const item of two) {
      expect(sent[0].input).not.toContain(item.id);
      expect(sent[0].input).not.toContain(item.rationale);
    }
  });

  it("records a missing key as couldnt_check for every case", async () => {
    const results = await runJudgeCases(two, abstracts, { env: {} });
    expect(results.map((item) => [item.final, item.errorCode])).toEqual([
      ["couldnt_check", "F15"],
      ["couldnt_check", "F15"],
    ]);
  });
});
