import { describe, expect, it } from "vitest";
import type { Check } from "@/lib/model";
import { getSample } from "@/lib/samples";
import {
  ATTENTION_META,
  MAX_DRAFT_CHARS,
  RESULT_TYPE_OPTIONS,
  attentionLabel,
  attentionReason,
  countAttention,
  countRetryable,
  fieldLabel,
  filterChecks,
  formatAuthors,
  formatDetails,
  formatFound,
  formatRetrievedAt,
  formatSupport,
  highlightSegments,
  markerSegments,
  matchesResultType,
  notCheckedNote,
  passageSegments,
  passageSourceLine,
  runProgress,
  safeHref,
  searchedProviders,
  sortChecks,
  summarizeChecks,
} from "@/lib/presentation";
import { buildMarkdownReport } from "@/lib/report";

const transformer = getSample("transformer");
const retrieval = getSample("retrieval");
const byId = (sample: typeof transformer, id: string): Check => {
  const check = sample.checks.find((item) => item.id === id);
  if (!check) throw new Error(`missing check ${id}`);
  return check;
};

describe("attention wording", () => {
  it("labels every attention level", () => {
    expect(attentionLabel("needs_attention")).toBe("Needs attention");
    expect(attentionLabel("review")).toBe("Review");
    expect(attentionLabel("looks_fine")).toBe("Looks fine");
    expect(attentionLabel("couldnt_check")).toBe("Couldn’t check");
    expect(Object.keys(ATTENTION_META)).toHaveLength(4);
  });

  it("gives a reason for each fixture card", () => {
    expect(attentionReason(byId(transformer, "chk_2"))).toBe("No database we searched has this paper.");
    expect(attentionReason(byId(transformer, "chk_3"))).toBe(
      "First author, year, and venue differ from the record we found.",
    );
    expect(attentionReason(byId(transformer, "chk_4"))).toBe("The abstract says the opposite.");
    expect(attentionReason(byId(transformer, "chk_5"))).toBe(
      "The available text supports only part of the claim.",
    );
    expect(attentionReason(byId(transformer, "chk_6"))).toBe("The available text doesn’t cover this claim.");
    expect(attentionReason(byId(transformer, "chk_8"))).toBe("Found, but no readable text is available.");
    expect(attentionReason(byId(transformer, "chk_9"))).toBe(
      "We couldn’t read this reference; edit it to check.",
    );
    expect(attentionReason(byId(transformer, "chk_10"))).toBe("Two papers match; which did you mean?");
    expect(attentionReason(byId(transformer, "chk_1"))).toBe(
      "Found, details match, and the text supports the claim.",
    );
    expect(attentionReason(byId(retrieval, "chk_8"))).toBe(
      "A service failed while looking up this paper.",
    );
  });
});

describe("a reference that differs in one field", () => {
  const base = byId(transformer, "chk_3");
  const reference = transformer.parse.references.find((item) => item.id === base.referenceId)!;
  const differing = (differs: Check["accuracy"]["differs"]): Check => ({
    ...base,
    accuracy: { status: "differs", differs },
    source: { ...base.source!, year: 2021, venue: "ICLR" },
  });
  const written = { ...reference, year: 2018, venue: "ACL" };

  it("fills the verdict line from the reference and the record", () => {
    expect(attentionReason(differing(["year"]), written)).toBe("Your reference says 2018. The record says 2021.");
    expect(attentionReason(differing(["venue"]), written)).toBe("Your reference says ACL. The record says ICLR.");
  });
  it("names the field when a value is missing or too long for the line", () => {
    expect(attentionReason(differing(["year"]))).toBe("Year differs from the record we found.");
    expect(attentionReason(differing(["year"]), { ...written, year: undefined })).toBe("Year differs from the record we found.");
    expect(attentionReason(differing(["authors"]), written)).toBe("First author differs from the record we found.");
  });
  it("names the field in the answer", () => {
    expect(formatDetails(differing(["year"]))).toEqual({ value: "Year differs" });
    expect(formatDetails(differing(["title", "year"])).value).toBe("Title and year differ");
  });
});

