import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { verifyEvidence } from "./verify";

/** Everything `verify` reads. */
const PARTS = ["evidence", "bench/corpus", "docs", "samples", "tests", "README.md", "README.template.md"];
export const TAMPERED_FILE = "evidence/runs/2026-12-25-5567bb1/resolve-bench.json";

/** A temporary copy of what `verify` reads, safe to change. Pictures are left out: verify reads none. */
export function copyForVerify(root: string) {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "citesure-tamper-"));
  const filter = (file: string) => !file.endsWith(".png");
  for (const part of PARTS) fs.cpSync(path.join(root, part), path.join(copy, part), { recursive: true, filter });
  return { root: copy, cleanup: () => fs.rmSync(copy, { recursive: true, force: true }) };
}

/**
 * Change one digit, so the file stays valid JSON and only the checks can notice.
 * It turns the count of fabricated references flagged on the test cases into another one.
 */
export function flipOneByte(file: string): { offset: number; before: string; after: string } {
  const bytes = fs.readFileSync(file);
  const key = Buffer.from('"fabricatedFlaggedCount": ');
  const at = bytes.lastIndexOf(key);
  if (at === -1) throw new Error(`${path.basename(file)} has no count to change`);
  const offset = at + key.length;
  const before = String.fromCharCode(bytes[offset]);
  if (!/\d/u.test(before)) throw new Error("the count is not a number");
  const after = before === "9" ? "8" : String(Number(before) + 1);
  bytes[offset] = after.charCodeAt(0);
  fs.writeFileSync(file, bytes);
  return { offset, before, after };
}

/** True when verify accepts an unchanged copy and refuses the changed one. */
export function tamperCheck(root: string, log: (line: string) => void): boolean {
  const copy = copyForVerify(root);
  try {
    if (!verifyEvidence(copy.root, () => {})) {
      log("TAMPER CHECK FAILED: the evidence does not pass before any change. Run npm run verify.");
      return false;
    }
    const { offset, before, after } = flipOneByte(path.join(copy.root, TAMPERED_FILE));
    log(`Changed one byte in a temporary copy of ${TAMPERED_FILE}: "${before}" became "${after}" at byte ${offset}.`);
    log("");
    const accepted = verifyEvidence(copy.root, log);
    log("");
    log(accepted ? "TAMPER CHECK FAILED: verify accepted a changed file." : "TAMPER CHECK OK: verify refused the changed file, as expected.");
    return !accepted;
  } finally {
    copy.cleanup();
  }
}
