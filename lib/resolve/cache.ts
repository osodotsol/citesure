import { createHmac, randomBytes } from "node:crypto";

/**
 * Small in-memory LRU cache for public provider data. Never cache user text:
 * values are provider results only. Keys are lookups (DOI, arXiv id or title)
 * that come from a draft's reference list, so only a salted hash of them is held.
 */
export class LruCache<T> {
  private readonly store = new Map<string, T>();

  private readonly salt = randomBytes(32);

  constructor(private readonly capacity: number) {
    if (capacity <= 0) throw new Error("cache capacity must be positive");
  }

  private hash(lookup: string): string {
    return createHmac("sha256", this.salt).update(lookup).digest("base64url");
  }

  get(lookup: string): T | undefined {
    const key = this.hash(lookup);
    const value = this.store.get(key);
    if (value === undefined) return undefined;
    this.store.delete(key);
    this.store.set(key, value);
    return value;
  }

  set(lookup: string, value: T): void {
    const key = this.hash(lookup);
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, value);
    while (this.store.size > this.capacity) {
      const oldest = this.store.keys().next();
      if (oldest.done || oldest.value === undefined) break;
      this.store.delete(oldest.value);
    }
  }

  has(lookup: string): boolean {
    return this.store.has(this.hash(lookup));
  }

  get size(): number {
    return this.store.size;
  }
}
