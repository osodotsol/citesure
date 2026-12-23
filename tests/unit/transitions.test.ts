import { describe, expect, it } from "vitest";
import { checkTransition, type CheckStage } from "@/lib/rules/transitions";
import type { Check } from "@/lib/model";
import { makeCheck } from "./helpers";

const allStages: CheckStage[] = [
  "queued",
  "resolving",
  "evidence",
  "judging",
  "verifying",
  "done",
  "couldnt_check",
  "cancelled",
];

describe("checkTransition: valid transitions", () => {
  const valid: Array<{ name: string; check: Check; to: CheckStage }> = [
    { name: "queued -> resolving", check: makeCheck({ stage: "queued", identity: "not_checked" }), to: "resolving" },
    { name: "queued -> couldnt_check", check: makeCheck({ stage: "queued", identity: "not_checked" }), to: "couldnt_check" },
    { name: "resolving(found) -> evidence", check: makeCheck({ stage: "resolving" }), to: "evidence" },
    { name: "resolving(not_found) -> done", check: makeCheck({ stage: "resolving", identity: "not_found" }), to: "done" },
    { name: "resolving(ambiguous) -> done", check: makeCheck({ stage: "resolving", identity: "ambiguous" }), to: "done" },
    { name: "resolving(lookup_failed) -> done", check: makeCheck({ stage: "resolving", identity: "lookup_failed" }), to: "done" },
    { name: "evidence(abstract_only) -> judging", check: makeCheck({ stage: "evidence", evidenceScope: "abstract_only" }), to: "judging" },
    { name: "evidence(full_text_snippets) -> judging", check: makeCheck({ stage: "evidence", evidenceScope: "full_text_snippets" }), to: "judging" },
    { name: "evidence -> done without verdict", check: makeCheck({ stage: "evidence", evidenceScope: "metadata_only", support: { label: "cannot_assess", reason: "", quotes: [] } }), to: "done" },
    { name: "judging -> verifying", check: makeCheck({ stage: "judging" }), to: "verifying" },
    { name: "verifying -> done", check: makeCheck({ stage: "verifying" }), to: "done" },
    { name: "done -> queued (recheck)", check: makeCheck({ stage: "done" }), to: "queued" },
    { name: "couldnt_check -> queued (retry)", check: makeCheck({ stage: "couldnt_check" }), to: "queued" },
    { name: "cancelled -> queued (resume remaining)", check: makeCheck({ stage: "cancelled" }), to: "queued" },
    { name: "queued -> cancelled (cancel from any step)", check: makeCheck({ stage: "queued" }), to: "cancelled" },
    { name: "judging -> cancelled", check: makeCheck({ stage: "judging" }), to: "cancelled" },
  ];

  it.each(valid)("$name", ({ check, to }) => {
    expect(checkTransition(check, to)).toEqual({ allowed: true });
  });
});

describe("checkTransition: invalid transitions from System model", () => {
  const invalid: Array<{ name: string; check: Check; to: CheckStage; code: string }> = [
    {
      name: "Queued -> Done with a support verdict (skips evidence)",
      check: makeCheck({ stage: "queued" }),
      to: "done",
      code: "TRANSITION_QUEUED_TO_DONE",
    },
    {
      name: "Resolving (not_found) -> Judging",
      check: makeCheck({ stage: "resolving", identity: "not_found", accuracy: { status: "not_applicable", differs: [] } }),
      to: "judging",
      code: "TRANSITION_RESOLVING_TO_JUDGING",
    },
    {
      name: "Resolving (ambiguous) -> Judging",
      check: makeCheck({ stage: "resolving", identity: "ambiguous", accuracy: { status: "not_applicable", differs: [] } }),
      to: "judging",
      code: "TRANSITION_RESOLVING_TO_JUDGING",
    },
    {
      name: "Resolving (lookup_failed) -> Judging",
      check: makeCheck({ stage: "resolving", identity: "lookup_failed", accuracy: { status: "not_applicable", differs: [] } }),
      to: "judging",
      code: "TRANSITION_RESOLVING_TO_JUDGING",
    },
    {
      name: "Getting evidence (scope none) -> Judging",
      check: makeCheck({ stage: "evidence", evidenceScope: "none", passages: [] }),
      to: "judging",
      code: "TRANSITION_NO_EVIDENCE_TO_JUDGING",
    },
    {
      name: "Getting evidence (scope metadata_only) -> Judging",
      check: makeCheck({ stage: "evidence", evidenceScope: "metadata_only", passages: [] }),
      to: "judging",
      code: "TRANSITION_NO_EVIDENCE_TO_JUDGING",
    },
    {
      name: "Judging -> Done without Verifying quotes",
      check: makeCheck({ stage: "judging" }),
      to: "done",
      code: "TRANSITION_JUDGING_TO_DONE",
    },
    {
      name: "Couldn't check -> Done (verdict without Retry)",
      check: makeCheck({ stage: "couldnt_check" }),
      to: "done",
      code: "TRANSITION_COULDNT_CHECK_RETRY_ONLY",
    },
    {
      name: "Couldn't check -> Judging",
      check: makeCheck({ stage: "couldnt_check" }),
      to: "judging",
      code: "TRANSITION_COULDNT_CHECK_RETRY_ONLY",
    },
    {
      name: "Couldn't check -> Verifying",
      check: makeCheck({ stage: "couldnt_check" }),
      to: "verifying",
      code: "TRANSITION_COULDNT_CHECK_RETRY_ONLY",
    },
    {
      name: "Couldn't check -> Resolving",
      check: makeCheck({ stage: "couldnt_check" }),
      to: "resolving",
      code: "TRANSITION_COULDNT_CHECK_RETRY_ONLY",
    },
  ];

  it.each(invalid)("$name is rejected with $code", ({ check, to, code }) => {
    const result = checkTransition(check, to);
    expect(result.allowed).toBe(false);
    if (!result.allowed) expect(result.code).toBe(code);
  });

  it("every stage has a defined outcome for every target stage", () => {
    for (const from of allStages) {
      for (const to of allStages) {
        const result = checkTransition(makeCheck({ stage: from }), to);
        expect(typeof result.allowed).toBe("boolean");
      }
    }
  });
});
