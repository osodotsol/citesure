import { afterEach, describe, expect, it, vi } from "vitest";
import { RateLimiter, readLimits, visitorAddress, type RateLimitEnv } from "@/lib/rate-limit";

const from = (ip: string) => new Headers({ "x-forwarded-for": ip });
const MINUTE = 60_000;
const NOON = Date.UTC(2026, 11, 25, 12);

function setup(env: RateLimitEnv = {}, start = NOON) {
  const clock = { now: start };
  return { clock, env, limiter: new RateLimiter(() => env, () => clock.now) };
}

afterEach(() => vi.restoreAllMocks());

describe("limits from the environment", () => {
  it("has the agreed defaults", () => {
    expect(readLimits({})).toEqual({
      live: true, runsPerHour: 6, citationsPerRun: 40, runsPerDay: 300, parsesPerHour: 30,
    });
  });
  it("reads overrides and ignores values that are not whole numbers", () => {
    expect(
      readLimits({ RATE_RUNS_PER_HOUR: "2", RATE_CITATIONS_PER_RUN: "0", RATE_RUNS_PER_DAY: "-5", RATE_PARSES_PER_HOUR: "many" }),
    ).toMatchObject({ runsPerHour: 2, citationsPerRun: 0, runsPerDay: 300, parsesPerHour: 30 });
    expect(readLimits({ RATE_RUNS_PER_HOUR: "" }).runsPerHour).toBe(6);
  });
  it.each(["off", "OFF", " off "])("LIVE_RUNS=%j turns live runs off", (value) => {
    expect(readLimits({ LIVE_RUNS: value }).live).toBe(false);
  });
  it("stays on for any other value", () => {
    expect(readLimits({ LIVE_RUNS: "on" }).live).toBe(true);
  });
});

describe("runs", () => {
  it("allows 6 in an hour for one visitor, then says how long to wait", () => {
    const { limiter, clock } = setup();
    for (let index = 0; index < 6; index += 1) {
      expect(limiter.takeRun(from("192.0.2.1"), 40)).toEqual({ allowed: true });
      clock.now += MINUTE;
    }
    expect(limiter.takeRun(from("192.0.2.1"), 1)).toEqual({
      allowed: false, code: "RATE_VISITOR", retryAfterS: 54 * 60,
    });
    expect(limiter.takeRun(from("192.0.2.2"), 1)).toEqual({ allowed: true });
  });

  it("frees one run when the oldest is an hour old", () => {
    const { limiter, clock } = setup();
    for (let index = 0; index < 6; index += 1) {
      limiter.takeRun(from("192.0.2.1"), 1);
      clock.now += MINUTE;
    }
    clock.now = NOON + 60 * MINUTE;
    expect(limiter.takeRun(from("192.0.2.1"), 1).allowed).toBe(true);
    expect(limiter.takeRun(from("192.0.2.1"), 1).allowed).toBe(false);
  });

  it("refuses more than 40 citations without using up a run", () => {
    const { limiter } = setup({ RATE_RUNS_PER_HOUR: "1" });
    expect(limiter.takeRun(from("192.0.2.1"), 41)).toEqual({ allowed: false, code: "RATE_CITATIONS" });
    expect(limiter.takeRun(from("192.0.2.1"), 40).allowed).toBe(true);
  });

  it("stops at the daily cap for everyone and starts again at 00:00 UTC", () => {
    const { limiter, clock } = setup({ RATE_RUNS_PER_DAY: "2" }, NOON + 11 * 60 * MINUTE);
    expect(limiter.takeRun(from("192.0.2.1"), 1).allowed).toBe(true);
    expect(limiter.takeRun(from("192.0.2.2"), 1).allowed).toBe(true);
    const refused = { allowed: false, code: "RATE_DAY", retryAfterS: 60 * 60 };
    expect(limiter.takeRun(from("192.0.2.3"), 1)).toEqual(refused);
    // Reading a draft that could not be checked would only waste the visitor's time.
    expect(limiter.takeParse(from("192.0.2.3"))).toEqual(refused);
    clock.now += 60 * MINUTE;
    expect(limiter.takeRun(from("192.0.2.3"), 1).allowed).toBe(true);
  });

  it("caps a day at 300 runs by default", () => {
    const { limiter } = setup();
    let allowed = 0;
    for (let index = 0; index < 310; index += 1) {
      if (limiter.takeRun(from(`198.51.100.${index % 256}`), 1).allowed) allowed += 1;
    }
    expect(allowed).toBe(300);
  });

  it("refuses everything while LIVE_RUNS=off, and obeys a change at once", () => {
    const { limiter, env } = setup({ LIVE_RUNS: "off" });
    expect(limiter.takeRun(from("192.0.2.1"), 1)).toEqual({ allowed: false, code: "LIVE_OFF" });
    expect(limiter.takeParse(from("192.0.2.1"))).toEqual({ allowed: false, code: "LIVE_OFF" });
    env.LIVE_RUNS = undefined;
    expect(limiter.takeRun(from("192.0.2.1"), 1).allowed).toBe(true);
  });
});

