import { extractFields } from "../../../lib/parse";
import type { ResolveRequest } from "../../../lib/resolve/types";

/** Turn a raw corpus reference into the resolver's input. */
export function toResolveRequest(raw: string): ResolveRequest {
  const fields = extractFields(raw);
  if (fields.readable && fields.title) {
    return {
      title: fields.title,
      authors: fields.authors,
      year: fields.year,
      venue: fields.venue,
      doi: fields.doi,
      arxivId: fields.arxivId,
      readable: true,
    };
  }
  // Fallback for non-APA corpus entries: authors before the first period,
  // the first four-digit year, and the text between the first two periods.
  const firstPeriod = raw.indexOf(".");
  const authorsPart = firstPeriod > 0 ? raw.slice(0, firstPeriod).trim() : raw.trim();
  const yearMatch = raw.match(/\b(19|20)\d{2}\b/u);
  const afterFirst = firstPeriod >= 0 ? raw.slice(firstPeriod + 1).trim() : raw;
  const nextPeriod = afterFirst.indexOf(".");
  const title = nextPeriod > 0 ? afterFirst.slice(0, nextPeriod).trim() : afterFirst.trim();
  const doi = raw.match(/\b10\.\d{4,9}\/[^\s,;]+/u)?.[0];
  const arxivId = raw.match(/\barXiv:\s*(\d{4}\.\d{4,5})(?:v\d+)?/iu)?.[1];
  return {
    title: title || raw,
    authors: authorsPart ? authorsPart.split(/,| and /u).map((part) => part.trim()).filter(Boolean) : [],
    year: yearMatch ? Number.parseInt(yearMatch[0], 10) : undefined,
    doi,
    arxivId,
    readable: true,
  };
}
