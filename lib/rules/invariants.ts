import type { Check, Provider } from "@/lib/model";

export type RuleId = "R1" | "R2" | "R3" | "R4" | "R9";

/** Required providers under the revised R9; optional providers never block not_found. */
export const REQUIRED_PROVIDERS: readonly Provider[] = ["openalex", "crossref"];
export const OPTIONAL_PROVIDERS: readonly Provider[] = ["s2", "arxiv"];

export type Violation = {
  rule: RuleId;
  code: string;
  message: string;
};

const VERDICT_LABELS: ReadonlySet<Check["support"]["label"]> = new Set([
  "supported",
  "partially_supported",
  "contradicted",
]);

const READABLE_SCOPES: ReadonlySet<Check["evidenceScope"]> = new Set([
  "abstract_only",
  "full_text_snippets",
]);

/**
 * Check the pure rules of the Verification model that can be decided from a
 * single Check: R1, R2, R3, R4 (quote grounding) and R9 (provider outcomes).
 * R5–R8 are process rules enforced by the run and judge code. Returns one
 * violation per broken rule occurrence; empty means the check satisfies them.
 */
export function checkInvariants(check: Check): Violation[] {
  const violations: Violation[] = [];
  const { identity, accuracy, evidenceScope, support, passages, providerOutcomes } = check;

  // R2: identity other than found -> support cannot_assess, accuracy not_applicable.
  if (identity !== "found") {
    if (support.label !== "cannot_assess") {
      violations.push({
        rule: "R2",
        code: "R2_SUPPORT_NOT_CANNOT_ASSESS",
        message: `identity "${identity}" requires support.label "cannot_assess", got "${support.label}"`,
      });
    }
    if (accuracy.status !== "not_applicable") {
      violations.push({
        rule: "R2",
        code: "R2_ACCURACY_NOT_APPLICABLE",
        message: `identity "${identity}" requires accuracy.status "not_applicable", got "${accuracy.status}"`,
      });
    }
  }

  // R3: metadata_only or none -> support cannot_assess.
  if (!READABLE_SCOPES.has(evidenceScope) && support.label !== "cannot_assess") {
    violations.push({
      rule: "R3",
      code: "R3_SUPPORT_NOT_CANNOT_ASSESS",
      message: `evidenceScope "${evidenceScope}" requires support.label "cannot_assess", got "${support.label}"`,
    });
  }

  // R4: every quote must be a span of an existing passage (text === slice).
  const passageById = new Map(passages.map((p) => [p.id, p]));
  const verifiedQuoteIndexes = new Set<number>();
  support.quotes.forEach((quote, i) => {
    const passage = passageById.get(quote.passageId);
    if (!passage) {
      violations.push({
        rule: "R4",
        code: "R4_QUOTE_PASSAGE_MISSING",
        message: `quote ${i} references unknown passage "${quote.passageId}"`,
      });
      return;
    }
    if (passage.text.slice(quote.start, quote.end) !== quote.text) {
      violations.push({
        rule: "R4",
        code: "R4_QUOTE_UNVERIFIED",
        message: `quote ${i} text does not equal passage "${passage.id}" slice [${quote.start}, ${quote.end})`,
      });
      return;
    }
    verifiedQuoteIndexes.add(i);
  });

  // R1: verdict labels require found, readable scope and a verified quote of the right stance.
  if (VERDICT_LABELS.has(support.label)) {
    if (identity !== "found") {
      violations.push({
        rule: "R1",
        code: "R1_IDENTITY_NOT_FOUND",
        message: `support.label "${support.label}" requires identity "found", got "${identity}"`,
      });
    }
    if (!READABLE_SCOPES.has(evidenceScope)) {
      violations.push({
        rule: "R1",
        code: "R1_SCOPE",
        message: `support.label "${support.label}" requires abstract_only or full_text_snippets, got "${evidenceScope}"`,
      });
    }
    if (verifiedQuoteIndexes.size === 0) {
      violations.push({
        rule: "R1",
        code: "R1_NO_VERIFIED_QUOTE",
        message: `support.label "${support.label}" requires at least one verified quote`,
      });
    } else {
      const neededStance = support.label === "contradicted" ? "contradicts" : "supports";
      const hasStance = support.quotes.some(
        (q, i) => verifiedQuoteIndexes.has(i) && q.stance === neededStance,
      );
      if (!hasStance) {
        violations.push({
          rule: "R1",
          code: "R1_STANCE",
          message: `support.label "${support.label}" requires at least one verified quote with stance "${neededStance}"`,
        });
      }
    }
  }

  // R9 (revised): not_found requires the required providers to have answered
  // and none to have matched; optional provider failures never block not_found.
  if (identity === "not_found") {
    if (providerOutcomes.length === 0) {
      violations.push({
        rule: "R9",
        code: "R9_NOT_FOUND_NO_OUTCOMES",
        message: `identity "not_found" requires provider outcomes from required providers, got none`,
      });
    } else {
      if (providerOutcomes.some((o) => o.status === "failed")) {
        violations.push({
          rule: "R9",
          code: "R9_NOT_FOUND_WITH_FAILED",
          message: `identity "not_found" is invalid when a required provider failed; expected "lookup_failed"`,
        });
      }
      if (providerOutcomes.some((o) => o.status === "matched")) {
        violations.push({
          rule: "R9",
          code: "R9_NOT_FOUND_WITH_MATCH",
          message: `identity "not_found" is invalid when a provider matched`,
        });
      }
      if (
        !providerOutcomes.some(
          (o) => REQUIRED_PROVIDERS.includes(o.provider) && o.status === "no_match",
        )
      ) {
        violations.push({
          rule: "R9",
          code: "R9_NOT_FOUND_NO_REQUIRED_OUTCOME",
          message: `identity "not_found" requires at least one required provider (OpenAlex or Crossref) to answer no_match`,
        });
      }
    }
  }
  if (identity === "lookup_failed" && !providerOutcomes.some((o) => o.status === "failed")) {
    violations.push({
      rule: "R9",
      code: "R9_LOOKUP_FAILED_NO_FAILED_OUTCOME",
      message: `identity "lookup_failed" requires at least one failed provider outcome`,
    });
  }

  return violations;
}
