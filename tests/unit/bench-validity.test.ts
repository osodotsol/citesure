import { describe, expect, it } from "vitest";
import {
  countLabel,
  isFabricatedFlagged,
  isGenuineFalseAlarm,
  isSplitValid,
  providerFailureRate,
  splitValidityWarnings,
} from "@/bench/scripts/lib/validity";

describe("per-split validity", () => {
  it("is invalid when the key is missing", () => {
    expect(isSplitValid(false, 100, {})).toBe(false);
    expect(splitValidityWarnings(false, 100, {})).toEqual(["OPENALEX_API_KEY is missing"]);
  });

  it("allows up to 20% failures and rejects over 20%", () => {
    expect(isSplitValid(true, 100, { arxiv: 20 })).toBe(true);
    expect(isSplitValid(true, 100, { arxiv: 21 })).toBe(false);
    expect(splitValidityWarnings(true, 100, { arxiv: 21 })).toEqual([
      "provider failure rate 21.0% exceeds 20%",
    ]);
  });

  it("computes provider failure rate and handles zero requests", () => {
    expect(providerFailureRate(0, {})).toBe(0);
    expect(providerFailureRate(10, { crossref: 1, arxiv: 1 })).toBe(0.2);
  });
});

describe("benchmark metric definitions", () => {
  it("counts genuine false alarms only when needs_attention", () => {
    expect(isGenuineFalseAlarm({ identity: "not_found", accuracy: "not_applicable" })).toBe(true);
    expect(isGenuineFalseAlarm({ identity: "found", accuracy: "differs" })).toBe(true);
    expect(isGenuineFalseAlarm({ identity: "lookup_failed", accuracy: "not_applicable" })).toBe(false);
    expect(isGenuineFalseAlarm({ identity: "ambiguous", accuracy: "not_applicable" })).toBe(false);
    expect(isGenuineFalseAlarm({ identity: "found", accuracy: "matches" })).toBe(false);
  });

  it("flags fabricated refs as not_found or differs only", () => {
    expect(isFabricatedFlagged({ identity: "not_found", accuracy: "not_applicable" })).toBe(true);
    expect(isFabricatedFlagged({ identity: "found", accuracy: "differs" })).toBe(true);
    expect(isFabricatedFlagged({ identity: "lookup_failed", accuracy: "not_applicable" })).toBe(false);
    expect(isFabricatedFlagged({ identity: "found", accuracy: "matches" })).toBe(false);
  });

  it("formats counts as n/N", () => {
    expect(countLabel(8, 10)).toBe("8/10");
  });
});
