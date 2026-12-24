import { describe, expect, it } from "vitest";
import { checkInvariants } from "@/lib/rules/invariants";
import type { Check } from "@/lib/model";
import { ABSTRACT_TEXT, makeCheck, makePassage, makeQuote } from "./helpers";

const noQuotes = { quotes: [] };
const cannotAssess = { label: "cannot_assess" as const, reason: "No readable text.", quotes: [] };
const notApplicable = { status: "not_applicable" as const, differs: [] };
const allNoMatch = [
  { provider: "openalex" as const, status: "no_match" as const },
  { provider: "crossref" as const, status: "no_match" as const },
];

type RuleCase = {
  name: string;
  check: Check;
  rule: "R1" | "R2" | "R3" | "R4" | "R9";
  code: string;
};

const cases: RuleCase[] = [
  // R1
  {
    name: "R1: supported without any quote",
    check: makeCheck({ support: { label: "supported", reason: "r", ...noQuotes } }),
    rule: "R1",
    code: "R1_NO_VERIFIED_QUOTE",
  },
  {
    name: "R1: partially_supported with only a contradicting quote",
    check: makeCheck({
      support: {
        label: "partially_supported",
        reason: "r",
        quotes: [makeQuote({ stance: "contradicts" })],
      },
    }),
    rule: "R1",
    code: "R1_STANCE",
  },
  {
    name: "R1: contradicted with only a supports quote",
    check: makeCheck({
      support: {
        label: "contradicted",
        reason: "r",
        quotes: [makeQuote({ stance: "supports" })],
      },
    }),
    rule: "R1",
    code: "R1_STANCE",
  },
  {
    name: "R1: supported with metadata_only scope",
    check: makeCheck({
      evidenceScope: "metadata_only",
      passages: [],
      support: { label: "supported", reason: "r", quotes: [makeQuote()] },
    }),
    rule: "R1",
    code: "R1_SCOPE",
  },
  {
    name: "R1: supported with identity ambiguous",
    check: makeCheck({
      identity: "ambiguous",
      accuracy: notApplicable,
      support: { label: "supported", reason: "r", quotes: [makeQuote()] },
    }),
    rule: "R1",
    code: "R1_IDENTITY_NOT_FOUND",
  },

  // R2
  {
    name: "R2: identity not_found with a support verdict",
    check: makeCheck({
      identity: "not_found",
      accuracy: notApplicable,
      evidenceScope: "none",
      passages: [],
      support: { label: "supported", reason: "r", quotes: [] },
      providerOutcomes: allNoMatch,
    }),
    rule: "R2",
    code: "R2_SUPPORT_NOT_CANNOT_ASSESS",
  },
  {
    name: "R2: identity lookup_failed with accuracy matches",
    check: makeCheck({
      identity: "lookup_failed",
      accuracy: { status: "matches", differs: [] },
      evidenceScope: "none",
      passages: [],
      support: cannotAssess,
      providerOutcomes: [{ provider: "openalex", status: "failed" }],
    }),
    rule: "R2",
    code: "R2_ACCURACY_NOT_APPLICABLE",
  },

  // R3
  {
    name: "R3: metadata_only with supported label",
    check: makeCheck({
      evidenceScope: "metadata_only",
      passages: [],
      support: { label: "supported", reason: "r", quotes: [] },
    }),
    rule: "R3",
    code: "R3_SUPPORT_NOT_CANNOT_ASSESS",
  },
  {
    name: "R3: scope none with not_confirmed",
    check: makeCheck({
      evidenceScope: "none",
      passages: [],
      support: { label: "not_confirmed", reason: "r", quotes: [] },
    }),
    rule: "R3",
    code: "R3_SUPPORT_NOT_CANNOT_ASSESS",
  },

  // R4
  {
    name: "R4: quote text differs from the passage slice",
    check: makeCheck({
      support: {
        label: "supported",
        reason: "r",
        quotes: [makeQuote({ text: "based solely on attention mechanisms!!" })],
      },
    }),
    rule: "R4",
    code: "R4_QUOTE_UNVERIFIED",
  },
  {
    name: "R4: quote points at a missing passage",
    check: makeCheck({
      support: {
        label: "supported",
        reason: "r",
        quotes: [{ ...makeQuote(), passageId: "psg_missing" }],
      },
    }),
    rule: "R4",
    code: "R4_QUOTE_PASSAGE_MISSING",
  },
  {
    name: "R4: paraphrase that is not a substring",
    check: makeCheck({
      passages: [makePassage({ text: ABSTRACT_TEXT })],
      support: {
        label: "supported",
        reason: "r",
        quotes: [{ passageId: "psg_1", start: 0, end: 23, text: "We introduce a novel", stance: "supports" }],
      },
    }),
    rule: "R4",
    code: "R4_QUOTE_UNVERIFIED",
  },

  // R9
  {
    name: "R9: not_found with a failed provider outcome",
    check: makeCheck({
      identity: "not_found",
      accuracy: notApplicable,
      evidenceScope: "none",
      passages: [],
      support: cannotAssess,
      providerOutcomes: [
        { provider: "openalex", status: "no_match" },
        { provider: "crossref", status: "failed" },
      ],
    }),
    rule: "R9",
    code: "R9_NOT_FOUND_WITH_FAILED",
  },
  {
    name: "R9: not_found with no provider outcomes",
    check: makeCheck({
      identity: "not_found",
      accuracy: notApplicable,
      evidenceScope: "none",
      passages: [],
      support: cannotAssess,
      providerOutcomes: [],
    }),
    rule: "R9",
    code: "R9_NOT_FOUND_NO_OUTCOMES",
  },
  {
    name: "R9: not_found while a provider matched",
    check: makeCheck({
      identity: "not_found",
      accuracy: notApplicable,
      evidenceScope: "none",
      passages: [],
      support: cannotAssess,
      providerOutcomes: [{ provider: "openalex", status: "matched" }],
    }),
    rule: "R9",
    code: "R9_NOT_FOUND_WITH_MATCH",
  },
  {
    name: "R9: not_found with only an optional provider answering",
    check: makeCheck({
      identity: "not_found",
      accuracy: notApplicable,
      evidenceScope: "none",
      passages: [],
      support: cannotAssess,
      providerOutcomes: [{ provider: "arxiv", status: "no_match" }],
    }),
    rule: "R9",
    code: "R9_NOT_FOUND_NO_REQUIRED_OUTCOME",
  },
  {
    name: "R9: not_found when Crossref was never asked",
    check: makeCheck({
      identity: "not_found",
      accuracy: notApplicable,
      evidenceScope: "none",
      passages: [],
      support: cannotAssess,
      providerOutcomes: [{ provider: "openalex", status: "no_match" }],
    }),
    rule: "R9",
    code: "R9_NOT_FOUND_NO_REQUIRED_OUTCOME",
  },
  {
    name: "R9: lookup_failed with no failed provider outcome",
    check: makeCheck({
      identity: "lookup_failed",
      accuracy: notApplicable,
      evidenceScope: "none",
      passages: [],
      support: cannotAssess,
      providerOutcomes: allNoMatch,
    }),
    rule: "R9",
    code: "R9_LOOKUP_FAILED_NO_FAILED_OUTCOME",
  },
];

