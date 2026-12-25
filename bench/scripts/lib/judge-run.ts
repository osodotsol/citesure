import { groundJudgment } from "../../../lib/ground";
import {
  judgeClaims,
  judgmentsFrom,
  type JudgeContext,
  type JudgeItem,
  type JudgeOutcome,
  type RawJudgeReply,
} from "../../../lib/judge";
import type { AbstractRecord } from "./abstracts";
import type { JudgeCaseResult } from "./judge-metrics";
import type { SupportCase } from "./support-cases";

type Abstracts = Map<string, AbstractRecord>;

function toItems(cases: SupportCase[], abstracts: Abstracts): JudgeItem[] {
  return cases.map((item, index) => ({
    // Case ids name the expected label, so the model gets a neutral id.
    checkId: `chk_${index + 1}`,
    claim: item.claim,
    passages: [abstracts.get(item.paperId)!.passage],
  }));
}

/**
 * Judge one split and apply the same quote checks as the product. Results keep
 * the order of `cases`.
 */
export async function runJudgeCases(
  cases: SupportCase[],
  abstracts: Abstracts,
  context: JudgeContext,
): Promise<JudgeCaseResult[]> {
  const items = toItems(cases, abstracts);
  return gradeOutcomes(cases, items, await judgeClaims(items, context));
}

/** Grade saved replies again, without a model. `cases` must be in the order they were sent. */
export function gradeReplies(cases: SupportCase[], abstracts: Abstracts, replies: RawJudgeReply[]): JudgeCaseResult[] {
  const items = toItems(cases, abstracts);
  const outcomes = new Map<string, JudgeOutcome>();
  for (const reply of replies) {
    for (const [checkId, outcome] of judgmentsFrom(reply, items)) {
      // A repair request only asks about checks that had no answer yet.
      if (!outcomes.has(checkId)) outcomes.set(checkId, outcome);
    }
  }
  return gradeOutcomes(cases, items, outcomes);
}

function gradeOutcomes(
  cases: SupportCase[],
  items: JudgeItem[],
  outcomes: Map<string, JudgeOutcome>,
): JudgeCaseResult[] {
  return cases.map((item, index) => {
    const { checkId, passages } = items[index];
    const outcome = outcomes.get(checkId);
    const base = { id: item.id, paperId: item.paperId, expected: item.label as JudgeCaseResult["expected"] };
    if (outcome?.status !== "judged") {
      return {
        ...base,
        modelLabel: null,
        final: "couldnt_check" as const,
        errorCode: outcome?.error.code ?? "F16",
        quotes: { returned: 0, dropped: 0 },
      };
    }
    const { support, quoteStats } = groundJudgment(outcome.judgment, passages);
    return {
      ...base,
      modelLabel: outcome.judgment.label,
      final: support.label as JudgeCaseResult["final"],
      ...(support.downgradedBy ? { downgradedBy: support.downgradedBy } : {}),
      reason: outcome.judgment.reason,
      model: outcome.judgment.model,
      modelQuotes: outcome.judgment.quotes,
      quotes: quoteStats,
    };
  });
}
