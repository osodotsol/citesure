import { describe, expect, it, vi } from "vitest";
import { ParseResultSchema, type Reference } from "@/lib/model";
import {
  MAX_REFERENCES,
  applyAiFallback,
  buildIssues,
  createIdFactory,
  extractClaims,
  extractFields,
  findDuplicateIssues,
  findReferenceSection,
  linkMarkers,
  parseDraft,
  splitReferences,
  splitSentences,
} from "@/lib/parse";

function ref(overrides: Partial<Reference> & Pick<Reference, "id">): Reference {
  return {
    index: 1,
    raw: "Raw entry.",
    authors: ["Smith, J."],
    parsedBy: "code",
    readable: true,
    ...overrides,
  };
}

describe("findReferenceSection", () => {
  it("finds a heading and returns the body slice", () => {
    const draft = "Body [1].\n\nReferences\n\n[1] Smith, J. (2020). Title. Venue.\n";
    const section = findReferenceSection(draft);
    expect(section).not.toBeNull();
    expect(draft.slice(section!.headingStart, section!.bodyStart)).toContain("References");
    expect(draft.slice(section!.bodyStart, section!.end)).toContain("[1] Smith");
  });

  it("returns null when no English heading exists", () => {
    expect(findReferenceSection("Body [1].\n\nRéférences\n\n[1] Smith.")).toBeNull();
    expect(findReferenceSection("No list at all.")).toBeNull();
  });

  it("stops at an appendix heading after the list", () => {
    const draft = "Body.\n\nReferences\n\n[1] Smith, J. (2020). Title. Venue.\n\nAppendix\nMore.";
    const section = findReferenceSection(draft)!;
    expect(draft.slice(section.bodyStart, section.end)).not.toContain("Appendix");
  });

  it("handles a form feed before the References heading and stops at the NeurIPS checklist", () => {
    const draft = "Body.\n\fReferences\n\n[1] Smith, J. (2020). Title. Venue.\n\nNeurIPS Paper Checklist\n1. Claims";
    const section = findReferenceSection(draft)!;
    expect(section).not.toBeNull();
    expect(draft.slice(section.bodyStart, section.end)).toContain("[1] Smith");
    expect(draft.slice(section.bodyStart, section.end)).not.toContain("NeurIPS Paper Checklist");
  });

  it("stops at a lettered Technical Appendices heading", () => {
    const draft =
      "Body.\n\nReferences\n\n[1] Smith, J. (2020). Title. Venue.\n\nA Technical Appendices and Supplementary Material\nA.1 More";
    const section = findReferenceSection(draft)!;
    expect(draft.slice(section.bodyStart, section.end)).toContain("[1] Smith");
    expect(draft.slice(section.bodyStart, section.end)).not.toContain("Technical Appendices");
  });
});

describe("splitReferences", () => {
  it("splits numbered entries and keeps their numbers", () => {
    const draft = [
      "Body [1].",
      "",
      "References",
      "",
      "[1] Smith, J. (2020). First title. Venue.",
      "[2] Jones, A. (2021). Second title. Venue.",
      "  continuation of second.",
    ].join("\n");
    const split = splitReferences(draft);
    expect(split.found).toBe(true);
    expect(split.style).toBe("numbered");
    expect(split.totalEntries).toBe(2);
    expect(split.entries).toEqual([
      { index: 1, raw: "Smith, J. (2020). First title. Venue." },
      { index: 2, raw: "Jones, A. (2021). Second title. Venue. continuation of second." },
    ]);
  });

  it("does not split a wrapped line that happens to start with a number", () => {
    const draft = [
      "Body.",
      "",
      "References",
      "",
      "1. Abramson, J. et al. Accurate structure prediction with AlphaFold",
      "      3. Nature 630, 493-500. https://example.org (June 2024).",
      "2. Jumper, J. et al. Highly accurate protein structure prediction. Nature 596.",
    ].join("\n");
    const split = splitReferences(draft);
    expect(split.entries.map((entry) => entry.index)).toEqual([1, 2]);
    expect(split.entries[0].raw).toContain("AlphaFold 3. Nature 630");
  });

  it("supports numbered styles with parentheses and dots", () => {
    const draft = "Body.\n\nReferences\n\n1) Smith, J. (2020). One. Venue.\n2. Jones, A. (2021). Two. Venue.";
    const split = splitReferences(draft);
    expect(split.entries.map((entry) => entry.index)).toEqual([1, 2]);
  });

  it("splits author-year hanging-indent entries", () => {
    const draft = [
      "Body (Smith, 2020).",
      "",
      "References",
      "",
      "Smith, J. (2020). A long title that",
      "  wraps across lines. Venue.",
      "Jones, A., & Brown, B. (2021). Another",
      "  wrapped title. Venue.",
    ].join("\n");
    const split = splitReferences(draft);
    expect(split.style).toBe("author-year");
    expect(split.entries).toEqual([
      { index: null, raw: "Smith, J. (2020). A long title that wraps across lines. Venue." },
      { index: null, raw: "Jones, A., & Brown, B. (2021). Another wrapped title. Venue." },
    ]);
  });

  it("splits author-year entries separated by blank lines", () => {
    const draft = "Body.\n\nReferences\n\nSmith, J. (2020). One. Venue.\n\nJones, A. (2021). Two. Venue.";
    const split = splitReferences(draft);
    expect(split.entries).toHaveLength(2);
  });

  it("reports no list when the heading is missing", () => {
    const split = splitReferences("Only body text [1].");
    expect(split).toMatchObject({ found: false, style: null, entries: [], totalEntries: 0 });
  });
});

