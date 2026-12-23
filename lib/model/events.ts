import { z } from "zod";
import { CheckSchema, CheckStageSchema, RunSummarySchema } from "./check";
import { IdSchema } from "./entities";

/** Stage outcome for one check; never contains user text. */
export const ProcessingEventSchema = z.object({
  at: z.string(),
  runId: IdSchema,
  checkId: IdSchema.optional(),
  stage: z.string(),
  outcome: z.enum(["ok", "retry", "fail"]),
  provider: z.string().optional(),
  ms: z.number(),
  code: z.string().optional(),
});
export type ProcessingEvent = z.infer<typeof ProcessingEventSchema>;

/** Run event stream (PLAN.md → Architecture → API contracts). */
export const RunEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("run_started"), runId: IdSchema, total: z.number().int().nonnegative() }),
  z.object({ type: z.literal("check_progress"), checkId: IdSchema, stage: CheckStageSchema }),
  z.object({ type: z.literal("check_done"), check: CheckSchema }),
  z.object({ type: z.literal("run_done"), summary: RunSummarySchema }),
  z.object({ type: z.literal("run_error"), code: z.string(), message: z.string() }),
]);
export type RunEvent = z.infer<typeof RunEventSchema>;
