import type { Provider } from "@/lib/model";

export type ProviderFailureKind = "timeout" | "rate_limited" | "server_error" | "network" | "malformed";

export class ProviderError extends Error {
  readonly provider: Provider;
  readonly kind: ProviderFailureKind;
  readonly status?: number;
  readonly retryable: boolean;

  constructor(
    provider: Provider,
    kind: ProviderFailureKind,
    message: string,
    options: { status?: number; retryable?: boolean; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "ProviderError";
    this.provider = provider;
    this.kind = kind;
    this.status = options.status;
    this.retryable = options.retryable ?? true;
  }

  get code(): string {
    return `F${this.kind === "timeout" ? 13 : this.kind === "rate_limited" ? 14 : 15}`;
  }
}

export function isProviderError(value: unknown): value is ProviderError {
  return value instanceof ProviderError;
}
