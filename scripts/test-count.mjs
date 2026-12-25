/**
 * Run the unit, contract and browser tests and save how many passed in
 * evidence/test-run.json, which README.md reads. Nothing is written when a test
 * fails. Run with `npm run test:count`, then `npm run evidence:sums` and `npm run stats`.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "citesure-tests-"));
/** @param {string} file */
const read = (file) => JSON.parse(fs.readFileSync(path.join(folder, file), "utf8"));
/** @param {string[]} args @param {Record<string, string>} [env] @returns {Promise<void>} */
const run = (args, env = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${args[0]} ended with code ${code}`))));
  });

try {
  // One after the other: together they can overload a computer, and set-up steps then time out.
  await run(["node_modules/vitest/vitest.mjs", "run", "--reporter=default", "--reporter=json", `--outputFile.json=${path.join(folder, "unit.json")}`]);
  await run(["node_modules/@playwright/test/cli.js", "test", "--reporter=line,json"], {
    PLAYWRIGHT_JSON_OUTPUT_NAME: path.join(folder, "e2e.json"),
  });
  const unit = read("unit.json");
  const { stats } = read("e2e.json");
  const result = {
    note: "Written by npm run test:count. Counts of one local run, where every test passed.",
    generatedAt: new Date().toISOString(),
    parentCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
    unitAndContract: { files: unit.testResults.length, passed: unit.numPassedTests, total: unit.numTotalTests },
    browser: { passed: stats.expected, total: stats.expected + stats.unexpected + stats.flaky + stats.skipped },
  };
  fs.writeFileSync(path.join(root, "evidence", "test-run.json"), `${JSON.stringify(result, null, 2)}\n`, "utf8");
  console.log("wrote evidence/test-run.json");
} finally {
  fs.rmSync(folder, { recursive: true, force: true });
}
