import type { Citation, Issue, Reference } from "@/lib/model";
import { normalizeKey } from "./text";
import { MAX_REFERENCES } from "./types";

export type IssueInput = {
  listFound: boolean;
  totalEntries: number;
  references: Reference[];
  citations: Citation[];
};

function duplicateKey(reference: Reference): string | null {
  if (!reference.readable) return null;
  if (reference.doi) return `doi:${reference.doi.toLowerCase()}`;
  if (reference.title) {
    return `title:${normalizeKey(reference.title)}:${reference.year ?? ""}`;
  }
  return null;
}

/** Flag every reference after the first with the same DOI or title/year. */
export function findDuplicateIssues(references: Reference[]): Issue[] {
  const seen = new Map<string, Reference>();
  const issues: Issue[] = [];
  for (const reference of references) {
    const key = duplicateKey(reference);
    if (!key) continue;
    const first = seen.get(key);
    if (first) {
      issues.push({
        code: "duplicate_reference",
        message: `Duplicate of reference ${first.index ?? first.title ?? first.id}.`,
        referenceId: reference.id,
      });
    } else {
      seen.set(key, reference);
    }
  }
  return issues;
}

/**
 * Build the parse Issues: F05 (no list), F02 (over 60 references), F07
 * (unreadable entry), duplicate_reference, and F06 (orphan marker).
 */
export function buildIssues({
  listFound,
  totalEntries,
  references,
  citations,
}: IssueInput): Issue[] {
  const issues: Issue[] = [];
  if (!listFound) {
    issues.push({
      code: "F05",
      message: "We couldn’t find a reference list; paste it or mark where it starts.",
    });
    return issues;
  }
  if (totalEntries > MAX_REFERENCES) {
    issues.push({
      code: "F02",
      message: `We’ll check the first ${MAX_REFERENCES} references.`,
    });
  }
  issues.push(...findDuplicateIssues(references));
  for (const reference of references) {
    if (!reference.readable) {
      issues.push({
        code: "F07",
        message: "We couldn’t read this reference; edit it to check.",
        referenceId: reference.id,
      });
    }
  }
  for (const citation of citations) {
    if (citation.referenceIds.length === 0) {
      issues.push({
        code: "F06",
        message: `${citation.marker} has no matching reference`,
        citationId: citation.id,
      });
    }
  }
  return issues;
}
