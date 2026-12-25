import { z } from "zod";
import { errorResponse, jsonResponse, limitResponse } from "@/lib/api-response";
import { MAX_DRAFT_CHARS } from "@/lib/presentation";
import { parseDraft } from "@/lib/parse";
import { createGeminiFallback } from "@/lib/parse/gemini-fallback";
import { processRateLimiter } from "@/lib/rate-limit";
import { readTextUpTo } from "@/lib/request-body";

/** Seconds. Reading unreadable entries with AI can take far longer than the code parser. */
export const maxDuration = 60;

/** After this, entries the AI has not read stay unreadable (F07) and Review opens. */
const AI_BUDGET_MS = 25_000;

/** A full-length draft fits even if JSON escapes every character. */
const MAX_BODY_BYTES = 400_000;

const TOO_LONG = `Your draft is over ${MAX_DRAFT_CHARS.toLocaleString("en-US")} characters. Shorten it and try again.`;

const ParseRequestSchema = z
  .object({
    text: z.string().max(MAX_DRAFT_CHARS),
    /** True only after the user accepted the notice about Gemini's free tier. */
    aiNoticeAccepted: z.boolean().optional(),
  })
  .strict();

/**
 * POST /api/parse — parse a pasted draft into the canonical ParseResult.
 * Entries the code cannot read go to Gemini only when the user accepted the
 * notice; without that, nothing leaves this server.
 * Request text is never logged; only error codes and timings may be logged.
 */
export async function POST(request: Request): Promise<Response> {
  const started = performance.now();
  let body: unknown;
  try {
    const text = await readTextUpTo(request, MAX_BODY_BYTES);
    if (text === null) return errorResponse(400, "TEXT_TOO_LONG", TOO_LONG);
    body = JSON.parse(text);
  } catch {
    return errorResponse(400, "INVALID_REQUEST", "Send JSON with a text field.");
  }

  const parsedRequest = ParseRequestSchema.safeParse(body);
  if (!parsedRequest.success) {
    const issue = parsedRequest.error.issues[0];
    if (issue?.path[0] === "text" && issue.code === "too_big") {
      return errorResponse(400, "TEXT_TOO_LONG", TOO_LONG);
    }
    return errorResponse(400, "INVALID_REQUEST", "Send JSON with a text field.");
  }

  if (parsedRequest.data.text.trim().length === 0) {
    return errorResponse(400, "F01", "Paste your draft to begin.");
  }

  const allowance = processRateLimiter.takeParse(request.headers);
  if (!allowance.allowed) return limitResponse(allowance);

  try {
    const result = await parseDraft(
      parsedRequest.data.text,
      parsedRequest.data.aiNoticeAccepted
        ? {
            aiFallback: createGeminiFallback({
              signal: AbortSignal.any([request.signal, AbortSignal.timeout(AI_BUDGET_MS)]),
            }),
          }
        : {},
    );
    const elapsed = performance.now() - started;
    if (elapsed > (parsedRequest.data.aiNoticeAccepted ? AI_BUDGET_MS : 10_000)) {
      console.warn("parse_slow", { code: "PARSE_SLOW", ms: Math.round(elapsed) });
    }
    return jsonResponse(result);
  } catch {
    console.error("parse_failed", { code: "PARSE_FAILED", ms: Math.round(performance.now() - started) });
    return errorResponse(500, "PARSE_FAILED", "We couldn’t read this draft. Try again.");
  }
}
