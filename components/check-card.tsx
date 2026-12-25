"use client";

import { useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  ExternalLink,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { Answer, answerTones, type AnswerTone } from "@/components/answer";
import { AttentionChip } from "@/components/attention-chip";
import { ReferenceEditor } from "@/components/reference-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import type {
  Check as CheckModel,
  Claim,
  Citation,
  DiffersField,
  Reference,
  SourceRecord,
} from "@/lib/model";
import {
  RESULT_QUESTIONS,
  attentionLabel,
  attentionReason,
  fieldLabel,
  formatDetails,
  formatFound,
  formatRetrievedAt,
  formatSourceAuthors,
  formatSupport,
  markerSegments,
  notCheckedNote,
  passageSegments,
  passageSourceLine,
  safeHref,
  searchedProviders,
} from "@/lib/presentation";
import { canRetry } from "@/lib/rules/attention";

function referenceField(reference: Reference, field: DiffersField): string | undefined {
  switch (field) {
    case "title":
      return reference.title;
    case "authors":
      return reference.authors[0];
    case "year":
      return reference.year !== undefined ? String(reference.year) : undefined;
    case "venue":
      return reference.venue;
  }
}

function sourceField(source: SourceRecord, field: DiffersField): string | undefined {
  switch (field) {
    case "title":
      return source.title;
    case "authors":
      return source.authors[0];
    case "year":
      return source.year !== undefined ? String(source.year) : undefined;
    case "venue":
      return source.venue;
  }
}

