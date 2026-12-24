import { z } from "zod";
import { CheckSchema, ParseResultSchema } from "@/lib/model";
import retrievalRaw from "@/samples/fixtures/retrieval.json";
import transformerRaw from "@/samples/fixtures/transformer.json";

/** Every fixture is labelled on screen until M4 replaces them with real runs. */
export const SAMPLE_LABEL = "Sample (fixture)" as const;

export const SampleFixtureSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  label: z.literal(SAMPLE_LABEL),
  draft: z.string().min(1),
  parse: ParseResultSchema,
  checks: z.array(CheckSchema),
  run: z.object({ partial: z.boolean() }),
});
export type SampleFixture = z.infer<typeof SampleFixtureSchema>;

/** Written by `npm run samples:generate` from the real pipeline, never by hand. */
export const RealSampleSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    label: z.string().regex(/^Sample \(real run, \d{1,2} [A-Z][a-z]{2} \d{4}\)$/u),
    /** The public paper the passage is quoted from. */
    source: z.object({ title: z.string(), url: z.url() }),
    generatedAt: z.string(),
    commit: z.string().nullable(),
    script: z.string(),
    draft: z.string().min(1),
    parse: ParseResultSchema,
    checks: z.array(CheckSchema).min(1),
    run: z.object({
      partial: z.boolean(),
      durationMs: z.number().nonnegative(),
      /** 1, plus one for each time the failed checks were retried. */
      passes: z.number().int().positive(),
      judgeModels: z.array(z.string()),
    }),
  })
  .strict();
export type RealSample = z.infer<typeof RealSampleSchema>;

export const SAMPLE_IDS = ["transformer", "retrieval"] as const;
export type SampleId = (typeof SAMPLE_IDS)[number];

const RAW: Record<SampleId, unknown> = {
  transformer: transformerRaw,
  retrieval: retrievalRaw,
};

/** Parsed through the zod schemas at module load: UI code never sees raw JSON. */
const SAMPLES_BY_ID: Record<SampleId, SampleFixture> = {
  transformer: SampleFixtureSchema.parse(RAW.transformer),
  retrieval: SampleFixtureSchema.parse(RAW.retrieval),
};

export function isSampleId(value: string | null | undefined): value is SampleId {
  return value === "transformer" || value === "retrieval";
}

export function listSamples(): SampleFixture[] {
  return SAMPLE_IDS.map((id) => SAMPLES_BY_ID[id]);
}

export function getSample(id: SampleId): SampleFixture {
  return SAMPLES_BY_ID[id];
}

/** A fresh copy for workspace state, so edits never mutate the fixture module. */
export function loadSample(id: SampleId): SampleFixture {
  return structuredClone(SAMPLES_BY_ID[id]);
}
