/**
 * Small in-memory LRU cache for public provider data. Never cache user text:
 * keys are provider lookups (DOI/arXiv id/normalized title), values are
 * provider results only.
 */
export class LruCache<T> {
  private readonly store = new Map<string, T>();

  constructor(private readonly capacity: number) {
    if (capacity <= 0) throw new Error("cache capacity must be positive");
  }

  get(key: string): T | undefined {
    const value = this.store.get(key);
    if (value === undefined) return undefined;
    this.store.delete(key);
    this.store.set(key, value);
    return value;
  }

  set(key: string, value: T): void {
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, value);
    while (this.store.size > this.capacity) {
      const oldest = this.store.keys().next();
      if (oldest.done || oldest.value === undefined) break;
      this.store.delete(oldest.value);
    }
  }

  has(key: string): boolean {
    return this.store.has(key);
  }

  get size(): number {
    return this.store.size;
  }
}
