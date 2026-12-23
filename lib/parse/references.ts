import {
  collapseWhitespace,
  normalizeArxivId,
  normalizeDoi,
  normalizeNewlines,
  stripTrailingPunctuation,
} from "./text";
import type {
  ExtractedReferenceFields,
  ReferenceListStyle,
  SplitReferenceEntry,
  SplitReferenceList,
} from "./types";

const REFERENCE_HEADING =
  /^(?:#{1,6}[ \t]*)?(?:[ \t]*(?:\d+|[IVXLC]+)[.)][ \t]+)?(references|bibliography|works[ \t]+cited|literature[ \t]+cited|reference[ \t]+list)[ \t]*:?[ \t]*$/gim;
const SECTION_END =
  /^[ \t]*(?:#{1,6}[ \t]*)?(appendix|acknowledg(?:e)?ments?|supplementary|neurips paper checklist)\b/gim;
const NUMBERED_LINE = /^[ \t]*(?:\[(\d+)\]|\((\d+)\)|(\d+)[.)])[ \t]+(.*)$/;
const AUTHOR_START =
  /^(?:[\p{Lu}][\p{L}'’\-]+(?:\s+[\p{Lu}][\p{L}'’\-]+)*,|[\p{Lu}][^()]{0,80}\((?:19|20)\d{2})/u;
const AUTHOR_PART =
  /([\p{Lu}][\p{L}'’\-]+(?:\s+[\p{L}'’\-]+)*),\s*((?:\p{Lu}\.(?:\s*-\s*\p{L}\.)?\s*)+)/gu;
const YEAR_PAREN = /\((?:19|20)\d{2}[a-z]?\)/;

export type ReferenceSection = {
  headingStart: number;
  bodyStart: number;
  end: number;
};

/** Find the English reference-list heading and the slice that holds the list. */
export function findReferenceSection(draft: string): ReferenceSection | null {
  const text = normalizeNewlines(draft);
  const firstHeading = [...text.matchAll(REFERENCE_HEADING)][0];
  if (!firstHeading || firstHeading.index === undefined) return null;
  const headingStart = firstHeading.index;
  const lineEnd = text.indexOf("\n", headingStart);
  const bodyStart = lineEnd === -1 ? text.length : lineEnd + 1;
  let end = text.length;
  SECTION_END.lastIndex = bodyStart;
  const sectionEnd = SECTION_END.exec(text);
  if (sectionEnd && sectionEnd.index > bodyStart) end = sectionEnd.index;
  return { headingStart, bodyStart, end };
}

function splitNumbered(body: string): SplitReferenceEntry[] {
  const entries: SplitReferenceEntry[] = [];
  let current: { index: number; lines: string[] } | null = null;
  for (const line of body.split("\n")) {
    const match = NUMBERED_LINE.exec(line);
    if (match) {
      if (current) {
        const raw = collapseWhitespace(current.lines.join(" "));
        if (raw) entries.push({ index: current.index, raw });
      }
      const index = Number.parseInt(match[1] ?? match[2] ?? match[3], 10);
      current = { index, lines: [match[4] ?? ""] };
    } else if (current) {
      const trimmed = line.trim();
      if (trimmed) current.lines.push(trimmed);
    }
  }
  if (current) {
    const raw = collapseWhitespace(current.lines.join(" "));
    if (raw) entries.push({ index: current.index, raw });
  }
  return entries;
}

function splitAuthorYear(body: string): SplitReferenceEntry[] {
  const entries: SplitReferenceEntry[] = [];
  let current: string[] = [];
  let afterBlank = false;

  const flush = () => {
    const raw = collapseWhitespace(current.join(" "));
    if (raw) entries.push({ index: null, raw });
    current = [];
  };

  for (const line of body.split("\n")) {
    if (line.trim() === "") {
      if (current.length > 0) flush();
      afterBlank = true;
      continue;
    }
    const trimmed = line.trim();
    const indented = /^[ \t]/.test(line);
    if (current.length === 0) {
      current.push(trimmed);
    } else if (!indented && (afterBlank || AUTHOR_START.test(trimmed))) {
      flush();
      current.push(trimmed);
    } else {
      current.push(trimmed);
    }
    afterBlank = false;
  }
  flush();
  return entries;
}

function detectStyle(body: string): ReferenceListStyle {
  for (const line of body.split("\n")) {
    if (NUMBERED_LINE.test(line)) return "numbered";
  }
  return "author-year";
}

/**
 * Split a draft's reference list into entries. Numbered lists use their marker
 * numbers; author-year lists use hanging indents or blank lines.
 */
