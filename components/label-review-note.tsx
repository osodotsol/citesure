import fs from "node:fs";
import path from "node:path";
import { parseLabelReview, reviewStatement } from "@/bench/scripts/lib/label-review";

/** Server component: counts the ticks in docs/LABEL-REVIEW.md when the page is built. */
export function LabelReviewNote() {
  const sheet = fs.readFileSync(path.join(process.cwd(), "docs", "LABEL-REVIEW.md"), "utf8");
  return (
    <section aria-labelledby="label-review-heading" className="space-y-3">
      <h2 id="label-review-heading" className="text-xl font-semibold">
        Who checked the benchmark labels
      </h2>
      <p className="text-sm text-muted-foreground">{reviewStatement(parseLabelReview(sheet))}</p>
    </section>
  );
}
