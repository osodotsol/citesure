import path from "node:path";
import { sumProblems } from "../evidence-sums.mjs";
import { readEvidence } from "./evidence-numbers";

/** Check the hashes and recompute every headline number. True when all of it holds. */
export function verifyEvidence(root: string, log: (line: string) => void): boolean {
  let ok = true;
  const fail = (line: string) => {
    ok = false;
    log(`FAIL  ${line}`);
  };

  log("Hashes (evidence/SHA256SUMS)");
  const changed = sumProblems(path.join(root, "evidence"));
  for (const problem of changed) fail(problem);
  if (changed.length === 0) log("ok    every evidence file matches its hash");

  const reports = readEvidence(root);
  if (reports.every((report) => report.numbers.length === 0)) fail("no evidence file gives any number");
  for (const { file, status, numbers, problems, notes } of reports) {
    log("");
    log(file);
    if (status === "not_run") {
      // A listed file that has gone missing already failed the hash check.
      log("----  not yet run: missing or marked invalid, so it gives no numbers");
      continue;
    }
    for (const problem of problems) fail(problem);
    for (const { claim, split, value, reported } of numbers) {
      const line = `${split ? `${split}: ` : ""}${claim}: ${value}`;
      if (reported !== null && reported !== value) fail(`${line} (the file says ${reported})`);
      else log(`ok    ${line}${reported === null ? " (computed here, not stored in the file)" : ""}  [${file}]`);
    }
    for (const note of notes) log(`note  ${note}`);
  }

  log("");
  log(ok ? "VERIFY OK" : "VERIFY FAILED");
  return ok;
}
