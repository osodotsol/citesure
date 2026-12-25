import { createHmac, randomBytes } from "node:crypto";
import { CITATIONS_PER_RUN } from "./limits";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export type RateLimitEnv = Partial<
  Record<
    "LIVE_RUNS" | "RATE_RUNS_PER_HOUR" | "RATE_CITATIONS_PER_RUN" | "RATE_RUNS_PER_DAY" | "RATE_PARSES_PER_HOUR",
    string
  >
>;

export type RateLimitCode = "LIVE_OFF" | "RATE_DAY" | "RATE_VISITOR" | "RATE_CITATIONS";
export type RateDecision =
  | { allowed: true }
  /** `retryAfterS` is left out when waiting does not help. */
  | { allowed: false; code: RateLimitCode; retryAfterS?: number };

/** A whole number from the environment; anything else keeps the default. */
function limitFrom(value: string | undefined, fallback: number): number {
  return value !== undefined && /^\d{1,9}$/u.test(value.trim()) ? Number(value) : fallback;
}

export function readLimits(env: RateLimitEnv) {
  return {
    live: env.LIVE_RUNS?.trim().toLowerCase() !== "off",
    runsPerHour: limitFrom(env.RATE_RUNS_PER_HOUR, 6),
    citationsPerRun: limitFrom(env.RATE_CITATIONS_PER_RUN, CITATIONS_PER_RUN),
    runsPerDay: limitFrom(env.RATE_RUNS_PER_DAY, 300),
    parsesPerHour: limitFrom(env.RATE_PARSES_PER_HOUR, 30),
  };
}

/**
 * One visitor's address. An IPv6 network (/64) counts as one visitor, because
 * one connection can use any address inside it.
 */
export function visitorAddress(headers: Headers): string {
  // Vercel replaces this header, so a visitor cannot choose its value there.
  const raw = headers.get("x-forwarded-for")?.split(",")[0].trim() || headers.get("x-real-ip")?.trim() || "unknown";
  const ip = raw.replace(/^::ffff:(?=\d+\.)/iu, "").toLowerCase();
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const last = tail ? tail.split(":") : [];
    groups.push(...Array<string>(Math.max(0, 8 - groups.length - last.length)).fill("0"), ...last);
  }
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/u, "")).join(":");
}

/**
 * Limits on live checks, kept in this server process only. A visitor is a hash
 * of their address with a random salt. The salt is never logged or stored, and
 * at 00:00 UTC it is replaced and every count is cleared.
 */
export class RateLimiter {
  private day = -1;
  private salt = randomBytes(32);
  private runsToday = 0;
  /** Times of recent requests, by route and hashed visitor. */
  private readonly recent = new Map<string, number[]>();

  constructor(
    private readonly env: () => RateLimitEnv = () => process.env as RateLimitEnv,
    private readonly now: () => number = Date.now,
  ) {}

  /** Count one run, unless a limit refuses it. A refused run uses up nothing. */
  takeRun(headers: Headers, citations: number): RateDecision {
    const limits = readLimits(this.env());
    const paused = this.paused(limits);
    if (paused) return paused;
    if (citations > limits.citationsPerRun) return { allowed: false, code: "RATE_CITATIONS" };
    const decision = this.takeHourly("run", headers, limits.runsPerHour);
    if (decision.allowed) this.runsToday += 1;
    return decision;
  }

  /** Count one read of a draft. Refused as well while no run could follow it. */
  takeParse(headers: Headers): RateDecision {
    const limits = readLimits(this.env());
    return this.paused(limits) ?? this.takeHourly("parse", headers, limits.parsesPerHour);
  }

  private paused(limits: ReturnType<typeof readLimits>): RateDecision | undefined {
    const now = this.now();
    const day = Math.floor(now / DAY_MS);
    if (day !== this.day) {
      this.day = day;
      this.salt = randomBytes(32);
      this.runsToday = 0;
      this.recent.clear();
    }
    if (!limits.live) return { allowed: false, code: "LIVE_OFF" };
    if (this.runsToday < limits.runsPerDay) return undefined;
    return { allowed: false, code: "RATE_DAY", retryAfterS: Math.ceil(((day + 1) * DAY_MS - now) / 1000) };
  }

  private takeHourly(route: "run" | "parse", headers: Headers, limit: number): RateDecision {
    const now = this.now();
    for (const [key, times] of this.recent) {
      if (times[times.length - 1] <= now - HOUR_MS) this.recent.delete(key);
    }
    const visitor = createHmac("sha256", this.salt).update(visitorAddress(headers)).digest("base64url");
    const key = `${route}:${visitor}`;
    const times = (this.recent.get(key) ?? []).filter((time) => time > now - HOUR_MS);
    if (times.length >= limit) {
      const freeAt = (times[0] ?? now) + HOUR_MS;
      return { allowed: false, code: "RATE_VISITOR", retryAfterS: Math.ceil((freeAt - now) / 1000) };
    }
    this.recent.set(key, [...times, now]);
    return { allowed: true };
  }
}

/** Shared by both routes in this server process. */
export const processRateLimiter = new RateLimiter();
