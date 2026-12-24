import { z } from "zod";
import type { FetchLike } from "@/lib/resolve/http";
import { parseModelChain } from "./models";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const API_REVISION = "2026-05-20";
const DEFAULT_TIMEOUT_MS = 30_000;
/** Waits between tries on a rate-limited or overloaded model, before the next model. */
const BUSY_BACKOFF_MS = [2_000, 4_000, 8_000];

export type GeminiFailureKind =
  | "no_key"
  | "timeout"
  | "network"
  | "rate_limited"
  | "overloaded"
  | "http_error"
  | "bad_response";

/** One HTTP attempt. Holds codes and timings only, never prompt or reply text. */
export type GeminiAttempt = {
  model: string;
  ok: boolean;
  ms: number;
  kind?: GeminiFailureKind;
  status?: number;
};

export type GeminiContext = {
  fetchImpl?: FetchLike;
  env?: { GEMINI_API_KEY?: string; GEMINI_MODELS?: string };
  timeoutMs?: number;
  busyBackoffMs?: number[];
  onAttempt?: (attempt: GeminiAttempt) => void;
};

export type GeminiRequest = {
  /** Trusted instructions. Never put draft or provider text here. */
  system: string;
  /** Untrusted data, always sent as serialised JSON. */
  data: unknown;
  /** JSON Schema for the reply. */
  schema: Record<string, unknown>;
};

/** Every model in the chain failed (F15). */
export class GeminiUnavailableError extends Error {
  readonly code = "F15";
  constructor(readonly kind: GeminiFailureKind) {
    super(`Gemini unavailable: ${kind}`);
    this.name = "GeminiUnavailableError";
  }
}

const InteractionSchema = z.object({
  status: z.literal("completed"),
  steps: z.array(
    z.object({
      type: z.string(),
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
    }),
  ),
});

function replyText(payload: unknown): string | undefined {
  const parsed = InteractionSchema.safeParse(payload);
  if (!parsed.success) return undefined;
  const text = parsed.data.steps
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
    .join("");
  return text || undefined;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type AttemptResult = { text: string } | { kind: GeminiFailureKind; status?: number };

async function attemptModel(
  model: string,
  apiKey: string,
  request: GeminiRequest,
  context: GeminiContext,
): Promise<AttemptResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), context.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const response = await (context.fetchImpl ?? fetch)(ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": apiKey,
        "api-revision": API_REVISION,
      },
      body: JSON.stringify({
        model,
        system_instruction: request.system,
        input: JSON.stringify(request.data),
        response_format: { type: "text", mime_type: "application/json", schema: request.schema },
        // Flash 3.5 and later accept but ignore temperature; earlier models use it.
        generation_config: { temperature: 0 },
        // The API stores requests by default. We store nothing about a draft.
        store: false,
      }),
      signal: controller.signal,
    });
    if (response.status === 429) return { kind: "rate_limited", status: 429 };
    if (!response.ok) {
      // Overload is normally a 503, but the error body can also say so.
      const overloaded =
        response.status === 503 || /overloaded/iu.test(await response.text().catch(() => ""));
      return { kind: overloaded ? "overloaded" : "http_error", status: response.status };
    }
    const text = replyText(await response.json().catch(() => undefined));
    if (text !== undefined) return { text };
    return { kind: controller.signal.aborted ? "timeout" : "bad_response", status: response.status };
  } catch {
    return { kind: controller.signal.aborted ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ask the first model in the chain that answers for a JSON reply. A
 * rate-limited or overloaded model is retried with backoff; any other failure,
 * or running out of retries, moves on to the next model.
 */
export async function generateJson(
  request: GeminiRequest,
  context: GeminiContext = {},
): Promise<{ text: string; model: string }> {
  const env = context.env ?? {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODELS: process.env.GEMINI_MODELS,
  };
  if (!env.GEMINI_API_KEY) throw new GeminiUnavailableError("no_key");
  const backoff = context.busyBackoffMs ?? BUSY_BACKOFF_MS;

  let lastKind: GeminiFailureKind = "network";
  for (const model of parseModelChain(env.GEMINI_MODELS)) {
    for (let attempt = 0; ; attempt += 1) {
      const started = Date.now();
      const result = await attemptModel(model, env.GEMINI_API_KEY, request, context);
      const ms = Date.now() - started;
      if ("text" in result) {
        context.onAttempt?.({ model, ok: true, ms });
        return { text: result.text, model };
      }
      context.onAttempt?.({ model, ok: false, ms, ...result });
      lastKind = result.kind;
      const busy = result.kind === "rate_limited" || result.kind === "overloaded";
      if (!busy || attempt >= backoff.length) break;
      await sleep(backoff[attempt]);
    }
  }
  throw new GeminiUnavailableError(lastKind);
}