describe("reads", () => {
  it("are counted apart from runs", () => {
    const { limiter } = setup({ RATE_PARSES_PER_HOUR: "2", RATE_RUNS_PER_HOUR: "1" });
    expect(limiter.takeParse(from("192.0.2.1")).allowed).toBe(true);
    expect(limiter.takeParse(from("192.0.2.1")).allowed).toBe(true);
    expect(limiter.takeParse(from("192.0.2.1"))).toMatchObject({ allowed: false, code: "RATE_VISITOR" });
    expect(limiter.takeRun(from("192.0.2.1"), 1).allowed).toBe(true);
  });
});

describe("who counts as one visitor", () => {
  it.each([
    ["the first forwarded address", { "x-forwarded-for": "192.0.2.1, 10.0.0.1" }, "192.0.2.1"],
    ["the real-ip header", { "x-real-ip": "192.0.2.9" }, "192.0.2.9"],
    ["no address: everyone shares one count", {}, "unknown"],
    ["an IPv4 address written as IPv6", { "x-forwarded-for": "::ffff:192.0.2.1" }, "192.0.2.1"],
    ["one IPv6 network", { "x-forwarded-for": "2001:db8:0:7:aaaa:bbbb:cccc:dddd" }, "2001:db8:0:7"],
    ["a shortened IPv6 address", { "x-forwarded-for": "2001:DB8::1" }, "2001:db8:0:0"],
    ["the local address", { "x-forwarded-for": "::1" }, "0:0:0:0"],
  ])("%s", (_name, headers, expected) => {
    expect(visitorAddress(new Headers(headers as Record<string, string>))).toBe(expected);
  });
});

describe("what is kept", () => {
  it("holds a salted hash, never the address, and a new salt each day", () => {
    const { limiter, clock } = setup();
    const inside = limiter as unknown as { salt: Buffer; recent: Map<string, number[]> };
    limiter.takeRun(from("192.0.2.1"), 1);
    const [first] = inside.recent.keys();
    const firstSalt = inside.salt;
    expect(first).toMatch(/^run:[\w-]{43}$/u);
    expect(JSON.stringify([...inside.recent])).not.toContain("192.0.2.1");
    clock.now += 24 * 60 * MINUTE;
    limiter.takeRun(from("192.0.2.1"), 1);
    expect([...inside.recent.keys()]).toHaveLength(1);
    expect([...inside.recent.keys()][0]).not.toBe(first);
    expect(inside.salt.equals(firstSalt)).toBe(false);
  });

  it("forgets a visitor after an hour without requests", () => {
    const { limiter, clock } = setup();
    limiter.takeRun(from("192.0.2.1"), 1);
    clock.now += 61 * MINUTE;
    limiter.takeRun(from("192.0.2.2"), 1);
    expect((limiter as unknown as { recent: Map<string, number[]> }).recent.size).toBe(1);
  });
});
