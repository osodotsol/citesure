import { z } from "zod";
import { CheckSchema, ParseResultSchema } from "@/lib/model";
import retrievalRaw from "@/samples/fixtures/retrieval.json";
import transformerRaw from "@/samples/fixtures/transformer.json";

/** Hand-made data for tests, always labelled on screen. The picker offers real runs. */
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

export const PLANTED_LABEL = "Demo draft: real pipeline, 3 planted errors" as const;

/** An error put into the demo draft on purpose. */
export const PlantedErrorSchema = z
  .object({
    kind: z.enum(["fabricated_reference", "wrong_year", "reversed_claim"]),
    referenceIndex: z.number().int().positive(),
    /** The bench/corpus entry the reference or abstract comes from. */
    corpusId: z.string().min(1),
  })
  .strict();
export type PlantedError = z.infer<typeof PlantedErrorSchema>;

/** Written by `npm run samples:generate` from the real pipeline, never by hand. */
export const RealSampleSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    label: z.union([
      z.string().regex(/^Sample \(real run, \d{1,2} [A-Z][a-z]{2} \d{4}\)$/u),
      z.literal(PLANTED_LABEL),
    ]),
    planted: z.array(PlantedErrorSchema).length(3).optional(),
    /** The public paper the passage is quoted or adapted from. */
    source: z.object({ title: z.string(), url: z.url({ protocol: /^https?$/u }) }),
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
  .strict()
  .refine((sample) => (sample.label === PLANTED_LABEL) === (sample.planted !== undefined), {
    message: "only a draft with planted errors has the demo label",
  });
export type RealSample = z.infer<typeof RealSampleSchema>;

/** What the workspace needs from either kind of sample. */
export type WorkspaceSample = Pick<SampleFixture, "id" | "name" | "draft" | "parse" | "checks" | "run"> &
  Partial<Pick<RealSample, "planted" | "source" | "generatedAt">> & { label: string };

/** Short label for the sample picker and chips. */
export function pickerLabel(sample: Pick<WorkspaceSample, "label" | "planted">): string {
  return sample.planted ? "Demo draft (planted errors)" : sample.label;
}

const PLANTED_WORDING: Record<PlantedError["kind"], string> = {
  fabricated_reference: "invented reference",
  wrong_year: "wrong year",
  reversed_claim: "sentence says the opposite of its source",
};

export function plantedNote(planted: PlantedError[]): string {
  return `Planted on purpose: ${planted.map((error) => `[${error.referenceIndex}] ${PLANTED_WORDING[error.kind]}`).join(", ")}.`;
}

/** Whether the run caught each planted error; reads the results, never changes them. */
export function plantedOutcomes(sample: RealSample): { error: PlantedError; caught: boolean }[] {
  return (sample.planted ?? []).map((error) => {
    const reference = sample.parse.references.find((item) => item.index === error.referenceIndex);
    const checks = sample.checks.filter((check) => check.referenceId === reference?.id);
    const caught = checks.some((check) => {
      if (error.kind === "fabricated_reference") return check.identity === "not_found";
      if (error.kind === "wrong_year") return check.accuracy.differs.includes("year");
      return check.support.label === "contradicted";
    });
    return { error, caught };
  });
}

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