export function splitReferences(draft: string): SplitReferenceList {
  const text = normalizeNewlines(draft);
  const section = findReferenceSection(text);
  if (!section) {
    return {
      found: false,
      style: null,
      entries: [],
      totalEntries: 0,
      headingStart: null,
      bodyStart: null,
      end: text.length,
    };
  }
  const body = text.slice(section.bodyStart, section.end);
  const style = detectStyle(body);
  const entries = style === "numbered" ? splitNumbered(body) : splitAuthorYear(body);
  return {
    found: true,
    style,
    entries,
    totalEntries: entries.length,
    headingStart: section.headingStart,
    bodyStart: section.bodyStart,
    end: section.end,
  };
}

function parseAuthorSegment(segment: string): string[] {
  const cleaned = collapseWhitespace(segment).replace(/^and\s+/iu, "").replace(/[&,;]+$/u, "");
  if (!cleaned) return [];
  const authors: string[] = [];
  for (const match of cleaned.matchAll(AUTHOR_PART)) {
    const surname = match[1].replace(/\s+/g, " ").trim();
    const initials = match[2].replace(/\s+/g, " ").trim();
    authors.push(`${surname}, ${initials}`);
  }
  if (authors.length > 0) return authors;
  return cleaned
    .split(/\s+(?:and|&)\s+|;\s*/u)
    .map((part) => part.replace(/[&,;]+$/u, "").trim())
    .filter(Boolean);
}

function cleanTitle(value: string): string {
  return collapseWhitespace(value.replace(/^[“”"']+|[“”"']+$/gu, "").replace(/\.$/u, ""));
}

function cleanVenue(value: string): string | undefined {
  const withoutIdentifiers = value
    .replace(/https?:\/\/doi\.org\/\S+/giu, " ")
    .replace(/\bdoi:\s*\S+/giu, " ")
    .replace(/\barxiv:\s*\d{4}\.\d{4,5}(?:v\d+)?\.?/giu, " ")
    .replace(/https?:\/\/arxiv\.org\/(?:abs|pdf)\/\S+/giu, " ");
  const withoutYear = withoutIdentifiers.replace(/,?\s*(?:19|20)\d{2}\.?$/u, " ");
  const cleaned = stripTrailingPunctuation(collapseWhitespace(withoutYear));
  return cleaned || undefined;
}

/**
 * Extract reference fields from one raw entry. Code-only; callers decide
 * whether to run the AI fallback for unreadable entries.
 */
export function extractFields(raw: string): ExtractedReferenceFields {
  const text = collapseWhitespace(raw);
  const doi = normalizeDoi(text) || undefined;
  const arxivId = normalizeArxivId(text) || undefined;

  const yearParen = text.match(YEAR_PAREN) ?? text.match(/\((?:19|20)\d{2}\)/u);
  const yearMatch =
    yearParen ??
    text.match(/\b(?:19|20)\d{2}\b/u) ??
    text.match(/\((?:jan|feb|mar|apr|may|june|july|aug|sept|oct|nov|dec)?\.?\s*((?:19|20)\d{2})\)/iu);
  const year = yearMatch
    ? Number.parseInt(yearMatch[0].replace(/[()a-z]/giu, ""), 10)
    : undefined;

  const authorYear = text.match(/^(.*?)\s*(\((?:19|20)\d{2}[a-z]?\))/u);
  let authors: string[] = [];
  let rest = "";

  if (authorYear) {
    authors = parseAuthorSegment(authorYear[1]);
    rest = text.slice(authorYear[0].length).replace(/^[\s.]+/u, "");
  } else {
    // IEEE-like fallback: "Authors. Title. Venue, year." with no year
    // parenthesis after the authors.
    const firstDot = text.indexOf(". ");
    if (firstDot > 0) {
      authors = parseAuthorSegment(text.slice(0, firstDot));
      const afterAuthors = text.slice(firstDot + 2);
      rest = afterAuthors;
    } else {
      rest = text.replace(/^[“”"']+/u, "");
    }
  }

  let title: string | undefined;
  let venue: string | undefined;
  const titleEnd = rest.indexOf(". ");
  if (titleEnd >= 0) {
    title = cleanTitle(rest.slice(0, titleEnd));
    venue = cleanVenue(rest.slice(titleEnd + 2));
  } else if (rest.endsWith(".")) {
    title = cleanTitle(rest.slice(0, -1));
  } else if (rest) {
    title = cleanTitle(rest);
  }
  if (!title || !/[A-Za-z]/u.test(title)) title = undefined;

  const readable = Boolean(title);
  const fields: ExtractedReferenceFields = {
    authors,
    readable,
  };
  if (title) fields.title = title;
  if (year !== undefined && !Number.isNaN(year)) fields.year = year;
  if (venue) fields.venue = venue;
  if (doi) fields.doi = doi;
  if (arxivId) fields.arxivId = arxivId;
  return fields;
}
