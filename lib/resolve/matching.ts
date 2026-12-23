import type { DiffersField, Reference, SourceRecord } from "@/lib/model";
import type { ProviderCandidate, ResolveRequest } from "./types";

export const MATCH_THRESHOLDS = {
  foundTitle: 0.92,
  differsTitleLow: 0.75,
  ambiguousTitle: 0.85,
  ambiguousGap: 0.03,
  yearTolerance: 1,
} as const;

export type CandidateScore = {
  title: number;
  authorOverlap: number;
  yearDelta: number | null;
};

export type MatchVerdict =
  | { kind: "matches"; candidate: ProviderCandidate; score: CandidateScore; differs: [] }
  | { kind: "differs"; candidate: ProviderCandidate; score: CandidateScore; differs: DiffersField[] }
  | { kind: "ambiguous"; candidates: ProviderCandidate[]; scores: CandidateScore[] }
  | { kind: "no_match" };

export function normalizeTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function tokenize(title: string): string[] {
  const normalized = normalizeTitle(title);
  return normalized ? normalized.split(/\s+/u) : [];
}

/** Multiset Dice coefficient; 1 for identical token bags. */
export function titleSimilarity(left: string, right: string): number {
  const a = tokenize(left);
  const b = tokenize(right);
  if (a.length === 0 || b.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const token of a) counts.set(token, (counts.get(token) ?? 0) + 1);
  let intersection = 0;
  for (const token of b) {
    const current = counts.get(token) ?? 0;
    if (current > 0) {
      intersection += 1;
      counts.set(token, current - 1);
    }
  }
  return (2 * intersection) / (a.length + b.length);
}

export function surnameOf(author: string): string {
  const cleaned = author.trim();
  if (!cleaned) return "";
  if (cleaned.includes(",")) {
    return normalizeTitle(cleaned.split(",")[0] ?? "");
  }
  const parts = cleaned.split(/\s+/u);
  return normalizeTitle(parts[parts.length - 1] ?? cleaned);
}

function sharedSurname(referenceAuthors: string[], candidateAuthors: string[]): boolean {
  const referenceSurnames = new Set(referenceAuthors.map(surnameOf).filter(Boolean));
  if (referenceSurnames.size === 0) return false;
  return candidateAuthors.some((author) => {
    const surname = surnameOf(author);
    return surname !== "" && referenceSurnames.has(surname);
  });
}

export function yearDelta(referenceYear: number | undefined, candidateYear: number | undefined): number | null {
  if (referenceYear === undefined || candidateYear === undefined) return null;
  return Math.abs(referenceYear - candidateYear);
}

export function scoreCandidate(
  reference: ResolveRequest,
  candidate: ProviderCandidate,
): CandidateScore {
  return {
    title: titleSimilarity(reference.title ?? "", candidate.title),
    authorOverlap: sharedSurname(reference.authors, candidate.authors) ? 1 : 0,
    yearDelta: yearDelta(reference.year, candidate.year),
  };
}

function venueMatches(referenceVenue: string | undefined, candidateVenue: string | undefined): boolean {
  if (!referenceVenue || !candidateVenue) return true;
  const left = normalizeTitle(referenceVenue);
  const right = normalizeTitle(candidateVenue);
  if (!left || !right) return true;
  return left === right || left.includes(right) || right.includes(left);
}

export function differsFields(
  reference: ResolveRequest,
  candidate: ProviderCandidate,
  score: CandidateScore,
): DiffersField[] {
  const fields: DiffersField[] = [];
  if (score.title < MATCH_THRESHOLDS.foundTitle) fields.push("title");
  if (score.authorOverlap === 0) fields.push("authors");
  if (score.yearDelta !== null && score.yearDelta > MATCH_THRESHOLDS.yearTolerance) {
    fields.push("year");
  }
  if (!venueMatches(reference.venue, candidate.venue)) fields.push("venue");
  return fields;
}

