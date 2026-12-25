"use client";

import { useLayoutEffect, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import { Answer, answerTones } from "@/components/answer";
import { suggestedReference } from "@/components/apa-reference";
import { AttentionChip } from "@/components/attention-chip";
import { evidenceLine } from "@/components/report-data";
import { SuggestedReferenceText } from "@/components/suggested-reference";
import { Button } from "@/components/ui/button";
import type { Attention, Check, ParseResult } from "@/lib/model";
import {
  ATTENTION_META,
  RESULT_QUESTIONS,
  attentionReason,
  countAttention,
  formatDetails,
  formatFound,
  formatRetrievedAt,
  formatSupport,
  sortChecks,
} from "@/lib/presentation";
import { partialReasons, type ReportRun } from "@/lib/report";

/**
 * The results as a document to print or save as PDF. The site header and footer
 * are hidden while it is open (app/globals.css); only "Back to results" is on
 * screen, and it is not printed.
 */
export function ReportView({
  parse,
  checks,
  run,
  label,
  generatedAt,
  onClose,
}: {
  parse: ParseResult;
  checks: Check[];
  run: ReportRun;
  /** The label of a sample or saved result, which must stay on every copy. */
  label?: string;
  generatedAt: string;
  onClose: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const partial = partialReasons(checks, run);
  const isPartial = partial.length > 0;

  // Browsers offer the page title as the name of the PDF.
  useLayoutEffect(() => {
    const before = document.title;
    document.title = isPartial ? "CiteSure partial report" : "CiteSure report";
    return () => {
      document.title = before;
    };
  }, [isPartial]);
  useLayoutEffect(() => headingRef.current?.focus(), []);

  return (
    <main id="main-content" data-report className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 print:max-w-none print:p-0">
      <Button type="button" size="sm" variant="ghost" className="mb-6 -ml-3 print:hidden" onClick={onClose}>
        <ArrowLeft aria-hidden="true" />
        Back to results
      </Button>

      <header className="space-y-2 border-b border-foreground pb-5">
        <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold tracking-tight outline-none">
          CiteSure report
        </h1>
        <p className="text-sm text-muted-foreground">
          {formatRetrievedAt(generatedAt)}
          {label && ` · ${label}`}
        </p>
        {isPartial && (
          <p className="border-l-2 border-attention-border pl-3 text-sm" data-testid="report-partial">
            <strong>Partial report.</strong> {partial.join(" ")}
          </p>
        )}
        <p data-testid="report-counts">
          {checks.length} {checks.length === 1 ? "citation" : "citations"}:{" "}
          {(Object.keys(ATTENTION_META) as Attention[])
            .map((attention) => `${countAttention(checks, attention)} ${ATTENTION_META[attention].label}`)
            .join(" · ")}
        </p>
      </header>

      {sortChecks(checks).map((check) => {
        const claim = parse.claims.find((item) => item.id === check.claimId);
        const reference = parse.references.find((item) => item.id === check.referenceId);
        const marker = parse.citations.find(
          (item) => item.claimId === check.claimId && item.referenceIds.includes(check.referenceId),
        )?.marker;
        const tones = answerTones(check);
        const suggestion = suggestedReference(check);
        const answers = [
          { question: RESULT_QUESTIONS.found, tone: tones.found, value: formatFound(check).value },
          { question: RESULT_QUESTIONS.details, tone: tones.details, value: formatDetails(check).value },
          { question: RESULT_QUESTIONS.support, tone: tones.support, value: formatSupport(check).value },
        ];
        return (
          <section
            key={check.id}
            data-testid={`report-card-${check.id}`}
            className="break-inside-avoid space-y-3 border-b border-border py-6"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {check.attention && <AttentionChip attention={check.attention} />}
              {["Reference", reference?.index].filter((part) => part != null).join(" ")}
              {marker && ` · ${marker}`}
            </div>
            <h2 className="text-xl leading-snug font-semibold">{attentionReason(check, reference)}</h2>
            <p className="font-serif">{claim?.text ?? "Sentence not found in the parsed draft."}</p>
            {reference && <p className="text-sm break-words text-muted-foreground">{reference.raw}</p>}
            {suggestion && (
              <div className="border-l-2 border-input pl-4">
                <SuggestedReferenceText reference={suggestion} />
              </div>
            )}
            <dl className="divide-y divide-border border-y border-border text-sm">
              {answers.map(({ question, tone, value }) => (
                <div key={question} className="flex justify-between gap-4 py-1.5">
                  <dt>{question}</dt>
                  <dd className="text-right">
                    <Answer tone={tone}>{value}</Answer>
                  </dd>
                </div>
              ))}
            </dl>
            {check.support.quotes.map((quote, index) => (
              <blockquote key={index} className="border-l-2 border-input pl-4 font-serif text-sm">
                <span className="block font-sans text-xs text-muted-foreground">From the abstract</span>
                {quote.text}
              </blockquote>
            ))}
          </section>
        );
      })}

      <p className="pt-5 text-sm text-muted-foreground" data-testid="report-footer">
        {evidenceLine(checks)} CiteSure does not judge honesty.
      </p>
    </main>
  );
}
