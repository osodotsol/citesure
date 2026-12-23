"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Download, Pencil, Trash2 } from "lucide-react";
import { CheckCard } from "@/components/check-card";
import { ReferenceEditor } from "@/components/reference-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import type { Attention, Check, ParseResult, Reference } from "@/lib/model";
import {
  ATTENTION_META,
  MAX_DRAFT_CHARS,
  RESULT_TYPE_OPTIONS,
  attentionLabel,
  countAttention,
  countRetryable,
  filterChecks,
  formatReferenceAuthors,
  runProgress,
  sortChecks,
  summarizeChecks,
  type ResultTypeFilter,
} from "@/lib/presentation";
import { buildMarkdownReport } from "@/lib/report";
import { isSampleId, listSamples, loadSample, type SampleFixture } from "@/lib/samples";
import { cn } from "@/lib/utils";

type Step = "input" | "review" | "running" | "results";

type WorkspaceState = {
  step: Step;
  draft: string;
  sample: SampleFixture | null;
  revealedCount: number;
  cancelled: boolean;
  inputError: string | null;
  inputNotice: string | null;
};

function emptyState(): WorkspaceState {
  return {
    step: "input",
    draft: "",
    sample: null,
    revealedCount: 0,
    cancelled: false,
    inputError: null,
    inputNotice: null,
  };
}

function initialState(sampleParam: string | null, reportParam: string | null): WorkspaceState {
  if (!isSampleId(sampleParam)) return emptyState();
  const sample = loadSample(sampleParam);
  const report = reportParam === "1";
  return {
    ...emptyState(),
    step: report ? "results" : "review",
    draft: sample.draft,
    sample,
    revealedCount: report ? sample.checks.length : 0,
  };
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

function SampleBanner({ name }: { name: string }) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-accent px-4 py-2 text-sm"
      data-testid="sample-fixture-label"
    >
      <Chip tone="sample">Sample (fixture)</Chip>
      <span>{name} · sample data, not a live run</span>
    </div>
  );
}

function findClaim(parse: ParseResult, check: Check) {
  return parse.claims.find((claim) => claim.id === check.claimId);
}

function findCitation(parse: ParseResult, check: Check) {
  return parse.citations.find(
    (citation) =>
      citation.claimId === check.claimId && citation.referenceIds.includes(check.referenceId),
  );
}

function findReference(parse: ParseResult, check: Check) {
  return parse.references.find((reference) => reference.id === check.referenceId);
}

const inputClass =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";

