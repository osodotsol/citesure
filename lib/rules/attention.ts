import type { Attention, AttentionInput } from "@/lib/model";

/**
 * Derive the attention level from a check's result fields (Verification model,
 * with the M0 precedence correction):
 *
 *   needs_attention (not_found | differs | contradicted)
 *   > review if identity ambiguous
 *   > couldnt_check (lookup_failed | not_checked | cannot_assess | AI failure)
 *   > review (partially_supported | not_confirmed)
 *   > looks_fine
 *
 * An AI failure always leaves support = cannot_assess (R5/F15/F16), so it is
 * covered by the cannot_assess branch. Attention exists only once a check is
 * done or couldnt_check; for any other stage this returns undefined.
 */
export function deriveAttention(input: AttentionInput): Attention | undefined {
  const { stage, identity, accuracyStatus, supportLabel } = input;
  if (stage !== "done" && stage !== "couldnt_check") return undefined;

  if (
    identity === "not_found" ||
    accuracyStatus === "differs" ||
    supportLabel === "contradicted"
  ) {
    return "needs_attention";
  }
  if (identity === "ambiguous") return "review";
  if (
    identity === "lookup_failed" ||
    identity === "not_checked" ||
    supportLabel === "cannot_assess"
  ) {
    return "couldnt_check";
  }
  if (supportLabel === "partially_supported" || supportLabel === "not_confirmed") {
    return "review";
  }
  return "looks_fine";
}

/**
 * Whether a check may offer Retry (F10: cannot_assess with no error shows no
 * Retry; Retry only when the error is retryable).
 */
export function canRetry(check: {
  stage: AttentionInput["stage"];
  error?: { retryable: boolean };
}): boolean {
  return check.stage === "couldnt_check" && check.error?.retryable === true;
}
