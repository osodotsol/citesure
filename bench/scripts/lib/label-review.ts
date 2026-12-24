export type ReviewAnswer = "agree" | "disagree" | "unreviewed";

/**
 * Read the tick boxes in docs/LABEL-REVIEW.md. Each case is a `## <case id>`
 * section with one Agree box and one Disagree box.
 */
export function parseLabelReview(markdown: string): Map<string, ReviewAnswer> {
  const answers = new Map<string, ReviewAnswer>();
  for (const section of markdown.split(/^## /mu).slice(1)) {
    const id = section.match(/^((?:sup|par|not|con)-(?:dev|test)-\d{2})\s*$/mu)?.[1];
    if (!id) continue;
    if (answers.has(id)) throw new Error(`${id} appears twice in the label review`);
    const agree = section.match(/^- \[([ xX])\] Agree\b/mu)?.[1];
    const disagree = section.match(/^- \[([ xX])\] Disagree\b/mu)?.[1];
    if (agree === undefined || disagree === undefined) {
      throw new Error(`${id} is missing a tick box in the label review`);
    }
    const agreed = agree !== " ";
    const disagreed = disagree !== " ";
    if (agreed && disagreed) throw new Error(`${id} has both boxes ticked in the label review`);
    answers.set(id, agreed ? "agree" : disagreed ? "disagree" : "unreviewed");
  }
  return answers;
}
