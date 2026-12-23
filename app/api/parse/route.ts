import { z } from "zod";
import { MAX_DRAFT_CHARS } from "@/lib/presentation";
import { parseDraft } from "@/lib/parse";

const ParseRequestSchema = z
  .object({
    text: z.string().max(MAX_DRAFT_CHARS),
  })
  .strict();

function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

/**
 * POST /api/parse — parse a pasted draft into the canonical ParseResult.
 * Request text is never logged; only error codes and timings may be logged.
 */
export async function POST(request: Request): Promise<Response> {
  const started = performance.now();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "INVALID_REQUEST", "Send JSON with a text field.");
  }

  const parsedRequest = ParseRequestSchema.safeParse(body);
  if (!parsedRequest.success) {
    const issue = parsedRequest.error.issues[0];
    if (issue?.path[0] === "text" && issue.code === "too_big") {
      return errorResponse(
        400,
        "TEXT_TOO_LONG",
        `Your draft is over ${MAX_DRAFT_CHARS.toLocaleString("en-US")} characters. Shorten it and try again.`,
      );
    }
    return errorResponse(400, "INVALID_REQUEST", "Send JSON with a text field.");
  }

  if (parsedRequest.data.text.trim().length === 0) {
    return errorResponse(400, "F01", "Paste your draft to begin.");
  }

  try {
    const result = await parseDraft(parsedRequest.data.text);
    const elapsed = performance.now() - started;
    if (elapsed > 10_000) {
      console.warn("parse_slow", { code: "PARSE_SLOW", ms: Math.round(elapsed) });
    }
    return Response.json(result, { status: 200 });
  } catch {
    console.error("parse_failed", { code: "PARSE_FAILED", ms: Math.round(performance.now() - started) });
    return errorResponse(500, "PARSE_FAILED", "We couldn’t read this draft. Try again.");
  }
}
