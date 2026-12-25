import { Check, Eye, Pause, TriangleAlert } from "lucide-react";
import { Chip } from "@/components/ui/chip";
import type { Attention } from "@/lib/model";
import { ATTENTION_META } from "@/lib/presentation";

export const ATTENTION_ICONS = {
  needs_attention: TriangleAlert,
  review: Eye,
  looks_fine: Check,
  couldnt_check: Pause,
} as const;

/** Status chip: a word plus an icon, with the word available to screen readers. */
export function AttentionChip({ attention }: { attention: Attention }) {
  const meta = ATTENTION_META[attention];
  const Icon = ATTENTION_ICONS[attention];
  return (
    <Chip tone={meta.tone}>
      <Icon aria-hidden="true" />
      <span>{meta.label}</span>
    </Chip>
  );
}
