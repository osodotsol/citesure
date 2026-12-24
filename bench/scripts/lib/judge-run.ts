import type { GeminiContext } from "../../../lib/gemini";
import { groundJudgment } from "../../../lib/ground";
import { judgeClaims } from "../../../lib/judge";
import type { AbstractRecord } from "./abstracts";
import type { JudgeCaseResult } from "./judge-metrics";
import type { SupportCase } from "./support-cases";

/**
 * Judge one split and apply the same quote checks as the product. Results keep
 * the order of `cases`.
 */
export async function runJudgeCases(
  cases: SupportCase[],
  abstracts: Map<string, AbstractRecord>,
  context: GeminiContext,
): Promise<JudgeCaseResult[]> {
  const items = cases.map((item, index) => ({
    // Case ids name the expected label, so the model gets a neutral id.
    checkId: `chk_${index + 1}`,
    claim: item.claim,
    passages: [abstracts.get(item.paperId)!.passage],
  }));
  const outcomes = await judgeClaims(items, context);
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
