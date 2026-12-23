import { ParseResultSchema, type ParseResult, type Reference } from "@/lib/model";
import { applyAiFallback } from "./fallback";
import { buildIssues } from "./issues";
import { linkMarkers } from "./markers";
import { extractFields, splitReferences } from "./references";
import { extractClaims } from "./sentences";
import { normalizeNewlines } from "./text";
import { createIdFactory, MAX_REFERENCES, type ParseOptions } from "./types";

function emptyResult(chars: number, issues: ParseResult["issues"]): ParseResult {
  return ParseResultSchema.parse({
    references: [],
    claims: [],
    citations: [],
    issues,
    stats: { chars, references: 0, citations: 0, claims: 0 },
  });
}

/**
 * Parse a pasted draft into the canonical ParseResult:
 * split references, extract fields, link markers, extract claim sentences,
 * and record F02/F05/F06/F07/duplicate_reference issues.
 * The optional AI fallback is injected; this module never calls a provider.
 */
export async function parseDraft(
  draft: string,
  options: ParseOptions = {},
): Promise<ParseResult> {
  const text = normalizeNewlines(draft);
  const ids = createIdFactory();
  const split = splitReferences(text);

  if (!split.found || split.entries.length === 0 || split.bodyStart === null) {
    return emptyResult(text.length, buildIssues({
      listFound: false,
      totalEntries: split.totalEntries,
      references: [],
      citations: [],
    }));
  }

  const entries = split.entries.slice(0, MAX_REFERENCES);
  let references: Reference[] = entries.map((entry) => {
    const fields = extractFields(entry.raw);
    return {
      id: ids.reference(),
      index: entry.index,
      raw: entry.raw,
      ...fields,
      parsedBy: "code",
    };
  });

  if (options.aiFallback) {
    references = await Promise.all(
      references.map((reference) => applyAiFallback(reference, options.aiFallback)),
    );
  }

  const bodyEnd = split.headingStart ?? 0;
  const bodyText = text.slice(0, bodyEnd);
  const markers = linkMarkers(bodyText, 0, references);
  const { claims, citations } = extractClaims(bodyText, 0, markers, ids);
  const issues = buildIssues({
    listFound: true,
    totalEntries: split.totalEntries,
    references,
    citations,
  });

  return ParseResultSchema.parse({
    references,
    claims,
    citations,
    issues,
    stats: {
      chars: text.length,
      references: references.length,
      citations: citations.length,
      claims: claims.length,
    },
  });
}
