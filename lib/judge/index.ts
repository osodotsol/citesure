import {
  generateJson,
  GeminiUnavailableError,
  type GeminiContext,
} from "@/lib/gemini";
import type { CheckError, EvidencePassage, QuoteStance } from "@/lib/model";
import { JUDGE_SYSTEM_PROMPT, PROMPT_VERSION, REPAIR_NOTE } from "./prompt";
import {
  JudgeItemResultSchema,
  JudgeReplySchema,
  judgeResponseSchema,
  type JudgeItemResult,
  type JudgeLabel,
} from "./schema";

export { PROMPT_VERSION } from "./prompt";
export type { JudgeLabel } from "./schema";

export const JUDGE_BATCH_SIZE = 4;
const MAX_CONCURRENT_BATCHES = 2;
const MAX_REASON_WORDS = 30;

export type JudgeItem = {
  checkId: string;
  claim: string;
  passages: EvidencePassage[];
};

/** A sentence the model says it relied on. Untrusted until lib/ground verifies it. */
export type CandidateQuote = {
  passageId: string;
  sentence: string;
  stance: QuoteStance;
};

export type Judgment = {
  label: JudgeLabel;
  reason: string;
  quotes: CandidateQuote[];
  model: string;
  promptVersion: string;
};

export type JudgeOutcome =
  | { status: "judged"; judgment: Judgment }
  | { status: "failed"; error: CheckError };

/** One reply as the model wrote it, with the checks it was asked about. */
export type RawJudgeReply = { checkIds: string[]; model: string; text: string };

export type JudgeContext = GeminiContext & {
  /** Benchmarks save replies here. The product never sets it, because replies can repeat draft text. */
  onReply?: (reply: RawJudgeReply) => void;
};

/** Short per-item ids ("p1") are easier for a model to copy than our real ones. */
function toPromptData(items: JudgeItem[]) {
  return {
    items: items.map((item) => ({
      checkId: item.checkId,
      claim: item.claim,
      passages: item.passages.map((passage, index) => ({
        id: `p${index + 1}`,
        kind: passage.kind,
        section: passage.section ?? null,
        text: passage.text,
      })),
    })),
  };
}

/** Keep the valid results for the items we asked about; drop everything else. */
function readReply(text: string, items: JudgeItem[]): Map<string, JudgeItemResult> {
  const results = new Map<string, JudgeItemResult>();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return results;
  }
  const reply = JudgeReplySchema.safeParse(json);
  if (!reply.success) return results;
  const asked = new Set(items.map((item) => item.checkId));
  const repeated = new Set<string>();
  for (const raw of reply.data.items) {
    const parsed = JudgeItemResultSchema.safeParse(raw);
    if (!parsed.success || !asked.has(parsed.data.checkId)) continue;
    const { checkId } = parsed.data;
    if (results.has(checkId)) repeated.add(checkId);
    results.set(checkId, parsed.data);
  }
  // Two answers for one check are ambiguous, so neither is used.
  for (const checkId of repeated) results.delete(checkId);
  return results;
}

function clipReason(reason: string): string {
  const words = reason.split(/\s+/u);
  return words.length <= MAX_REASON_WORDS
    ? words.join(" ")
    : `${words.slice(0, MAX_REASON_WORDS).join(" ")}…`;
}

function toOutcome(item: JudgeItem, result: JudgeItemResult, model: string): JudgeOutcome {
  return {
    status: "judged",
    judgment: {
      label: result.label,
      reason: clipReason(result.reason),
      quotes: result.evidence.map(({ passageId, sentence, stance }) => ({
        // An id we did not send stays unknown, so grounding drops the quote.
        passageId: item.passages[Number(passageId.match(/^p(\d+)$/u)?.[1]) - 1]?.id ?? "unknown",
        sentence,
        stance,
      })),
      model,
      promptVersion: PROMPT_VERSION,
    },
  };
}

/** The judgments in one reply, for the checks it was asked about. */
export function judgmentsFrom(reply: RawJudgeReply, items: JudgeItem[]): Map<string, JudgeOutcome> {
  const asked = items.filter((item) => reply.checkIds.includes(item.checkId));
  const results = readReply(reply.text, asked);
  return new Map(
    asked.flatMap((item) => {
      const result = results.get(item.checkId);
      return result ? [[item.checkId, toOutcome(item, result, reply.model)] as const] : [];
    }),
  );
}

async function judgeBatch(
  batch: JudgeItem[],
  context: JudgeContext,
): Promise<Map<string, JudgeOutcome>> {
  const outcomes = new Map<string, JudgeOutcome>();
  let pending = batch;
  let code = "F16";
  for (const repair of [false, true]) {
    try {
      const { text, model } = await generateJson(
        {
          system: repair ? JUDGE_SYSTEM_PROMPT + REPAIR_NOTE : JUDGE_SYSTEM_PROMPT,
          data: toPromptData(pending),
          schema: judgeResponseSchema(),
        },
        context,
      );
      const reply = { checkIds: pending.map((item) => item.checkId), model, text };
      context.onReply?.(reply);
      for (const [checkId, outcome] of judgmentsFrom(reply, pending)) outcomes.set(checkId, outcome);
    } catch (error) {
      code = error instanceof GeminiUnavailableError ? error.code : "F16";
      break;
    }
    pending = pending.filter((item) => !outcomes.has(item.checkId));
    if (pending.length === 0) break;
  }
  for (const item of pending) {
    outcomes.set(item.checkId, { status: "failed", error: { code, retryable: true } });
  }
  return outcomes;
}

/**
 * Judge claims against their passages, four per request. Every item gets an
 * outcome: a judgment, or a retryable failure (F15 when no model answered, F16
 * when the reply stayed invalid after one repair). A failure is never a label.
 */
export async function judgeClaims(
  items: JudgeItem[],
  context: JudgeContext = {},
): Promise<Map<string, JudgeOutcome>> {
  if (new Set(items.map((item) => item.checkId)).size !== items.length) {
    throw new Error("checkIds must be unique");
  }
  const batches: JudgeItem[][] = [];
  for (let index = 0; index < items.length; index += JUDGE_BATCH_SIZE) {
    batches.push(items.slice(index, index + JUDGE_BATCH_SIZE));
  }
  const outcomes = new Map<string, JudgeOutcome>();
  const worker = async () => {
    for (let batch = batches.shift(); batch; batch = batches.shift()) {
      for (const [checkId, outcome] of await judgeBatch(batch, context)) {
        outcomes.set(checkId, outcome);
      }
    }
  };
  await Promise.all(Array.from({ length: MAX_CONCURRENT_BATCHES }, worker));
  return outcomes;
}
