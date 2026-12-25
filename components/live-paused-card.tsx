import { LIVE_PAUSED_MESSAGE } from "@/lib/limits";

/** Shown when our own limit refuses a live check (HTTP 429). A new tab keeps the user's draft here. */
export function LivePausedCard() {
  return (
    <div
      role="alert"
      data-testid="live-paused"
      className="flex flex-wrap items-center gap-3 rounded-lg border border-couldnt-border bg-card px-4 py-3 text-sm"
    >
      <p>{LIVE_PAUSED_MESSAGE}</p>
      <a href="/check?sample=planted" target="_blank" rel="noreferrer" className="font-medium underline underline-offset-4">
        Open the saved sample
      </a>
    </div>
  );
}