describe("extractFields", () => {
  it("extracts title, authors, year, venue, DOI and arXiv id", () => {
    const fields = extractFields(
      "Devlin, J., Chang, M.-W., Lee, K., & Toutanova, K. (2019). BERT: Pre-training of deep bidirectional transformers for language understanding. Proceedings of NAACL-HLT. https://doi.org/10.18653/v1/N19-1423. arXiv:1810.04805.",
    );
    expect(fields).toEqual({
      title: "BERT: Pre-training of deep bidirectional transformers for language understanding",
      authors: ["Devlin, J.", "Chang, M.-W.", "Lee, K.", "Toutanova, K."],
      year: 2019,
      venue: "Proceedings of NAACL-HLT",
      doi: "10.18653/v1/N19-1423",
      arxivId: "1810.04805",
      readable: true,
    });
  });

  it("extracts a single author and a plain DOI", () => {
    const fields = extractFields("Breiman, L. (2001). Random forests. Machine Learning. doi:10.1023/A:1010933404324.");
    expect(fields.authors).toEqual(["Breiman, L."]);
    expect(fields.title).toBe("Random forests");
    expect(fields.venue).toBe("Machine Learning");
    expect(fields.doi).toBe("10.1023/A:1010933404324");
  });

  it("handles corporate authors and arXiv URLs", () => {
    const fields = extractFields("OpenAI (2023). GPT-4 technical report. arXiv preprint. https://arxiv.org/abs/2303.08774v2");
    expect(fields.authors).toEqual(["OpenAI"]);
    expect(fields.title).toBe("GPT-4 technical report");
    expect(fields.arxivId).toBe("2303.08774");
  });

  it("marks entries without a title unreadable", () => {
    expect(extractFields("???")).toMatchObject({ authors: [], readable: false });
    expect(extractFields("Smith, J. (2020).")).toMatchObject({
      authors: ["Smith, J."],
      year: 2020,
      readable: false,
    });
    expect(extractFields("Smith, J. (2020).").title).toBeUndefined();
  });

  it("strips trailing punctuation from a DOI", () => {
    expect(extractFields("He, K. (2016). Deep residual learning. CVPR. https://doi.org/10.1109/CVPR.2016.90.").doi).toBe(
      "10.1109/CVPR.2016.90",
    );
  });

  it("handles IEEE-style entries without a year parenthesis after the authors", () => {
    const fields = extractFields(
      "OpenAI Team. Language models are few-shot learners. In NeurIPS, 2020.",
    );
    expect(fields).toMatchObject({
      authors: ["OpenAI Team"],
      title: "Language models are few-shot learners",
      venue: "In NeurIPS",
      year: 2020,
      readable: true,
    });
  });

  it.each([
    [
      "Edward J. Hu, Yelong Shen, Zeyuan Allen-Zhu, and Weizhu Chen. Lora: Low-rank adaptation. In ICLR, 2022.",
      ["Edward J. Hu", "Yelong Shen", "Zeyuan Allen-Zhu", "Weizhu Chen"],
    ],
    ["Dan Biderman, Jacob Portes, et al. Lora learns less. TMLR, 2024.", ["Dan Biderman", "Jacob Portes"]],
  ])("separates full names: %s", (raw, authors) => {
    expect(extractFields(raw).authors).toEqual(authors);
  });

  it("handles Authors et al. Title. Venue. URL (Month Year) entries", () => {
    const fields = extractFields(
      "Abramson, J. et al. Accurate structure prediction of biomolecular interactions with AlphaFold 3. Nature 630, 493-500. https://www.nature.com/articles/s41586-024-07487-w (June 2024).",
    );
    expect(fields).toMatchObject({
      authors: ["Abramson, J."],
      title: "Accurate structure prediction of biomolecular interactions with AlphaFold 3",
      year: 2024,
      venue: "Nature 630, 493-500",
      readable: true,
    });
  });

  it("parses the NeuralPLexer3 multi-author style", () => {
    const fields = extractFields(
      "Qiao, Z., Nie, W., Vahdat, A., Miller III, T. F. & Anandkumar, A. State-specific protein-ligand complex structure prediction with a multiscale deep generative model. Nature Machine Intelligence 6, 195-208. https://www.nature.com/articles/s42256-024-00792-z (2024).",
    );
    expect(fields.title).toBe(
      "State-specific protein-ligand complex structure prediction with a multiscale deep generative model",
    );
    expect(fields.readable).toBe(true);
  });

  it("marks author-list, URL and venue titles unreadable instead of guessing", () => {
    expect(extractFields("Morris, G. https://example.org/paper.")).toMatchObject({
      readable: false,
    });
    expect(extractFields("https://example.org/paper.")).toMatchObject({ readable: false });
    expect(extractFields("Smith, J. (2020). Journal of Testing. Journal of Testing.")).toMatchObject({
      readable: false,
    });
    expect(extractFields("Smith, J. (2020). T. Journal of Testing.")).toMatchObject({
      readable: false,
    });
  });
});

