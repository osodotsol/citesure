import type { Check } from "@/lib/model";

export type ClaimGroup = { claimId: string; checks: Check[] };

/** R7: a sentence that cites several references gets one card. Keeps the given order. */
export function groupByClaim(checks: Check[]): ClaimGroup[] {
  const groups = new Map<string, ClaimGroup>();
  for (const check of checks) {
    const group = groups.get(check.claimId);
    if (group) group.checks.push(check);
    else groups.set(check.claimId, { claimId: check.claimId, checks: [check] });
  }
  return [...groups.values()];
}

/**
 * R7: true when every reference of the sentence has a result and none of them
 * backs it, even in part. `cited` is how many references the sentence has.
 */
export function noneSupports(checks: Check[], cited: number): boolean {
  return (
    cited > 1 &&
    checks.length === cited &&
    checks.every(
      ({ support }) => support.label !== "supported" && support.label !== "partially_supported",
    )
  );
}
