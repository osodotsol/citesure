import { describe, expect, it } from "vitest";
import type { ParseResult } from "@/lib/model";
import { buildMarkdownReport, limitsLine, partialReasons } from "@/lib/report";
import { makeCheck } from "./helpers";
import { makeReference } from "./run-helpers";

const parse: ParseResult = {
  references: [makeReference(1)],
  citations: [],
  claims: [],
  issues: [],
  stats: { chars: 1, references: 1, citations: 0, claims: 0 },
};
const done = makeCheck();
const failed = makeCheck({
  id: "chk_2",
  stage: "couldnt_check",
  attention: "couldnt_check",
  error: { code: "F15", retryable: true },
});

describe("partial marker", () => {
  it.each([
    ["complete", [done], { planned: 1 }, []],
    ["cancelled", [done], { planned: 3, cancelled: true }, ["The run was cancelled: 1 of 3 citations have a result."]],
    ["cut off", [done], { planned: 3 }, ["The run did not finish: 1 of 3 citations have a result."]],
    ["still running", [done], { planned: 1, running: true }, ["Some citations were still being checked."]],
    ["a failed service", [done, failed], { planned: 2 }, ["1 of 2 couldn’t be checked because a service failed."]],
    // Cancelled once, then resumed to the end or stopped during a recheck: nothing is missing.
    ["cancelled with every result in", [done], { planned: 1, cancelled: true }, []],
  ])("%s", (_name, checks, run, reasons) => {
    expect(partialReasons(checks, run)).toEqual(reasons);
    const report = buildMarkdownReport(parse, checks, { run });
    expect(report.includes("PARTIAL REPORT")).toBe(reasons.length > 0);
    for (const reason of reasons) expect(report).toContain(reason);
  });
});

describe("limits line", () => {
  it("is in every report, above the first card", () => {
    const report = buildMarkdownReport(parse, [done], { run: { planned: 1 } });
    expect(report).toContain("judged from abstracts only, never the full paper");
    expect(report.indexOf("**Limits:**")).toBeLessThan(report.indexOf("## 1."));
  });
  it("names passages only when one was read", () => {
    expect(limitsLine([makeCheck({ evidenceScope: "full_text_snippets" })])).toContain("abstracts and the passages shown");
  });
});