describe("linkMarkers", () => {
  const references = [
    ref({ id: "ref_1", index: 1, authors: ["Vaswani, A."], year: 2017 }),
    ref({ id: "ref_2", index: 2, authors: ["Devlin, J."], year: 2019 }),
    ref({ id: "ref_3", index: 3, authors: ["Lewis, P."], year: 2020 }),
    ref({ id: "ref_4", index: 4, authors: ["LeCun, Y."], year: 2015 }),
  ];

  it("links single numbered markers", () => {
    const links = linkMarkers("A claim [2].", 10, references);
    expect(links).toEqual([{ marker: "[2]", span: [18, 21], referenceIds: ["ref_2"] }]);
  });

  it("expands ranges and comma lists", () => {
    const links = linkMarkers("One [1-3], two [1, 4].", 0, references);
    expect(links.map((link) => link.referenceIds)).toEqual([
      ["ref_1", "ref_2", "ref_3"],
      ["ref_1", "ref_4"],
    ]);
  });

  it("keeps orphan markers with no reference ids", () => {
    const links = linkMarkers("Missing [9].", 0, references);
    expect(links).toEqual([{ marker: "[9]", span: [8, 11], referenceIds: [] }]);
  });

  it("links parenthetical author-year markers", () => {
    const links = linkMarkers(
      "Built on (Lewis et al., 2020) and (LeCun, 2015).",
      0,
      references,
    );
    expect(links.map((link) => [link.marker, link.referenceIds])).toEqual([
      ["(Lewis et al., 2020)", ["ref_3"]],
      ["(LeCun, 2015)", ["ref_4"]],
    ]);
  });

  it("links narrative author-year markers", () => {
    const links = linkMarkers("Devlin et al. (2019) and Lewis (2020) agree.", 0, references);
    expect(links.map((link) => [link.marker, link.referenceIds])).toEqual([
      ["Devlin et al. (2019)", ["ref_2"]],
      ["Lewis (2020)", ["ref_3"]],
    ]);
  });

  it("links multiple author-year parts in one parenthetical", () => {
    const links = linkMarkers("Both (Devlin, 2019; LeCun, 2015).", 0, [
      ...references,
      ref({ id: "ref_5", index: null, authors: ["Devlin, J."], year: 2019 }),
    ]);
    expect(links[0].marker).toBe("(Devlin, 2019; LeCun, 2015)");
    expect(links[0].referenceIds).toEqual(["ref_2", "ref_5", "ref_4"]);
  });

  it("ignores parentheticals that are not author-year citations", () => {
    expect(linkMarkers("A value (2020) and (see above).", 0, references)).toEqual([]);
  });
});

