import type { Provider } from "@/lib/model";

/** Minimum spacing between requests to the same provider. */
export const PROVIDER_PACING_MS: Record<Provider, number> = {
  openalex: 100,
  crossref: 333,
  s2: 1_100,
  arxiv: 4_000,
};

/** Maximum in-flight requests per provider. */
export const PROVIDER_MAX_CONCURRENT: Record<Provider, number> = {
  openalex: 3,
  crossref: 2,
  s2: 1,
  arxiv: 1,
};

/**
 * Per-provider pacing and concurrency. Each provider has its own queue and
 * slot limit, so one slow provider cannot block the others.
 */
export class Pacer {
  private readonly intervals: Record<Provider, number>;
  private readonly maxConcurrent: Record<Provider, number>;
  private readonly lastCall: Partial<Record<Provider, number>> = {};
  private readonly queues: Partial<Record<Provider, Promise<void>>> = {};
  private readonly active: Record<Provider, number> = {
    openalex: 0,
    crossref: 0,
    s2: 0,
    arxiv: 0,
  };
  private readonly waiters: Record<Provider, (() => void)[]> = {
    openalex: [],
    crossref: [],
    s2: [],
    arxiv: [],
  };

  constructor(
    intervals: Partial<Record<Provider, number>> = {},
    maxConcurrent: Partial<Record<Provider, number>> = {},
  ) {
    this.intervals = {
      openalex: intervals.openalex ?? PROVIDER_PACING_MS.openalex,
      crossref: intervals.crossref ?? PROVIDER_PACING_MS.crossref,
      s2: intervals.s2 ?? PROVIDER_PACING_MS.s2,
      arxiv: intervals.arxiv ?? PROVIDER_PACING_MS.arxiv,
    };
    this.maxConcurrent = {
      openalex: maxConcurrent.openalex ?? PROVIDER_MAX_CONCURRENT.openalex,
      crossref: maxConcurrent.crossref ?? PROVIDER_MAX_CONCURRENT.crossref,
      s2: maxConcurrent.s2 ?? PROVIDER_MAX_CONCURRENT.s2,
      arxiv: maxConcurrent.arxiv ?? PROVIDER_MAX_CONCURRENT.arxiv,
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

  private acquire(provider: Provider): Promise<void> {
    if (this.active[provider] < this.maxConcurrent[provider]) {
      this.active[provider] += 1;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.waiters[provider].push(() => {
        // The slot is transferred to the waiter; active stays unchanged.
        resolve();
      });
    });
  }

  private release(provider: Provider): void {
    const next = this.waiters[provider].shift();
    if (next) {
      next();
    } else {
      this.active[provider] = Math.max(0, this.active[provider] - 1);
    }
  }

  /** Run a provider request inside its concurrency limit and pacing queue. */
  async run<T>(provider: Provider, task: () => Promise<T>): Promise<T> {
    await this.acquire(provider);
    try {
      await this.wait(provider);
      return await task();
    } finally {
      this.release(provider);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
