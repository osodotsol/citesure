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

describe.each([
  ["light", tokensOf("\n:root")],
  ["dark", tokensOf("\n  :root:not(.light)")],
])("WCAG 2.2 AA contrast, %s", (_name, tokens) => {
  it.each(["foreground", "muted-foreground", "primary", "destructive", "attention", "review", "fine", "couldnt"])(
    "%s text reaches 4.5:1",
    (name) => {
      for (const surface of ["background", "card"]) expect(contrast(tokens[name], tokens[surface])).toBeGreaterThanOrEqual(4.5);
    },
  );
  it.each(["input", "ring"])("the %s line reaches 3:1", (name) => {
    for (const surface of ["background", "card"]) expect(contrast(tokens[name], tokens[surface])).toBeGreaterThanOrEqual(3);
  });
});
