import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { SupportLabelSchema } from "../../../lib/model";
import { AbstractRecordSchema, type AbstractRecord } from "./abstracts";

export const JUDGED_LABELS = [
  "supported",
  "partially_supported",
  "not_confirmed",
  "contradicted",
] as const;
export type JudgedLabel = (typeof JUDGED_LABELS)[number];

export const SupportCaseSchema = z
  .object({
    id: z.string().regex(/^(sup|par|not|con)-(dev|test)-\d{2}$/u),
    split: z.enum(["dev", "test"]),
    paperId: z.string().min(1),
    claim: z.string().min(1),
    label: SupportLabelSchema.extract([...JUDGED_LABELS]),
    rationale: z.string().min(1),
    evidenceScope: z.literal("abstract_only"),
  })
  .strict();
export type SupportCase = z.infer<typeof SupportCaseSchema>;

const SupportCorpusSchema = z.object({
  version: z.literal(1),
  labelledBy: z.string(),
  labelGuide: z.record(z.string(), z.string()),
  cases: z.array(SupportCaseSchema),
});

/** Load the labelled cases and the abstracts they were written from. */
export function loadSupportCorpus(root: string): {
  cases: SupportCase[];
  abstracts: Map<string, AbstractRecord>;
} {
  const corpus = path.join(root, "bench", "corpus");
  const read = (file: string): unknown => JSON.parse(fs.readFileSync(file, "utf8"));
  const { cases } = SupportCorpusSchema.parse(read(path.join(corpus, "support", "cases.json")));
  const abstracts = new Map<string, AbstractRecord>();
  for (const file of fs.readdirSync(path.join(corpus, "abstracts"))) {
    if (!file.endsWith(".json")) continue;
    const record = AbstractRecordSchema.parse(read(path.join(corpus, "abstracts", file)));
    abstracts.set(record.paperId, record);
  }
  for (const item of cases) {
    const paper = abstracts.get(item.paperId);
    if (!paper) throw new Error(`${item.id}: no abstract for ${item.paperId}`);
    if (paper.split !== item.split) throw new Error(`${item.id}: paper is in another split`);
  }
  return { cases, abstracts };
}
