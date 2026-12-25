import { answerTones, type AnswerTone } from "@/components/answer";
import type { Attention, Check } from "@/lib/model";
import {
  RESULT_QUESTIONS,
  attentionReason,
  formatDetails,
  formatFound,
  formatSupport,
  markerSegments,
  type TextSegment,
} from "@/lib/presentation";
import type { RealSample } from "@/lib/samples";

export type CaseFileData = {
  /** The user's sentence, with the citation marker as the highlighted part. */
  sentence: TextSegment[];
  sourceTitle: string;
  sourceYear?: number;
  /** One sentence of the abstract; the highlighted part is the clause that contradicts. */
  quote: TextSegment[];
  rows: { question: string; answer: string; tone: AnswerTone }[];
  attention: Attention;
  reason: string;
};

/** The quoted sentence, split before its last clause. Both parts are the source's own words. */
export function lastClause(quote: string): TextSegment[] {
  const at = quote.lastIndexOf(", ");
  if (at === -1) return [{ text: quote, highlighted: true }];
  return [
    { text: quote.slice(0, at + 2), highlighted: false },
    { text: quote.slice(at + 2), highlighted: true },
  ];
}

/** Everything the animation shows, read from a saved run. Null unless that run caught the reversed sentence. */
export function buildCaseFile(sample: RealSample): CaseFileData | null {
  const planted = sample.planted?.find((error) => error.kind === "reversed_claim");
  const reference = sample.parse.references.find((item) => item.index === planted?.referenceIndex);
  const check: Check | undefined = sample.checks.find((item) => item.referenceId === reference?.id);
  if (!check?.attention || check.support.label !== "contradicted" || !check.source) return null;
  const claim = sample.parse.claims.find((item) => item.id === check.claimId);
  const citation = sample.parse.citations.find(
    (item) => item.claimId === check.claimId && item.referenceIds.includes(check.referenceId),
  );
  const quote = check.support.quotes.find((item) => item.stance === "contradicts");
  const passage = check.passages.find((item) => item.id === quote?.passageId);
  if (!claim || !citation || !quote || !passage) return null;
  const tones = answerTones(check);
  return {
    sentence: markerSegments(claim.text, citation.marker),
    sourceTitle: check.source.title,
    sourceYear: check.source.year,
    quote: lastClause(passage.text.slice(quote.start, quote.end)),
    rows: [
      { question: RESULT_QUESTIONS.found, answer: formatFound(check).value, tone: tones.found },
      { question: RESULT_QUESTIONS.details, answer: formatDetails(check).value, tone: tones.details },
      { question: RESULT_QUESTIONS.support, answer: formatSupport(check).value, tone: tones.support },
    ],
    attention: check.attention,
    reason: attentionReason(check, reference),
  };
}
