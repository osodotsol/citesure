import { z } from "zod";
import { deriveAttention } from "@/lib/rules/attention";
import { checkInvariants, type Violation } from "@/lib/rules/invariants";
import { IdSchema } from "./entities";

export const ProviderSchema = z.enum(["openalex", "crossref", "s2", "arxiv"]);
export type Provider = z.infer<typeof ProviderSchema>;

export const CheckStageSchema = z.enum([
  "queued",
  "resolving",
  "evidence",
  "judging",
  "verifying",
  "done",
  "couldnt_check",
  "cancelled",
]);
export type CheckStage = z.infer<typeof CheckStageSchema>;

export const IdentitySchema = z.enum([
  "found",
  "ambiguous",
  "not_found",
  "lookup_failed",
  "not_checked",
]);
export type Identity = z.infer<typeof IdentitySchema>;

export const AccuracyStatusSchema = z.enum([
  "matches",
  "minor_differences",
  "differs",
  "not_applicable",
]);
export type AccuracyStatus = z.infer<typeof AccuracyStatusSchema>;

export const DiffersFieldSchema = z.enum(["title", "authors", "year", "venue"]);
export type DiffersField = z.infer<typeof DiffersFieldSchema>;

export const EvidenceScopeSchema = z.enum([
  "full_text_snippets",
  "abstract_only",
  "metadata_only",
  "none",
]);
export type EvidenceScope = z.infer<typeof EvidenceScopeSchema>;

export const SupportLabelSchema = z.enum([
  "supported",
  "partially_supported",
  "not_confirmed",
  "contradicted",
  "cannot_assess",
]);
export type SupportLabel = z.infer<typeof SupportLabelSchema>;

export const AttentionSchema = z.enum([
  "needs_attention",
  "couldnt_check",
  "review",
  "looks_fine",
]);
export type Attention = z.infer<typeof AttentionSchema>;

export const ProviderOutcomeSchema = z.object({
  provider: ProviderSchema,
  status: z.enum(["matched", "no_match", "failed"]),
});
export type ProviderOutcome = z.infer<typeof ProviderOutcomeSchema>;

export const SourceRecordSchema = z.object({
  id: IdSchema,
  provider: ProviderSchema,
  providerId: z.string(),
  url: z.string(),
  title: z.string(),
  authors: z.array(z.string()),
  year: z.number().int().optional(),
  venue: z.string().optional(),
  doi: z.string().optional(),
  isOpenAccess: z.boolean().optional(),
  score: z.object({
    title: z.number(),
    authorOverlap: z.number(),
    yearDelta: z.number().nullable(),
  }),
});
export type SourceRecord = z.infer<typeof SourceRecordSchema>;

export const EvidencePassageSchema = z.object({
  id: IdSchema,
  sourceId: IdSchema,
  kind: z.enum(["abstract", "snippet"]),
  section: z.string().optional(),
  text: z.string(),
  provider: ProviderSchema,
  url: z.string(),
  retrievedAt: z.string(),
});
export type EvidencePassage = z.infer<typeof EvidencePassageSchema>;

export const QuoteStanceSchema = z.enum(["supports", "contradicts"]);
export type QuoteStance = z.infer<typeof QuoteStanceSchema>;

export const QuoteSchema = z.object({
  passageId: IdSchema,
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(), // offsets into passage.text
  text: z.string(), // = passage.text.slice(start, end), never model output
  stance: QuoteStanceSchema,
});
export type Quote = z.infer<typeof QuoteSchema>;

export const AccuracySchema = z.object({
  status: AccuracyStatusSchema,
  differs: z.array(DiffersFieldSchema),
});
export type Accuracy = z.infer<typeof AccuracySchema>;

export const SupportSchema = z.object({
  label: SupportLabelSchema,
  reason: z.string(),
  quotes: z.array(QuoteSchema),
  model: z.string().optional(),
  promptVersion: z.string().optional(),
  downgradedBy: z.enum(["R1", "R2", "R3", "R4"]).optional(),
});
export type Support = z.infer<typeof SupportSchema>;

export const CheckErrorSchema = z.object({
  code: z.string(),
  retryable: z.boolean(),
});
export type CheckError = z.infer<typeof CheckErrorSchema>;

