import { describe, expect, it } from "vitest";
import { groundJudgment, normalizeForMatch, quoteDropRate, verifyQuote } from "@/lib/ground";
import type { CandidateQuote, Judgment } from "@/lib/judge";
import { makePassage } from "./helpers";

const quote = (sentence: string, overrides: Partial<CandidateQuote> = {}): CandidateQuote => ({
  passageId: "psg_1",
  sentence,
  stance: "supports",
  ...overrides,
});
const judgment = (overrides: Partial<Judgment>): Judgment => ({
  label: "supported",
  reason: "Stated.",
  quotes: [],
  model: "gemini-test",
  promptVersion: "judge-v1",
  ...overrides,
});
const passageOf = (text: string) => [makePassage({ text })];

describe("verifyQuote", () => {
  it("returns the source's own text and offsets, not the model's copy", () => {
    const text = "Intro.  The model’s \u201Cbest\u201D run\u00A0took 3\u20135 hours \u2014 or less. End.";
    const found = verifyQuote(quote('the MODEL\'s "best" run took 3-5 hours - or less.'), passageOf(text));
    expect(found?.text).toBe("The model’s \u201Cbest\u201D run\u00A0took 3\u20135 hours \u2014 or less.");
    expect(found && text.slice(found.start, found.end)).toBe(found?.text);
  });

  it("maps offsets through ligatures, combining accents, soft hyphens and wide characters", () => {
    const text = "\u{1D400} We ﬁnd Ame\u0301lie’s ef\u00ADficient method works.";
    const found = verifyQuote(quote("find Amélie's efficient method"), passageOf(text));
    expect(found?.text).toBe("ﬁnd Ame\u0301lie’s ef\u00ADficient method");
    expect(normalizeForMatch("  A\n\tB  ")).toBe("a b");
  });

  it.each([
    ["a paraphrase", "The model halves the cost of training."],
    ["an altered number", "It cuts training cost by 60 percent."],
    ["a flipped negation", "It does cut training cost by 50 percent."],
    ["a dropped word", "It cuts cost by 50 percent."],
    ["two joined sentences", "It cuts training cost by 50 percent. Users liked it."],
    ["a very short fragment", "It cuts"],
    ["nothing", ""],
  ])("rejects %s", (_name, sentence) => {
    const text = "It cuts training cost by 50 percent. We ran three trials. Users liked it.";
    expect(verifyQuote(quote(sentence), passageOf(text))).toBeUndefined();
  });

  it("does not match inside a word, but still finds a later whole-word match", () => {
    expect(
      verifyQuote(quote("supervised methods work"), passageOf("Here unsupervised methods work.")),
    ).toBeUndefined();
    const both = "Unsupervised methods work. Supervised methods work.";
    expect(verifyQuote(quote("supervised methods work"), passageOf(both))?.start).toBe(27);
    expect(verifyQuote(quote("the rate was 1.5"), passageOf("the rate was 1.57 overall"))).toBeUndefined();
  });

  it.each([
    ["after a hyphen", "linear models perform best", "We show non-linear models perform best."],
    ["after an apostrophe", "t improve the results", "It doesn\u2019t improve the results."],
    ["inside a decimal number", "The error rate was 1", "The error rate was 1.5 overall."],
    ["before a hyphen", "The method is cost", "The method is cost-free."],
  ])("does not cut a word or number %s", (_name, sentence, text) => {
    expect(verifyQuote(quote(sentence), passageOf(text))).toBeUndefined();
  });

  it("still accepts quotes next to quotation marks, dashes and full stops", () => {
    const text = "They call it 'a simple baseline' - and it works. Scores rose by 1.5.";
    for (const sentence of ["a simple baseline", "and it works.", "Scores rose by 1.5"]) {
      expect(verifyQuote(quote(sentence), passageOf(text))).toBeDefined();
    }
  });

  it("matches text in scripts without spaces", () => {
    const text = "我们提出了一种新的低秩适应方法用于微调大型语言模型。";
    expect(verifyQuote(quote("一种新的低秩适应方法用于微调"), passageOf(text))).toBeDefined();
  });

  it("only looks in the passage the quote names", () => {
    const sentence = "based solely on attention mechanisms";
    expect(verifyQuote(quote(sentence), [makePassage()])).toBeDefined();
    expect(verifyQuote(quote(sentence, { passageId: "psg_2" }), [makePassage()])).toBeUndefined();
  });
});

describe("groundJudgment", () => {
  const real = "based solely on attention mechanisms";
  const fake = "based mostly on recurrent layers";

  it("keeps a verdict that has a verified quote and drops the others", () => {
    const { support, quoteStats } = groundJudgment(
      judgment({ quotes: [quote(real), quote(fake)] }),
      [makePassage()],
    );
    expect(support.label).toBe("supported");
    expect(support.quotes.map((item) => item.text)).toEqual([real]);
    expect(support.downgradedBy).toBeUndefined();
    expect(quoteStats).toEqual({ returned: 2, dropped: 1 });
  });

  it.each([
    ["supported", "supports"],
    ["partially_supported", "supports"],
    ["contradicted", "contradicts"],
  ] as const)("%s needs a verified %s quote, else not_confirmed", (label, stance) => {
    const other = stance === "supports" ? "contradicts" : "supports";
    const run = (quotes: CandidateQuote[]) =>
      groundJudgment(judgment({ label, quotes }), [makePassage()]).support;
    expect(run([quote(real, { stance })]).label).toBe(label);
    expect(run([quote(fake, { stance })])).toMatchObject({
      label: "not_confirmed",
      downgradedBy: "R4",
      quotes: [],
    });
    expect(run([quote(real, { stance: other })])).toMatchObject({
      label: "not_confirmed",
      downgradedBy: "R1",
    });
    expect(run([])).toMatchObject({ label: "not_confirmed", downgradedBy: "R1" });
  });

  it("leaves not_confirmed as it is", () => {
    const { support } = groundJudgment(judgment({ label: "not_confirmed" }), [makePassage()]);
    expect(support).toMatchObject({ label: "not_confirmed", reason: "Stated." });
    expect(support.downgradedBy).toBeUndefined();
  });
});

describe("quoteDropRate", () => {
  it("adds up quotes and has no rate when there are none", () => {
    expect(
      quoteDropRate([{ returned: 3, dropped: 1 }, { returned: 1, dropped: 0 }]),
    ).toEqual({ returned: 4, dropped: 1, rate: 0.25 });
    expect(quoteDropRate([]).rate).toBeNull();
  });
});
