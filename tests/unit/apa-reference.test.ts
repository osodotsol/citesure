import { describe, expect, it } from "vitest";
import { apaAuthor, apaAuthors, apaReference, apaText, suggestedReference } from "@/components/apa-reference";
import { getSample } from "@/lib/samples";

const full = {
  authors: ["Brian Lester", "Rami Al-Rfou", "Noah Constant"],
  year: 2021,
  title: "The Power of Scale for Parameter-Efficient Prompt Tuning",
  venue: "EMNLP",
  doi: "10.18653/v1/2021.emnlp-main.243",
};
const text = (fields: Partial<typeof full>) => apaText(apaReference({ ...full, ...fields }));

describe("apaReference", () => {
  it("puts every field of the record in APA order", () => {
    expect(text({})).toBe(
      "Lester, B., Al-Rfou, R., & Constant, N. (2021). The Power of Scale for Parameter-Efficient Prompt Tuning. EMNLP. https://doi.org/10.18653/v1/2021.emnlp-main.243",
    );
  });

  it("leaves out a missing field and puts nothing in its place", () => {
    const title = "The Power of Scale for Parameter-Efficient Prompt Tuning.";
    expect(text({ doi: undefined })).toBe(`Lester, B., Al-Rfou, R., & Constant, N. (2021). ${title} EMNLP.`);
    expect(text({ venue: undefined, doi: undefined })).toBe(`Lester, B., Al-Rfou, R., & Constant, N. (2021). ${title}`);
    expect(text({ year: undefined, doi: undefined })).toBe(`Lester, B., Al-Rfou, R., & Constant, N. ${title} EMNLP.`);
    expect(text({ authors: [], doi: undefined })).toBe(`${title} (2021). EMNLP.`);
    expect(text({ authors: [], year: undefined, venue: undefined, doi: undefined })).toBe(title);
    expect(text({ year: undefined })).not.toMatch(/n\.d\.|undefined/u);
  });

  it.each(["10.1/abc", "https://doi.org/10.1/abc", "http://dx.doi.org/10.1/abc", "doi: 10.1/abc"])("writes %s as a doi.org link", (doi) => {
    expect(apaReference({ ...full, doi }).doi).toBe("https://doi.org/10.1/abc");
  });

  it("adds no second mark after a question, and drops markup in a title", () => {
    expect(text({ title: "Is <i>attention</i> all you need?", venue: undefined, doi: undefined })).toMatch(/\(2021\)\. Is attention all you need\?$/u);
  });
});

describe("author list", () => {
  it.each([
    ["J. Edward Hu", "Hu, J. E."],
    ["J.E. Hu", "Hu, J. E."],
    ["JE Hu", "Hu, J. E."],
    ["Kee-Bong Song", "Song, K.-B."],
    ["Laurens van der Maaten", "van der Maaten, L."],
    ["Lester, Brian", "Lester, B."],
    ["Martin King Jr.", "King, M., Jr."],
    ["Émile Zola", "Zola, É."],
    ["OpenAI", "OpenAI"],
    ["AlphaFold Team", "AlphaFold Team"],
  ])("%s becomes %s", (name, expected) => expect(apaAuthor(name)).toBe(expected));

  const people = (count: number) => Array.from({ length: count }, (_, index) => `Ann Name${index + 1}`);
  it("joins one, two and twenty authors", () => {
    expect(apaAuthors(people(1))).toBe("Name1, A.");
    expect(apaAuthors(people(2))).toBe("Name1, A., & Name2, A.");
    expect(apaAuthors(people(20))).toMatch(/Name19, A\., & Name20, A\.$/u);
  });
  it("shortens a list of more than twenty", () => {
    const list = apaAuthors(people(25));
    expect(list).toMatch(/Name19, A\., \. \. \. Name25, A\.$/u);
    expect(list).not.toContain("Name20");
    expect(list).not.toContain("&");
  });
});

describe("suggestedReference", () => {
  const { checks } = getSample("transformer");
  it("is offered only for a found paper whose reference differs", () => {
    expect(checks.filter((check) => suggestedReference(check)).map((check) => check.id)).toEqual(["chk_3"]);
  });
});
