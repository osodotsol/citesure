import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: { alias: { "@": root } },
  test: {
    environment: "node",
    // Some tests copy evidence/ or run git, which takes several seconds on a busy computer.
    testTimeout: 20_000,
    include: ["tests/unit/**/*.test.ts", "tests/contract/**/*.test.ts", "lib/**/*.test.ts"],
  },
});