function candidateKey(candidate: ProviderCandidate): string {
  if (candidate.doi) return `doi:${candidate.doi.toLowerCase()}`;
  if (candidate.arxivId) return `arxiv:${candidate.arxivId}`;
  return `${normalizeTitle(candidate.title)}:${candidate.year ?? ""}`;
}

export function deduplicateCandidates(candidates: ProviderCandidate[]): ProviderCandidate[] {
  const seen = new Set<string>();
  const unique: ProviderCandidate[] = [];
  for (const candidate of candidates) {
    const key = candidateKey(candidate);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(candidate);
  }
  return unique;
}

/**
 * Apply the matching rule from PLAN.md:
 * found+matches, found+differs, ambiguous, or no match.
 */
export function matchCandidates(
  reference: ResolveRequest,
  rawCandidates: ProviderCandidate[],
): MatchVerdict {
  const candidates = deduplicateCandidates(rawCandidates);
  if (candidates.length === 0) return { kind: "no_match" };

  const scored = candidates
    .map((candidate) => ({ candidate, score: scoreCandidate(reference, candidate) }))
    .sort((left, right) => {
      const titleDelta = right.score.title - left.score.title;
      if (Math.abs(titleDelta) > 0.001) return titleDelta;
      const authorDelta = right.score.authorOverlap - left.score.authorOverlap;
      if (authorDelta !== 0) return authorDelta;
      const leftYear = left.score.yearDelta ?? 99;
      const rightYear = right.score.yearDelta ?? 99;
      return leftYear - rightYear;
    });

  const [best, second] = scored;
  if (!best) return { kind: "no_match" };

  const ambiguous =
    second !== undefined &&
    best.score.title >= MATCH_THRESHOLDS.ambiguousTitle &&
    second.score.title >= MATCH_THRESHOLDS.ambiguousTitle &&
    best.score.title - second.score.title <= MATCH_THRESHOLDS.ambiguousGap;
  if (ambiguous) {
    return {
      kind: "ambiguous",
      candidates: scored.slice(0, 3).map((item) => item.candidate),
      scores: scored.slice(0, 3).map((item) => item.score),
    };
  }

  const { title, authorOverlap, yearDelta } = best.score;
  const yearOk = yearDelta === null || yearDelta <= MATCH_THRESHOLDS.yearTolerance;
  if (title >= MATCH_THRESHOLDS.foundTitle && authorOverlap === 1 && yearOk) {
    return { kind: "matches", candidate: best.candidate, score: best.score, differs: [] };
  }
  if (title >= MATCH_THRESHOLDS.foundTitle) {
    return {
      kind: "differs",
      candidate: best.candidate,
      score: best.score,
      differs: differsFields(reference, best.candidate, best.score),
    };
  }
  if (
    title >= MATCH_THRESHOLDS.differsTitleLow &&
    authorOverlap === 1 &&
    yearOk
  ) {
    return {
      kind: "differs",
      candidate: best.candidate,
      score: best.score,
      differs: differsFields(reference, best.candidate, best.score),
    };
  }
  return { kind: "no_match" };
}

/** Convert an internal candidate into the canonical SourceRecord shape. */
export function toSourceRecord(
  candidate: ProviderCandidate,
  score: CandidateScore,
): SourceRecord {
  return {
    id: `src_${candidate.provider}_${candidate.providerId.replace(/[^a-zA-Z0-9_-]/gu, "")}`,
    provider: candidate.provider,
    providerId: candidate.providerId,
    url: candidate.url,
    title: candidate.title,
    authors: candidate.authors,
    year: candidate.year,
    venue: candidate.venue,
    doi: candidate.doi,
    isOpenAccess: candidate.isOpenAccess,
    score,
  };
}

export type MatchReference = Pick<Reference, "title" | "authors" | "year" | "venue" | "doi" | "arxivId" | "readable">;
