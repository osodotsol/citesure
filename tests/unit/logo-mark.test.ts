import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { MARK_BRACKETS, MARK_CHECK, MARK_STROKE } from "@/components/logo-mark";

it("draws the same mark in the favicon as in the header", () => {
  const icon = readFileSync("app/icon.svg", "utf8");
  expect(icon).toContain(`d="${MARK_BRACKETS}"`);
  expect(icon).toContain(`d="${MARK_CHECK}"`);
  expect(icon).toContain(`stroke-width="${MARK_STROKE}"`);
});
