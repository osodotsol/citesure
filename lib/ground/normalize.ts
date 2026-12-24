/**
 * Normalise text for quote matching: NFKC, lowercase, straight quotes, plain
 * dashes, no soft hyphens, single spaces. `spans[i]` is the range in the
 * original text that produced character `i`, so a match can be mapped back.
 */
export function normalizeWithSpans(value: string): { text: string; spans: [number, number][] } {
  let text = "";
  const spans: [number, number][] = [];
  // A letter and its combining marks are normalised together (e + U+0301 = é).
  for (const match of value.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    const start = match.index;
    const end = start + match[0].length;
    const normalized = match[0]
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\u00AD\u200B\u2060\uFEFF]/gu, "")
      .replace(/[\u2018\u2019\u201A\u201B\u2032]/gu, "'")
      .replace(/[\u201C\u201D\u201E\u201F\u2033]/gu, '"')
      .replace(/[\u2010-\u2015\u2212]/gu, "-")
      .replace(/\s+/gu, " ");
    for (const unit of normalized.split("")) {
      if (unit === " " && (text === "" || text.endsWith(" "))) continue;
      text += unit;
      spans.push([start, end]);
    }
  }
  if (text.endsWith(" ")) {
    text = text.slice(0, -1);
    spans.pop();
  }
  return { text, spans };
}

export function normalizeForMatch(value: string): string {
  return normalizeWithSpans(value).text;
}
