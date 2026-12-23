import type { Reference } from "@/lib/model";
import { normalizeKey, surnameOf } from "./text";
import type { MarkerLink } from "./types";

const NUMBERED_MARKER =
  /\[(\d+(?:\s*[-–—]\s*\d+)?(?:\s*,\s*\d+(?:\s*[-–—]\s*\d+)?)*)\]/g;
const PAREN_MARKER = /\(([^()]+)\)/g;
const NARRATIVE_MARKER =
  /\b([\p{Lu}][\p{L}'’\-]+)(?:\s+(?:et\s+al\.?|(?:and|&)\s+[\p{Lu}][\p{L}'’\-]+))?\s*\(((?:19|20)\d{2}[a-z]?)\)/gu;
const AUTHOR_YEAR_PART =
  /^([\p{Lu}][\p{L}'’\-]+)(?:\s+(?:et\s+al\.?|(?:and|&)\s+[\p{Lu}][\p{L}'’\-]+))?\s*,?\s*((?:19|20)\d{2}[a-z]?)$/u;

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

function numberedReferences(inner: string, references: Reference[]): string[] {
  const wanted = new Set<number>();
  for (const part of inner.split(",")) {
    const range = part.trim().match(/^(\d+)\s*[-–—]\s*(\d+)$/u);
    if (range) {
      const start = Number.parseInt(range[1], 10);
      const end = Number.parseInt(range[2], 10);
      if (end >= start && end - start <= 100) {
        for (let value = start; value <= end; value += 1) wanted.add(value);
      }
    } else {
      const value = Number.parseInt(part.trim(), 10);
      if (!Number.isNaN(value)) wanted.add(value);
    }
  }
  return references
    .filter((reference) => reference.index !== null && wanted.has(reference.index))
    .map((reference) => reference.id);
}

function authorYearReferences(
  surname: string,
  yearToken: string,
  references: Reference[],
): string[] {
  const surnameKey = normalizeKey(surname);
  const year = Number.parseInt(yearToken.slice(0, 4), 10);
  return references
    .filter(
      (reference) =>
        reference.year === year &&
        reference.authors.some((author) => surnameOf(author) === surnameKey),
    )
    .map((reference) => reference.id);
}

function parseAuthorYearPart(part: string): { surname: string; year: string } | null {
  const match = part.trim().match(AUTHOR_YEAR_PART);
  if (!match) return null;
  return { surname: match[1], year: match[2] };
}

/**
 * Find citation markers in body text and link them to references.
 * Numbered ranges/lists and author-year markers are supported. A marker with
 * no matching reference keeps referenceIds = [] so the caller can raise F06.
 */
export function linkMarkers(
  bodyText: string,
  baseOffset: number,
  references: Reference[],
): MarkerLink[] {
  type Found = { start: number; end: number; marker: string; referenceIds: string[] };
  const found: Found[] = [];

  for (const match of bodyText.matchAll(NUMBERED_MARKER)) {
    if (match.index === undefined) continue;
    found.push({
      start: match.index,
      end: match.index + match[0].length,
      marker: match[0],
      referenceIds: numberedReferences(match[1], references),
    });
  }

  for (const match of bodyText.matchAll(PAREN_MARKER)) {
    if (match.index === undefined) continue;
    const parts = match[1].split(";").map(parseAuthorYearPart).filter((part) => part !== null);
    if (parts.length === 0) continue;
    // Only treat a parenthetical as an author-year marker if every part parsed.
    if (parts.length !== match[1].split(";").length) continue;
    const referenceIds = unique(
      parts.flatMap((part) => authorYearReferences(part.surname, part.year, references)),
    );
    found.push({
      start: match.index,
      end: match.index + match[0].length,
      marker: match[0],
      referenceIds,
    });
  }

  for (const match of bodyText.matchAll(NARRATIVE_MARKER)) {
    if (match.index === undefined) continue;
    found.push({
      start: match.index,
      end: match.index + match[0].length,
      marker: match[0],
      referenceIds: authorYearReferences(match[1], match[2], references),
    });
  }

  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const links: MarkerLink[] = [];
  let cursor = -1;
  for (const item of found) {
    if (item.start < cursor) continue;
    cursor = item.end;
    links.push({
      marker: item.marker,
      span: [baseOffset + item.start, baseOffset + item.end],
      referenceIds: item.referenceIds,
    });
  }
  return links;
}
