import type { Reference } from "@/lib/model";
import type { AiReferenceFallback } from "./types";

/**
 * AI fallback boundary. Only called for entries the code parser could not read.
 * A returned title makes the entry readable and marks it parsedBy "ai"; failures
 * or empty answers leave the reference unreadable (F07).
 */
export async function applyAiFallback(
  reference: Reference,
  fallback?: AiReferenceFallback,
): Promise<Reference> {
  if (reference.readable || !fallback) return reference;
  try {
    const result = await fallback({ raw: reference.raw, index: reference.index });
    if (!result || !result.title || !/[A-Za-z]/u.test(result.title)) return reference;
    return {
      ...reference,
      ...result,
      title: result.title,
      parsedBy: "ai",
      readable: true,
    };
  } catch {
    return reference;
  }
}
