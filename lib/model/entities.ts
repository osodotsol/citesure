import { z } from "zod";

/** Id prefixes (PLAN.md → Canonical data model → Entities and relationships). */
export const ID_PREFIXES = {
  session: "ses_",
  reference: "ref_",
  claim: "clm_",
  citation: "cit_",
  check: "chk_",
  sourceRecord: "src_",
  evidencePassage: "psg_",
} as const;

export const IdSchema = z.string().min(1);
export type Id = z.infer<typeof IdSchema>;

export const SpanSchema = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]);
export type Span = z.infer<typeof SpanSchema>;

export const ReferenceSchema = z.object({
  id: IdSchema,
  index: z.number().int().nullable(),
  raw: z.string(), // exactly as written
  title: z.string().optional(),
  authors: z.array(z.string()),
  year: z.number().int().optional(),
  venue: z.string().optional(),
  doi: z.string().optional(),
  arxivId: z.string().optional(),
  parsedBy: z.enum(["code", "ai", "user"]),
  readable: z.boolean(),
});
export type Reference = z.infer<typeof ReferenceSchema>;

export const ClaimSchema = z.object({
  id: IdSchema,
  text: z.string(),
  span: SpanSchema,
  citationIds: z.array(IdSchema),
});
export type Claim = z.infer<typeof ClaimSchema>;

export const CitationSchema = z.object({
  id: IdSchema,
  marker: z.string(),
  claimId: IdSchema,
  referenceIds: z.array(IdSchema), // [] = orphan marker
  span: SpanSchema, // offsets in the document
});
export type Citation = z.infer<typeof CitationSchema>;

export const IssueCodeSchema = z.enum(["F02", "F05", "F06", "F07", "duplicate_reference"]);
export type IssueCode = z.infer<typeof IssueCodeSchema>;

export const IssueSchema = z.object({
  code: IssueCodeSchema,
  message: z.string(),
  referenceId: IdSchema.optional(),
  citationId: IdSchema.optional(),
});
export type Issue = z.infer<typeof IssueSchema>;

export const ParseResultSchema = z.object({
  references: z.array(ReferenceSchema),
  claims: z.array(ClaimSchema),
  citations: z.array(CitationSchema),
  issues: z.array(IssueSchema),
  stats: z.object({
    chars: z.number().int().nonnegative(),
    references: z.number().int().nonnegative(),
    citations: z.number().int().nonnegative(),
    claims: z.number().int().nonnegative(),
  }),
});
export type ParseResult = z.infer<typeof ParseResultSchema>;
