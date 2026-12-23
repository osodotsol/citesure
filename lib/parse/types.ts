import type { Reference, Span } from "@/lib/model";

export const MAX_REFERENCES = 60;

export type ReferenceListStyle = "numbered" | "author-year";

export type SplitReferenceEntry = {
  raw: string;
  index: number | null;
};

export type SplitReferenceList = {
  found: boolean;
  style: ReferenceListStyle | null;
  entries: SplitReferenceEntry[];
  totalEntries: number;
  headingStart: number | null;
  bodyStart: number | null;
  end: number;
};

export type ExtractedReferenceFields = {
  title?: string;
  authors: string[];
  year?: number;
  venue?: string;
  doi?: string;
  arxivId?: string;
  readable: boolean;
};

export type MarkerLink = {
  marker: string;
  span: Span;
  referenceIds: string[];
};

export type SentenceSpan = {
  text: string;
  span: Span;
};

/** Injected AI fallback. Called only for entries the code parser could not read. */
export type AiReferenceFallback = (input: {
  raw: string;
  index: number | null;
}) => Promise<ExtractedReferenceFields | null> | ExtractedReferenceFields | null;

export type ParseOptions = {
  aiFallback?: AiReferenceFallback;
};

export type IdFactory = {
  reference: () => string;
  claim: () => string;
  citation: () => string;
};

export function createIdFactory(): IdFactory {
  let reference = 0;
  let claim = 0;
  let citation = 0;
  return {
    reference: () => `ref_${++reference}`,
    claim: () => `clm_${++claim}`,
    citation: () => `cit_${++citation}`,
  };
}

export type ParsedReference = Reference;
