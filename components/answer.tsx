import { Check as CheckIcon, Minus, TriangleAlert } from "lucide-react";
import type { Check } from "@/lib/model";
import { cn } from "@/lib/utils";

export type AnswerTone = "good" | "problem" | "neutral";

/** The tone of each of the three answers. It repeats what the words say and never adds a verdict. */
export function answerTones(check: Check): Record<"found" | "details" | "support", AnswerTone> {
  const { identity, accuracy, support } = check;
  return {
    found: identity === "found" ? "good" : identity === "not_found" ? "problem" : "neutral",
    details:
      accuracy.status === "matches" || accuracy.status === "minor_differences"
        ? "good"
        : accuracy.status === "differs"
          ? "problem"
          : "neutral",
    support:
      support.label === "supported"
        ? "good"
        : support.label === "contradicted" || support.label === "partially_supported"
          ? "problem"
          : "neutral",
  };
}

const LOOK = {
  good: { Icon: CheckIcon, className: "text-fine" },
  problem: { Icon: TriangleAlert, className: "text-attention" },
  neutral: { Icon: Minus, className: "text-couldnt" },
} as const;

/** One answer: an icon and the words, both in the tone's colour. */
export function Answer({ tone, children }: { tone: AnswerTone; children: string }) {
  const { Icon, className } = LOOK[tone];
  return (
    <span data-tone={tone} className={cn("inline-flex items-start gap-1.5 font-semibold", className)}>
      <Icon className="mt-[0.2em] size-[1.1em] shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}
