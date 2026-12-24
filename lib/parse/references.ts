import {
  collapseWhitespace,
  normalizeArxivId,
  normalizeDoi,
  normalizeKey,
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
  /^[ \t]*(?:#{1,6}[ \t]*)?(?:(?:[A-Z]|\d+)[.)]?\s+)?(?:technical\s+)?(appendix|appendices|acknowledg(?:e)?ments?|supplementary|neurips paper checklist)\b/gim;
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
  let expectedIndex: number | null = null;

  const flush = () => {
    if (!current) return;
    const raw = collapseWhitespace(current.lines.join(" "));
    if (raw) entries.push({ index: current.index, raw });
    current = null;
  };

  for (const line of body.split("\n")) {
    const match = NUMBERED_LINE.exec(line);
    if (match) {
      const index = Number.parseInt(match[1] ?? match[2] ?? match[3], 10);
      // A pasted excerpt can skip numbers. "[12]" is clearly a marker, but "12."
      // at the start of a wrapped line may be a volume or page, so it must follow on.
      const skipsAhead = match[1] !== undefined && expectedIndex !== null && index > expectedIndex;
      const isNewEntry = current === null || expectedIndex === index || skipsAhead;
      if (isNewEntry) {
        flush();
        current = { index, lines: [match[4] ?? ""] };
        expectedIndex = index + 1;
      } else if (current) {
        // A wrapped line that happens to start with a number (e.g. "3. Nature...").
        const trimmed = line.trim();
        if (trimmed) current.lines.push(trimmed);
      }
    } else if (current) {
      const trimmed = line.trim();
      if (trimmed) current.lines.push(trimmed);
    }
  }
  flush();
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
    .flatMap((part) => {
      // "Edward Hu, Yelong Shen" is two people; "Hu, Edward" is one.
      const names = part.split(/,\s*/u);
      return names.every((name) => /\s/u.test(name)) ? names : [part];
    })
    .filter((name) => name && !/^et\s+al\.?$/iu.test(name));
}

function cleanTitle(value: string): string {
  return collapseWhitespace(
    value
      .replace(/^[“”"']+|[“”"']+$/gu, "")
      .replace(/\.$/u, "")
      .replace(/\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?$/iu, ""),
  );
}

function cleanVenue(value: string): string | undefined {
  const withoutIdentifiers = value
    .replace(/https?:\/\/doi\.org\/\S+/giu, " ")
    .replace(/https?:\/\/\S+/giu, " ")
    .replace(/https?\s*:\s*\/\s*\/\s*\S+/giu, " ")
    .replace(/\bdoi:\s*\S+/giu, " ")
    .replace(/\barxiv:\s*\d{4}\.\d{4,5}(?:v\d+)?\.?/giu, " ")
    .replace(/https?:\/\/arxiv\.org\/(?:abs|pdf)\/\S+/giu, " ");
  const withoutDate = withoutIdentifiers.replace(
    /\s*\((?:[A-Za-z]+\.?\s*)?(?:19|20)\d{2}\)\.?$/u,
    " ",
  );
  const withoutYear = withoutDate.replace(/,?\s*(?:19|20)\d{2}\.?$/u, " ");
  const cleaned = stripTrailingPunctuation(collapseWhitespace(withoutYear));
  return cleaned || undefined;
}

function looksLikeUrl(value: string): boolean {
  return (
    /^https?\s*:\s*\/\s*\//iu.test(value) ||
    /^www\s*\./iu.test(value) ||
    /\bhttps?\s*:\s*\/\s*\//iu.test(value)
  );
}

function looksLikeAuthorList(value: string): boolean {
  const title = collapseWhitespace(value);
  if (!title) return true;
  if (/\bet\s+al\.?$/iu.test(title)) return true;
  if (/^&\s*[\p{Lu}][\p{L}'’\-]+,\s*\p{Lu}\./u.test(title)) return true;
  if (/^[\p{Lu}]\.,\s*[\p{Lu}]/u.test(title)) return true;
  if (/^[\p{Lu}][\p{L}'’\-]+,\s*(?:\p{Lu}\.|\p{Lu}\b)/u.test(title)) return true;
  return false;
}

function findAuthorEnd(text: string): number {
  for (let index = 0; index < text.length - 1; index += 1) {
    if (text[index] !== "." || text[index + 1] !== " ") continue;
    let start = index;
    while (start > 0 && /[\p{L}.]/u.test(text[start - 1])) start -= 1;
    const token = text.slice(start, index + 1);
    if (/^(?:\p{Lu}\.)+$/u.test(token) || /^al\.$/iu.test(token)) continue;
    return index;
  }
  return -1;
}

function looksLikeAuthorSegment(segment: string): boolean {
  const words = segment.split(/\s+/u).filter(Boolean);
  return /,|&|\band\b/iu.test(segment) || words.length <= 5;
}

const ET_AL_PREFIX = /^(.*?\bet\s+al\.?)\s+(.+)$/iu;
const NPL_AUTHOR_TOKEN =
  /^(?:\p{Lu}\.\s+)?[\p{Lu}][\p{L}'’\-]+(?:\s+[IVX]+)?,\s*(?:\p{Lu}\.(?:\s*-\s*\p{L}\.)?\s*)+(?:,\s*|&\s*|and\s+)?/u;

function splitNplAuthors(text: string): { authorsPart: string; rest: string } | null {
  const etAl = text.match(ET_AL_PREFIX);
  if (etAl) return { authorsPart: etAl[1], rest: etAl[2] };

  let index = 0;
  let count = 0;
  while (index < text.length) {
    const rest = text.slice(index);
    const match = rest.match(NPL_AUTHOR_TOKEN);
    if (!match) break;
    index += match[0].length;
    count += 1;
    const nextEtAl = text.slice(index).match(/^et\s+al\.?\s*/iu);
    if (nextEtAl) {
      index += nextEtAl[0].length;
      break;
    }
  }
  if (count === 0) return null;
  return {
    authorsPart: text.slice(0, index).trim(),
    rest: text.slice(index).trim(),
  };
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

  const authorYearCandidate = text.match(/^(.*?)\s*(\((?:19|20)\d{2}[a-z]?\))/u);
  const authorYear =
    authorYearCandidate && findAuthorEnd(authorYearCandidate[1]) === -1
      ? authorYearCandidate
      : null;
  let authors: string[] = [];
  let rest = "";

  if (authorYear) {
    authors = parseAuthorSegment(authorYear[1]);
    rest = text.slice(authorYear[0].length).replace(/^[\s.]+/u, "");
  } else {
    const npl = splitNplAuthors(text);
    if (npl) {
      authors = parseAuthorSegment(npl.authorsPart);
      rest = npl.rest;
    } else {
      // IEEE-like fallback: "Authors. Title. Venue, year." with no year
      // parenthesis after the authors. Skip periods that are initials.
      const authorEnd = findAuthorEnd(text);
      if (authorEnd > 0) {
        const segment = text.slice(0, authorEnd).trim();
        if (looksLikeAuthorSegment(segment)) {
          authors = parseAuthorSegment(segment);
          rest = text.slice(authorEnd + 2).trim();
        } else {
          rest = text.replace(/^[“”"']+/u, "");
        }
      } else {
        rest = text.replace(/^[“”"']+/u, "");
      }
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
  if (title && /(?:19|20)\d{2}$/u.test(title) && /https?\s*:/iu.test(text)) {
    title = cleanTitle(title.replace(/\s+(?:19|20)\d{2}$/u, ""));
  }
  if (title) {
    const venueInTitle = title.match(
      /\s+in\s+((?:International Conference|Proceedings of|Advances in Neural|NeurIPS|ICML|ICLR|CVPR|EMNLP|ACL)\b.*)$/u,
    );
    if (venueInTitle && venueInTitle.index !== undefined) {
      const tail = venueInTitle[1].replace(/\([^)]*$/u, "").trim();
      title = cleanTitle(title.slice(0, venueInTitle.index));
      venue = cleanVenue(`${tail} ${venue ?? ""}`);
    }
  }
  if (
    !title ||
    !/[A-Za-z]/u.test(title) ||
    title.replace(/[^A-Za-z]/gu, "").length < 2 ||
    looksLikeUrl(title) ||
    looksLikeAuthorList(title) ||
    (venue !== undefined && normalizeKey(title) === normalizeKey(venue))
  ) {
    title = undefined;
  }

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
