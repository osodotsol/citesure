import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = fs.readFileSync(path.resolve(__dirname, "..", "..", "app", "globals.css"), "utf8").replace(/\r\n/gu, "\n");
const tokensOf = (selector: string) => {
  const block = css.slice(css.indexOf(`${selector} {`)).split("}")[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/gu)].map(([, name, value]) => [name, value]));
};
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (left: string, right: string) => {
  const [dark, light] = [luminance(left), luminance(right)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
};

const tokens = tokensOf("\n:root");
const SURFACES = ["background", "card", "muted", "accent"];
const VERDICTS = ["attention", "review", "fine", "couldnt"];

describe("WCAG 2.2 AA contrast", () => {
  it.each(["foreground", "muted-foreground", "primary", "destructive", ...VERDICTS])("%s text reaches 4.5:1", (name) => {
    for (const surface of SURFACES) expect(contrast(tokens[name], tokens[surface]), surface).toBeGreaterThanOrEqual(4.5);
  });
  it.each(["foreground", "muted-foreground", "primary", "attention", "fine"])("%s text reaches 4.5:1 on the landing backdrop", (name) => {
    for (const surface of ["dot", "glow", "glow-dot"]) expect(contrast(tokens[name], tokens[surface]), surface).toBeGreaterThanOrEqual(4.5);
  });
  it.each([
    ["primary-foreground", "primary"],
    ["secondary-foreground", "secondary"],
    ["mark-foreground", "mark"],
    ["accent-foreground", "accent"],
  ])("%s on %s reaches 4.5:1", (text, surface) => {
    expect(contrast(tokens[text], tokens[surface])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(["input", "ring", ...VERDICTS.map((name) => `${name}-border`)])("the %s line reaches 3:1", (name) => {
    for (const surface of SURFACES) expect(contrast(tokens[name], tokens[surface]), surface).toBeGreaterThanOrEqual(3);
  });
});

describe("one light theme", () => {
  it("has no dark theme, and gradients only in the landing backdrop and the link underline", () => {
    const sources = ["app", "components"].flatMap((folder) =>
      fs
        .readdirSync(path.resolve(__dirname, "..", "..", folder), { recursive: true, encoding: "utf8" })
        .filter((file) => /\.(?:tsx|css)$/u.test(file))
        .map((file) => fs.readFileSync(path.resolve(__dirname, "..", "..", folder, file), "utf8")),
    );
    expect(sources.join("\n")).not.toMatch(/dark:|\.dark\b|prefers-color-scheme/u);
    const gradients = sources.flatMap((source) => source.match(/[\w-]*gradient\([^,]*,/gu) ?? []);
    expect(gradients.sort()).toEqual([
      "linear-gradient(currentColor,",
      "linear-gradient(var(--rest),",
      "radial-gradient(circle 180px at var(--spot-x,",
      "radial-gradient(circle,",
      "radial-gradient(circle,",
    ]);
    expect(tokens.background).toBe("#ffffff");
  });
  it("keeps colours in the tokens", () => {
    const components = fs
      .readdirSync(path.resolve(__dirname, "..", "..", "components"), { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx"))
      .map((file) => fs.readFileSync(path.resolve(__dirname, "..", "..", "components", file), "utf8"));
    expect(components.join("\n")).not.toMatch(/#[0-9a-f]{6}\b|rgba?\(|oklch\(|(?:bg|text|border)-(?:green|red|blue|amber|slate|gray)-\d/iu);
  });
});
