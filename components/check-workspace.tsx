"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Download, Pencil, Trash2 } from "lucide-react";
import { AiNotice } from "@/components/ai-notice";
import type { CheckActions } from "@/components/check-card";
import { CheckList } from "@/components/check-list";
import { LivePausedCard } from "@/components/live-paused-card";
import { PrivacyClaim } from "@/components/privacy-claim";
import { ReferenceEditor } from "@/components/reference-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ParseResultSchema, type Attention, type Check, type ParseResult, type Reference } from "@/lib/model";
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
import { buildMarkdownReport, partialReasons, type ReportRun } from "@/lib/report";
import {
  isSampleId,
  loadSample,
  pickerLabel,
  plantedNote,
  type RealSample,
  type WorkspaceSample,
} from "@/lib/samples";
import {
  buildRunRequest,
  chooseCandidate,
  createLiveRun,
  finishedChecks,
  idsForReference,
  liveProgress,
  liveRunReducer,
  planChecks,
  retryableIds,
  unfinishedIds,
  type LiveRun,
  type LiveRunAction,
} from "@/lib/session/live-run";
import { runLiveChecks } from "@/lib/session/run-client";
import { cn } from "@/lib/utils";

type Step = "input" | "review" | "running" | "results";

type WorkspaceState = {
  step: Step;
  draft: string;
  sample: WorkspaceSample | null;
  parse: ParseResult | null;
  parsing: boolean;
  revealedCount: number;
  cancelled: boolean;
  /** The real run for a pasted draft; samples replay a file instead. */
  live: LiveRun | null;
  noticeAccepted: boolean;
  inputError: string | null;
  inputNotice: string | null;
  /** /api/parse answered HTTP 429. */
  inputLimited: boolean;
};

function emptyState(): WorkspaceState {
  return {
    step: "input",
    draft: "",
    sample: null,
    parse: null,
    parsing: false,
    revealedCount: 0,
    cancelled: false,
    live: null,
    noticeAccepted: false,
    inputError: null,
    inputNotice: null,
    inputLimited: false,
  };
}

/** The draft with planted errors, offered as text to run live. */
function exampleOf(samples: RealSample[]): RealSample | undefined {
  return samples.find((item) => item.planted);
}

function initialState(
  samples: RealSample[],
  sampleParam: string | null,
  reportParam: string | null,
): WorkspaceState {
  const sample: WorkspaceSample | undefined =
    samples.find((item) => item.id === sampleParam) ??
    (isSampleId(sampleParam) ? loadSample(sampleParam) : undefined);
  // The example waits in the box; nothing is sent until the visitor starts it.
  if (!sample) return { ...emptyState(), draft: exampleOf(samples)?.draft ?? "" };
  const report = reportParam === "1";
  return {
    ...emptyState(),
    step: report ? "results" : "review",
    draft: sample.draft,
    sample,
    parse: sample.parse,
    revealedCount: report ? sample.checks.length : 0,
  };
}

function spokenProgress({ done, total }: { done: number; total: number }): string {
  const quarter = total === 0 ? 0 : Math.floor((4 * done) / total);
  if (quarter === 0) return `Checking ${total} citations.`;
  return `At least ${Math.ceil((quarter * total) / 4)} of ${total} citations checked.`;
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

function SampleBanner({ sample }: { sample: WorkspaceSample }) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted px-4 py-2 text-sm"
      data-testid="sample-label"
    >
      <Chip tone="sample">{sample.label}</Chip>
      <span>
        {sample.name} · {sample.source ? "saved results, not a live run" : "sample data, not a live run"}
      </span>
      {sample.planted && <span className="w-full">{plantedNote(sample.planted)}</span>}
      {sample.source && (
        <span className="w-full text-muted-foreground">
          {sample.planted ? "Adapted from the cited abstracts and " : "Quoted from "}
          <a href={sample.source.url} target="_blank" rel="noreferrer" className="underline underline-offset-4">
            {sample.source.title}
          </a>
        </span>
      )}
    </div>
  );
}

const inputClass =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";