describe("checkInvariants", () => {
  it.each(cases)("$name -> $rule ($code)", ({ check, rule, code }) => {
    const violations = checkInvariants(check);
    expect(violations).toContainEqual(expect.objectContaining({ rule, code }));
  });

  it("returns no violations for a valid looks_fine check", () => {
    expect(checkInvariants(makeCheck())).toEqual([]);
  });

  it("returns no violations for a valid not_found check (all providers no_match)", () => {
    const check = makeCheck({
      identity: "not_found",
      accuracy: notApplicable,
      evidenceScope: "none",
      passages: [],
      support: cannotAssess,
      attention: "needs_attention",
      providerOutcomes: allNoMatch,
    });
    expect(checkInvariants(check)).toEqual([]);
  });

  it("returns no violations for a valid lookup_failed check", () => {
    const check = makeCheck({
      stage: "couldnt_check",
      identity: "lookup_failed",
      accuracy: notApplicable,
      evidenceScope: "none",
      passages: [],
      support: cannotAssess,
      attention: "couldnt_check",
      providerOutcomes: [
        { provider: "openalex", status: "no_match" },
        { provider: "crossref", status: "failed" },
      ],
      error: { code: "F13", retryable: true },
    });
    expect(checkInvariants(check)).toEqual([]);
  });

  it("accepts a verified contradicting quote for contradicted", () => {
    const check = makeCheck({
      support: {
        label: "contradicted",
        reason: "r",
        quotes: [makeQuote({ stance: "contradicts" })],
      },
      attention: "needs_attention",
    });
    expect(checkInvariants(check)).toEqual([]);
  });

  it("covers every rule R1, R2, R3, R4, R9", () => {
    expect(new Set(cases.map((c) => c.rule))).toEqual(new Set(["R1", "R2", "R3", "R4", "R9"]));
  });
});
