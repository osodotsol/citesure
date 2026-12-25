import { sleep, withCancel } from "@/lib/abort";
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
  retryBackoffMs?: number[];
  /** Cancels the request and any wait before a retry. */
  signal?: AbortSignal;
};

export const PROVIDER_TIMEOUT_MS: Record<Provider, number> = {
  openalex: 8_000,
  crossref: 15_000,
  s2: 8_000,
  arxiv: 8_000,
};

/** Required providers get 3 attempts; optional providers get at most 1 retry. */
export const PROVIDER_ATTEMPTS: Record<Provider, number> = {
  openalex: 3,
  crossref: 3,
  s2: 2,
  arxiv: 2,
};

const BACKOFF_MS = [2_000, 4_000];

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 503 || status >= 500;
}

/** Parse Retry-After seconds or HTTP-date into milliseconds. */
export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 60_000);
  }
  const date = Date.parse(trimmed);
  if (!Number.isNaN(date)) {
    return Math.max(0, Math.min(date - Date.now(), 60_000));
  }
  return undefined;
}

function backoffFor(attempt: number, backoff: number[]): number {
  return backoff[Math.min(attempt - 1, backoff.length - 1)] ?? 0;
}

/**
 * Fetch a provider URL with a provider-specific timeout, per-provider pacing
 * and concurrency limits, Retry-After support and retry/backoff behaviour.
 * 429 and 5xx are retried up to `attempts`; 404 is returned so adapters can
 * treat it as no match.
 */
export async function fetchProvider(
  url: string,
  {
    provider,
    timeoutMs = PROVIDER_TIMEOUT_MS[provider],
    attempts = PROVIDER_ATTEMPTS[provider],
    fetchImpl = fetch,
    pacer,
    headers,
    retryBackoffMs = BACKOFF_MS,
    signal,
  }: FetchProviderOptions,
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let delay: number | undefined;
    try {
      const runAttempt = async (): Promise<Response> => {
        signal?.throwIfAborted();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          return await fetchImpl(url, {
            headers,
            // The address can hold a reference title; Next.js must not save it to its data cache.
            cache: "no-store",
            signal: withCancel(controller.signal, signal),
          });
        } finally {
          clearTimeout(timer);
        }
      };
      const response = pacer ? await pacer.run(provider, runAttempt) : await runAttempt();
      if (!isRetryableStatus(response.status) || attempt === attempts) {
        return response;
      }
      lastError = new ProviderError(provider, "server_error", `HTTP ${response.status}`, {
        status: response.status,
      });
      delay =
        parseRetryAfter(response.headers.get("retry-after")) ??
        backoffFor(attempt, retryBackoffMs);
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      const aborted = error instanceof DOMException && error.name === "AbortError";
      lastError = new ProviderError(
        provider,
        aborted ? "timeout" : "network",
        aborted ? `timed out after ${timeoutMs} ms` : "network error",
        { cause: error },
      );
      if (attempt === attempts) break;
      delay = backoffFor(attempt, retryBackoffMs);
    }
    if (delay !== undefined) await sleep(delay, signal);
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
