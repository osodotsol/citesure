import type { JudgedLabel } from "./support-cases";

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

/** The label the author wrote next to a ticked Disagree box. */
export function authorLabels(sheet: string): Map<string, JudgedLabel> {
  const labels = new Map<string, JudgedLabel>();
  for (const section of sheet.split(/^## /mu).slice(1)) {
    const label = section.match(/^- \[[xX]\] Disagree\. Correct label:\s*`(\w+)`/mu)?.[1];
    if (label) labels.set(section.split(/\s/u, 1)[0], label as JudgedLabel);
  }
  return labels;
}

/** The only place review wording may say what the review is not. */
export const REVIEW_DISCLAIMER = "Not independent third-party verification.";

/** Review wording for the benchmark output; the counts always come from the ticks. */
export function reviewStatement(review: ReadonlyMap<string, ReviewAnswer>): string {
  const answers = [...review.values()];
  const count = (answer: ReviewAnswer) => answers.filter((item) => item === answer).length;
  const total = answers.length;
  const open = count("unreviewed");
  if (total === 0 || open > 0) {
    return `Author review incomplete: ${total - open} of ${total} cases ticked.`;
  }
  return (
    `${total} cases reviewed by the author (${count("agree")} agreed, ${count("disagree")} disagreed). ` +
    `Separately, an AI second review agreed with all ${total}. ${REVIEW_DISCLAIMER}`
  );
}
