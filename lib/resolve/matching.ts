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
function bagDice(a: string[], b: string[]): number {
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

function tokenSequenceSimilarity(a: string[], b: string[]): number {
  const maxLength = Math.max(a.length, b.length);
  if (maxLength === 0) return 0;
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + cost);
      diagonal = above;
    }
  }
  return 1 - previous[b.length] / maxLength;
}

/**
 * Title similarity: mostly multiset token overlap, with a sequence component
 * so reordered words do not look identical.
 */
export function titleSimilarity(left: string, right: string): number {
  const a = tokenize(left);
  const b = tokenize(right);
  if (a.length === 0 || b.length === 0) return 0;
  return 0.7 * bagDice(a, b) + 0.3 * tokenSequenceSimilarity(a, b);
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
  const firstCandidate = candidateAuthors[0];
  if (firstCandidate) {
    const tokens = normalizeTitle(firstCandidate).split(/\s+/u).filter(Boolean);
    const phrase = tokens.join(" ");
    for (const surname of referenceSurnames) {
      if (tokens.includes(surname) || ` ${phrase} `.includes(` ${surname} `)) return true;
    }
  }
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

const VENUE_ALIASES: Record<string, string[]> = {
  iclr: ["international conference on learning representations"],
  neurips: [
    "advances in neural information processing systems",
    "neural information processing systems",
  ],
  icml: ["international conference on machine learning"],
  cvpr: [
    "ieee conference on computer vision and pattern recognition",
    "conference on computer vision and pattern recognition",
  ],
  emnlp: ["conference on empirical methods in natural language processing"],
  acl: ["annual meeting of the association for computational linguistics"],
  naacl: ["north american chapter of the association for computational linguistics"],
  tmlr: ["transactions on machine learning research"],
  arxiv: ["arxiv"],
};

function venueMatches(referenceVenue: string | undefined, candidateVenue: string | undefined): boolean {
  if (!referenceVenue || !candidateVenue) return true;
  // Reference lists often write "In ICLR".
  const left = normalizeTitle(referenceVenue).replace(/^in /u, "");
  const right = normalizeTitle(candidateVenue);
  if (!left || !right) return true;
  if (left === right || left.includes(right) || right.includes(left)) return true;
  const leftAliases = VENUE_ALIASES[left] ?? [];
  if (leftAliases.some((alias) => alias === right || right.includes(alias) || alias.includes(right))) {
    return true;
  }
  const rightAliases = VENUE_ALIASES[right] ?? [];
  if (rightAliases.some((alias) => alias === left || left.includes(alias) || alias.includes(left))) {
    return true;
  }
  return false;
}

export function differsFields(
  reference: ResolveRequest,
  candidate: ProviderCandidate,
  score: CandidateScore,
): DiffersField[] {
  const fields: DiffersField[] = [];
  if (score.title < MATCH_THRESHOLDS.foundTitle) fields.push("title");
  const referenceFirstSurname = reference.authors[0] ? surnameOf(reference.authors[0]) : "";
  const firstCandidate = candidate.authors[0];
  const firstCandidateTokens = firstCandidate
    ? normalizeTitle(firstCandidate).split(/\s+/u).filter(Boolean)
    : [];
  const firstCandidatePhrase = firstCandidateTokens.join(" ");
  const firstAuthorShared =
    referenceFirstSurname === "" ||
    candidate.authors.some((author, index) => {
      // CJK/Korean names may put the family name first; accept the cited
      // surname as any token (or hyphenated token sequence) of the matched
      // first author's name.
      if (
        index === 0 &&
        (firstCandidateTokens.includes(referenceFirstSurname) ||
          ` ${firstCandidatePhrase} `.includes(` ${referenceFirstSurname} `))
      ) {
        return true;
      }
      return surnameOf(author) === referenceFirstSurname;
    });
  if (score.authorOverlap === 0 || !firstAuthorShared) fields.push("authors");
  if (score.yearDelta !== null && score.yearDelta > MATCH_THRESHOLDS.yearTolerance) {
    fields.push("year");
  }
  if (!venueMatches(reference.venue, candidate.venue)) fields.push("venue");
  return fields;
}

function candidateKeys(candidate: ProviderCandidate): string[] {
  const keys: string[] = [];
  if (candidate.doi) keys.push(`doi:${candidate.doi.toLowerCase()}`);
  if (candidate.arxivId) keys.push(`arxiv:${candidate.arxivId}`);
  const arxivDoi = candidate.doi?.match(/10\.48550\/arxiv\.(\d{4}\.\d{4,5})/iu)?.[1];
  if (arxivDoi) keys.push(`arxiv:${arxivDoi}`);
  if (!candidate.doi && !candidate.arxivId) {
    keys.push(`${normalizeTitle(candidate.title)}:${candidate.year ?? ""}`);
  }
  return keys;
}

export function deduplicateCandidates(candidates: ProviderCandidate[]): ProviderCandidate[] {
  const seen = new Set<string>();
  const unique: ProviderCandidate[] = [];
  for (const candidate of candidates) {
    const keys = candidateKeys(candidate);
    if (keys.some((key) => seen.has(key))) continue;
    for (const key of keys) seen.add(key);
    unique.push(candidate);
  }
  return unique;
}

type ScoredCandidate = { candidate: ProviderCandidate; score: CandidateScore };

/**
 * Of the records close enough to the best title to be ambiguous, drop those that
 * share no author with the reference, but only when exactly one does share one
 * and the reference names that record's venue. Without a venue the user chooses.
 * Expects the best title first. Post hoc rule, see docs/DECISIONS.md.
 */
function dropUnrelatedCompetitors(
  reference: ResolveRequest,
  scored: ScoredCandidate[],
): ScoredCandidate[] {
  const best = scored[0]?.score.title ?? 0;
  const competes = ({ score }: ScoredCandidate) =>
    score.title >= MATCH_THRESHOLDS.ambiguousTitle && best - score.title <= MATCH_THRESHOLDS.ambiguousGap;
  const sharing = scored.filter((item) => competes(item) && item.score.authorOverlap > 0);
  if (sharing.length !== 1) return scored;
  const { venue } = sharing[0].candidate;
  if (!reference.venue || !venue || !venueMatches(reference.venue, venue)) return scored;
  return scored.filter((item) => !competes(item) || item === sharing[0]);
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

  const ranked = candidates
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

  const scored = dropUnrelatedCompetitors(reference, ranked);
  const [best, second] = scored;
  if (!best) return { kind: "no_match" };

  const venuePreference =
    reference.venue !== undefined &&
    second !== undefined &&
    venueMatches(reference.venue, best.candidate.venue) !==
      venueMatches(reference.venue, second.candidate.venue);
  const bestYearDelta = best.score.yearDelta ?? 99;
  const secondYearDelta = second?.score.yearDelta ?? 99;
  const yearPreference =
    reference.venue !== undefined &&
    second !== undefined &&
    !venueMatches(reference.venue, best.candidate.venue) &&
    !venueMatches(reference.venue, second.candidate.venue) &&
    bestYearDelta < secondYearDelta;
  const ambiguous =
    second !== undefined &&
    best.score.title >= MATCH_THRESHOLDS.ambiguousTitle &&
    second.score.title >= MATCH_THRESHOLDS.ambiguousTitle &&
    best.score.title - second.score.title <= MATCH_THRESHOLDS.ambiguousGap &&
    !venuePreference &&
    !yearPreference;
  if (ambiguous) {
    return {
      kind: "ambiguous",
      candidates: scored.slice(0, 3).map((item) => item.candidate),
      scores: scored.slice(0, 3).map((item) => item.score),
    };
  }

  return verdictFor(reference, best.candidate, best.score);
}

/** The matching rule for one candidate, also used when the user picks one (F08). */
export function verdictFor(
  reference: ResolveRequest,
  candidate: ProviderCandidate,
  score: CandidateScore = scoreCandidate(reference, candidate),
): Exclude<MatchVerdict, { kind: "ambiguous" }> {
  const { title, authorOverlap, yearDelta } = score;
  const yearOk = yearDelta === null || yearDelta <= MATCH_THRESHOLDS.yearTolerance;
  if (title >= MATCH_THRESHOLDS.foundTitle && authorOverlap === 1 && yearOk) {
    const differs = differsFields(reference, candidate, score);
    // Dev evidence: wrong first author must not be reported as a match even
    // when a co-author surname is shared.
    if (differs.includes("authors")) {
      return { kind: "differs", candidate, score, differs };
    }
    return { kind: "matches", candidate, score, differs: [] };
  }
  if (title >= MATCH_THRESHOLDS.foundTitle) {
    return {
      kind: "differs",
      candidate,
      score,
      differs: differsFields(reference, candidate, score),
    };
  }
  if (
    title >= MATCH_THRESHOLDS.differsTitleLow &&
    authorOverlap === 1 &&
    yearOk
  ) {
    return {
      kind: "differs",
      candidate,
      score,
      differs: differsFields(reference, candidate, score),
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
