export type ProviderFailureCounts = Record<string, number>;

export function totalProviderFailures(failures: ProviderFailureCounts): number {
  return Object.values(failures).reduce((sum, count) => sum + count, 0);
}

export function providerFailureRate(
  providerRequests: number,
  failures: ProviderFailureCounts,
): number {
  if (providerRequests <= 0) return 0;
  return totalProviderFailures(failures) / providerRequests;
}

/** A split is valid only when the OpenAlex key is present and <=20% of requests failed. */
export function isSplitValid(
  keyPresent: boolean,
  providerRequests: number,
  failures: ProviderFailureCounts,
): boolean {
  return keyPresent && providerFailureRate(providerRequests, failures) <= 0.2;
}

export function splitValidityWarnings(
  keyPresent: boolean,
  providerRequests: number,
  failures: ProviderFailureCounts,
): string[] {
  const warnings: string[] = [];
  if (!keyPresent) warnings.push("OPENALEX_API_KEY is missing");
  const rate = providerFailureRate(providerRequests, failures);
  if (rate > 0.2) {
    warnings.push(`provider failure rate ${(rate * 100).toFixed(1)}% exceeds 20%`);
  }
  return warnings;
}

export type ResolverResultFields = {
  identity: string;
  accuracy: string;
};

/** False alarm: a genuine reference was flagged needs_attention (not_found or differs). */
export function isGenuineFalseAlarm(result: ResolverResultFields): boolean {
  return result.identity === "not_found" || result.accuracy === "differs";
}

/** A fabricated reference is flagged when it is not_found or differs. */
export function isFabricatedFlagged(result: ResolverResultFields): boolean {
  return result.identity === "not_found" || result.accuracy === "differs";
}

export function countLabel(count: number, total: number): string {
  return `${count}/${total}`;
}
