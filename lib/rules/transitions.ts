import type { Check } from "@/lib/model";

export type CheckStage = Check["stage"];

export type TransitionResult =
  | { allowed: true }
  | { allowed: false; code: string; reason: string };

const ALLOWED: TransitionResult = { allowed: true };

function deny(code: string, reason: string): TransitionResult {
  return { allowed: false, code, reason };
}

/**
 * Decide whether a check may move from its current stage to `to`, with the
 * guards from PLAN.md → System model → Check states.
 *
 * Invalid transitions (rejected here and covered by tests):
 * - Queued → Done with a support verdict (skips evidence).
 * - Resolving (not_found, ambiguous, lookup_failed) → Judging.
 * - Getting evidence (scope none or metadata_only) → Judging.
 * - Judging → Done without Verifying quotes.
 * - Couldn't check → any verdict other than via Retry → Queued.
 */
export function checkTransition(check: Check, to: CheckStage): TransitionResult {
  const from = check.stage;
  if (from === to) return ALLOWED;

  // Cancel is allowed from any unfinished stage; finished cards are kept.
  if (to === "cancelled") {
    return from === "queued" ||
      from === "resolving" ||
      from === "evidence" ||
      from === "judging" ||
      from === "verifying"
      ? ALLOWED
      : deny("TRANSITION_CANCEL_AFTER_FINISH", `cannot cancel a check in stage "${from}"`);
  }

  switch (from) {
    case "queued":
      if (to === "done") {
        return deny(
          "TRANSITION_QUEUED_TO_DONE",
          "a queued check cannot go straight to done (it would skip resolving and evidence)",
        );
      }
      if (to === "resolving" || to === "couldnt_check") return ALLOWED;
      return deny("TRANSITION_QUEUED_INVALID", `queued cannot go to "${to}"`);

    case "resolving":
      if (to === "judging") {
        return deny(
          "TRANSITION_RESOLVING_TO_JUDGING",
          `identity "${check.identity}" cannot go to judging without a found paper and evidence`,
        );
      }
      if (to === "evidence" || to === "couldnt_check") return ALLOWED;
      if (to === "done") {
        return check.identity === "found"
          ? deny(
              "TRANSITION_RESOLVING_FOUND_TO_DONE",
              "a found paper must pass through evidence before done",
            )
          : ALLOWED;
      }
      return deny("TRANSITION_RESOLVING_INVALID", `resolving cannot go to "${to}"`);

    case "evidence":
      if (to === "judging") {
        return check.evidenceScope === "abstract_only" ||
          check.evidenceScope === "full_text_snippets"
          ? ALLOWED
          : deny(
              "TRANSITION_NO_EVIDENCE_TO_JUDGING",
              `evidenceScope "${check.evidenceScope}" has no readable text; cannot go to judging`,
            );
      }
      if (to === "couldnt_check") return ALLOWED;
      if (to === "done") {
        return check.support.label === "cannot_assess"
          ? ALLOWED
          : deny(
              "TRANSITION_EVIDENCE_TO_DONE_WITH_VERDICT",
              "done from evidence is only allowed without a support verdict (cannot_assess)",
            );
      }
      return deny("TRANSITION_EVIDENCE_INVALID", `evidence cannot go to "${to}"`);

    case "judging":
      if (to === "done") {
        return deny(
          "TRANSITION_JUDGING_TO_DONE",
          "judging must pass through verifying before done",
        );
      }
      if (to === "verifying" || to === "couldnt_check") return ALLOWED;
      return deny("TRANSITION_JUDGING_INVALID", `judging cannot go to "${to}"`);

    case "verifying":
      if (to === "done" || to === "couldnt_check") return ALLOWED;
      return deny("TRANSITION_VERIFYING_INVALID", `verifying cannot go to "${to}"`);

    case "done":
      // A recheck is a new run for one check: done → queued.
      if (to === "queued") return ALLOWED;
      return deny("TRANSITION_DONE_INVALID", `a done check can only be rechecked (queued), not "${to}"`);

    case "couldnt_check":
      if (to === "queued") return ALLOWED;
      return deny(
        "TRANSITION_COULDNT_CHECK_RETRY_ONLY",
        `couldnt_check leaves only via Retry → queued, not "${to}"`,
      );

    case "cancelled":
      // Resume remaining re-queues cancelled checks.
      if (to === "queued") return ALLOWED;
      return deny("TRANSITION_CANCELLED_INVALID", `a cancelled check can only be resumed (queued), not "${to}"`);
  }
}
