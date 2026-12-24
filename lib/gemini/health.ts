export const BREAKER_FAILURES = 3;
export const BREAKER_COOLDOWN_MS = 60_000;
/** After this long, the chain order applies again, so a recovered first choice is used. */
export const LAST_WORKING_MS = 5 * 60_000;

/**
 * What this server process has learned about each model. Holds model names and
 * times only. A model that answers 429 or 503 three times in a row is skipped
 * for 60 seconds; the last model that worked is asked first.
 */
export class ModelHealth {
  private readonly busyStreak = new Map<string, number>();
  private readonly skipUntil = new Map<string, number>();
  private lastWorking?: { model: string; since: number };

  constructor(private readonly now: () => number = Date.now) {}

  isSkipped(model: string): boolean {
    return (this.skipUntil.get(model) ?? 0) > this.now();
  }

  /** The models to try now, in order. Empty when every model is being skipped. */
  order(chain: string[]): string[] {
    const usable = chain.filter((model) => !this.isSkipped(model));
    const last = this.lastWorking;
    if (!last || this.now() - last.since >= LAST_WORKING_MS || !usable.includes(last.model)) {
      return usable;
    }
    return [last.model, ...usable.filter((model) => model !== last.model)];
  }

  recordSuccess(model: string): void {
    this.busyStreak.delete(model);
    // `since` marks when we switched, so a busy period cannot pin a fallback forever.
    const expired =
      this.lastWorking !== undefined && this.now() - this.lastWorking.since >= LAST_WORKING_MS;
    if (this.lastWorking?.model !== model || expired) {
      this.lastWorking = { model, since: this.now() };
    }
  }

  recordFailure(model: string, busy: boolean): void {
    if (!busy) {
      this.busyStreak.delete(model);
      return;
    }
    const streak = (this.busyStreak.get(model) ?? 0) + 1;
    if (streak < BREAKER_FAILURES) {
      this.busyStreak.set(model, streak);
      return;
    }
    this.busyStreak.delete(model);
    this.skipUntil.set(model, this.now() + BREAKER_COOLDOWN_MS);
  }
}

/** Shared by every request this server process handles. */
export const processModelHealth = new ModelHealth();
