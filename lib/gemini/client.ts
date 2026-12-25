import { z } from "zod";
import { sleep, withCancel } from "@/lib/abort";
import type { FetchLike } from "@/lib/resolve/http";
import { processModelHealth, type ModelHealth } from "./health";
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
  | "bad_response"
  /** Every model was busy moments ago and is being skipped; nothing was sent. */
  | "all_skipped";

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
  /** Cancels waiting and requests; the call then rejects with the abort reason. */
  signal?: AbortSignal;
  health?: ModelHealth;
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
  // Google can answer with another model than the one asked for.
  model: z.string().optional().catch(undefined),
  steps: z.array(
    z.object({
      type: z.string(),
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
    }),
  ),
});

function readReply(payload: unknown): { text: string; model?: string } | undefined {
  const parsed = InteractionSchema.safeParse(payload);
  if (!parsed.success) return undefined;
  const text = parsed.data.steps
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
    .join("");
  if (!text) return undefined;
  const model = parsed.data.model?.replace(/^models\//u, "");
  return { text, ...(model ? { model } : {}) };
}

type AttemptResult = { text: string; model?: string } | { kind: GeminiFailureKind; status?: number };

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
      // Next.js must not save claims to its data cache.
      cache: "no-store",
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
      signal: withCancel(controller.signal, context.signal),
    });
    if (response.status === 429) return { kind: "rate_limited", status: 429 };
    if (!response.ok) {
      // Overload is normally a 503, but the error body can also say so.
      const overloaded =
        response.status === 503 || /overloaded/iu.test(await response.text().catch(() => ""));
      return { kind: overloaded ? "overloaded" : "http_error", status: response.status };
    }
    const reply = readReply(await response.json().catch(() => undefined));
    if (reply) return reply;
    context.signal?.throwIfAborted();
    return { kind: controller.signal.aborted ? "timeout" : "bad_response", status: response.status };
  } catch {
    context.signal?.throwIfAborted();
    return { kind: controller.signal.aborted ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ask the first model in the chain that answers for a JSON reply. A
 * rate-limited or overloaded model is retried with backoff; any other failure,
 * or running out of retries, moves on to the next model. A model that was busy
 * three times in a row is skipped for a minute (see ModelHealth). The returned
 * model is the one that answered.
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
  const health = context.health ?? processModelHealth;
  const backoff = context.busyBackoffMs ?? BUSY_BACKOFF_MS;

  let lastKind: GeminiFailureKind = "all_skipped";
  for (const model of health.order(parseModelChain(env.GEMINI_MODELS))) {
    // Another request may have found this model busy while we were waiting.
    for (let attempt = 0; !health.isSkipped(model); attempt += 1) {
      context.signal?.throwIfAborted();
      const started = Date.now();
      const result = await attemptModel(model, env.GEMINI_API_KEY, request, context);
      const ms = Date.now() - started;
      if ("text" in result) {
        health.recordSuccess(model);
        context.onAttempt?.({ model, ok: true, ms });
        return { text: result.text, model: result.model ?? model };
      }
      context.onAttempt?.({ model, ok: false, ms, ...result });
      lastKind = result.kind;
      const busy = result.kind === "rate_limited" || result.kind === "overloaded";
      health.recordFailure(model, busy);
      if (!busy || attempt >= backoff.length || health.isSkipped(model)) break;
      await sleep(backoff[attempt], context.signal);
    }
  }
  throw new GeminiUnavailableError(lastKind);
}
