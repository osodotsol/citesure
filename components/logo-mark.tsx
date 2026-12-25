/** The mark is a citation marker, "[✓]". app/icon.svg repeats these paths; a unit test keeps them equal. */
export const MARK_BRACKETS = "M10.5 5H4.5V27H10.5M21.5 5H27.5V27H21.5";
export const MARK_CHECK = "M10.5 16.5L14.5 20.5L21.5 11.5";
export const MARK_STROKE = 3.75;

/** Decorative: always sits next to the "CiteSure" wordmark. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" strokeWidth={MARK_STROKE} aria-hidden="true" focusable="false" className={className}>
      <path d={MARK_BRACKETS} className="stroke-foreground" />
      <path d={MARK_CHECK} className="stroke-primary" />
    </svg>
  );
}
