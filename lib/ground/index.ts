import type { CandidateQuote, Judgment } from "@/lib/judge";
import type { EvidencePassage, Quote, Support } from "@/lib/model";
import { normalizeForMatch, normalizeWithSpans } from "./normalize";

export { normalizeForMatch } from "./normalize";

/** A shorter fragment, such as "the model", would match almost any abstract. */
const MIN_QUOTE_CHARS = 12;

/** Letters and digits of scripts that put spaces between words. */
const WORD_CHAR =
  /^(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}])[\p{L}\p{N}]$/u;

function splitsWord(text: string, position: number): boolean {
  return WORD_CHAR.test(text[position - 1] ?? "") && WORD_CHAR.test(text[position] ?? "");
}

/**
 * Find a model's sentence in the passage it names. Only an exact match after
 * normalisation counts, and it may not start or end inside a word ("supervised"
 * must not match "unsupervised"). The result is the passage's own text.
 */
export function verifyQuote(
  candidate: CandidateQuote,
  passages: EvidencePassage[],
): Quote | undefined {
  const passage = passages.find((item) => item.id === candidate.passageId);
  const needle = normalizeForMatch(candidate.sentence);
  if (!passage || needle.length < MIN_QUOTE_CHARS) return undefined;
  const haystack = normalizeWithSpans(passage.text);
  for (
    let at = haystack.text.indexOf(needle);
    at !== -1;
    at = haystack.text.indexOf(needle, at + 1)
  ) {
    const last = at + needle.length;
    if (splitsWord(haystack.text, at) || splitsWord(haystack.text, last)) continue;
    const start = haystack.spans[at][0];
    const end = haystack.spans[last - 1][1];
    return {
      passageId: passage.id,
      start,
      end,
      text: passage.text.slice(start, end),
      stance: candidate.stance,
    };
  }
  return undefined;
}

export type QuoteStats = { returned: number; dropped: number };

export type GroundedSupport = { support: Support; quoteStats: QuoteStats };

export const UNVERIFIED_REASON = "The evidence couldn’t be verified in the source text.";

/**
 * Keep only quotes that exist in the source. A verdict without a verified
 * quote of the right stance becomes not_confirmed.
 */
export function groundJudgment(judgment: Judgment, passages: EvidencePassage[]): GroundedSupport {
  const { label, reason, model, promptVersion } = judgment;
  const quotes = judgment.quotes
    .map((candidate) => verifyQuote(candidate, passages))
    .filter((quote): quote is Quote => quote !== undefined);
  const quoteStats = {
    returned: judgment.quotes.length,
    dropped: judgment.quotes.length - quotes.length,
  };
  const needed = label === "contradicted" ? "contradicts" : "supports";
  if (label === "not_confirmed" || quotes.some((quote) => quote.stance === needed)) {
    return { support: { label, reason, quotes, model, promptVersion }, quoteStats };
  }
  return {
    support: {
      label: "not_confirmed",
      reason: UNVERIFIED_REASON,
      quotes,
      model,
      promptVersion,
      // R4: a quote was dropped. R1: the model gave none with the right stance.
      downgradedBy: quoteStats.dropped > 0 ? "R4" : "R1",
    },
    quoteStats,
  };
}

/** Totals for logs and benchmarks; `rate` is null when no quote was returned. */
export function quoteDropRate(stats: QuoteStats[]): QuoteStats & { rate: number | null } {
  const returned = stats.reduce((sum, item) => sum + item.returned, 0);
  const dropped = stats.reduce((sum, item) => sum + item.dropped, 0);
  return { returned, dropped, rate: returned === 0 ? null : dropped / returned };
}
