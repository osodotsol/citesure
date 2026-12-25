import { ChevronDown } from "lucide-react";
import { AttentionChip } from "@/components/attention-chip";
import {
  EvidencePanel,
  RecordSummary,
  ReferenceAsWritten,
  SentenceText,
} from "@/components/check-card";
import { RESULT_QUESTIONS } from "@/components/result-questions";
import { Card } from "@/components/ui/card";
import type { Check, Citation, Claim, Reference } from "@/lib/model";
import { attentionReason, formatDetails, formatFound, formatSupport, notCheckedNote } from "@/lib/presentation";

const labelClass = "text-xs font-medium tracking-wide text-muted-foreground uppercase";

/** A short form of one result card for the landing page. The details open in place. */
export function SampleCard({
  check,
  claim,
  citation,
  reference,
}: {
  check: Check;
  claim?: Claim;
  citation?: Citation;
  reference?: Reference;
}) {
  const rows = [
    [RESULT_QUESTIONS.found, formatFound(check).value],
    [RESULT_QUESTIONS.details, formatDetails(check).value],
    [RESULT_QUESTIONS.support, formatSupport(check).value],
  ];
  return (
    <Card role="article" aria-label="Example result" data-testid="sample-card" className="gap-3 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {check.attention && <AttentionChip attention={check.attention} />}
        <p className="text-sm">{attentionReason(check)}</p>
      </div>

      <div>
        <h3 className={labelClass}>Your sentence</h3>
        <p className="mt-0.5 font-serif text-base leading-snug">
          <SentenceText text={claim?.text ?? ""} marker={citation?.marker ?? ""} />
        </p>
      </div>

      {check.source && (
        <div>
          <h3 className={labelClass}>Record found</h3>
          <div className="mt-0.5">
            <RecordSummary record={check.source} />
          </div>
        </div>
      )}

      {/* On a phone the verdict line above and the demo carry these. */}
      <dl className="divide-y divide-border rounded-lg border border-border text-sm max-sm:hidden">
        {rows.map(([question, value]) => (
          <div key={question} className="flex gap-3 px-3 py-1.5">
            <dt className="w-56 shrink-0 font-medium">{question}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground max-sm:hidden">{notCheckedNote(check)}</p>

      <div className="max-sm:hidden">
        <EvidencePanel check={check} />
      </div>

      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1 rounded-sm text-sm font-medium text-primary [&::-webkit-details-marker]:hidden">
          Show reference details
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-2 border-t border-border pt-2">
          <h3 className={labelClass}>Reference as written</h3>
          <ReferenceAsWritten
            reference={reference}
            source={check.source}
            differs={check.accuracy.status === "differs" ? check.accuracy.differs : []}
          />
        </div>
      </details>
    </Card>
  );
}