describe("splitSentences", () => {
  it("does not split on et al., e.g., decimals or Fig.", () => {
    const text =
      "Lewis et al. (2020) show this. For example, e.g. this works at 3.14. See Fig. 2 for details. A final sentence? Yes!";
    const sentences = splitSentences(text);
    expect(sentences.map((sentence) => sentence.text)).toEqual([
      "Lewis et al. (2020) show this.",
      "For example, e.g. this works at 3.14.",
      "See Fig. 2 for details.",
      "A final sentence?",
      "Yes!",
    ]);
  });

  it("returns spans that slice the original draft", () => {
    const draft = "  First sentence. Second sentence.  ";
    const sentences = splitSentences(draft, 5);
    expect(sentences.map((sentence) => draft.slice(sentence.span[0] - 5, sentence.span[1] - 5))).toEqual(
      ["First sentence.", "Second sentence."],
    );
    expect(sentences[0].span).toEqual([7, 22]);
  });

  it("handles initials and empty text", () => {
    expect(splitSentences("J. Smith wrote it. Next one.").map((s) => s.text)).toEqual([
      "J. Smith wrote it.",
      "Next one.",
    ]);
    expect(splitSentences("")).toEqual([]);
  });
});

describe("extractClaims", () => {
  it("creates claims only for sentences with markers and links citations", () => {
    const ids = createIdFactory();
    const references = [
      ref({ id: "ref_1", index: 1 }),
      ref({ id: "ref_2", index: 2 }),
    ];
    const body = "First claim [1]. No citation here. Second claim [2] and [1, 2].";
    const markers = linkMarkers(body, 0, references);
    const { claims, citations } = extractClaims(body, 0, markers, ids);
    expect(claims.map((claim) => claim.text)).toEqual([
      "First claim [1].",
      "Second claim [2] and [1, 2].",
    ]);
    expect(claims[1].citationIds).toEqual(["cit_2", "cit_3"]);
    expect(citations.map((citation) => [citation.id, citation.claimId, citation.marker])).toEqual([
      ["cit_1", "clm_1", "[1]"],
      ["cit_2", "clm_2", "[2]"],
      ["cit_3", "clm_2", "[1, 2]"],
    ]);
    expect(citations[0].referenceIds).toEqual(["ref_1"]);
  });

  it("keeps orphan citations with empty referenceIds", () => {
    const ids = createIdFactory();
    const body = "Orphan claim [9].";
    const { claims, citations } = extractClaims(body, 0, linkMarkers(body, 0, []), ids);
    expect(claims).toHaveLength(1);
    expect(citations[0].referenceIds).toEqual([]);
  });
});

describe("issues", () => {
  const validRef = ref({ id: "ref_1", index: 1, title: "A title", year: 2020 });
  const duplicateRef = ref({ id: "ref_2", index: 2, title: "A title", year: 2020 });
  const unreadableRef = ref({ id: "ref_3", index: 3, raw: "???", title: undefined, authors: [], readable: false });

  it("builds F05 and stops when no list was found", () => {
    expect(buildIssues({ listFound: false, totalEntries: 0, references: [], citations: [] })).toEqual([
      { code: "F05", message: "We couldn’t find a reference list; paste it or mark where it starts." },
    ]);
  });

  it("builds F02 when there are more than 60 entries", () => {
    const issues = buildIssues({
      listFound: true,
      totalEntries: MAX_REFERENCES + 1,
      references: [validRef],
      citations: [],
    });
    expect(issues).toContainEqual({ code: "F02", message: "We’ll check the first 60 references." });
  });

  it("flags duplicates, unreadable entries and orphan markers", () => {
    const issues = buildIssues({
      listFound: true,
      totalEntries: 3,
      references: [validRef, duplicateRef, unreadableRef],
      citations: [
        { id: "cit_1", marker: "[1]", claimId: "clm_1", referenceIds: ["ref_1"], span: [0, 3] },
        { id: "cit_2", marker: "[9]", claimId: "clm_2", referenceIds: [], span: [4, 7] },
      ],
    });
    expect(issues.map((issue) => issue.code)).toEqual([
      "duplicate_reference",
      "F07",
      "F06",
    ]);
    expect(issues[0].referenceId).toBe("ref_2");
    expect(issues[1].referenceId).toBe("ref_3");
    expect(issues[2].citationId).toBe("cit_2");
    expect(issues[2].message).toBe("[9] has no matching reference");
  });

  it("does not treat unreadable entries as duplicates", () => {
    expect(findDuplicateIssues([unreadableRef, { ...unreadableRef, id: "ref_4", index: 4 }])).toEqual([]);
  });
});

