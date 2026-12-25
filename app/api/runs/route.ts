import { errorResponse, limitResponse, NO_STORE } from "@/lib/api-response";
import { RunRequestSchema, type ProcessingEvent, type RunEvent } from "@/lib/model";
import { processRateLimiter } from "@/lib/rate-limit";
import { runChecks, RUN_TIME_LIMIT_MS } from "@/lib/run";
import { createLiveDeps } from "@/lib/run/live";
import { encodeEvent } from "@/lib/run/ndjson";
import { readTextUpTo } from "@/lib/request-body";

/** Seconds. The run pauses itself before this and the browser asks for the rest. */
export const maxDuration = 300;

/** A 60,000-character draft with every reference and claim fits well inside this. */
const MAX_BODY_CHARS = 500_000;
/** UTF-8 needs at most 3 bytes for each of those characters. */
const MAX_BODY_BYTES = 3 * MAX_BODY_CHARS;

/** Codes, counts and timings only. `ProcessingEvent` has no field for draft text. */
function logEvent(event: ProcessingEvent): void {
  console.info(JSON.stringify(event));
}

/**
 * POST /api/runs — check citations and stream one JSON event per line.
 * Closing the connection cancels the run. Nothing from the request is stored.
 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    const text = await readTextUpTo(request, MAX_BODY_BYTES);
    if (text === null || text.length > MAX_BODY_CHARS) {
      return errorResponse(413, "RUN_TOO_LARGE", "This run is too large. Split the draft and try again.");
    }
    body = JSON.parse(text);
  } catch {
    return errorResponse(400, "INVALID_REQUEST", "Send the references, claims and checks to run.");
  }
  if (!(body && typeof body === "object" && "aiNoticeAccepted" in body && body.aiNoticeAccepted === true)) {
    return errorResponse(400, "NOTICE_REQUIRED", "Accept the notice about Google Gemini first.");
  }
  const run = RunRequestSchema.safeParse(body);
  if (!run.success) {
    return errorResponse(400, "INVALID_REQUEST", "Send the references, claims and checks to run.");
  }

  const allowance = processRateLimiter.takeRun(request.headers, run.data.checks.length);
  if (!allowance.allowed) return limitResponse(allowance);

  const runId = `run_${crypto.randomUUID()}`;
  const cancel = new AbortController();
  const signal = AbortSignal.any([request.signal, cancel.signal]);
  // Ends requests that a paused run left open.
  const finished = new AbortController();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const emit = (event: RunEvent) => controller.enqueue(encoder.encode(encodeEvent(event)));
      runChecks(run.data, {
        runId,
        signal,
        emit,
        timeLimitMs: RUN_TIME_LIMIT_MS,
        deps: createLiveDeps({
          runId,
          signal: AbortSignal.any([signal, finished.signal]),
          log: logEvent,
        }),
      })
        .catch(() => {
          if (signal.aborted) return;
          console.error(JSON.stringify({ runId, code: "F22" }));
          emit({
            type: "run_error",
            code: "F22",
            message: "Something broke on our side; results so far are kept.",
          });
        })
        .finally(() => {
          finished.abort();
          if (!cancel.signal.aborted) controller.close();
        });
    },
    cancel() {
      cancel.abort();
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": NO_STORE,
      "x-accel-buffering": "no",
    },
  });
}
