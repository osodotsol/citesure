import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * One status chip style: word plus icon, outline only, no percentages or
 * traffic lights (ui-system → Status language).
 */
const chipVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border bg-transparent px-2.5 py-0.5 text-xs leading-5 font-medium whitespace-nowrap [&_svg]:pointer-events-none [&_svg]:size-3.5 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        attention: "border-attention-border text-attention",
        review: "border-review-border text-review",
        fine: "border-fine-border text-fine",
        couldnt: "border-couldnt-border border-dashed text-couldnt",
        neutral: "border-border bg-muted text-muted-foreground",
        sample: "border-primary/50 bg-accent text-accent-foreground",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

type ChipProps = React.ComponentProps<"span"> & VariantProps<typeof chipVariants>;

function Chip({ className, tone, ...props }: ChipProps) {
  return (
    <span
      data-slot="chip"
      className={cn(chipVariants({ tone }), className)}
      {...props}
    />
  );
}

export { Chip, chipVariants };
export type { ChipProps };
