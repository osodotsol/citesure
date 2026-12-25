import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { computeSums, SUMS_FILE, sumProblems, writeSums } from "@/scripts/evidence-sums.mjs";

let dir: string;
const write = (name: string, text: string) => fs.writeFileSync(path.join(dir, name), text);

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "citesure-sums-"));
  write("b.json", "{}");
  write("PROTOCOL-a.txt", "rules");
  write("README.md", "not hashed");
  write(SUMS_FILE, computeSums(dir));
});
afterEach(() => fs.rmSync(dir, { recursive: true }));

describe("evidence sums", () => {
  it("lists json and txt files in the sha256sum format", () => {
    const lines = computeSums(dir).trimEnd().split("\n");
    expect(lines.map((line) => line.replace(/^[0-9a-f]{64} {2}/u, ""))).toEqual(["PROTOCOL-a.txt", "b.json"]);
    expect(lines[1]).toContain("44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a");
    expect(sumProblems(dir)).toEqual([]);
  });

  it("reports changed, missing and unlisted files", () => {
    write("b.json", "{ }");
    write("new.json", "{}");
    fs.rmSync(path.join(dir, "PROTOCOL-a.txt"));
    expect(sumProblems(dir).sort()).toEqual([
      "PROTOCOL-a.txt is listed but missing",
      "b.json has changed",
      "new.json is not listed in SHA256SUMS",
    ]);
  });

  it("covers dated runs in folders, with forward slashes", () => {
    fs.mkdirSync(path.join(dir, "runs", "2026-12-25-abc1234"), { recursive: true });
    write("runs/2026-12-25-abc1234/judge-bench.json", "{}");
    expect(sumProblems(dir)).toEqual(["runs/2026-12-25-abc1234/judge-bench.json is not listed in SHA256SUMS"]);
    expect(writeSums(dir)).toBe(3);
    expect(sumProblems(dir)).toEqual([]);
  });

  it("reports a missing sums file", () => {
    fs.rmSync(path.join(dir, SUMS_FILE));
    expect(sumProblems(dir)).toEqual(["SHA256SUMS is missing"]);
  });

  it("matches the committed evidence folder", () => {
    expect(sumProblems(path.resolve(__dirname, "..", "..", "evidence"))).toEqual([]);
  });
});
