"use client";

import { CheckCard, type CheckActions } from "@/components/check-card";
import { Card, CardContent } from "@/components/ui/card";
import type { Check, Citation, ParseResult, Reference } from "@/lib/model";
import { groupByClaim, noneSupports } from "@/lib/rules/group";

type CheckListProps = {
  parse: ParseResult;
  checks: Check[];
  /** Every finished check, so a filter cannot hide part of the R7 note. */
  allChecks?: Check[];
  onEditReference: (referenceId: string, patch: Partial<Reference>) => void;
  /** Left out for samples, which cannot be rechecked. */
  actionsFor?: (check: Check) => CheckActions;
  changedFrom?: Record<string, Check>;
};

/** One card per sentence; a sentence with several references groups them (R7). */
export function CheckList({
  parse,
  checks,
  allChecks = checks,
  onEditReference,
  actionsFor,
  changedFrom = {},
}: CheckListProps) {
  const citationsOf = (claimId: string) =>
    parse.citations.filter((citation) => citation.claimId === claimId);
  const citationFor = (check: Check): Citation | undefined =>
    citationsOf(check.claimId).find((citation) => citation.referenceIds.includes(check.referenceId));

  return groupByClaim(checks).map(({ claimId, checks: group }) => {
    const claim = parse.claims.find((item) => item.id === claimId);
    const cited = new Set(citationsOf(claimId).flatMap((citation) => citation.referenceIds)).size;
    const finished = allChecks.filter((check) => check.claimId === claimId);
    const cards = group.map((check) => (
      <CheckCard
        key={check.id}
        check={check}
        claim={claim}
        citation={citationFor(check)}
        reference={parse.references.find((reference) => reference.id === check.referenceId)}
        grouped={cited > 1}
        onEditReference={onEditReference}
        actions={actionsFor?.(check)}
        changedFrom={changedFrom[check.id]}
      />
    ));
    if (cited <= 1) return cards;
    return (
      <Card
        key={claimId}
        role="group"
        aria-label={`Sentence with ${cited} references`}
        data-testid={`claim-group-${claimId}`}
      >
        <CardContent className="space-y-4 pt-5 sm:pt-6">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Your sentence cites {cited} references
            </p>
            <p className="mt-1 font-serif text-lg leading-relaxed">{claim?.text}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {finished.length < cited
                ? `${finished.length} of ${cited} references checked so far.`
                : "Each reference is checked on its own."}
            </p>
          </div>
          {noneSupports(finished, cited) && (
            <p className="rounded-lg border border-review-border px-4 py-3 text-sm">
              None of these references backs this sentence in the text we could read. Check the papers.
            </p>
          )}
          {cards}
        </CardContent>
      </Card>
    );
  });
}
