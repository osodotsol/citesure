import type {
  Attention,
  Check,
  DiffersField,
  EvidencePassage,
  Identity,
  ParseResult,
  Provider,
  Quote,
  Reference,
  SourceRecord,
} from "@/lib/model";

/** The names of the three results, used on cards, in filters and in the exported report. */
export const RESULT_QUESTIONS = {
  found: "Is the paper real?",
  details: "Is it cited correctly?",
  support: "Does the source back your claim?",
} as const;

/** Product limit from the spec; the browser blocks over this before sending. */
export const MAX_DRAFT_CHARS = 60_000;

export const PROVIDER_NAMES: Record<Provider, string> = {
  openalex: "OpenAlex",
  crossref: "Crossref",
  s2: "Semantic Scholar",
  arxiv: "arXiv",
};

/** Databases that answered for this check; optional failed providers are omitted. */
export function searchedProviders(check: Check): string {
  const names = [
    ...new Set(
      check.providerOutcomes
        .filter((outcome) => outcome.status !== "failed")
        .map((outcome) => PROVIDER_NAMES[outcome.provider]),
    ),
  ];
  return names.length > 0 ? names.join(", ") : "none";
}

export const ATTENTION_ORDER: Record<Attention, number> = {
  needs_attention: 0,
  couldnt_check: 1,
  review: 2,
  looks_fine: 3,
};

export type AttentionTone = "attention" | "review" | "fine" | "couldnt";

export const ATTENTION_META: Record<Attention, { label: string; tone: AttentionTone }> = {
  needs_attention: { label: "Needs attention", tone: "attention" },
  review: { label: "Review", tone: "review" },
  looks_fine: { label: "Looks fine", tone: "fine" },
  couldnt_check: { label: "Couldn’t check", tone: "couldnt" },
};

export function attentionLabel(attention: Attention): string {
  return ATTENTION_META[attention].label;
}

export function attentionTone(attention: Attention): AttentionTone {
  return ATTENTION_META[attention].tone;
}

/** Code compares the first author, so that is what a difference in authors means. */
const FIELD_NAMES: Record<DiffersField, string> = {
  title: "title",
  authors: "first author",
  year: "year",
  venue: "venue",
};

