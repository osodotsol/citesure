"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { Answer } from "@/components/answer";
import { AttentionChip } from "@/components/attention-chip";
import type { CaseFileData } from "@/components/case-file-data";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import styles from "./case-file.module.css";

const labelClass = "text-xs text-muted-foreground";

/**
 * One saved result, shown step by step. The words are on the page once, for
 * everyone. The sentence, abstract and questions always show, so no part of the
 * panel is ever empty; only the highlights and answers come and go.
 */
export function CaseFile({ data }: { data: CaseFileData }) {
  const [paused, setPaused] = useState(false);
  const source = data.sourceYear ? `${data.sourceTitle} (${data.sourceYear})` : data.sourceTitle;
  const rowStyles = [styles.row1, styles.row2, styles.row3];
  return (
    <figure className="min-w-0" data-testid="case-file">
      <div
        data-testid="case-file-stage"
        className={cn("border-y border-foreground py-4 sm:py-5", paused && styles.paused)}
      >
        <h2 className="mb-3 font-sans text-sm font-semibold">A real catch from our demo draft</h2>
        <div>
          <p className={labelClass}>In the draft</p>
          <p className="relative mt-1 font-serif text-base leading-snug sm:text-lg sm:leading-snug">
            {data.sentence.map((segment, index) =>
              segment.highlighted ? (
                <span key={index} className="relative inline-block">
                  <mark className={cn("bg-mark text-mark-foreground", styles.marker)}>{segment.text}</mark>
                  <span
                    aria-hidden="true"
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
          </p>

          <div className="mt-6 rounded-sm border border-foreground bg-background px-3 py-2.5 sm:mt-8 sm:px-4 sm:py-3">
            <p className={labelClass}>In the abstract of {source}</p>
            <p className="relative mt-1 font-serif text-sm leading-snug sm:text-base sm:leading-snug">
              {data.quote.map((segment, index) =>
                segment.highlighted ? (
                  <mark
                    key={index}
                    className={cn(
                      "bg-mark text-mark-foreground underline decoration-attention-border decoration-2 underline-offset-2",
                      styles.phrase,
                    )}
                  >
                    {segment.text}
                  </mark>
                ) : (
                  <span key={index}>{segment.text}</span>
                ),
              )}
            </p>
          </div>

          <div className="mt-3 divide-y divide-border text-sm sm:mt-4">
            {data.rows.map(({ question, answer, tone }, index) => (
              <p key={question} className="flex justify-between gap-4 py-1.5">
                <span>{question}</span>{" "}
                <span className={rowStyles[index]}>
                  <Answer tone={tone}>{answer}</Answer>
                </span>
              </p>
            ))}
            <div className="flex items-center justify-between gap-3 pt-2.5">
              <span>Result</span>
              <div className={cn("flex flex-wrap items-center justify-end gap-x-3 gap-y-1", styles.verdict)}>
                <AttentionChip attention={data.attention} />
                <span className="font-semibold">{data.reason}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-2 flex justify-end motion-reduce:hidden">
        <Button
          type="button"
          size="xs"
          variant="outline"
          className="rounded-sm"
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
