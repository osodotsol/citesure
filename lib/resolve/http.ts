import type { Provider } from "@/lib/model";
import { ProviderError } from "./errors";
import type { Pacer } from "./pacer";

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export type FetchProviderOptions = {
  provider: Provider;
  timeoutMs?: number;
  attempts?: number;
  fetchImpl?: FetchLike;
  pacer?: Pacer;
  headers?: Record<string, string>;
};

const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_ATTEMPTS = 3;
const BACKOFF_MS = [2_000, 4_000];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 503 || status >= 500;
}

/**
 * Fetch a provider URL with an 8 s timeout, per-provider pacing and the
 * specified retry/backoff behaviour (429 and 5xx are retried; 404 is returned
 * so adapters can treat it as no match).
 */
export async function fetchProvider(
  url: string,
  {
    provider,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    attempts = DEFAULT_ATTEMPTS,
    fetchImpl = fetch,
    pacer,
    headers,
  }: FetchProviderOptions,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    await pacer?.wait(provider);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        headers,
        signal: controller.signal,
      });
      if (!isRetryableStatus(response.status) || attempt === attempts) {
        return response;
      }
      lastError = new ProviderError(provider, "server_error", `HTTP ${response.status}`, {
        status: response.status,
      });
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === "AbortError";
      lastError = new ProviderError(
        provider,
        aborted ? "timeout" : "network",
        aborted ? `timed out after ${timeoutMs} ms` : "network error",
        { cause: error },
      );
      if (attempt === attempts) break;
    } finally {
      clearTimeout(timer);
    }
    const backoff = BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)];
    await sleep(backoff);
  }

  if (lastError instanceof ProviderError) throw lastError;
  throw new ProviderError(provider, "network", "request failed", { cause: lastError });
}

/** Parse a provider response body as JSON, mapping malformed bodies to F15. */
export async function readJson(response: Response, provider: Provider): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    throw new ProviderError(provider, "malformed", "malformed JSON response", {
      cause: error,
      retryable: false,
    });
  }
}

/** Parse a provider response body as text, mapping failures to F15. */
export async function readText(response: Response, provider: Provider): Promise<string> {
  try {
    return await response.text();
  } catch (error) {
    throw new ProviderError(provider, "malformed", "unreadable response body", {
      cause: error,
      retryable: false,
    });
  }
}