function fieldList(fields: string[]): string {
  if (fields.length <= 1) return fields.join("");
  if (fields.length === 2) return `${fields[0]} and ${fields[1]}`;
  return `${fields.slice(0, -1).join(", ")}, and ${fields[fields.length - 1]}`;
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** "First author, year, and venue differ" */
function differsLabel(fields: DiffersField[]): string {
  return titleCase(`${fieldList(fields.map((field) => FIELD_NAMES[field]))} ${fields.length === 1 ? "differs" : "differ"}`);
}

function differsReason(check: Check, reference?: Reference): string {
  const [field, ...others] = check.accuracy.differs;
  if (others.length === 0 && (field === "year" || field === "venue")) {
    const written = reference?.[field];
    const recorded = check.source?.[field];
    if (written && recorded) return `Your reference says ${written}. The record says ${recorded}.`;
  }
  return `${differsLabel(check.accuracy.differs)} from the record we found.`;
}

/** The verdict line of a card, derived in code from the three results. */
export function attentionReason(check: Check, reference?: Reference): string {
  switch (check.attention) {
    case "needs_attention":
      if (check.identity === "not_found") return "No database we searched has this paper.";
      if (check.accuracy.status === "differs") return differsReason(check, reference);
      if (check.support.label === "contradicted") {
        return `The ${check.evidenceScope === "abstract_only" ? "abstract" : "available text"} says the opposite.`;
      }
      return "This citation needs attention.";
    case "review": {
      if (check.identity === "ambiguous") {
        const count = check.candidates?.length ?? 0;
        return count === 2
          ? "Two papers match; which did you mean?"
          : `${count} papers match; which did you mean?`;
      }
      if (check.support.label === "partially_supported") {
        return "The available text supports only part of the claim.";
      }
      // R1 and R4: the abstract may well cover the claim, but no usable quote was found in it.
      if (check.support.downgradedBy) return "We couldn’t match the AI’s evidence to the source text.";
      if (check.support.label === "not_confirmed") return "The available text doesn’t cover this claim.";
      return "Check this one yourself.";
    }
    case "couldnt_check":
      if (check.identity === "lookup_failed") return "A service failed while looking up this paper.";
      if (check.identity === "not_checked") return "We couldn’t read this reference; edit it to check.";
      if (check.evidenceScope === "metadata_only") return "Found, but no readable text is available.";
      if (check.evidenceScope === "none") return "No readable source text is available.";
      return "We couldn’t check this one.";
    case "looks_fine":
      return "Found, details match, and the text supports the claim.";
    default:
      return "This check has not finished.";
  }
}

export type ResultRow = { value: string; detail?: string };

export function formatFound(check: Check): ResultRow {
  const identity: Identity = check.identity;
  switch (identity) {
    case "found":
      return {
        value: "Yes",
        detail: check.source ? `Record from ${PROVIDER_NAMES[check.source.provider]}` : undefined,
      };
    case "not_found":
      // Not "No": a paper missing from the databases can still exist.
      return { value: "Not found", detail: "No database we searched has this paper." };
    case "ambiguous": {
      const count = check.candidates?.length ?? 0;
      return {
        value: count === 2 ? "Two possible matches" : `${count} possible matches`,
        detail: "Which did you mean?",
      };
    }
    case "lookup_failed":
      return { value: "Couldn’t look up", detail: "A service failed while searching." };
    case "not_checked":
      return { value: "Not checked", detail: "We couldn’t read this reference." };
    default:
      return { value: "Not checked" };
  }
}

export function formatDetails(check: Check): ResultRow {
  switch (check.accuracy.status) {
    case "matches":
      return { value: "Yes" };
    case "minor_differences":
      return { value: "Yes", detail: "Only the formatting differs." };
    case "differs":
      return { value: differsLabel(check.accuracy.differs) };
    case "not_applicable":
      return { value: "Nothing to compare", detail: "We have no record to compare it with." };
    default:
      return { value: "Nothing to compare" };
  }
}

/** The evidence scope is shown apart from the answer: see notCheckedNote. */
export function formatSupport(check: Check): ResultRow {
  const detail = check.support.reason;
  switch (check.support.label) {
    case "supported":
      return { value: "Supported", detail };
    case "partially_supported":
      return { value: "Partly supported", detail };
    case "not_confirmed":
      return { value: "Not confirmed", detail };
    case "contradicted":
      return { value: "Contradicted", detail };
    default:
      return check.evidenceScope === "metadata_only" || check.evidenceScope === "none"
        ? { value: "Can’t assess: no text to read", detail }
        : { value: "Can’t assess: the AI check didn’t finish", detail };
  }
}

/** What was not checked, shown on every card after the words "Not checked:". */
export function notCheckedNote(check: Check): string {
  switch (check.evidenceScope) {
    case "abstract_only":
      return "full text.";
    case "full_text_snippets":
      return "the paper beyond the passages shown.";
    case "metadata_only":
      return "abstract and full text. We found neither.";
    case "none":
      if (check.identity === "not_found") {
        return "any source text, because no matching paper was found.";
      }
      if (check.identity === "ambiguous") {
        return "any source text, until you choose a match.";
      }
      if (check.identity === "lookup_failed") {
        return "any source text, because the lookup did not finish.";
      }
      if (check.identity === "not_checked") {
        return "any source text, because we couldn’t read the reference.";
      }
      return "any source text. We found none.";
    default:
      return "any source text. We found none.";
  }
}

export function passageSourceLine(passage: EvidencePassage): string {
  const provider = PROVIDER_NAMES[passage.provider];
  if (passage.kind === "abstract") return `Abstract via ${provider}`;
  const section = passage.section ? `, section “${passage.section}”` : "";
  return `Snippet${section}, via ${provider}`;
}

export function formatRetrievedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const formatted = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(date);
  return `${formatted} UTC`;
}

export type TextSegment = { text: string; highlighted: boolean };

/** Split text around non-overlapping ranges, preserving every character as text. */
export function highlightSegments(
  text: string,
  ranges: { start: number; end: number }[],
): TextSegment[] {
  const valid = ranges
    .filter((range) => range.start >= 0 && range.end <= text.length && range.end > range.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const range of valid) {
    if (range.start < cursor) continue;
    if (range.start > cursor) {
      segments.push({ text: text.slice(cursor, range.start), highlighted: false });
    }
    segments.push({ text: text.slice(range.start, range.end), highlighted: true });
    cursor = range.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), highlighted: false });
  return segments.filter((segment) => segment.text.length > 0);
}

export function passageSegments(passage: EvidencePassage, quotes: Quote[]): TextSegment[] {
  return highlightSegments(
    passage.text,
    quotes.filter((quote) => quote.passageId === passage.id),
  );
}

/** Highlight every occurrence of the citation marker in the claim sentence. */
export function markerSegments(text: string, marker: string): TextSegment[] {
  if (!marker) return [{ text, highlighted: false }];
  const ranges: { start: number; end: number }[] = [];
  let cursor = 0;
  while (cursor <= text.length) {
    const index = text.indexOf(marker, cursor);
    if (index < 0) break;
    ranges.push({ start: index, end: index + marker.length });
    cursor = index + marker.length;
  }
  return highlightSegments(text, ranges);
}

export function sortChecks(checks: Check[]): Check[] {
  return [...checks].sort((a, b) => {
    const rankA = a.attention ? ATTENTION_ORDER[a.attention] : 99;
    const rankB = b.attention ? ATTENTION_ORDER[b.attention] : 99;
    return rankA - rankB;
  });
}

