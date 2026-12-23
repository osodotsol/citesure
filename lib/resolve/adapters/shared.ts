import type { Provider } from "@/lib/model";
import { ProviderError } from "../errors";

/** 404 is a legitimate "no match"; other non-OK statuses are provider failures. */
export function assertOk(response: Response, provider: Provider): void {
  if (response.ok || response.status === 404) return;
  const kind = response.status === 429 ? "rate_limited" : "server_error";
  throw new ProviderError(provider, kind, `HTTP ${response.status}`, {
    status: response.status,
    retryable: response.status === 429 || response.status >= 500,
  });
}

export function isNoMatch(response: Response): boolean {
  return response.status === 404;
}

export function withApiKey(url: string, apiKey: string | undefined, param = "api_key"): string {
  if (!apiKey) return url;
  return url.includes("?") ? `${url}&${param}=${encodeURIComponent(apiKey)}` : `${url}?${param}=${encodeURIComponent(apiKey)}`;
}
