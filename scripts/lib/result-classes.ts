import { FALSE_ALARMS_BEFORE, type EvidenceReport, type Split } from "./evidence-numbers";

/** One class of the final run, as README.md and `npm run proof` show it. */
export type ResultClass = {
  id: string;
  name: string;
  /** Which benchmark it comes from. */
  bench: "resolve" | "judge";
  /** Row of `npm run stats` that holds the count. */
  claim: string;
  /** The row counts mistakes, so correct = total - count. */
  countsMistakes?: boolean;
  means: string;
  /** Another version of the same count that must stay next to it. */
  also?: { label: string; claim: string };
};

const AUTHOR = "with the author’s label";

export const RESULT_CLASSES: ResultClass[] = [
  {
    id: "genuine-found", name: "Genuine references found", bench: "resolve",
    claim: "Genuine references found",
    means: "A real paper is found in the databases.",
  },
  {
    id: "genuine-not-flagged", name: "Genuine references not falsely flagged", bench: "resolve",
    claim: "Genuine flagged by mistake", countsMistakes: true,
    means: "A correct reference is left alone.",
    also: { label: "before one label changed after the test", claim: FALSE_ALARMS_BEFORE },
  },
  {
    id: "fabricated-flagged", name: "Fabricated references flagged", bench: "resolve",
    claim: "Fabricated references flagged",
    means: "A made-up reference is reported as not found, or as having wrong details.",
  },
  {
    id: "altered-flagged", name: "Altered references flagged", bench: "resolve",
    claim: "Altered references flagged",
    means: "A real reference with a planted mistake is flagged, for any reason.",
  },
  {
    id: "altered-right-reason", name: "Altered references, right reason", bench: "resolve",
    claim: "Altered flagged for the right reason",
    means: "The paper is found and every planted mistake is named.",
  },
  {
    id: "harmless", name: "Harmless differences left alone", bench: "resolve",
    claim: "Harmless differences flagged by mistake", countsMistakes: true,
    means: "A year that is one off is not flagged.",
  },
  {
    id: "ambiguous", name: "Ambiguous references", bench: "resolve",
    claim: "Ambiguous references reported as ambiguous",
    means: "Several papers match, and the user is asked to choose.",
  },
  {
    id: "judge-original", name: "Judge agreement, original labels", bench: "judge",
    claim: "AI judge gave the labelled answer",
    means: "The answer shown is the label an AI assistant wrote for the case.",
  },
  {
    id: "judge-author", name: "Judge agreement, author labels", bench: "judge",
    claim: "The same, using the author’s label where the author disagreed",
    means: "The same, with the author’s label where the author disagreed.",
  },
  {
    id: "supported-when-shown", name: "“Supported” right when shown", bench: "judge",
    claim: "“Supported” was right when shown",
    means: "When the card says “Supported”, the label says so too.",
    also: { label: AUTHOR, claim: "“Supported” was right when shown, using the author’s label" },
  },
  {
    id: "mix-ups", name: "Supported and contradicted not mixed up", bench: "judge",
    claim: "Supported and contradicted mixed up", countsMistakes: true,
    means: "The judge never says the opposite of the label.",
    also: { label: AUTHOR, claim: "Supported and contradicted mixed up, using the author’s label" },
  },
  {
    id: "quotes", name: "Quotes found in the abstract", bench: "judge",
    claim: "Model quotes dropped because they are not in the abstract", countsMistakes: true,
    means: "Each quote the model returned is in the abstract. Any other would be dropped.",
  },
];

export type Count = { correct: number; total: number };

/** Undefined when the run gives no such number. */
export function classCount(report: EvidenceReport, item: ResultClass, claim: string, split: Split): Count | undefined {
  const value = report.numbers.find((number) => number.claim === claim && number.split === split)?.value;
  const [count, total] = value?.split("/").map(Number) ?? [];
  if (count === undefined || total === undefined) return undefined;
  return { correct: item.countsMistakes ? total - count : count, total };
}