export function CheckWorkspace({ samples }: { samples: RealSample[] }) {
  const searchParams = useSearchParams();
  const [state, setState] = useState<WorkspaceState>(() =>
    initialState(samples, searchParams.get("sample"), searchParams.get("report")),
  );
  const [attentionFilter, setAttentionFilter] = useState<Attention | "all">("all");
  const [resultFilter, setResultFilter] = useState<ResultTypeFilter>("all");
  const [editingRefId, setEditingRefId] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [resultsNotice, setResultsNotice] = useState<string | null>(null);
  const [fallbackList, setFallbackList] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const runRef = useRef<AbortController | null>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const mountedRef = useRef(true);

  // Leaving the page cancels the run, so no more text is sent.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runRef.current?.abort();
    };
  }, []);

  // Each new step starts at its heading. On first load the page keeps its normal tab order.
  const shownStep = useRef(state.step);
  useEffect(() => {
    if (shownStep.current === state.step) return;
    shownStep.current = state.step;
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
  const example = exampleOf(samples);
  const isExample = !sample && example !== undefined && state.draft === example.draft;
  const parse = state.parse ?? sample?.parse ?? null;
  const live = state.live;
  const revealed = sample
    ? sample.checks.slice(0, state.revealedCount)
    : live
      ? finishedChecks(live)
      : [];
  const total = sample?.checks.length ?? live?.items.length ?? 0;
  const progress = live ? liveProgress(live) : runProgress(revealed, sample?.checks ?? []);
  const liveRunning = live?.status === "running";
  const unfinished = live ? unfinishedIds(live) : [];
  const retryable = live ? retryableIds(live) : [];
  const plannedChecks = sample ? sample.checks.length : parse ? planChecks(parse).length : 0;
  const stopped = sample ? state.cancelled : live?.status === "cancelled";

  /** Start real checks. `from` and `runParse` are passed in because state updates later. */
  function launch(
    from: LiveRun,
    runParse: ParseResult,
    ids: string[],
    options: { discard?: boolean; showRunning?: boolean } = {},
  ) {
    if (ids.length === 0) return;
    runRef.current?.abort();
    const controller = new AbortController();
    runRef.current = controller;
    const started = liveRunReducer(from, { type: "start", ids, discard: options.discard });
    setResultsNotice(null);
    setState((previous) => ({
      ...previous,
      parse: runParse,
      live: started,
      step: options.showRunning ? "running" : previous.step,
    }));
    const dispatch = (action: LiveRunAction) => {
      // A run that was replaced or cleared must not touch the new session.
      if (runRef.current !== controller) return;
      setState((previous) =>
        previous.live
          ? {
              ...previous,
              live: liveRunReducer(previous.live, action),
              step: action.type === "finish" && previous.step === "running" ? "results" : previous.step,
            }
          : previous,
      );
    };
    void runLiveChecks({
      items: from.items.filter((item) => ids.includes(item.id)),
      buildRequest: (items) => buildRunRequest(runParse, items),
      dispatch,
      signal: controller.signal,
    });
  }

  function stopSession() {
    runRef.current?.abort();
    runRef.current = null;
  }

  function actionsFor(check: Check): CheckActions {
    return {
      disabled: liveRunning,
      running: Boolean(live && check.id in live.pending),
      onRecheck: () => {
        if (live && parse) launch(live, parse, [check.id]);
      },
      onChoose: (candidateId) => {
        if (!live || !parse) return;
        const chosen = chooseCandidate(live, check.referenceId, candidateId);
        launch(chosen, parse, idsForReference(live, check.referenceId), { discard: true });
      },
    };
  }

  function resetFilters() {
    setAttentionFilter("all");
    setResultFilter("all");
    setEditingRefId(null);
    setReviewNotice(null);
    setResultsNotice(null);
    setFallbackList("");
  }

  function loadSampleIntoWorkspace(loaded: RealSample) {
    stopSession();
    resetFilters();
    setState({
      ...emptyState(),
      step: "review",
      draft: loaded.draft,
      sample: loaded,
      parse: loaded.parse,
    });
  }

  function handleDraftChange(value: string) {
    setState((previous) => {
      const sameSample = Boolean(previous.sample && value === previous.sample.draft);
      return {
        ...previous,
        draft: value,
        sample: sameSample ? previous.sample : null,
        parse: sameSample ? previous.parse : null,
        inputError: null,
        inputNotice: null,
      };
    });
  }

  /** Read a draft. `next` is the screen to open; the parsed draft is returned when it worked. */
  async function submitDraft(text: string, next: "review" | "stay" = "review"): Promise<ParseResult | null> {
    const trimmed = text.trim();
    if (trimmed.length === 0) {
      setState((previous) => ({ ...previous, inputError: "Paste your draft to begin.", inputNotice: null }));
      return null;
    }
    if (text.length > MAX_DRAFT_CHARS) {
      setState((previous) => ({
        ...previous,
        inputError: `Your draft is over ${formatCount(MAX_DRAFT_CHARS)} characters. Shorten it and try again.`,
        inputNotice: null,
      }));
      return null;
    }

    setState((previous) => ({ ...previous, parsing: true, inputError: null, inputNotice: null, inputLimited: false }));
    try {
      const response = await fetch("/api/parse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, aiNoticeAccepted: state.noticeAccepted }),
      });
      if (response.status === 429) {
        setState((previous) => ({ ...previous, parsing: false, inputLimited: true }));
        return null;
      }
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          payload.error &&
          typeof payload.error === "object" &&
          "message" in payload.error &&
          typeof payload.error.message === "string"
            ? payload.error.message
            : "We couldn’t read this draft. Try again.";
        setState((previous) =>
          previous.draft === text
            ? { ...previous, parsing: false, inputError: message }
            : { ...previous, parsing: false },
        );
        return null;
      }
      const parsed = ParseResultSchema.safeParse(payload);
      if (!parsed.success) {
        setState((previous) =>
          previous.draft === text
            ? {
                ...previous,
                parsing: false,
                inputError: "The parser returned an unexpected result. Try again.",
              }
            : { ...previous, parsing: false },
        );
        return null;
      }
      setState((previous) =>
        previous.draft === text
          ? {
              ...previous,
              step: next === "review" ? "review" : previous.step,
              sample: null,
              live: null,
              parse: parsed.data,
              parsing: false,
              inputError: null,
              inputNotice: null,
            }
          : { ...previous, parsing: false },
      );
      return parsed.data;
    } catch {
      setState((previous) => ({
        ...previous,
        parsing: false,
        inputError: "We couldn’t reach the parser. Check your connection and try again.",
      }));
      return null;
    }
  }

  /** Read and check the example in one step: a live run, with the same consent as any draft. */
  async function checkExample() {
    if (!isExample || !state.noticeAccepted) return;
    const parsed = await submitDraft(state.draft, "stay");
    if (!parsed || !mountedRef.current) return;
    resetFilters();
    const run = createLiveRun(parsed);
    launch(run, parsed, run.items.map((item) => item.id), { showRunning: true });
  }

  function clearExample() {
    handleDraftChange("");
    draftRef.current?.focus();
  }

  async function handleReadReferences() {
    if (state.sample && state.draft === state.sample.draft) {
      setState((previous) => ({ ...previous, step: "review", inputError: null, inputNotice: null }));
      return;
    }
    await submitDraft(state.draft);
  }

  async function handleUseFallbackList() {
    const list = fallbackList.trim();
    if (!list) return;
    const combined = `${state.draft.trim()}\n\nReferences\n\n${list}`;
    setFallbackList("");
    setState((previous) => ({ ...previous, draft: combined, parse: null }));
    await submitDraft(combined);
  }

  function startRun() {
    resetFilters();
    if (!sample) {
      if (!parse || !state.noticeAccepted) return;
      const run = createLiveRun(parse);
      launch(run, parse, run.items.map((item) => item.id), { showRunning: true });
      return;
    }
    setState((previous) => ({
      ...previous,
      step: "running",
      revealedCount: 0,
      cancelled: false,
    }));
  }

  function cancelRun() {
    if (!sample) {
      // The run reports back with `finish`, which keeps the finished cards.
      runRef.current?.abort();
      return;
    }
    setState((previous) =>
      previous.step === "running" ? { ...previous, step: "results", cancelled: true } : previous,
    );
  }

  function resumeRun() {
    if (live && parse) {
      launch(live, parse, unfinished, { showRunning: true });
      return;
    }
    setState((previous) => ({ ...previous, step: "running", cancelled: false }));
  }

  function clearSession() {
    stopSession();
    resetFilters();
    setState(emptyState());
  }

  function updateReference(referenceId: string, patch: Partial<Reference>) {
    const patchParse = (source: ParseResult): ParseResult => ({
      ...source,
      references: source.references.map((reference) =>
        reference.id === referenceId ? { ...reference, ...patch } : reference,
      ),
      issues: patch.readable
        ? source.issues.filter((issue) => issue.code !== "F07" || issue.referenceId !== referenceId)
        : source.issues,
    });
    if (live && parse) {
      // An edit replaces any earlier choice, and affects every check of this reference (R8).
      launch(
        chooseCandidate(live, referenceId, undefined),
        patchParse(parse),
        idsForReference(live, referenceId),
        { discard: true },
      );
      return;
    }
    setState((previous) => ({
      ...previous,
      parse: previous.parse ? patchParse(previous.parse) : previous.parse,
      sample: previous.sample
        ? { ...previous.sample, parse: patchParse(previous.sample.parse) }
        : null,
    }));
  }

  async function exportReport() {
    if (!parse) return;
    const run: ReportRun = { planned: total, cancelled: stopped, running: liveRunning };
    const markdown = buildMarkdownReport(parse, revealed, {
      label: sample?.label,
      generatedAt: new Date().toISOString(),
      run,
    });
    try {
      const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const partial = partialReasons(revealed, run).length > 0 ? "partial-" : "";
      link.download = `citesure-${sample ? `${sample.id}-` : ""}${partial}report.md`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setResultsNotice("Report downloaded as Markdown.");
    } catch {
      // F20
      try {
        await navigator.clipboard.writeText(markdown);
        setResultsNotice("Download blocked; copied instead. Paste it where you want to keep it.");
      } catch {
        setResultsNotice("Download and copying were both blocked in this browser. Nothing was exported.");
      }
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

        {sample && <SampleBanner sample={sample} />}

        {state.step === "input" && (
          <div className="max-w-3xl space-y-5">
            {isExample && (
              <div className="flex flex-wrap items-center gap-3" data-testid="example-label">
                <Chip tone="sample">
                  Example draft: real pipeline, {example.planted?.length} planted errors
                </Chip>
                <Button type="button" size="sm" variant="outline" disabled={state.parsing} onClick={clearExample}>
                  Clear and paste your own
                </Button>
              </div>
            )}
            {state.inputLimited && <LivePausedCard />}
            <Card>
              <CardContent className="space-y-3 pt-5 sm:pt-6">
                <label htmlFor="draft" className="block text-base font-medium">
                  Paste your draft, including the reference list.
                </label>
                <textarea
                  id="draft"
                  ref={draftRef}
                  readOnly={state.parsing}
                  value={state.draft}
                  onChange={(event) => handleDraftChange(event.target.value)}
                  rows={7}
                  placeholder="Paste your draft here…"
                  aria-invalid={state.inputError ? true : undefined}
                  aria-describedby="draft-count draft-messages"
                  className="min-h-44 w-full resize-y rounded-lg border border-input bg-background px-4 py-3 text-base leading-relaxed outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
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
                  {state.parsing && (
                    <p role="status" className="text-sm text-muted-foreground">
                      Reading your draft…
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            <AiNotice
              accepted={state.noticeAccepted}
              onChange={(noticeAccepted) => setState((previous) => ({ ...previous, noticeAccepted }))}
            />

            {isExample ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  size="lg"
                  disabled={state.parsing || !state.noticeAccepted}
                  focusableWhenDisabled
                  aria-describedby="check-example-hint"
                  onClick={() => void checkExample()}
                >
                  {state.parsing ? "Reading…" : "Check"}
                </Button>
                <p id="check-example-hint" className="text-sm text-muted-foreground">
                  {state.noticeAccepted ? "Runs the example live." : "Tick the box first. Then this runs the example live."}
                </p>
              </div>
            ) : (
              <Button type="button" size="lg" disabled={state.parsing} onClick={() => void handleReadReferences()}>
                {state.parsing ? "Reading…" : "Read my references"}
              </Button>
            )}

            <div className="space-y-3 border-t border-border pt-5">
              <p className="text-sm font-medium">Or open saved results</p>
              <div className="flex flex-wrap gap-2">
                {samples.map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    variant="outline"
                    onClick={() => loadSampleIntoWorkspace(item)}
                  >
                    {pickerLabel(item)} · {item.name}
                  </Button>
                ))}
              </div>
            </div>

            <section aria-labelledby="privacy-heading" className="space-y-2 text-sm text-muted-foreground">
              <h2 id="privacy-heading" className="text-base font-semibold text-foreground">
                Privacy
              </h2>
              <PrivacyClaim />
            </section>
          </div>
        )}

        {state.step === "review" && parse && (
          <div className="space-y-6">
            <p className="max-w-3xl text-muted-foreground">
              Check what we understood before running the checks. You can edit any reference that was
              read incorrectly.
            </p>

            <Card>
              <CardContent className="pt-5 sm:pt-6">
                <dl className="grid grid-cols-3 gap-4">
                  {[
                    { label: "References", value: parse.stats.references },
                    { label: "Citations", value: parse.stats.citations },
                    { label: "Sentences", value: parse.stats.claims },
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
                {parse.references.map((reference) => {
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
                          id={`review-${reference.id}-edit`}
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
                            setReviewNotice("Reference updated.");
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

            {parse.issues.some((issue) => issue.code === "F05") && (
              <section aria-labelledby="fallback-heading" className="space-y-3">
                <h2 id="fallback-heading" className="text-xl font-semibold">
                  Add the reference list
                </h2>
                <p className="max-w-2xl text-sm text-muted-foreground">
                  We couldn’t find a reference list. Paste the list here, or paste the text from the point
                  where the list starts.
                </p>
                {state.inputLimited && <LivePausedCard />}
                <Card>
                  <CardContent className="space-y-3 pt-5 sm:pt-6">
                    <label htmlFor="fallback-list" className="block text-base font-medium">
                      Reference list
                    </label>
                    <textarea
                      id="fallback-list"
                      value={fallbackList}
                      onChange={(event) => setFallbackList(event.target.value)}
                      rows={8}
                      placeholder="Paste the reference list, or the text from where it starts…"
                      className="min-h-32 w-full resize-y rounded-lg border border-input bg-background px-4 py-3 text-base leading-relaxed outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                    />
                    <Button
                      type="button"
                      disabled={!fallbackList.trim() || state.parsing}
                      onClick={() => void handleUseFallbackList()}
                    >
                      Use this list
                    </Button>
                  </CardContent>
                </Card>
              </section>
            )}

            <section aria-labelledby="warnings-heading" className="space-y-3">
              <h2 id="warnings-heading" className="text-xl font-semibold">
                Warnings
              </h2>
              {parse.issues.length === 0 ? (
                <p className="text-sm text-muted-foreground">No warnings.</p>
              ) : (
                <ul className="space-y-2 rounded-xl border border-border bg-card px-4 py-3 text-sm">
                  {parse.issues.map((issue, index) => (
                    <li key={`${issue.code}-${index}`} className="flex flex-wrap gap-2">
                      <span className="font-medium">{issue.code}</span>
                      <span>{issue.message}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {!sample && (
              <AiNotice
                accepted={state.noticeAccepted}
                onChange={(noticeAccepted) => setState((previous) => ({ ...previous, noticeAccepted }))}
              />
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                size="lg"
                disabled={plannedChecks === 0 || (!sample && !state.noticeAccepted)}
                onClick={startRun}
              >
                Check {plannedChecks} {plannedChecks === 1 ? "citation" : "citations"}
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
            {plannedChecks === 0 && (
              <p className="text-sm text-muted-foreground">
                No citation in the text matches a reference, so there is nothing to check.
              </p>
            )}
          </div>
        )}

        {state.step === "running" && parse && (sample || live) && (
          <div className="space-y-6">
            <p className="max-w-3xl text-muted-foreground">
              Cards appear as each check finishes. You can cancel and keep the cards that are already
              done.
            </p>
            <Card>
              <CardContent className="flex flex-col gap-4 pt-5 sm:flex-row sm:items-center sm:justify-between sm:pt-6">
                <ul className="grid gap-2 text-sm sm:grid-cols-3 sm:gap-6">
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

            {/* Spoken at each quarter; every single count would talk without a break. */}
            <p role="status" className="sr-only" data-testid="progress-status">
              {spokenProgress(progress.claims)}
            </p>

            {live?.reconnecting && (
              <p role="status" className="text-sm text-muted-foreground">
                Reconnecting…
              </p>
            )}
            {live?.continuing && !live.reconnecting && (
              <p role="status" className="text-sm text-muted-foreground">
                This run is long, so it continues in parts. Finished results are kept.
              </p>
            )}

            {revealed.length === 0 ? (
              <p className="text-sm text-muted-foreground">Waiting for the first card…</p>
            ) : (
              <div className="space-y-5">
                <h2 className="sr-only">Citations checked so far</h2>
                <CheckList
                  parse={parse}
                  checks={live ? Object.values(live.checks) : revealed}
                  onEditReference={updateReference}
                  actionsFor={live ? actionsFor : undefined}
                  changedFrom={live?.changedFrom}
                />
              </div>
            )}
          </div>
        )}

        {state.step === "results" && parse && (sample || live) && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <p className="max-w-3xl text-muted-foreground">
                Most urgent first. Open a card to see the separate results, the source’s own words and
                what was not checked.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => void exportReport()}>
                  <Download aria-hidden="true" />
                  Export report
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={clearSession}>
                  <Trash2 aria-hidden="true" />
                  Clear session
                </Button>
              </div>
            </div>

            {live && liveRunning && (
              <div
                role="status"
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm"
              >
                <span>
                  {live.reconnecting
                    ? "Reconnecting…"
                    : `Checking ${Object.keys(live.pending).length} again…`}
                </span>
                <Button type="button" size="sm" variant="outline" onClick={cancelRun}>
                  Cancel
                </Button>
              </div>
            )}

            {live?.limited && <LivePausedCard />}
            {live?.error && !live.limited && (
              <p role="alert" className="text-sm text-destructive">
                {live.error}
              </p>
            )}

            {!liveRunning && revealed.length < total && (
              <div
                role="status"
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm"
              >
                <span>
                  {stopped ? "Stopped" : "Not finished"}: {revealed.length} of {total} checked. Finished
                  cards are kept.
                </span>
                <Button type="button" size="sm" variant="outline" onClick={resumeRun}>
                  Resume remaining
                </Button>
              </div>
            )}

            {(sample ? sample.run.partial && !state.cancelled : !liveRunning) &&
              countAttention(revealed, "couldnt_check") > 0 && (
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
                      onClick={() => {
                        if (live) launch(live, parse, retryable, { showRunning: true });
                        else setResultsNotice("This is a sample. Paste your own draft to run real checks.");
                      }}
                    >
                      Retry those
                    </Button>
                  )}
                </div>
              )}

            <p className="text-base">{summarizeChecks(parse, revealed)}</p>

            {parse.issues
              .filter((issue) => issue.code === "F06")
              .map((issue, index) => (
                <p key={index} className="text-sm text-muted-foreground">
                  Not checked: {issue.message}.
                </p>
              ))}

            {/* Always present, so a screen reader notices when its text changes. */}
            <p role="status" className="text-sm text-muted-foreground empty:hidden">
              {resultsNotice}
            </p>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by attention level">
                <Button
                  type="button"
                  size="sm"
                  variant={attentionFilter === "all" ? "secondary" : "outline"}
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
                    variant={attentionFilter === attention ? "secondary" : "outline"}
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

            <h2 className="sr-only">Citations checked</h2>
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
                  <CheckList
                    parse={parse}
                    checks={visible}
                    allChecks={revealed}
                    onEditReference={updateReference}
                    actionsFor={live ? actionsFor : undefined}
                    changedFrom={live?.changedFrom}
                  />
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </main>
  );
}
