import { LIVE_PAUSED_MESSAGE } from "./limits";
import type { RateDecision } from "./rate-limit";

/** Replies can hold draft text, so no browser, proxy or CDN may keep one. */
export const NO_STORE = "no-store, no-transform";

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...headers, "cache-control": NO_STORE } });
}

export function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse({ error: { code, message } }, status);
}

/** HTTP 429 for a refused request. The log line holds the reason only, never the visitor. */
export function limitResponse(decision: Extract<RateDecision, { allowed: false }>): Response {
  console.warn(JSON.stringify({ code: decision.code }));
  return jsonResponse(
    { error: { code: decision.code, message: LIVE_PAUSED_MESSAGE } },
    429,
    decision.retryAfterS === undefined ? {} : { "retry-after": String(decision.retryAfterS) },
  );
}
