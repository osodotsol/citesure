"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { AttentionChip } from "@/components/attention-chip";
import type { CaseFileData } from "@/components/case-file-data";
import { Button } from "@/components/ui/button";
import { attentionLabel, type TextSegment } from "@/lib/presentation";
import { cn } from "@/lib/utils";
import styles from "./case-file.module.css";

const labelClass = "text-xs text-muted-foreground";
const textOf = (segments: TextSegment[]) => segments.map((segment) => segment.text).join("");

/**
 * Text whose highlight fades in. The highlighted words lie exactly over the same
 * words in the plain copy, so the highlight can appear with opacity alone.
 */
function FadingHighlight({ segments, className }: { segments: TextSegment[]; className: string }) {
  return (
    <span className="absolute inset-0">
      {segments.map((segment, index) => (
        <span
          key={index}
          className={segment.highlighted ? cn("bg-mark text-mark-foreground", className) : "invisible"}
        >
          {segment.text}
        </span>
      ))}
    </span>
  );
}

/** One saved result, shown step by step. Screen readers get the same content as plain text. */
export function CaseFile({ data }: { data: CaseFileData }) {
  const [paused, setPaused] = useState(false);
  const source = data.sourceYear ? `${data.sourceTitle} (${data.sourceYear})` : data.sourceTitle;
  const rowStyles = [styles.row1, styles.row2, styles.row3];
  return (
    <figure className="min-w-0" data-testid="case-file">
      <div className="sr-only" data-testid="case-file-text">
        <p>Sentence in the draft: {textOf(data.sentence)}</p>
        <p>Source: {source}</p>
        <blockquote>The abstract says: {textOf(data.quote)}</blockquote>
        <ul>
          {data.rows.map(({ question, answer }) => (
            <li key={question}>
              {question} {answer}
            </li>
          ))}
        </ul>
        <p>
          {attentionLabel(data.attention)}: {data.reason}
        </p>
      </div>

      <div
        aria-hidden="true"
        data-testid="case-file-stage"
        className={cn("border-y border-foreground py-4 sm:py-5", paused && styles.paused)}
      >
        <div className={styles.stage}>
          <p className={labelClass}>In the draft</p>
          <p className="relative mt-1 font-serif text-base leading-snug sm:text-lg sm:leading-snug">
            {data.sentence.map((segment, index) =>
              segment.highlighted ? (
                <span key={index} className="relative inline-block">
                  {segment.text}
                  <span
                    className={cn(
                      "absolute top-full left-1/2 h-6 w-px bg-foreground sm:h-8",
                      styles.line,
                    )}
                  />
                </span>
              ) : (
                <span key={index}>{segment.text}</span>
              ),
            )}
            <FadingHighlight segments={data.sentence} className={styles.marker} />
          </p>

          <div className={cn("mt-6 rounded-sm border border-foreground bg-background px-3 py-2.5 sm:mt-8 sm:px-4 sm:py-3", styles.panel)}>
            <p className={labelClass}>In the abstract of {source}</p>
            <p className="relative mt-1 font-serif text-sm leading-snug sm:text-base sm:leading-snug">
              {textOf(data.quote)}
              <FadingHighlight
                segments={data.quote}
                className={cn("underline decoration-attention-border decoration-2 underline-offset-2", styles.phrase)}
              />
            </p>
          </div>

          <div className="mt-3 divide-y divide-border text-sm sm:mt-4">
            {data.rows.map(({ question, answer }, index) => (
              <p key={question} className={cn("flex justify-between gap-4 py-1.5", rowStyles[index])}>
                <span>{question}</span>
                <span className="text-right font-semibold">{answer}</span>
              </p>
            ))}
          </div>

          <div className={cn("mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm", styles.verdict)}>
            <AttentionChip attention={data.attention} />
            {data.reason}
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-4">
        <figcaption className="text-xs text-muted-foreground">
          Saved result from the planted demo draft. Not a live run.
        </figcaption>
        <Button
          type="button"
          size="xs"
          variant="outline"
          className="rounded-sm motion-reduce:hidden"
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          {paused ? "Play" : "Pause"}
          <span className="sr-only"> the animation</span>
        </Button>
      </div>
    </figure>
  );
}
