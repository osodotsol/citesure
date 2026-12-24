import { z } from "zod";
import { QuoteStanceSchema, SupportLabelSchema } from "@/lib/model";

/** The labels the AI may return. Only code sets cannot_assess. */
export const JudgeLabelSchema = SupportLabelSchema.exclude(["cannot_assess"]);
export type JudgeLabel = z.infer<typeof JudgeLabelSchema>;

export const JudgeItemResultSchema = z
  .object({
    checkId: z.string(),
    label: JudgeLabelSchema,
    reason: z.string().trim().min(1),
    evidence: z.array(
      z.object({ passageId: z.string(), sentence: z.string(), stance: QuoteStanceSchema }).strict(),
    ),
  })
  .strict();
export type JudgeItemResult = z.infer<typeof JudgeItemResultSchema>;

/** Items are validated one by one, so one bad item does not lose the others. */
export const JudgeReplySchema = z.object({ items: z.array(z.unknown()) }).strict();

/** JSON Schema sent to Gemini; derived from the zod schema so they cannot drift. */
export function judgeResponseSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(z.object({ items: z.array(JudgeItemResultSchema) }).strict(), {
    target: "draft-7",
  }) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
}
