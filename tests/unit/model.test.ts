import { describe, expect, it } from "vitest";
import {
  CheckSchema,
  ParseResultSchema,
  ProcessingEventSchema,
  ReferenceSchema,
  RunEventSchema,
  RunSummarySchema,
  type Check,
} from "@/lib/model";
import { makeCheck, makeQuote } from "./helpers";

function issueMessages(input: unknown): string[] {
  const result = CheckSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
}

describe("CheckSchema", () => {
  it("accepts a valid check", () => {
    expect(CheckSchema.safeParse(makeCheck()).success).toBe(true);
  });

  it("rejects attention on a non-terminal stage", () => {
    const messages = issueMessages(makeCheck({ stage: "queued", attention: "looks_fine" }));
    expect(messages.join("\n")).toContain("ATTENTION_NOT_ALLOWED");
  });

  it("rejects a done check without attention", () => {
    const rest = { ...makeCheck(), attention: undefined };
    const messages = issueMessages(rest);
    expect(messages.join("\n")).toContain("ATTENTION_REQUIRED");
  });

  it("rejects attention that does not match the derived level", () => {
    const messages = issueMessages(makeCheck({ attention: "review" }));
    expect(messages.join("\n")).toContain("ATTENTION_MISMATCH");
  });

  it("rejects couldnt_check without a retryable error", () => {
    const check: Check = makeCheck({
      stage: "couldnt_check",
      identity: "lookup_failed",
      accuracy: { status: "not_applicable", differs: [] },
      evidenceScope: "none",
      passages: [],
      support: { label: "cannot_assess", reason: "r", quotes: [] },
      attention: "couldnt_check",
      providerOutcomes: [{ provider: "openalex", status: "failed" }],
      error: { code: "F13", retryable: false },
    });
    expect(issueMessages(check).join("\n")).toContain("COULDNT_CHECK_RETRYABLE");
  });

  it("rejects a quote whose text is not the passage slice", () => {
    const check = makeCheck({
      support: {
        label: "supported",
        reason: "r",
        quotes: [makeQuote({ text: "attention is all you need" })],
      },
    });
    expect(issueMessages(check).join("\n")).toContain("R4_QUOTE_UNVERIFIED");
  });

  it("rejects supported without a quote (R1)", () => {
    const check = makeCheck({
      support: { label: "supported", reason: "r", quotes: [] },
    });
    expect(issueMessages(check).join("\n")).toContain("R1_NO_VERIFIED_QUOTE");
  });

  it("rejects contradicted with only a supports quote (R1 stance)", () => {
    const check = makeCheck({
      support: { label: "contradicted", reason: "r", quotes: [makeQuote({ stance: "supports" })] },
      attention: "needs_attention",
    });
    expect(issueMessages(check).join("\n")).toContain("R1_STANCE");
  });

  it("rejects not_found with a failed provider outcome (R9)", () => {
    const check = makeCheck({
      identity: "not_found",
      accuracy: { status: "not_applicable", differs: [] },
      evidenceScope: "none",
      passages: [],
      support: { label: "cannot_assess", reason: "r", quotes: [] },
      attention: "needs_attention",
      providerOutcomes: [
        { provider: "openalex", status: "no_match" },
        { provider: "s2", status: "failed" },
      ],
    });
    expect(issueMessages(check).join("\n")).toContain("R9_NOT_FOUND_WITH_FAILED");
  });

  it("rejects supported with identity not_found (R1/R2)", () => {
    const check = makeCheck({
      identity: "not_found",
      accuracy: { status: "not_applicable", differs: [] },
      providerOutcomes: [{ provider: "openalex", status: "no_match" }],
    });
    const messages = issueMessages(check).join("\n");
    expect(messages).toContain("R1_IDENTITY_NOT_FOUND");
    expect(messages).toContain("R2_SUPPORT_NOT_CANNOT_ASSESS");
  });

  it("rejects differs fields when status is not differs", () => {
    const messages = issueMessages(
      makeCheck({ accuracy: { status: "matches", differs: ["title"] } }),
    );
    expect(messages.join("\n")).toContain("ACCURACY_DIFFERS_UNEXPECTED");
  });

  it("rejects status differs with no listed fields", () => {
    const messages = issueMessages(makeCheck({ accuracy: { status: "differs", differs: [] } }));
    expect(messages.join("\n")).toContain("ACCURACY_DIFFERS_FIELDS");
  });
});

describe("other schemas", () => {
  it("parses a Reference", () => {
    const ref = {
      id: "ref_1",
      index: 1,
      raw: "Vaswani et al. (2017). Attention Is All You Need.",
      authors: ["Vaswani"],
      parsedBy: "code",
      readable: true,
    };
    expect(ReferenceSchema.parse(ref)).toMatchObject(ref);
  });

  it("parses a ParseResult", () => {
    const parsed = ParseResultSchema.parse({
      references: [],
      claims: [],
      citations: [],
      issues: [{ code: "F02", message: "We'll check the first 60 references" }],
      stats: { chars: 10, references: 0, citations: 0, claims: 0 },
    });
    expect(parsed.issues[0].code).toBe("F02");
  });

  it("parses a RunSummary", () => {
    const summary = RunSummarySchema.parse({
      total: 1,
      byAttention: { needs_attention: 0, couldnt_check: 0, review: 0, looks_fine: 1 },
      byIdentity: { found: 1, ambiguous: 0, not_found: 0, lookup_failed: 0, not_checked: 0 },
      durationMs: 100,
      partial: false,
    });
    expect(summary.total).toBe(1);
  });

  it("parses every RunEvent variant", () => {
    const events = [
      { type: "run_started", runId: "run_1", total: 2 },
      { type: "check_progress", checkId: "chk_1", stage: "resolving" },
      { type: "check_done", check: makeCheck() },
      {
        type: "run_done",
        summary: {
          total: 0,
          byAttention: { needs_attention: 0, couldnt_check: 0, review: 0, looks_fine: 0 },
          byIdentity: { found: 0, ambiguous: 0, not_found: 0, lookup_failed: 0, not_checked: 0 },
          durationMs: 0,
          partial: false,
        },
      },
      { type: "run_error", code: "F22", message: "Something broke on our side" },
    ];
    for (const e of events) expect(RunEventSchema.safeParse(e).success).toBe(true);
    expect(RunEventSchema.safeParse({ type: "nope" }).success).toBe(false);
  });

  it("parses a ProcessingEvent without user text", () => {
    const event = ProcessingEventSchema.parse({
      at: "2026-12-23T12:00:00.000Z",
      runId: "run_1",
      checkId: "chk_1",
      stage: "resolving",
      outcome: "retry",
      provider: "s2",
      ms: 1100,
      code: "F14",
    });
    expect(event.outcome).toBe("retry");
  });
});
