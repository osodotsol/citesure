import type { Check, EvidencePassage, Quote } from "@/lib/model";

export const ABSTRACT_TEXT =
  "We propose a new simple network architecture, the Transformer, based solely on attention mechanisms.";

export const SUPPORT_QUOTE_TEXT = "based solely on attention mechanisms";

export function makePassage(overrides: Partial<EvidencePassage> = {}): EvidencePassage {
  return {
    id: "psg_1",
    sourceId: "src_1",
    kind: "abstract",
    text: ABSTRACT_TEXT,
    provider: "openalex",
    url: "https://openalex.org/W1",
    retrievedAt: "2026-12-23T12:00:00.000Z",
    ...overrides,
  };
}

export function makeQuote(overrides: Partial<Quote> = {}): Quote {
  const text = overrides.text ?? SUPPORT_QUOTE_TEXT;
  const natural = ABSTRACT_TEXT.indexOf(text);
  const start = overrides.start ?? (natural >= 0 ? natural : ABSTRACT_TEXT.indexOf(SUPPORT_QUOTE_TEXT));
  return {
    passageId: "psg_1",
    start,
    end: overrides.end ?? start + text.length,
    text,
    stance: "supports",
    ...overrides,
  };
}

/** A valid, looks_fine Check; override any field to build a case. */
export function makeCheck(overrides: Partial<Check> = {}): Check {
  const base: Check = {
    id: "chk_1",
    claimId: "clm_1",
    referenceId: "ref_1",
    stage: "done",
    identity: "found",
    source: {
      id: "src_1",
      provider: "openalex",
      providerId: "W1",
      url: "https://openalex.org/W1",
      title: "Attention Is All You Need",
      authors: ["Ashish Vaswani", "Noam Shazeer"],
      year: 2017,
      venue: "NeurIPS",
      isOpenAccess: true,
      score: { title: 1, authorOverlap: 1, yearDelta: 0 },
    },
    accuracy: { status: "matches", differs: [] },
    evidenceScope: "abstract_only",
    passages: [makePassage()],
    support: {
      label: "supported",
      reason: "The abstract states the architecture relies on attention mechanisms.",
      quotes: [makeQuote()],
      model: "gemini-2.5-flash",
      promptVersion: "v1",
    },
    attention: "looks_fine",
    providerOutcomes: [{ provider: "openalex", status: "matched" }],
    updatedAt: "2026-12-23T12:00:00.000Z",
  };
  return { ...base, ...overrides };
}
