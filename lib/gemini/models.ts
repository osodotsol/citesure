/**
 * Default Flash chain, first choice first. Source: Google's model and
 * deprecation pages (https://ai.google.dev/gemini-api/docs/models), read on
 * 2026-12-24: all three are listed as stable, with no shutdown date and a free
 * tier. Set GEMINI_MODELS to change the order without a code change.
 */
export const DEFAULT_GEMINI_MODELS: readonly string[] = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
];

/** Read a comma-separated GEMINI_MODELS value; empty or unset gives the default chain. */
export function parseModelChain(value: string | undefined): string[] {
  const models = (value ?? "")
    .split(",")
    .map((model) => model.trim())
    .filter((model) => /^gemini-[a-z0-9.-]+$/u.test(model));
  return models.length > 0 ? [...new Set(models)] : [...DEFAULT_GEMINI_MODELS];
}