export function CheckWorkspace() {
  const searchParams = useSearchParams();
  const [state, setState] = useState<WorkspaceState>(() =>
    initialState(searchParams.get("sample"), searchParams.get("report")),
  );
  const [attentionFilter, setAttentionFilter] = useState<Attention | "all">("all");
  const [resultFilter, setResultFilter] = useState<ResultTypeFilter>("all");
  const [editingRefId, setEditingRefId] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [resultsNotice, setResultsNotice] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [state.step]);

  useEffect(() => {
    if (state.step !== "running" || !state.sample) return;
    const total = state.sample.checks.length;
    if (state.revealedCount >= total) {
      const timer = setTimeout(() => {
        setState((previous) =>
          previous.step === "running" ? { ...previous, step: "results" } : previous,
        );
      }, 350);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => {
      setState((previous) => {
        if (previous.step !== "running" || !previous.sample) return previous;
        return {
          ...previous,
          revealedCount: Math.min(previous.revealedCount + 1, previous.sample.checks.length),
        };
      });
    }, 220);
    return () => clearTimeout(timer);
  }, [state.step, state.revealedCount, state.sample]);

  const sample = state.sample;
  const revealed = sample ? sample.checks.slice(0, state.revealedCount) : [];
  const total = sample?.checks.length ?? 0;
  const progress = runProgress(revealed, total);

  function resetFilters() {
    setAttentionFilter("all");
    setResultFilter("all");
    setEditingRefId(null);
    setReviewNotice(null);
    setResultsNotice(null);
  }

  function loadSampleIntoWorkspace(id: "transformer" | "retrieval") {
    const loaded = loadSample(id);
    resetFilters();
    setState({
      ...emptyState(),
      step: "review",
      draft: loaded.draft,
      sample: loaded,
    });
  }

  function handleDraftChange(value: string) {
    setState((previous) => ({
      ...previous,
      draft: value,
      sample: previous.sample && value === previous.sample.draft ? previous.sample : null,
      inputError: null,
      inputNotice: null,
    }));
  }

  function handleReadReferences() {
    if (state.sample && state.draft === state.sample.draft) {
      setState((previous) => ({ ...previous, step: "review", inputError: null, inputNotice: null }));
      return;
    }
    const trimmed = state.draft.trim();
    if (trimmed.length === 0) {
      setState((previous) => ({ ...previous, inputError: "Paste your draft to begin.", inputNotice: null }));
      return;
    }
    if (state.draft.length > MAX_DRAFT_CHARS) {
      setState((previous) => ({
        ...previous,
        inputError: `Your draft is over ${formatCount(MAX_DRAFT_CHARS)} characters. Shorten it and try again.`,
        inputNotice: null,
      }));
      return;
    }
    setState((previous) => ({
      ...previous,
      inputError: null,
      inputNotice:
        "The parser is not connected in this build yet. Load a sample (fixture) to see Review, Running and Results.",
    }));
  }

  function startRun() {
    resetFilters();
    setState((previous) => ({
      ...previous,
      step: "running",
      revealedCount: 0,
      cancelled: false,
    }));
  }

  function cancelRun() {
    setState((previous) =>
      previous.step === "running" ? { ...previous, step: "results", cancelled: true } : previous,
    );
  }

  function resumeRun() {
    setState((previous) => ({ ...previous, step: "running", cancelled: false }));
  }

  function clearSession() {
    resetFilters();
    setState(emptyState());
  }

  function updateReference(referenceId: string, patch: Partial<Reference>) {
    setState((previous) => {
      if (!previous.sample) return previous;
      return {
        ...previous,
        sample: {
          ...previous.sample,
          parse: {
            ...previous.sample.parse,
            references: previous.sample.parse.references.map((reference) =>
              reference.id === referenceId ? { ...reference, ...patch } : reference,
            ),
          },
        },
      };
    });
  }

  function exportReport() {
    if (!sample) return;
    try {
      const markdown = buildMarkdownReport(sample.parse, revealed, {
        label: sample.label,
        generatedAt: new Date().toISOString(),
      });
      const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `citesure-${sample.id}-report.md`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setResultsNotice("Report downloaded as Markdown.");
    } catch {
      setResultsNotice("Download was blocked in this browser.");
    }
  }

  const heading =
    state.step === "input"
      ? "Check a draft"
      : state.step === "review"
        ? "Review what we read"
        : state.step === "running"
          ? "Checking citations"
          : "Results";

  return (
    <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <div className="space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Workspace</p>
          <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold tracking-tight outline-none sm:text-4xl">
            {heading}
          </h1>
        </div>

        {sample && <SampleBanner name={sample.name} />}

        {state.step === "input" && (
          <div className="max-w-3xl space-y-5">
            <p className="text-muted-foreground">
              Paste your draft, including the reference list. We read it in your browser first and show
              what we understood before anything is checked.
            </p>
            <Card>
              <CardContent className="space-y-3 pt-5 sm:pt-6">
                <label htmlFor="draft" className="block text-base font-medium">
                  Paste your draft, including the reference list.
                </label>
                <textarea
                  id="draft"
                  value={state.draft}
                  onChange={(event) => handleDraftChange(event.target.value)}
                  rows={12}
                  placeholder="Paste your draft here…"
                  aria-invalid={state.inputError ? true : undefined}
                  aria-describedby="draft-count draft-messages"
                  className="min-h-64 w-full resize-y rounded-lg border border-input bg-background px-4 py-3 text-base leading-relaxed outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                />
                <div id="draft-count" className="text-right text-xs text-muted-foreground">
                  {formatCount(state.draft.length)} / {formatCount(MAX_DRAFT_CHARS)} characters
                </div>
                <div id="draft-messages" className="space-y-2">
                  {state.inputError && (
                    <p role="alert" className="text-sm text-destructive">
                      {state.inputError}
                    </p>
                  )}
                  {state.inputNotice && (
                    <p role="status" className="text-sm text-muted-foreground">
                      {state.inputNotice}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="button" size="lg" onClick={handleReadReferences}>
                    Read my references
                  </Button>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-3">
              <p className="text-sm font-medium">Or load a sample</p>
              <div className="flex flex-wrap gap-2">
                {listSamples().map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (isSampleId(item.id)) loadSampleIntoWorkspace(item.id);
                    }}
                  >
                    Sample (fixture) · {item.name}
                  </Button>
                ))}
              </div>
            </div>

            <p className="max-w-2xl text-sm text-muted-foreground">
              When you check a draft, the citing sentences and reference entries are sent to Google’s
              Gemini API for claim-support assessment. Nothing about your draft is stored by us.
            </p>
          </div>
        )}

        {state.step === "review" && sample && (
          <div className="space-y-6">
            <p className="max-w-3xl text-muted-foreground">
              Check what we understood before running the checks. You can edit any reference that was
              read incorrectly.
            </p>

            <Card>
              <CardContent className="pt-5 sm:pt-6">
                <dl className="grid grid-cols-3 gap-4">
                  {[
                    { label: "References", value: sample.parse.stats.references },
                    { label: "Citations", value: sample.parse.stats.citations },
                    { label: "Sentences", value: sample.parse.stats.claims },
                  ].map((stat) => (
                    <div key={stat.label}>
                      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        {stat.label}
                      </dt>
                      <dd className="font-serif text-2xl font-semibold">{stat.value}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>

            <section aria-labelledby="references-heading" className="space-y-3">
              <h2 id="references-heading" className="text-xl font-semibold">
                References
              </h2>
              <ol className="divide-y divide-border rounded-xl border border-border bg-card">
                {sample.parse.references.map((reference) => {
                  const editing = editingRefId === reference.id;
                  return (
                    <li key={reference.id} className="space-y-3 px-4 py-3 sm:px-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-medium break-words">
                            {reference.index !== null ? `${reference.index}. ` : ""}
                            {reference.title ?? reference.raw}
                          </p>
                          {reference.title && (
                            <p className="text-sm break-words text-muted-foreground">
                              {formatReferenceAuthors(reference)}
                              {reference.year !== undefined ? ` · ${reference.year}` : ""}
                              {reference.venue ? ` · ${reference.venue}` : ""}
                            </p>
                          )}
                          {reference.parsedBy === "ai" && (
                            <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
                              read by AI
                            </p>
                          )}
                          {!reference.readable && (
                            <p className="text-sm text-couldnt">
                              We couldn’t read this reference; edit it to check.
                            </p>
                          )}
                        </div>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Edit reference ${reference.index ?? reference.id}`}
                          aria-expanded={editing}
                          onClick={() => {
                            setEditingRefId(editing ? null : reference.id);
                            setReviewNotice(null);
                          }}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                      </div>
                      {editing && (
                        <ReferenceEditor
                          reference={reference}
                          idPrefix={`review-${reference.id}`}
                          onSave={(patch) => {
                            updateReference(reference.id, patch);
                            setEditingRefId(null);
                            setReviewNotice(
                              "Reference updated in this session. Recheck runs when the engine is connected.",
                            );
                          }}
                          onCancel={() => setEditingRefId(null)}
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
              {reviewNotice && (
                <p role="status" className="text-sm text-muted-foreground">
                  {reviewNotice}
                </p>
              )}
            </section>

            <section aria-labelledby="warnings-heading" className="space-y-3">
              <h2 id="warnings-heading" className="text-xl font-semibold">
                Warnings
              </h2>
              {sample.parse.issues.length === 0 ? (
                <p className="text-sm text-muted-foreground">No warnings.</p>
              ) : (
                <ul className="space-y-2 rounded-xl border border-attention-border bg-card px-4 py-3 text-sm">
                  {sample.parse.issues.map((issue, index) => (
                    <li key={`${issue.code}-${index}`} className="flex flex-wrap gap-2">
                      <span className="font-medium text-attention">{issue.code}</span>
                      <span>{issue.message}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" size="lg" onClick={startRun}>
                Check {sample.checks.length} citations
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  setState((previous) => ({ ...previous, step: "input", inputError: null, inputNotice: null }))
                }
              >
                <ArrowLeft aria-hidden="true" />
                Back to edit
              </Button>
            </div>
          </div>
        )}

        {state.step === "running" && sample && (
          <div className="space-y-6">
            <p className="max-w-3xl text-muted-foreground">
              Cards appear as each check finishes. You can cancel and keep the cards that are already
              done.
            </p>
            <Card>
              <CardContent className="flex flex-col gap-4 pt-5 sm:flex-row sm:items-center sm:justify-between sm:pt-6">
                <ul className="grid gap-2 text-sm sm:grid-cols-3 sm:gap-6" aria-live="polite">
                  <li>
                    Finding papers ({progress.finding.done}/{progress.finding.total})
                  </li>
                  <li>
                    Getting evidence ({progress.evidence.done}/{progress.evidence.total})
                  </li>
                  <li>
                    Checking claims ({progress.claims.done}/{progress.claims.total})
                  </li>
                </ul>
                <Button type="button" variant="outline" onClick={cancelRun}>
                  Cancel
                </Button>
              </CardContent>
            </Card>

            {revealed.length === 0 ? (
              <p className="text-sm text-muted-foreground">Waiting for the first card…</p>
            ) : (
              <div className="space-y-5">
                {revealed.map((check) => (
                  <CheckCard
                    key={check.id}
                    check={check}
                    claim={findClaim(sample.parse, check)}
                    citation={findCitation(sample.parse, check)}
                    reference={findReference(sample.parse, check)}
                    onEditReference={updateReference}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {state.step === "results" && sample && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <p className="max-w-3xl text-muted-foreground">
                Most urgent first. Open a card to see the separate results, the source’s own words and
                what was not checked.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={exportReport}>
                  <Download aria-hidden="true" />
                  Export report
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={clearSession}>
                  <Trash2 aria-hidden="true" />
                  Clear session
                </Button>
              </div>
            </div>

            {state.cancelled && revealed.length < total && (
              <div
                role="status"
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm"
              >
                <span>
                  Stopped: {revealed.length} of {total} checked. Finished cards are kept.
                </span>
                <Button type="button" size="sm" variant="outline" onClick={resumeRun}>
                  Resume remaining
                </Button>
              </div>
            )}

            {sample.run.partial && !state.cancelled && countAttention(revealed, "couldnt_check") > 0 && (
              <div
                role="status"
                className="flex flex-wrap items-center gap-3 rounded-lg border border-couldnt-border bg-card px-4 py-3 text-sm"
              >
                <span>
                  {countAttention(revealed, "couldnt_check")} of {revealed.length} couldn’t be checked.
                </span>
                {countRetryable(revealed) > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setResultsNotice(
                        `Retry will re-run the ${countRetryable(revealed)} ${
                          countRetryable(revealed) === 1 ? "check" : "checks"
                        } that can be retried once the engine is connected.`,
                      )
                    }
                  >
                    Retry those
                  </Button>
                )}
              </div>
            )}

            <p className="text-base">{summarizeChecks(sample.parse, revealed)}</p>

            {sample.parse.issues
              .filter((issue) => issue.code === "F06")
              .map((issue, index) => (
                <p key={index} className="text-sm text-muted-foreground">
                  Not checked: {issue.message}.
                </p>
              ))}

            {resultsNotice && (
              <p role="status" className="text-sm text-muted-foreground">
                {resultsNotice}
              </p>
            )}

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by attention level">
                <Button
                  type="button"
                  size="sm"
                  variant={attentionFilter === "all" ? "default" : "outline"}
                  aria-pressed={attentionFilter === "all"}
                  onClick={() => setAttentionFilter("all")}
                >
                  All ({revealed.length})
                </Button>
                {(Object.keys(ATTENTION_META) as Attention[]).map((attention) => (
                  <Button
                    key={attention}
                    type="button"
                    size="sm"
                    variant={attentionFilter === attention ? "default" : "outline"}
                    aria-pressed={attentionFilter === attention}
                    onClick={() => setAttentionFilter(attention)}
                  >
                    {attentionLabel(attention)} ({countAttention(revealed, attention)})
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="result-type" className="text-sm text-muted-foreground">
                  Result type
                </label>
                <select
                  id="result-type"
                  value={resultFilter}
                  onChange={(event) => setResultFilter(event.target.value as ResultTypeFilter)}
                  className={cn(inputClass, "w-auto min-w-52")}
                >
                  {RESULT_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(() => {
              const visible = filterChecks(sortChecks(revealed), attentionFilter, resultFilter);
              if (visible.length === 0) {
                return (
                  <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                    No cards match these filters.
                  </p>
                );
              }
              return (
                <div className="space-y-5" data-testid="results-list">
                  {visible.map((check) => (
                    <CheckCard
                      key={check.id}
                      check={check}
                      claim={findClaim(sample.parse, check)}
                      citation={findCitation(sample.parse, check)}
                      reference={findReference(sample.parse, check)}
                      onEditReference={updateReference}
                    />
                  ))}
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </main>
  );
}
