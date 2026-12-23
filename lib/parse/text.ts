/** Small text helpers shared by the parser stages. */

export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/\f/g, "\n");
}

export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function stripTrailingPunctuation(value: string): string {
  return value.replace(/[.,;:)\]}]+$/u, "").trim();
}

export function normalizeDoi(value: string): string {
  const match = value.match(/\b10\.\d{4,9}\/[^\s,;]+/iu);
  return match ? stripTrailingPunctuation(match[0]) : "";
}

export function normalizeArxivId(value: string): string {
  const match = value.match(
    /(?:arxiv:\s*|arxiv\.org\/(?:abs|pdf)\/)(\d{4}\.\d{4,5})(?:v\d+)?/iu,
  );
  return match ? match[1] : "";
}

export function normalizeKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function surnameOf(author: string): string {
  const first = author.split(",")[0] ?? author;
  const cleaned = first.replace(/^and\s+/iu, "").trim();
  return normalizeKey(cleaned);
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
