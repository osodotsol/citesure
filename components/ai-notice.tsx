"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { PrivacyClaim } from "@/components/privacy-claim";

/** For aria-describedby on the button that sends the draft. */
export const AI_NOTICE_ID = "ai-notice";

/**
 * Shown before anything is sent to Gemini (PLAN.md → The Gemini free-tier
 * issue). `children` is the button the notice belongs to, so the two stay side
 * by side. The answer is kept in memory for this session only.
 */
export function AiNotice({
  accepted,
  onChange,
  children,
}: {
  accepted: boolean;
  onChange: (accepted: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="max-w-3xl space-y-4 text-sm">
      <label className="flex cursor-pointer items-start gap-3 font-medium">
        <input
          type="checkbox"
          required
          checked={accepted}
          onChange={(event) => onChange(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-foreground"
        />
        I understand, and my draft is not confidential
      </label>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {children}
        <p id={AI_NOTICE_ID} className="min-w-64 flex-1">
          Your citing sentences are sent to Google’s Gemini (free tier), which may use them to improve its
          products. Use non-confidential drafts.
        </p>
      </div>
      <details className="group" data-testid="ai-notice-more">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-sm font-medium underline underline-offset-4 [&::-webkit-details-marker]:hidden">
          Read more
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-3 space-y-2 text-muted-foreground">
          <p>
            We send Gemini your citing sentences, and any reference entries our own code cannot read. The rest
            of your draft is not sent to Gemini.
          </p>
          <p>Google’s terms say human reviewers may read what is sent to the free tier.</p>
          <p>Reference details are looked up in OpenAlex, Crossref and arXiv.</p>
          <PrivacyClaim />
        </div>
      </details>
    </div>
  );
}
