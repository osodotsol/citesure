import fs from "node:fs";
import path from "node:path";
import { authorLabels } from "@/bench/scripts/lib/label-review";
import type { EvidenceReport } from "@/scripts/lib/evidence-numbers";
import { readFinalRuns } from "@/scripts/lib/evidence-numbers";

/** Plain words for the cases we know. A case appears only when the files say it was missed. */
const IN_WORDS: Record<string, string> = {
  "fab-test-09":
    "It accepted a real paper cited with a made-up co-author and two real authors missing, because the title and first author were right.",
  "alt-dev-03":
    "It flagged a reference with one changed word in the title, but said “not found” instead of naming the title.",
  "par-dev-04":
    "It said the abstract did not confirm a sentence, when the abstract backs one half of it.",
  "sup-dev-03":
    "It said “supported” where the author’s label is “partly supported”: the abstract says a gap widens, but not which side falls behind.",
};

export type FinalMiss = { id: string; split: string; sentence: string };

/** Cases the final runs got wrong, with the original labels or with the author's. */
export function finalMisses(root: string, reports: EvidenceReport[] = readFinalRuns(root)): FinalMiss[] {
  const says = (label: string) => label.replaceAll("_", " ");
  const missed = reports.flatMap(({ misses }) => misses);
  const corrections = authorLabels(fs.readFileSync(path.join(root, "docs", "LABEL-REVIEW.md"), "utf8"));
  for (const { file, status, judge } of reports) {
    if (status !== "ok" || !judge) continue;
    const run = JSON.parse(fs.readFileSync(path.join(root, file), "utf8")) as Record<
      "dev" | "test",
      { results: { id: string; final: string }[] }
    >;
    for (const split of ["dev", "test"] as const) {
      for (const { id, final } of run[split].results) {
        const label = corrections.get(id);
        if (label && label !== final && !missed.some((miss) => miss.id === id)) {
          missed.push({ id, split, what: `labelled ${says(label)} by the author, judged ${says(final)}` });
        }
      }
    }
  }
  return missed.map(({ id, split, what }) => ({ id, split, sentence: IN_WORDS[id] ?? `${what}.` }));
}
