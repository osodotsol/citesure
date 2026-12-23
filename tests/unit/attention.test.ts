import { describe, expect, it } from "vitest";
import { deriveAttention, canRetry } from "@/lib/rules/attention";
import type { AttentionInput } from "@/lib/model";

type Row = {
  name: string;
  input: AttentionInput;
  expected: ReturnType<typeof deriveAttention>;
};

const base: AttentionInput = {
  stage: "done",
  identity: "found",
  accuracyStatus: "matches",
  supportLabel: "supported",
};

// Every attention row of the Verification model table plus the precedence
// corrections logged in docs/DECISIONS.md (2026-12-23, M0).
const rows: Row[] = [
  // looks_fine
  { name: "found + matches + supported -> looks_fine", input: base, expected: "looks_fine" },
  {
    name: "found + minor_differences + supported -> looks_fine",
    input: { ...base, accuracyStatus: "minor_differences" },
    expected: "looks_fine",
  },

  // review (soft)
  {
    name: "found + matches + partially_supported -> review",
    input: { ...base, supportLabel: "partially_supported" },
    expected: "review",
  },
  {
    name: "found + matches + not_confirmed -> review",
    input: { ...base, supportLabel: "not_confirmed" },
    expected: "review",
  },
  {
    name: "found + minor_differences + not_confirmed -> review",
    input: { ...base, accuracyStatus: "minor_differences", supportLabel: "not_confirmed" },
    expected: "review",
  },

  // review (ambiguous) outranks couldnt_check
  {
    name: "ambiguous + not_applicable + cannot_assess -> review (ambiguous above couldnt_check)",
    input: { ...base, identity: "ambiguous", accuracyStatus: "not_applicable", supportLabel: "cannot_assess" },
    expected: "review",
  },
  {
    name: "ambiguous + not_applicable + cannot_assess + couldnt_check stage -> review",
    input: {
      stage: "couldnt_check",
      identity: "ambiguous",
      accuracyStatus: "not_applicable",
      supportLabel: "cannot_assess",
    },
    expected: "review",
  },

  // couldnt_check
  {
    name: "lookup_failed -> couldnt_check",
    input: { ...base, identity: "lookup_failed", accuracyStatus: "not_applicable", supportLabel: "cannot_assess" },
    expected: "couldnt_check",
  },
  {
    name: "not_checked -> couldnt_check",
    input: { ...base, identity: "not_checked", accuracyStatus: "not_applicable", supportLabel: "cannot_assess" },
    expected: "couldnt_check",
  },
  {
    name: "found + matches + cannot_assess (metadata only, F10) -> couldnt_check",
    input: { ...base, supportLabel: "cannot_assess" },
    expected: "couldnt_check",
  },
  {
    name: "found + matches + cannot_assess + couldnt_check stage (AI failure) -> couldnt_check",
    input: { ...base, stage: "couldnt_check", supportLabel: "cannot_assess" },
    expected: "couldnt_check",
  },

  // needs_attention
  {
    name: "not_found -> needs_attention",
    input: { ...base, identity: "not_found", accuracyStatus: "not_applicable", supportLabel: "cannot_assess" },
    expected: "needs_attention",
  },
  {
    name: "found + differs + supported -> needs_attention",
    input: { ...base, accuracyStatus: "differs" },
    expected: "needs_attention",
  },
  {
    name: "found + differs + cannot_assess -> needs_attention (differs above couldnt_check)",
    input: { ...base, accuracyStatus: "differs", supportLabel: "cannot_assess" },
    expected: "needs_attention",
  },
  {
    name: "found + matches + contradicted -> needs_attention",
    input: { ...base, supportLabel: "contradicted" },
    expected: "needs_attention",
  },
  {
    name: "found + minor_differences + contradicted -> needs_attention",
    input: { ...base, accuracyStatus: "minor_differences", supportLabel: "contradicted" },
    expected: "needs_attention",
  },
  {
    name: "not_found + cannot_assess -> needs_attention (above couldnt_check)",
    input: {
      stage: "couldnt_check",
      identity: "not_found",
      accuracyStatus: "not_applicable",
      supportLabel: "cannot_assess",
    },
    expected: "needs_attention",
  },

  // non-terminal stages: no attention yet
  {
    name: "queued -> undefined",
    input: { ...base, stage: "queued", identity: "not_checked", accuracyStatus: "not_applicable", supportLabel: "cannot_assess" },
    expected: undefined,
  },
  { name: "resolving -> undefined", input: { ...base, stage: "resolving" }, expected: undefined },
  { name: "evidence -> undefined", input: { ...base, stage: "evidence" }, expected: undefined },
  { name: "judging -> undefined", input: { ...base, stage: "judging" }, expected: undefined },
  { name: "verifying -> undefined", input: { ...base, stage: "verifying" }, expected: undefined },
  { name: "cancelled -> undefined", input: { ...base, stage: "cancelled" }, expected: undefined },
];

describe("deriveAttention", () => {
  it.each(rows)("$name", ({ input, expected }) => {
    expect(deriveAttention(input)).toBe(expected);
  });

  it("covers every attention level in the table", () => {
    const covered = new Set(rows.map((r) => r.expected).filter(Boolean));
    expect(covered).toEqual(new Set(["needs_attention", "couldnt_check", "review", "looks_fine"]));
  });
});

describe("canRetry", () => {
  it("couldnt_check with retryable error -> true", () => {
    expect(canRetry({ stage: "couldnt_check", error: { retryable: true } })).toBe(true);
  });
  it("couldnt_check with non-retryable error -> false", () => {
    expect(canRetry({ stage: "couldnt_check", error: { retryable: false } })).toBe(false);
  });
  it("couldnt_check with no error -> false (F10: no Retry shown)", () => {
    expect(canRetry({ stage: "couldnt_check" })).toBe(false);
  });
  it("done never offers Retry", () => {
    expect(canRetry({ stage: "done", error: { retryable: true } })).toBe(false);
  });
});
