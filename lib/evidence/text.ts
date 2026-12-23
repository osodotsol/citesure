/** Strip JATS/XML tags and entities from provider abstract text. */
export function stripJats(value: string): string {
  return value
    .replace(/<jats:[^>]+>/giu, " ")
    .replace(/<\/jats:[^>]+>/giu, " ")
    .replace(/<[^>]+>/gu, " ")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'")
    .replace(/\s+/gu, " ")
    .trim();
}

/** Rebuild an abstract from OpenAlex's inverted word index. */
export function rebuildOpenAlexAbstract(
  invertedIndex: Record<string, number[]> | null | undefined,
): string | undefined {
  if (!invertedIndex) return undefined;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const position of positions) {
      words[position] = word;
    }
  }
  const text = words.filter(Boolean).join(" ").replace(/\s+/gu, " ").trim();
  return text || undefined;
}
