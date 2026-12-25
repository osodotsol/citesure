import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..", "..");
const sources = ["app", "components", "lib"].flatMap((folder) =>
  fs
    .readdirSync(path.join(root, folder), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/u.test(file))
    .map((file) => path.join(folder, file)),
);
const filesWith = (pattern: RegExp) =>
  sources.filter((file) => pattern.test(fs.readFileSync(path.join(root, file), "utf8")));

describe("the app keeps no copy of a draft", () => {
  it("scans the real source", () => {
    expect(sources.length).toBeGreaterThan(40);
  });
  it("uses no browser storage and sets no cookies", () => {
    expect(filesWith(/localStorage|sessionStorage|indexedDB|document\.cookie|next\/headers|caches\.open/u)).toEqual([]);
  });
  it("writes no files and has no database", () => {
    expect(filesWith(/writeFile|appendFile|createWriteStream|fs\/promises/u)).toEqual([]);
  });
  it("logs only in the two API routes and their refusal reply", () => {
    expect(filesWith(/console\./u).map((file) => file.replaceAll("\\", "/")).sort()).toEqual([
      "app/api/parse/route.ts",
      "app/api/runs/route.ts",
      "lib/api-response.ts",
    ]);
  });
  it("never renders text as HTML", () => {
    expect(filesWith(/dangerouslySetInnerHTML/u)).toEqual([]);
  });
});
