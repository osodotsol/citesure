import type { Citation, Claim } from "@/lib/model";
import type { IdFactory, MarkerLink, SentenceSpan } from "./types";

const ABBREVIATIONS = new Set([
  "al",
  "e.g",
  "i.e",
  "etc",
  "vs",
  "cf",
  "fig",
  "figs",
  "eq",
  "eqs",
  "no",
  "vol",
  "pp",
  "p",
  "dr",
  "mr",
  "mrs",
  "ms",
  "prof",
  "st",
  "jr",
  "sr",
  "inc",
  "approx",
  "ca",
  "ed",
  "eds",
  "ref",
  "refs",
  "sec",
  "ch",
  "tab",
]);

function isWhitespace(char: string): boolean {
  return /\s/u.test(char);
}

function tokenBefore(text: string, index: number): string {
  let start = index;
  while (start > 0 && /[\p{L}.]/u.test(text[start - 1])) start -= 1;
  return text.slice(start, index + 1);
}

function isBoundary(text: string, index: number): boolean {
  const char = text[index];
  if (char !== "." && char !== "!" && char !== "?") return false;

  if (char === ".") {
    const prev = text[index - 1] ?? "";
    const next = text[index + 1] ?? "";
    if (/\d/u.test(prev) && /\d/u.test(next)) return false;
    if (prev === ".") return false;

    const rawToken = tokenBefore(text, index);
    const token = rawToken.toLowerCase();
    if (ABBREVIATIONS.has(token) || ABBREVIATIONS.has(token.replace(/\.$/u, ""))) {
      return false;
    }
    // A single capital initial, e.g. "J. Smith".
    if (/^[A-Z]\.$/u.test(rawToken) && (index === 1 || isWhitespace(text[index - 2]))) {
      return false;
    }
  }

  let nextIndex = index + 1;
  while (nextIndex < text.length && isWhitespace(text[nextIndex])) nextIndex += 1;
  if (nextIndex >= text.length) return true;
  const nextChar = text[nextIndex];
  if (/[\p{Ll}\d,;:)\]]/u.test(nextChar)) return false;
  return true;
}

/**
 * Split prose into sentence spans without breaking on "et al.", "e.g.",
 * decimals or "Fig.". Spans are offsets into the original draft.
 */
export function splitSentences(text: string, baseOffset = 0): SentenceSpan[] {
  const sentences: SentenceSpan[] = [];
  let start = 0;

  const emit = (from: number, to: number) => {
    let trimStart = from;
    let trimEnd = to;
    while (trimStart < trimEnd && isWhitespace(text[trimStart])) trimStart += 1;
    while (trimEnd > trimStart && isWhitespace(text[trimEnd - 1])) trimEnd -= 1;
    if (trimEnd > trimStart) {
      sentences.push({
        text: text.slice(trimStart, trimEnd),
        span: [baseOffset + trimStart, baseOffset + trimEnd],
      });
    }
  };

  for (let index = 0; index < text.length; index += 1) {
    if (!isBoundary(text, index)) continue;
    let end = index + 1;
    while (end < text.length && /[”’"']/u.test(text[end])) end += 1;
    emit(start, end);
    start = end;
  }
  emit(start, text.length);
  return sentences;
}

/**
 * Turn marker occurrences into claims (sentences that contain a citation) and
 * citations. Markers with no matching reference become F06 issues.
 */
export function extractClaims(
  bodyText: string,
  baseOffset: number,
  markers: MarkerLink[],
  ids: IdFactory,
): { claims: Claim[]; citations: Citation[] } {
  const claims: Claim[] = [];
  const citations: Citation[] = [];
  const ordered = [...markers].sort((a, b) => a.span[0] - b.span[0]);

  for (const sentence of splitSentences(bodyText, baseOffset)) {
    const inside = ordered.filter(
      (marker) =>
        marker.span[0] >= sentence.span[0] && marker.span[1] <= sentence.span[1],
    );
    if (inside.length === 0) continue;

    const claimId = ids.claim();
    const citationIds: string[] = [];
    for (const marker of inside) {
      const citationId = ids.citation();
      citationIds.push(citationId);
      citations.push({
        id: citationId,
        marker: marker.marker,
        claimId,
        referenceIds: marker.referenceIds,
        span: marker.span,
      });
    }
    claims.push({
      id: claimId,
      text: sentence.text,
      span: sentence.span,
      citationIds,
    });
  }

  return { claims, citations };
}