describe("three result rows", () => {
  it("words found values", () => {
    expect(formatFound(byId(transformer, "chk_1"))).toEqual({
      value: "Yes",
      detail: "Record from OpenAlex",
    });
    expect(formatFound(byId(transformer, "chk_2")).value).toBe("Not found");
    expect(formatFound(byId(transformer, "chk_10")).value).toBe("Two possible matches");
    expect(formatFound(byId(retrieval, "chk_8")).value).toBe("Couldn’t look up");
    expect(formatFound(byId(transformer, "chk_9")).value).toBe("Not checked");
  });

  it("words details values", () => {
    expect(formatDetails(byId(transformer, "chk_1")).value).toBe("Yes");
    expect(formatDetails(byId(transformer, "chk_3"))).toEqual({
      value: "First author, year, and venue differ",
    });
    expect(formatDetails(byId(transformer, "chk_2")).value).toBe("Nothing to compare");
  });

  it("words support in one or two words", () => {
    expect(formatSupport(byId(transformer, "chk_1")).value).toBe("Supported");
    expect(formatSupport(byId(retrieval, "chk_1")).value).toBe("Supported");
    expect(formatSupport(byId(transformer, "chk_5")).value).toBe("Partly supported");
    expect(formatSupport(byId(transformer, "chk_6")).value).toBe("Not confirmed");
    expect(formatSupport(byId(transformer, "chk_4")).value).toBe("Contradicted");
    expect(formatSupport(byId(transformer, "chk_8")).value).toBe(
      "Can’t assess: no text to read",
    );
  });

  it("states what was not checked on every card", () => {
    expect(notCheckedNote(byId(transformer, "chk_1"))).toBe("full text.");
    expect(notCheckedNote(byId(retrieval, "chk_1"))).toContain("beyond the passages shown");
    expect(notCheckedNote(byId(transformer, "chk_8"))).toContain("abstract and full text");
    expect(notCheckedNote(byId(transformer, "chk_2"))).toContain("no matching paper was found");
    expect(notCheckedNote(byId(transformer, "chk_10"))).toContain("until you choose a match");
    expect(notCheckedNote(byId(retrieval, "chk_8"))).toContain("the lookup did not finish");
    expect(notCheckedNote(byId(transformer, "chk_9"))).toContain("couldn’t read the reference");
  });
});

describe("evidence helpers", () => {
  it("formats passage provenance and retrieval time", () => {
    const check = byId(transformer, "chk_1");
    expect(passageSourceLine(check.passages[0])).toBe("Abstract via OpenAlex");
    const snippetCheck = byId(retrieval, "chk_1");
    expect(passageSourceLine(snippetCheck.passages[0])).toBe(
      "Snippet, section “Results”, via Semantic Scholar",
    );
    expect(formatRetrievedAt("2026-12-23T12:00:00.000Z")).toBe("23 Dec 2026, 12:00 UTC");
    expect(formatRetrievedAt("not-a-date")).toBe("not-a-date");
  });

  it("highlights only verified quote ranges and preserves text", () => {
    const check = byId(transformer, "chk_5");
    const passage = check.passages[0];
    const segments = passageSegments(passage, check.support.quotes);
    expect(segments.map((segment) => segment.text).join("")).toBe(passage.text);
    expect(segments.filter((segment) => segment.highlighted).map((segment) => segment.text)).toEqual([
      "On TriviaQA, RAG sets a new state of the art",
      "However, on the Natural Questions benchmark, RAG performs comparably to a strong closed-book baseline.",
    ]);
  });

  it("ignores out-of-range and overlapping ranges", () => {
    expect(highlightSegments("abcdef", [{ start: 1, end: 3 }, { start: 2, end: 5 }])).toEqual([
      { text: "a", highlighted: false },
      { text: "bc", highlighted: true },
      { text: "def", highlighted: false },
    ]);
    expect(highlightSegments("abc", [{ start: 0, end: 9 }])).toEqual([
      { text: "abc", highlighted: false },
    ]);
  });

  it("highlights the citation marker in a claim sentence", () => {
    const segments = markerSegments("A claim [3].", "[3]");
    expect(segments).toEqual([
      { text: "A claim ", highlighted: false },
      { text: "[3]", highlighted: true },
      { text: ".", highlighted: false },
    ]);
    expect(markerSegments("No marker here", "[3]")).toEqual([
      { text: "No marker here", highlighted: false },
    ]);
  });
});

