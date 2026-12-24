"use client";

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
    <section
      aria-labelledby="ai-notice-heading"
      className="max-w-3xl space-y-3 rounded-xl border border-attention-border bg-card px-4 py-4 text-sm sm:px-5"
    >
      <h2 id="ai-notice-heading" className="text-base font-semibold">
        Before you check: Google may use what we send
      </h2>
      <p>
        Your citing sentences are sent to Google’s Gemini free tier, where Google may use them to improve
        its products. People at Google may read them. Don’t paste confidential work.
      </p>
      <p className="text-muted-foreground">
        A reference entry goes to Gemini only if our own code can’t read it. Reference details are also
        looked up in OpenAlex, Crossref, Semantic Scholar and arXiv.
      </p>
      <label className="flex cursor-pointer items-start gap-3 font-medium">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(event) => onChange(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-primary"
        />
        I understand, and my draft is not confidential
      </label>
    </section>
  );
}
