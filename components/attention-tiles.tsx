"use client";

import { ATTENTION_ICONS } from "@/components/attention-chip";
import type { Attention, Check } from "@/lib/model";
import { ATTENTION_META, countAttention } from "@/lib/presentation";
import { cn } from "@/lib/utils";

const TEXT = {
  attention: "text-attention",
  review: "text-review",
  fine: "text-fine",
  couldnt: "text-couldnt",
} as const;

const tileClass =
  "flex cursor-pointer flex-col items-start justify-between gap-1 rounded-lg border border-input bg-card px-4 py-3 text-left transition-colors hover:bg-muted aria-pressed:border-foreground aria-pressed:bg-muted aria-pressed:ring-1 aria-pressed:ring-foreground";

/** The counts of the four attention levels. Each tile shows only its own cards. */
export function AttentionTiles({
  checks,
  selected,
  onSelect,
}: {
  checks: Check[];
  selected: Attention | "all";
  onSelect: (attention: Attention | "all") => void;
}) {
  return (
    <div
      role="group"
      aria-label="Show citations by result"
      className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(4,1fr)_auto]"
    >
      {(Object.keys(ATTENTION_META) as Attention[]).map((attention) => {
        const { label, tone } = ATTENTION_META[attention];
        const Icon = ATTENTION_ICONS[attention];
        return (
          <button
            key={attention}
            type="button"
            aria-pressed={selected === attention}
            onClick={() => onSelect(attention)}
            className={cn(tileClass, TEXT[tone])}
          >
            <span className="font-serif text-3xl leading-none font-semibold tabular-nums">
              {countAttention(checks, attention)}
            </span>{" "}
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {label}
            </span>
          </button>
        );
      })}
      <button
        type="button"
        aria-pressed={selected === "all"}
        onClick={() => onSelect("all")}
        className={cn(tileClass, "max-sm:col-span-2 max-sm:flex-row max-sm:items-center max-sm:justify-start max-sm:gap-2 sm:min-w-20")}
      >
        <span className="font-serif text-3xl leading-none font-semibold tabular-nums">{checks.length}</span>{" "}
        <span className="text-sm font-medium">All</span>
      </button>
    </div>
  );
}
