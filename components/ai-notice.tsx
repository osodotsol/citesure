"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";

/** For aria-describedby on the button that sends the draft. */
export const AI_NOTICE_ID = "ai-notice";

/**
 * Shown before anything is sent to Gemini (PLAN.md → The Gemini free-tier
 * issue). The answer is kept in memory for this session only.
 */
export function AiNotice({
  accepted,
  onChange,
}: {
  accepted: boolean;
  onChange: (accepted: boolean) => void;
}) {
  return (
    <div className="space-y-3 text-sm">
      <p id={AI_NOTICE_ID}>
        Your citing sentences go to Google Gemini (free tier), which may use them. Don’t paste confidential work.
      </p>
      <details className="group" data-testid="ai-notice-more">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-sm font-medium underline underline-offset-4 [&::-webkit-details-marker]:hidden">
          Read more
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-2 space-y-1 text-muted-foreground">
          <p>We send Gemini only the sentences with citations, and references our code can’t read, not your whole draft.</p>
          <p>Reference titles, DOIs and arXiv numbers are searched in paper databases.</p>
          <p>
            We don’t store your draft. Details on{" "}
            <Link
              href="/how-it-works#privacy"
              target="_blank"
              className="rounded-sm text-primary underline underline-offset-4"
            >
              How it works
            </Link>
            .
          </p>
        </div>
      </details>
      <label className="flex w-fit cursor-pointer items-center gap-3 text-base font-medium">
        <input
          type="checkbox"
          required
          checked={accepted}
          onChange={(event) => onChange(event.target.checked)}
          className="size-4 shrink-0 accent-foreground"
        />
        I understand
      </label>
    </div>
  );
}
