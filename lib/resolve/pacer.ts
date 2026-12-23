import type { Provider } from "@/lib/model";

/** Minimum spacing between requests to the same provider. */
export const PROVIDER_PACING_MS: Record<Provider, number> = {
  openalex: 100,
  crossref: 333,
  s2: 1_100,
  arxiv: 3_000,
};

/**
 * Per-provider pacing. Each provider has its own queue, so one slow provider
 * cannot block the others.
 */
export class Pacer {
  private readonly intervals: Record<Provider, number>;
  private readonly lastCall: Partial<Record<Provider, number>> = {};
  private readonly queues: Partial<Record<Provider, Promise<void>>> = {};

  constructor(intervals: Partial<Record<Provider, number>> = {}) {
    this.intervals = {
      openalex: intervals.openalex ?? PROVIDER_PACING_MS.openalex,
      crossref: intervals.crossref ?? PROVIDER_PACING_MS.crossref,
      s2: intervals.s2 ?? PROVIDER_PACING_MS.s2,
      arxiv: intervals.arxiv ?? PROVIDER_PACING_MS.arxiv,
    };
  }

  /** Resolve when the provider may be called again. */
  wait(provider: Provider, now: () => number = Date.now): Promise<void> {
    const previous = this.queues[provider] ?? Promise.resolve();
    const task = previous.then(async () => {
      const last = this.lastCall[provider];
      const interval = this.intervals[provider];
      if (last !== undefined) {
        const elapsed = now() - last;
        if (elapsed < interval) {
          await sleep(interval - elapsed);
        }
      }
      this.lastCall[provider] = now();
    });
    this.queues[provider] = task.catch(() => undefined);
    return task;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
