import { createHash } from "node:crypto";
import { z } from "zod";
import { getEvidenceForSource } from "../../../lib/evidence";
import { EvidencePassageSchema, SourceRecordSchema } from "../../../lib/model";
import { resolveReference } from "../../../lib/resolve";
import type { ResolveContext } from "../../../lib/resolve/types";
import { toResolveRequest } from "./request";

export type Split = "dev" | "test";
export type GenuineCase = { id: string; raw: string };

/** 15 papers in total, taken in manifest order within each split. */
export const ABSTRACT_QUOTAS: Record<Split, number> = { dev: 8, test: 7 };

/** Shorter texts are provider stubs or error messages, not abstracts. */
export const MIN_ABSTRACT_CHARS = 200;

const CONCURRENCY = 3;

export function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** One file in bench/corpus/abstracts: a public abstract and where it came from. */
export const AbstractRecordSchema = z
  .object({
    paperId: z.string().min(1),
    split: z.enum(["dev", "test"]),
    source: SourceRecordSchema,
    passage: EvidencePassageSchema,
    textSha256: z.string(),
  })
  .refine((record) => record.passage.kind === "abstract", "passage must be an abstract")
  .refine((record) => record.passage.sourceId === record.source.id, "passage must belong to source")
  .refine((record) => record.textSha256 === sha256(record.passage.text), "abstract text was changed");
export type AbstractRecord = z.infer<typeof AbstractRecordSchema>;

export type FetchOutcome =
  | { paperId: string; record: AbstractRecord }
  | { paperId: string; skipped: string };

export async function fetchAbstract(
  item: GenuineCase,
  split: Split,
  context: ResolveContext,
): Promise<FetchOutcome> {
  const paperId = item.id;
  const resolved = await resolveReference(toResolveRequest(item.raw), context);
  if (resolved.identity !== "found" || !resolved.source) {
    return { paperId, skipped: `identity ${resolved.identity}` };
  }
  const { source } = resolved;
  const evidence = await getEvidenceForSource(source, context);
  const passage = evidence.passages.find((item) => item.kind === "abstract");
  if (!passage) return { paperId, skipped: "no abstract returned" };
  if (passage.text.length < MIN_ABSTRACT_CHARS) {
    return { paperId, skipped: `abstract too short (${passage.text.length} characters)` };
  }
  const record = AbstractRecordSchema.parse({
    paperId,
    split,
    source,
    passage,
    textSha256: sha256(passage.text),
  });
  return { paperId, record };
}

/**
 * Fetch abstracts until the split has `quota` papers, moving on to the next
 * reference when one has no usable abstract. Papers in `existing` count
 * towards the quota and are not fetched again.
 */
export async function collectSplit(
  cases: GenuineCase[],
  split: Split,
  quota: number,
  existing: ReadonlySet<string>,
  context: ResolveContext,
): Promise<FetchOutcome[]> {
  const queue = cases.filter((item) => !existing.has(item.id));
  const outcomes: FetchOutcome[] = [];
  let needed = quota - (cases.length - queue.length);
  while (needed > 0 && queue.length > 0) {
    const batch = queue.splice(0, Math.min(needed, CONCURRENCY));
    const results = await Promise.all(batch.map((item) => fetchAbstract(item, split, context)));
    outcomes.push(...results);
    needed -= results.filter((result) => "record" in result).length;
  }
  return outcomes;
}
