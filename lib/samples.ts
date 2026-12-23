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
