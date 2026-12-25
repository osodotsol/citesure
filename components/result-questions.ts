import { RESULT_TYPE_OPTIONS, type ResultTypeFilter } from "@/lib/presentation";

/** The names of the three results, used everywhere the app shows them. */
export const RESULT_QUESTIONS = {
  found: "Is the paper real?",
  details: "Is it cited correctly?",
  support: "Does the source back your claim?",
} as const;

const RENAMED: Partial<Record<ResultTypeFilter, string>> = {
  // "Not found" and not "No": a paper missing from the databases can still exist.
  not_found: `${RESULT_QUESTIONS.found} Not found`,
  details_differ: `${RESULT_QUESTIONS.details} Details differ`,
};

export const RESULT_FILTERS = RESULT_TYPE_OPTIONS.map(({ value, label }) => ({
  value,
  label: RENAMED[value] ?? label,
}));