/** Input to deriveAttention (lib/rules/attention). */
export type AttentionInput = {
  stage: CheckStage;
  identity: Identity;
  accuracyStatus: AccuracyStatus;
  supportLabel: SupportLabel;
};

const TERMINAL_STAGES: ReadonlySet<CheckStage> = new Set(["done", "couldnt_check"]);

function violationPath(v: Violation): (string | number)[] {
  switch (v.rule) {
    case "R4":
      return ["support", "quotes"];
    case "R9":
      return ["providerOutcomes"];
    default:
      return ["support", "label"];
  }
}

export const CheckSchema = z
  .object({
    id: IdSchema,
    claimId: IdSchema,
    referenceId: IdSchema,
    stage: CheckStageSchema,
    identity: IdentitySchema,
    source: SourceRecordSchema.optional(),
    candidates: z.array(SourceRecordSchema).optional(),
    accuracy: AccuracySchema,
    evidenceScope: EvidenceScopeSchema,
    passages: z.array(EvidencePassageSchema),
    support: SupportSchema,
    /** The model that answered, as Google reports it. Absent when no AI judged this check. */
    judgeModel: z.string().optional(),
    // Required only when stage is done or couldnt_check (M0 correction).
    attention: AttentionSchema.optional(),
    // One entry per provider asked (M0 correction; R9).
    providerOutcomes: z.array(ProviderOutcomeSchema),
    error: CheckErrorSchema.optional(),
    updatedAt: z.string(),
  })
  .superRefine((check, ctx) => {
    const add = (code: string, message: string, path: (string | number)[] = []) =>
      ctx.addIssue({ code: "custom", message: `${code}: ${message}`, path });

    // Rules R1–R4 and R9 (single implementation in lib/rules/invariants).
    for (const v of checkInvariants(check)) {
      add(v.code, v.message, violationPath(v));
    }

    // judgeModel names the model behind the support result, never another one.
    if (check.judgeModel !== undefined && check.judgeModel !== check.support.model) {
      add("JUDGE_MODEL_MISMATCH", "judgeModel must equal support.model", ["judgeModel"]);
    }

    // accuracy.differs lists the differing fields iff status is "differs".
    if (check.accuracy.status === "differs" && check.accuracy.differs.length === 0) {
      add("ACCURACY_DIFFERS_FIELDS", `status "differs" requires at least one field`, ["accuracy", "differs"]);
    }
    if (check.accuracy.status !== "differs" && check.accuracy.differs.length > 0) {
      add("ACCURACY_DIFFERS_UNEXPECTED", `differs fields are only allowed with status "differs"`, [
        "accuracy",
        "differs",
      ]);
    }

    // attention: present iff terminal, and equal to deriveAttention.
    const derived = deriveAttention({
      stage: check.stage,
      identity: check.identity,
      accuracyStatus: check.accuracy.status,
      supportLabel: check.support.label,
    });
    const terminal = TERMINAL_STAGES.has(check.stage);
    if (terminal && check.attention === undefined) {
      add("ATTENTION_REQUIRED", `stage "${check.stage}" requires attention (expected "${derived}")`, [
        "attention",
      ]);
    }
    if (!terminal && check.attention !== undefined) {
      add("ATTENTION_NOT_ALLOWED", `stage "${check.stage}" must not set attention`, ["attention"]);
    }
    if (terminal && check.attention !== undefined && check.attention !== derived) {
      add(
        "ATTENTION_MISMATCH",
        `attention "${check.attention}" does not match derived value "${derived}"`,
        ["attention"],
      );
    }

    // couldnt_check requires a retryable error (F13–F16, R5).
    if (check.stage === "couldnt_check" && check.error?.retryable !== true) {
      add("COULDNT_CHECK_RETRYABLE", `stage "couldnt_check" requires error.retryable = true`, ["error"]);
    }
  });
export type Check = z.infer<typeof CheckSchema>;

export const RunSummarySchema = z.object({
  total: z.number().int().nonnegative(),
  byAttention: z.record(AttentionSchema, z.number().int().nonnegative()),
  byIdentity: z.record(IdentitySchema, z.number().int().nonnegative()),
  durationMs: z.number().nonnegative(),
  partial: z.boolean(),
});
export type RunSummary = z.infer<typeof RunSummarySchema>;
