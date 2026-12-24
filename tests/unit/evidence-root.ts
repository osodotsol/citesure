import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { computeSums, SUMS_FILE } from "@/scripts/evidence-sums.mjs";

export const repoRoot = path.resolve(__dirname, "..", "..");

/** A temporary copy of everything `verify` and `stats` read, safe to change. */
export function copyEvidenceRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "citesure-evidence-"));
  for (const part of ["evidence", "bench/corpus/refs", "bench/corpus/support", "bench/corpus/abstracts", "docs/LABEL-REVIEW.md", "samples"]) {
    fs.cpSync(path.join(repoRoot, part), path.join(root, part), { recursive: true });
  }
  const evidence = path.join(root, "evidence");
  return {
    root,
    /** Change one evidence file and, unless told not to, update its hash as a careful forger would. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    edit(name: string, change: (json: any) => void, rehash = true) {
      const file = path.join(evidence, name);
      const json = JSON.parse(fs.readFileSync(file, "utf8"));
      change(json);
      fs.writeFileSync(file, JSON.stringify(json));
      if (rehash) fs.writeFileSync(path.join(evidence, SUMS_FILE), computeSums(evidence));
    },
    remove: (name: string) => fs.rmSync(path.join(evidence, name)),
    cleanup: () => fs.rmSync(root, { recursive: true }),
  };
}