describe("applyAiFallback and parseDraft", () => {
  const draft = [
    "A claim [1].",
    "",
    "References",
    "",
    "[1] ???",
  ].join("\n");

  it("calls the AI fallback only for unreadable entries and marks them ai", async () => {
    const fallback = vi.fn(() => ({
      title: "Recovered title",
      authors: ["Smith, J."],
      year: 2020,
      readable: true,
    }));
    const parsed = await parseDraft(draft, { aiFallback: fallback });
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith({ raw: "???", index: 1 });
    expect(parsed.references[0]).toMatchObject({
      title: "Recovered title",
      parsedBy: "ai",
      readable: true,
    });
    expect(parsed.issues.some((issue) => issue.code === "F07")).toBe(false);
  });

  it("leaves the entry unreadable when the fallback fails or is absent", async () => {
    const failed = await applyAiFallback(
      ref({ id: "ref_1", title: undefined, readable: false }),
      () => {
        throw new Error("busy");
      },
    );
    expect(failed.readable).toBe(false);
    expect(failed.parsedBy).toBe("code");

    const parsed = await parseDraft(draft);
    expect(parsed.references[0].readable).toBe(false);
    expect(parsed.issues).toContainEqual({
      code: "F07",
      message: "We couldn’t read this reference; edit it to check.",
      referenceId: "ref_1",
    });
  });

  it("returns a schema-valid ParseResult with exact spans and stats", async () => {
    const text = "A claim [1]. Another [2].\n\nReferences\n\n[1] Smith, J. (2020). First title. Venue.\n[2] Jones, A. (2021). Second title. Venue.";
    const parsed = await parseDraft(text);
    expect(ParseResultSchema.safeParse(parsed).success).toBe(true);
    expect(parsed.stats).toEqual({
      chars: text.length,
      references: 2,
      citations: 2,
      claims: 2,
    });
    expect(text.slice(parsed.claims[0].span[0], parsed.claims[0].span[1])).toBe(parsed.claims[0].text);
    expect(text.slice(parsed.citations[0].span[0], parsed.citations[0].span[1])).toBe("[1]");
  });

  it("caps references at 60 and raises F02", async () => {
    const entries = Array.from(
      { length: 61 },
      (_, i) => `[${i + 1}] Author${i + 1}, A. (2020). Title number ${i + 1}. Venue.`,
    );
    const parsed = await parseDraft(`Claim [1].\n\nReferences\n\n${entries.join("\n")}`);
    expect(parsed.references).toHaveLength(60);
    expect(parsed.issues.map((issue) => issue.code)).toContain("F02");
  });

  it("returns F05 for no reference list and for empty input", async () => {
    for (const text of ["Claim [1].", "", "   ", "%%% garbage"]) {
      const parsed = await parseDraft(text);
      expect(parsed.references).toEqual([]);
      expect(parsed.issues.map((issue) => issue.code)).toEqual(["F05"]);
    }
  });
});

describe("excerpts with gaps in the numbering", () => {
  const refs = (lines: string[]) =>
    splitReferences(["Text [7, 12].", "", "References", "", ...lines].join("\n")).entries.map((entry) => entry.index);

  it("splits [n] lists that skip numbers", () => {
    expect(refs(["[7] Hu, E. (2022). One.", "[12] Lee, K. (2023). Two.", "[13] Kim, J. (2024). Three."])).toEqual([7, 12, 13]);
  });
  it("still joins a wrapped line that starts with a number", () => {
    expect(refs(["1. Abramson, J. AlphaFold", "3. Nature 630.", "2. Jumper, J. Proteins."])).toEqual([1, 2]);
    expect(refs(["[7] Hu, E. See also", "[3] in the appendix."])).toEqual([7]);
  });
});
