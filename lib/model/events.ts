import { z } from "zod";
import { CheckSchema, CheckStageSchema, RunSummarySchema } from "./check";
import { ClaimSchema, IdSchema, ReferenceSchema } from "./entities";

/** Checks the server accepts in one run (PLAN.md → API contracts). */
export const MAX_CHECKS_PER_RUN = 80;

/** One citation-reference pair to check. */
export const RunCheckSchema = z
  .object({
    id: IdSchema,
    claimId: IdSchema,
    referenceId: IdSchema,
    /** A candidate the user picked for an ambiguous reference (F08). */
    chosenCandidateId: IdSchema.optional(),
  })
  .strict();
export type RunCheck = z.infer<typeof RunCheckSchema>;

/** Body of POST /api/runs. It can carry no evidence and no verdict. */
export const RunRequestSchema = z
  .object({
    /** The user accepted the notice about Gemini's free tier. */
    aiNoticeAccepted: z.literal(true),
    references: z.array(ReferenceSchema),
    claims: z.array(ClaimSchema),
    checks: z.array(RunCheckSchema).min(1).max(MAX_CHECKS_PER_RUN),
  })
  .strict()
  .superRefine((run, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message, path: ["checks"] });
    const claimIds = new Set(run.claims.map((claim) => claim.id));
    const referenceIds = new Set(run.references.map((reference) => reference.id));
    if (new Set(run.checks.map((check) => check.id)).size !== run.checks.length) {
      issue("check ids must be unique");
    }
    if (run.checks.some((check) => !claimIds.has(check.claimId) || !referenceIds.has(check.referenceId))) {
      issue("every check needs its claim and reference");
    }
  });
export type RunRequest = z.infer<typeof RunRequestSchema>;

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
  /** The run stopped before the host's time limit; ask for these checks again. */
  z.object({ type: z.literal("paused"), unfinishedCheckIds: z.array(IdSchema).min(1) }),
  z.object({ type: z.literal("run_done"), summary: RunSummarySchema }),
  z.object({ type: z.literal("run_error"), code: z.string(), message: z.string() }),
]);
export type RunEvent = z.infer<typeof RunEventSchema>;