function RecordSummary({ record }: { record: SourceRecord }) {
  const href = safeHref(record.url);
  const yearVenue = [record.year, record.venue].filter((value) => value !== undefined && value !== "").join(" · ");
  return (
    <div className="space-y-1">
      <p className="text-sm leading-snug font-medium break-words">{record.title}</p>
      <p className="text-sm break-words text-muted-foreground">{formatSourceAuthors(record)}</p>
      {yearVenue && <p className="text-sm text-muted-foreground">{yearVenue}</p>}
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1 rounded-sm text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          View record
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}

/** The user's sentence with the citation marker highlighted. */
function SentenceText({ text, marker }: { text: string; marker: string }) {
  return (
    <>
      {markerSegments(text, marker).map((segment, index) =>
        segment.highlighted ? (
          <mark key={index} className="rounded-sm bg-mark px-0.5 text-mark-foreground">
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

/** Only the fields that differ: "Year: 2018 → record says 2021". */
function DifferingFields({ reference, source, differs }: { reference: Reference; source: SourceRecord; differs: DiffersField[] }) {
  return (
    <ul className="space-y-1 text-sm" data-testid="differing-fields">
      {differs.map((field) => (
        <li key={field} className="break-words">
          <span className="text-muted-foreground">{fieldLabel(field)}:</span>{" "}
          <span>{referenceField(reference, field) ?? "not given"}</span> <span aria-hidden="true">→</span>{" "}
          <mark className="rounded-sm bg-mark px-1 font-medium text-mark-foreground">
            record says {sourceField(source, field) ?? "nothing"}
          </mark>
        </li>
      ))}
    </ul>
  );
}

/** The source's own words. Open at once when the card needs attention and has a quote to show. */
function EvidencePanel({ check }: { check: CheckModel }) {
  return (
    <details
      className="group rounded-lg border border-border"
      open={check.attention === "needs_attention" && check.support.quotes.length > 0}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-2">
          <BookOpen className="size-4" aria-hidden="true" />
          Evidence
        </span>
        <ChevronDown
          className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="space-y-4 border-t border-border px-4 py-4">
        {check.passages.length === 0 ? (
          <p className="text-sm text-muted-foreground">No source text was available to show.</p>
        ) : (
          check.passages.map((passage) => {
            const href = safeHref(passage.url);
            return (
              <figure key={passage.id} className="space-y-2">
                <blockquote className="font-serif text-base leading-7">
                  {passageSegments(passage, check.support.quotes).map((segment, index) =>
                    segment.highlighted ? (
                      <mark key={index} className="rounded-sm bg-mark px-0.5 text-mark-foreground">
                        {segment.text}
                      </mark>
                    ) : (
                      <span key={index}>{segment.text}</span>
                    ),
                  )}
                </blockquote>
                <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>{passageSourceLine(passage)}</span>
                  <span>Retrieved {formatRetrievedAt(passage.retrievedAt)}</span>
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 rounded-sm text-primary underline underline-offset-4"
                    >
                      Open source
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  )}
                </figcaption>
              </figure>
            );
          })
        )}
        <div className="space-y-0.5 border-t border-border pt-3 text-xs text-muted-foreground" data-testid="evidence-footer">
          <p>Searched: {searchedProviders(check)}.</p>
          {check.judgeModel && <p>Judged by {check.judgeModel}.</p>}
          <p>Not checked: {notCheckedNote(check)}</p>
        </div>
      </div>
    </details>
  );
}

/** What a card can do in a real run. */
export type CheckActions = {
  /** A run is in progress, so nothing new can start. */
  disabled: boolean;
  /** This check is part of that run. */
  running: boolean;
  onRecheck: () => void;
  onChoose: (candidateId: string) => void;
};

const SAMPLE_NOTICE = "This is a sample. Paste your own draft to run real checks.";

const smallHeading = "font-sans text-xs font-medium text-muted-foreground";

type CheckCardProps = {
  check: CheckModel;
  claim?: Claim;
  citation?: Citation;
  reference?: Reference;
  /** Inside a card that already shows the sentence (R7). */
  grouped?: boolean;
  actions?: CheckActions;
  /** The earlier result, when a recheck gave a different one (F19). */
  changedFrom?: CheckModel;
  onEditReference?: (referenceId: string, patch: Partial<Reference>) => void;
};

/**
 * One card per citation-reference pair: status and verdict line, the user's
 * sentence, three answers, reference beside record, evidence with its footer,
 * and the card actions (ui-system → Workspace: Results).
 */
export function CheckCard({
  check,
  claim,
  citation,
  reference,
  grouped = false,
  actions,
  changedFrom,
  onEditReference,
}: CheckCardProps) {
  const [reviewed, setReviewed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [chosenCandidateId, setChosenCandidateId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const found = formatFound(check);
  const details = formatDetails(check);
  const support = formatSupport(check);
  const tones = answerTones(check);
  const differs = check.accuracy.status === "differs" ? check.accuracy.differs : [];
  const claimText = claim?.text ?? "Sentence not found in the parsed draft.";
  const marker = citation?.marker ?? "";

  function chooseCandidate(record: SourceRecord) {
    setChosenCandidateId(record.id);
    if (actions) actions.onChoose(record.id);
    else setNotice(SAMPLE_NOTICE);
  }

  function saveReference(patch: Partial<Reference>) {
    if (!reference) return;
    onEditReference?.(reference.id, patch);
    setEditing(false);
    if (!actions) setNotice(SAMPLE_NOTICE);
  }

  return (
    <Card
      role="article"
      aria-label={`${check.attention ? attentionLabel(check.attention) : "Check"}: ${claimText}`}
      data-testid={`check-card-${check.id}`}
      data-attention={check.attention}
      className="gap-0 overflow-hidden"
    >
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {check.attention && <AttentionChip attention={check.attention} />}
          <span className="text-xs text-muted-foreground">
            {["Reference", reference?.index].filter((part) => part != null).join(" ")} · {marker || "no marker"}
          </span>
        </div>
        <h3 className="font-sans text-lg leading-snug font-bold">{attentionReason(check, reference)}</h3>
        {changedFrom && (
          <p className="text-sm text-muted-foreground">
            Result changed on recheck. Before: {formatFound(changedFrom).value} ·{" "}
            {formatDetails(changedFrom).value} · {formatSupport(changedFrom).value}
          </p>
        )}
        {actions?.running && (
          <p role="status" className="text-sm text-muted-foreground">
            Checking again…
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {!grouped && (
        <div className="border-l-2 border-input pl-4">
          <h4 className={smallHeading}>Your sentence</h4>
          <p className="mt-1 font-serif text-lg leading-relaxed">
            <SentenceText text={claimText} marker={marker} />
          </p>
        </div>
        )}

        <dl className="divide-y divide-border rounded-lg border border-border">
          <ResultRow label={RESULT_QUESTIONS.found} tone={tones.found} {...found} />
          <ResultRow label={RESULT_QUESTIONS.details} tone={tones.details} {...details} />
          <ResultRow
            label={RESULT_QUESTIONS.support}
            tone={tones.support}
            {...support}
            judgedByAi={Boolean(check.support.model)}
          />
        </dl>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <h4 className={smallHeading}>Reference as written</h4>
            <p className="mt-1 text-sm break-words">{reference?.raw ?? "Reference not found."}</p>
            {reference && !reference.readable && (
              <p className="mt-2 text-sm text-couldnt">We couldn’t read this reference; edit it to check.</p>
            )}
          </div>

          <div className="min-w-0">
            <h4 className={smallHeading}>
              {check.identity === "found"
                ? "Record found"
                : check.identity === "ambiguous"
                  ? "Possible matches"
                  : "Record"}
            </h4>
            <div className="mt-1">
              {check.identity === "found" && check.source ? (
                <RecordSummary record={check.source} />
              ) : check.identity === "ambiguous" ? (
                <p className="text-sm text-muted-foreground">
                  {found.value}. Choose the paper you meant before support can be checked.
                </p>
              ) : check.identity === "not_found" ? (
                <p className="text-sm text-muted-foreground">
                  No record found in the databases we searched.
                </p>
              ) : check.identity === "lookup_failed" ? (
                <p className="text-sm text-muted-foreground">
                  Lookup did not finish, so no record could be confirmed.
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Not looked up because the reference couldn’t be read.
                </p>
              )}
            </div>
          </div>
        </div>
        {reference && check.source && differs.length > 0 && (
          <DifferingFields reference={reference} source={check.source} differs={differs} />
        )}

        <EvidencePanel check={check} />

        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {canRetry(check) && (
              <Button
                size="sm"
                variant="outline"
                disabled={actions?.disabled}
                focusableWhenDisabled
                onClick={() => (actions ? actions.onRecheck() : setNotice(SAMPLE_NOTICE))}
              >
                <RefreshCw aria-hidden="true" />
                Retry
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={actions?.disabled}
                focusableWhenDisabled
              onClick={() => (actions ? actions.onRecheck() : setNotice(SAMPLE_NOTICE))}
            >
              <RotateCcw aria-hidden="true" />
              Recheck
            </Button>
            <Button
              size="sm"
              variant="outline"
              id={`card-${check.id}-edit`}
              disabled={!reference || actions?.disabled}
              focusableWhenDisabled
              aria-expanded={editing}
              onClick={() => setEditing((value) => !value)}
            >
              <Pencil aria-hidden="true" />
              Edit reference
            </Button>
            {check.identity === "ambiguous" && (
              <Button
                size="sm"
                variant="outline"
                disabled={actions?.disabled}
                focusableWhenDisabled
                aria-expanded={choosing}
                onClick={() => setChoosing((value) => !value)}
              >
                <Search aria-hidden="true" />
                Choose match
              </Button>
            )}
            <Button
              size="sm"
              variant={reviewed ? "secondary" : "ghost"}
              aria-pressed={reviewed}
              onClick={() => setReviewed((value) => !value)}
            >
              <Check aria-hidden="true" />
              {reviewed ? "Reviewed" : "Mark reviewed"}
            </Button>
          </div>

          {notice && (
            <p role="status" className="text-sm text-muted-foreground">
              {notice}
            </p>
          )}

          {editing && reference && (
            <ReferenceEditor
              reference={reference}
              idPrefix={`card-${check.id}`}
              onSave={saveReference}
              onCancel={() => setEditing(false)}
            />
          )}

          {choosing && check.identity === "ambiguous" && (
            <div
              className="space-y-3 rounded-lg border border-border bg-background/70 p-4"
              role="group"
              aria-label="Possible matches"
            >
              <p className="text-sm font-medium">Choose the paper you meant</p>
              <ul className="space-y-3">
                {(check.candidates ?? []).map((candidate) => {
                  const chosen = chosenCandidateId === candidate.id;
                  return (
                    <li
                      key={candidate.id}
                      className="flex flex-col gap-3 border-t border-border pt-3 first:border-t-0 first:pt-0 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <RecordSummary record={candidate} />
                      <Button
                        size="sm"
                        variant={chosen ? "secondary" : "outline"}
                        aria-pressed={chosen}
                        disabled={actions?.disabled}
                focusableWhenDisabled
                        onClick={() => chooseCandidate(candidate)}
                      >
                        {chosen ? "Chosen" : "Choose this match"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function ResultRow({
  label,
  value,
  detail,
  tone,
  judgedByAi = false,
}: {
  label: string;
  value: string;
  detail?: string;
  tone: AnswerTone;
  judgedByAi?: boolean;
}) {
  return (
    <div className="grid gap-x-6 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[1fr_auto]">
      <dt className="font-medium">{label}</dt>
      <dd className="flex flex-wrap items-center gap-2 sm:justify-end sm:text-right">
        <Answer tone={tone}>{value}</Answer>
        {judgedByAi && <Chip tone="neutral">AI judgment</Chip>}
      </dd>
      {detail && <dd className="text-muted-foreground sm:col-span-2">{detail}</dd>}
    </div>
  );
}