describe("sorting, filtering and summary", () => {
  it("sorts most urgent first", () => {
    const sorted = sortChecks(transformer.checks);
    expect(sorted.slice(0, 3).every((check) => check.attention === "needs_attention")).toBe(true);
    expect(sorted[sorted.length - 1].attention).toBe("looks_fine");
  });

  it("summarises references and citations from the data", () => {
    expect(summarizeChecks(transformer.parse, transformer.checks)).toBe(
      "10 references: 7 found, 1 not found, 1 needs a choice, 1 not checked. 10 citations: 3 need attention, 3 to review, 2 look fine, 2 couldn’t be checked. 1 of the 3 to review: the abstract doesn’t mention this detail; check the full text.",
    );
    expect(summarizeChecks(retrieval.parse, retrieval.checks)).toContain("10 citations");
  });

  it("counts papers a cancelled run never reached as not checked", () => {
    const line = summarizeChecks(transformer.parse, [byId(transformer, "chk_1")]);
    const cited = new Set(transformer.parse.citations.flatMap((citation) => citation.referenceIds)).size;
    expect(line).toContain(`1 found, 0 not found, 0 need a choice, ${cited - 1} not checked`);
    expect(line).toContain("1 citation: ");
  });

  it("explains a review count only where the abstract was read and is silent", () => {
    const review = byId(transformer, "chk_6");
    const line = (checks: Check[]) => summarizeChecks(transformer.parse, checks);
    const explained = "the abstract doesn’t mention this detail; check the full text.";
    expect(line([review])).toContain(`The one to review: ${explained}`);
    expect(line([review, review])).toContain(`All 2 to review: ${explained}`);
    const unverified: Check = { ...review, support: { ...review.support, downgradedBy: "R4" } };
    expect(line([unverified])).not.toContain(explained);
    expect(line([byId(transformer, "chk_10"), byId(transformer, "chk_5")])).not.toContain(explained);
  });

  it("filters by attention level and result type", () => {
    expect(filterChecks(transformer.checks, "needs_attention", "all")).toHaveLength(3);
    expect(filterChecks(transformer.checks, "all", "not_found")).toHaveLength(1);
    expect(filterChecks(transformer.checks, "all", "details_differ")).toHaveLength(1);
    expect(filterChecks(transformer.checks, "all", "ambiguous")).toHaveLength(1);
    expect(filterChecks(transformer.checks, "all", "supported")).toHaveLength(3);
    expect(filterChecks(transformer.checks, "all", "partially_supported")).toHaveLength(1);
    expect(filterChecks(transformer.checks, "all", "not_confirmed")).toHaveLength(1);
    expect(filterChecks(transformer.checks, "all", "contradicted")).toHaveLength(1);
    expect(filterChecks(transformer.checks, "all", "cannot_assess")).toHaveLength(4);
    expect(RESULT_TYPE_OPTIONS.map((option) => option.value)).toContain("details_differ");
    expect(matchesResultType(byId(transformer, "chk_1"), "all")).toBe(true);
  });

  it("lists only providers that answered in the Searched line", () => {
    const check = byId(transformer, "chk_1");
    expect(searchedProviders(check)).toContain("OpenAlex");
    const failedOptional = {
      ...check,
      providerOutcomes: [
        { provider: "openalex" as const, status: "no_match" as const },
        { provider: "crossref" as const, status: "no_match" as const },
        { provider: "arxiv" as const, status: "failed" as const },
      ],
    };
    expect(searchedProviders(failedOptional)).toBe("OpenAlex, Crossref");
    expect(searchedProviders({ ...check, providerOutcomes: [] })).toBe("none");
  });

  it("counts attention levels and retryable failures", () => {
    expect(countAttention(transformer.checks, "review")).toBe(3);
    expect(countRetryable(transformer.checks)).toBe(0);
    expect(countRetryable(retrieval.checks)).toBe(1);
  });

  it("computes tracker progress from revealed checks", () => {
    // Three citations of two papers: papers are counted once.
    const [one, two] = transformer.checks;
    const all = [one, two, { ...one, id: "chk_again" }];
    expect(runProgress([], all)).toEqual({
      finding: { done: 0, total: 2 },
      evidence: { done: 0, total: 2 },
      claims: { done: 0, total: 3 },
    });
    expect(runProgress(all, all)).toEqual({
      finding: { done: 2, total: 2 },
      evidence: { done: 2, total: 2 },
      claims: { done: 3, total: 3 },
    });
  });
});

describe("formatting helpers", () => {
  it("keeps product limits in one place", () => {
    expect(MAX_DRAFT_CHARS).toBe(60_000);
  });

  it("accepts only http(s) links", () => {
    expect(safeHref("https://example.org/paper")).toBe("https://example.org/paper");
    expect(safeHref("javascript:alert(1)")).toBeUndefined();
    expect(safeHref("not a url")).toBeUndefined();
  });

  it("formats authors and field labels", () => {
    expect(formatAuthors(["A. One", "B. Two"])).toBe("A. One, B. Two");
    expect(formatAuthors([])).toBe("Authors not listed");
    expect(fieldLabel("venue")).toBe("Venue");
    expect(fieldLabel("authors")).toBe("First author");
  });
});

describe("Markdown report", () => {
  it("includes the summary, every card and warnings", () => {
    const report = buildMarkdownReport(transformer.parse, transformer.checks, {
      label: "Sample (fixture)",
      generatedAt: "2026-12-23T12:00:00.000Z",
    });
    expect(report).toContain("# CiteSure report");
    expect(report).toContain("_Sample (fixture)_");
    expect(report).toContain("10 references: 7 found");
    expect(report).toContain("**Sentence:**");
    expect(report).toContain("- **Is the paper real?** Yes");
    expect(report).toContain("- **Is the paper real?** Not found");
    expect(report).toContain("- **Is it cited correctly?** Yes");
    expect(report).toContain("- **Does the source back your claim?** Supported.");
    expect(report).not.toMatch(/\*\*(?:Found|Details|Supported):\*\*|\?\*\* No\b(?!t)/u);
    expect(report).toContain("**Not checked:** full text.");
    // The words are ours; the sentences and abstracts in the report are not.
    expect(report.split("\n").filter((line) => line.startsWith("- **Is") || line.startsWith("_")).join()).not.toContain("—");
    expect(report).toContain("## Warnings");
    expect(report).toContain("[11] has no matching reference");
    expect(report.match(/^## \d+\./gm)).toHaveLength(transformer.checks.length);
  });
});
