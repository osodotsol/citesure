import type { EvidenceResult } from "@/lib/evidence";
import { groundJudgment, type QuoteStats } from "@/lib/ground";
import type { JudgeOutcome } from "@/lib/judge";
import { CheckSchema, type Check, type Support } from "@/lib/model";
import type { ResolveResult } from "@/lib/resolve";
import { deriveAttention } from "./attention";

export type AssembleInput = {
  id: string;
  claimId: string;
  referenceId: string;
  resolved: ResolveResult;
  /** Left out when no paper was found, because there is nothing to read. */
  evidence?: EvidenceResult;
  /** Left out when there was no text to judge. */
  judged?: JudgeOutcome;
  updatedAt?: string;
};

export type AssembledCheck = { check: Check; quoteStats: QuoteStats };

const NO_QUOTES: QuoteStats = { returned: 0, dropped: 0 };

function cannotAssess(reason: string, downgradedBy?: "R2" | "R3"): Support {
  return {
    label: "cannot_assess",
    reason,
    quotes: [],
    ...(downgradedBy ? { downgradedBy } : {}),
  };
}

/**
 * Combine the stage results into one finished Check. Code decides everything
 * here: the AI's label only survives when the paper was found (R2), its text
 * was read (R3) and the quotes were verified (R1, R4). A database or AI failure
 * becomes couldnt_check with Retry, never a verdict (R5).
 */
export function assembleCheck(input: AssembleInput): AssembledCheck {
  const { resolved, evidence, judged } = input;
  const found = resolved.identity === "found" && resolved.source !== undefined;
  const evidenceScope = found ? (evidence?.evidenceScope ?? "none") : "none";
  const passages = found ? (evidence?.passages ?? []) : [];
  const readable = evidenceScope === "abstract_only" || evidenceScope === "full_text_snippets";

  let support: Support;
  let quoteStats = NO_QUOTES;
  let error = resolved.error;
  if (!found) {
    support = cannotAssess(
      "No readable source text is available.",
      judged?.status === "judged" ? "R2" : undefined,
    );
    if (resolved.identity === "lookup_failed") error ??= { code: "F13", retryable: true };
  } else if (!readable) {
    support = cannotAssess(
      "Found, but no readable text is available.",
      judged?.status === "judged" ? "R3" : undefined,
    );
    error = evidence?.error;
  } else if (judged?.status === "judged") {
    ({ support, quoteStats } = groundJudgment(judged.judgment, passages));
    error = undefined;
  } else {
    support = cannotAssess("The AI check didn’t finish.");
    error = judged?.error ?? { code: "F16", retryable: true };
  }

  const stage = error ? "couldnt_check" : "done";
  const { identity, accuracy } = resolved;
  const check = CheckSchema.parse({
    id: input.id,
    claimId: input.claimId,
    referenceId: input.referenceId,
    stage,
    identity,
    source: resolved.source,
    candidates: resolved.candidates,
    accuracy,
    evidenceScope,
    passages,
    support,
    judgeModel: support.model,
    attention: deriveAttention({
      stage,
      identity,
      accuracyStatus: accuracy.status,
      supportLabel: support.label,
    }),
    providerOutcomes: resolved.providerOutcomes,
    error,
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  });
  return { check, quoteStats };
}