export function summarizeChecks(parse: ParseResult, checks: Check[]): string {
  // Checks that share a reference share its lookup (R8), so papers are counted once.
  const countIdentity = (identity: Identity) =>
    new Set(checks.filter((check) => check.identity === identity).map((check) => check.referenceId)).size;
  const cited = new Set(parse.citations.flatMap((citation) => citation.referenceIds));
  const uncited = parse.references.filter((reference) => !cited.has(reference.id)).length;
  const found = countIdentity("found");
  const notFound = countIdentity("not_found");
  const ambiguous = countIdentity("ambiguous");
  const lookupFailed = countIdentity("lookup_failed");
  // After a cancelled run, cited papers without any result count as not checked.
  const answered = new Set(checks.map((check) => check.referenceId));
  const notChecked = countIdentity("not_checked") + [...cited].filter((id) => !answered.has(id)).length;

  let referencePart = `${parse.references.length} references: ${found} found, ${notFound} not found, ${ambiguous} ${
    ambiguous === 1 ? "needs" : "need"
  } a choice`;
  if (lookupFailed > 0) referencePart += `, ${lookupFailed} couldn’t be looked up`;
  if (notChecked > 0) referencePart += `, ${notChecked} not checked`;
  if (uncited > 0) referencePart += `, ${uncited} never cited in the text`;

  const countAttention = (attention: Attention) =>
    checks.filter((check) => check.attention === attention).length;
  const needsAttention = countAttention("needs_attention");
  const review = countAttention("review");
  const looksFine = countAttention("looks_fine");
  const couldntCheck = countAttention("couldnt_check");
  const citationPart = `${checks.length} ${checks.length === 1 ? "citation" : "citations"}: ${needsAttention} ${
    needsAttention === 1 ? "needs" : "need"
  } attention, ${review} to review, ${looksFine} ${looksFine === 1 ? "looks" : "look"} fine, ${couldntCheck} couldn’t be checked`;

  // Without this, a high review count looks like many bad citations. Verdicts
  // code downgraded (R4) are left out: the abstract may well mention those.
  const notMentioned = checks.filter(
    (check) =>
      check.attention === "review" &&
      check.support.label === "not_confirmed" &&
      check.evidenceScope === "abstract_only" &&
      !check.support.downgradedBy,
  ).length;
  const which =
    notMentioned < review ? `${notMentioned} of the ${review} to review` : review === 1 ? "The one to review" : `All ${review} to review`;
  const reviewPart =
    notMentioned > 0 ? ` ${which}: the abstract doesn’t mention this detail; check the full text.` : "";

  return `${referencePart}. ${citationPart}.${reviewPart}`;
}

export type ResultTypeFilter =
  | "all"
  | "not_found"
  | "details_differ"
  | "ambiguous"
  | "supported"
  | "partially_supported"
  | "not_confirmed"
  | "contradicted"
  | "cannot_assess";

export const RESULT_TYPE_OPTIONS: { value: ResultTypeFilter; label: string }[] = [
  { value: "all", label: "All result types" },
  { value: "not_found", label: `${RESULT_QUESTIONS.found} Not found` },
  { value: "details_differ", label: `${RESULT_QUESTIONS.details} Differs` },
  { value: "ambiguous", label: "Two possible matches" },
  { value: "supported", label: "Supported" },
  { value: "partially_supported", label: "Partly supported" },
  { value: "not_confirmed", label: "Not confirmed" },
  { value: "contradicted", label: "Contradicted" },
  { value: "cannot_assess", label: "Can’t assess" },
];

export function matchesResultType(check: Check, filter: ResultTypeFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "not_found":
      return check.identity === "not_found";
    case "details_differ":
      return check.accuracy.status === "differs";
    case "ambiguous":
      return check.identity === "ambiguous";
    default:
      return check.support.label === filter;
  }
}

export function filterChecks(
  checks: Check[],
  attention: Attention | "all",
  resultType: ResultTypeFilter,
): Check[] {
  return checks.filter(
    (check) =>
      (attention === "all" || check.attention === attention) &&
      matchesResultType(check, resultType),
  );
}

export function countAttention(checks: Check[], attention: Attention): number {
  return checks.filter((check) => check.attention === attention).length;
}

export function countRetryable(checks: Check[]): number {
  return checks.filter((check) => check.stage === "couldnt_check" && check.error?.retryable).length;
}

export type RunProgress = {
  finding: { done: number; total: number };
  evidence: { done: number; total: number };
  claims: { done: number; total: number };
};

/** Tracker counts while a sample is replayed: papers for two steps, citations for the last. */
export function runProgress(revealed: Check[], all: Check[]): RunProgress {
  const papers = (checks: Check[]) => new Set(checks.map((check) => check.referenceId)).size;
  const found = { done: papers(revealed), total: papers(all) };
  return { finding: found, evidence: found, claims: { done: revealed.length, total: all.length } };
}

export function safeHref(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}

export function formatAuthors(authors: string[]): string {
  return authors.length > 0 ? authors.join(", ") : "Authors not listed";
}

export function formatSourceAuthors(source: SourceRecord): string {
  return formatAuthors(source.authors);
}

export function formatReferenceAuthors(reference: Reference): string {
  return formatAuthors(reference.authors);
}

export function fieldLabel(field: DiffersField): string {
  return titleCase(FIELD_NAMES[field]);
}
