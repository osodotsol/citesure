import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CheckSchema, type Check } from "@/lib/model";

type Manifest = {
  valid: string[];
  invalid: { file: string; expectedCode: string; why: string }[];
};

const fixturesDir = path.resolve(__dirname, "..", "fixtures");
const manifest: Manifest = JSON.parse(fs.readFileSync(path.join(fixturesDir, "manifest.json"), "utf8"));
const readFixture = (rel: string): unknown => JSON.parse(fs.readFileSync(path.join(fixturesDir, rel), "utf8"));

describe("valid fixtures", () => {
  const checks = manifest.valid.map((file) => ({ file, check: readFixture(file) as Check }));

  it.each(checks)("$file passes CheckSchema", ({ check }) => {
    const result = CheckSchema.safeParse(check);
    expect(result.error?.issues ?? []).toEqual([]);
    expect(result.success).toBe(true);
  });

  it("covers every attention level and every support label", () => {
    const attentions = new Set(checks.map(({ check }) => check.attention).filter(Boolean));
    const labels = new Set(checks.map(({ check }) => check.support.label));
    expect(attentions).toEqual(new Set(["needs_attention", "couldnt_check", "review", "looks_fine"]));
    expect(labels).toEqual(
      new Set(["supported", "partially_supported", "not_confirmed", "contradicted", "cannot_assess"]),
    );
  });
});

describe("invalid fixtures", () => {
  it("has at least 6 invalid fixtures", () => {
    expect(manifest.invalid.length).toBeGreaterThanOrEqual(6);
  });

  it.each(manifest.invalid)("$file fails for $expectedCode ($why)", ({ file, expectedCode }) => {
    const result = CheckSchema.safeParse(readFixture(file));
    expect(result.success).toBe(false);
    const messages = result.success ? [] : result.error.issues.map((i) => i.message);
    expect(messages.join("\n")).toContain(expectedCode);
  });
});
