import { describe, expect, it } from "vitest";
import type { JudgeOutcome, Judgment } from "@/lib/judge";
import { formatSupport } from "@/lib/presentation";
import type { ResolveResult } from "@/lib/resolve";
import { assembleCheck, type AssembleInput } from "@/lib/rules/assemble";
import { SUPPORT_QUOTE_TEXT, makeCheck, makePassage } from "./helpers";

const found: ResolveResult = {
  identity: "found",
  source: makeCheck().source,
  accuracy: { status: "matches", differs: [] },
  providerOutcomes: [{ provider: "openalex", status: "matched" }],
};
const unfound = (
  identity: ResolveResult["identity"],
  overrides: Partial<ResolveResult> = {},
): ResolveResult => ({
  identity,
  accuracy: { status: "not_applicable", differs: [] },
  providerOutcomes: [
    { provider: "openalex", status: "no_match" },
    { provider: "crossref", status: "no_match" },
  ],
  ...overrides,
});
const abstract = { passages: [makePassage()], evidenceScope: "abstract_only" as const };
const judged = (label: Judgment["label"], sentence = SUPPORT_QUOTE_TEXT): JudgeOutcome => ({
  status: "judged",
  judgment: {
    label,
    reason: "Because.",
    quotes: [
      {
        passageId: "psg_1",
        sentence,
        stance: label === "contradicted" ? "contradicts" : "supports",
      },
    ],
    model: "gemini-test",
    promptVersion: "judge-v1",
  },
});
const assemble = (overrides: Partial<AssembleInput> = {}) =>
  assembleCheck({
    id: "chk_1",
    claimId: "clm_1",
    referenceId: "ref_1",
    resolved: found,
    evidence: abstract,
    judged: judged("supported"),
    ...overrides,
  });

describe("assembleCheck: found papers with a judgment", () => {
  it.each([
    ["supported", "matches", "looks_fine"],
    ["supported", "minor_differences", "looks_fine"],
    ["partially_supported", "matches", "review"],
    ["not_confirmed", "matches", "review"],
    ["contradicted", "matches", "needs_attention"],
    ["supported", "differs", "needs_attention"],
  ] as const)("%s with accuracy %s gives %s", (label, status, attention) => {
    const { check } = assemble({
      resolved: { ...found, accuracy: { status, differs: status === "differs" ? ["year"] : [] } },
      judged: judged(label),
    });
    expect(check).toMatchObject({ stage: "done", attention, support: { label } });
    expect(check.error).toBeUndefined();
  });

  it("R1/R4: an unverified quote removes the verdict and is counted", () => {
    const { check, quoteStats } = assemble({ judged: judged("contradicted", "An invented sentence.") });
    expect(check.support).toMatchObject({ label: "not_confirmed", downgradedBy: "R4", quotes: [] });
    expect(check.attention).toBe("review");
    expect(quoteStats).toEqual({ returned: 1, dropped: 1 });
  });
});

describe("assembleCheck: no verdict without a found paper and readable text", () => {
  it.each([
    ["not_found", {}, "done", "needs_attention"],
    ["ambiguous", { candidates: [makeCheck().source!, makeCheck().source!] }, "done", "review"],
    ["not_checked", { providerOutcomes: [] }, "done", "couldnt_check"],
    [
      "lookup_failed",
      { providerOutcomes: [{ provider: "openalex", status: "failed" }] },
      "couldnt_check",
      "couldnt_check",
    ],
  ] as const)("R2: %s cannot carry a judgment", (identity, overrides, stage, attention) => {
    const { check } = assemble({
      resolved: unfound(identity, overrides as Partial<ResolveResult>),
    });
    expect(check).toMatchObject({
      stage,
      attention,
      evidenceScope: "none",
      passages: [],
      support: { label: "cannot_assess", downgradedBy: "R2" },
    });
  });

  it("R3: metadata only cannot carry a judgment and offers no Retry (F10)", () => {
    const { check } = assemble({ evidence: { passages: [], evidenceScope: "metadata_only" } });
    expect(check).toMatchObject({
      stage: "done",
      attention: "couldnt_check",
      support: { label: "cannot_assess", downgradedBy: "R3" },
    });
    expect(check.error).toBeUndefined();
  });

  it("R9: a failed required database cannot become not_found", () => {
    const resolved = unfound("not_found", {
      providerOutcomes: [
        { provider: "openalex", status: "failed" },
        { provider: "crossref", status: "no_match" },
      ],
    });
    expect(() => assemble({ resolved, judged: undefined })).toThrow(/R9/u);
  });
});

describe("assembleCheck: failures (R5)", () => {
  it.each(["F15", "F16"])("AI failure %s becomes couldnt_check with Retry", (code) => {
    const { check } = assemble({
      judged: { status: "failed", error: { code, retryable: true } },
    });
    expect(check).toMatchObject({
      stage: "couldnt_check",
      attention: "couldnt_check",
      support: { label: "cannot_assess", quotes: [] },
      error: { code, retryable: true },
    });
    expect(formatSupport(check).value).toBe("Can’t assess — the AI check didn’t finish");
  });

  it("a missing judgment for readable text is a failure, not a verdict", () => {
    expect(assemble({ judged: undefined }).check.error?.code).toBe("F16");
  });

  it("still flags wrong reference details when the AI fails", () => {
    const { check } = assemble({
      resolved: { ...found, accuracy: { status: "differs", differs: ["authors"] } },
      judged: { status: "failed", error: { code: "F15", retryable: true } },
    });
    expect(check).toMatchObject({ stage: "couldnt_check", attention: "needs_attention" });
  });

  it("a database failure while fetching the abstract offers Retry", () => {
    const { check } = assemble({
      evidence: {
        passages: [],
        evidenceScope: "metadata_only",
        error: { code: "F14", retryable: true },
      },
      judged: undefined,
    });
    expect(check).toMatchObject({ stage: "couldnt_check", error: { code: "F14" } });
  });
});

describe("assembleCheck: shared claims and references", () => {
  it("R7: two references for one claim keep separate verdicts", () => {
    const first = assemble().check;
    const second = assemble({ id: "chk_2", referenceId: "ref_2", judged: judged("contradicted") }).check;
    expect([first.support.label, second.support.label]).toEqual(["supported", "contradicted"]);
  });

  it("R8: one reference for two claims shares identity and accuracy only", () => {
    const first = assemble().check;
    const second = assemble({ id: "chk_2", claimId: "clm_2", judged: judged("not_confirmed") }).check;
    expect(second.identity).toBe(first.identity);
    expect(second.accuracy).toEqual(first.accuracy);
    expect(second.support.label).not.toBe(first.support.label);
  });
});
