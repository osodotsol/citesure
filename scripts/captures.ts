/**
 * Save what `npm run verify` and `npm run verify:tamper` print, for README.md and
 * JUDGES.md. README.md quotes the first file, so run `npm run stats` afterwards;
 * a capture is written only when the evidence itself is right.
 */
import fs from "node:fs";
import path from "node:path";
import { countStatuses, checkClaims, readClaims } from "./lib/claims";
import { tamperCheck } from "./lib/tamper";
import { verifyEvidence } from "./lib/verify";

const root = path.resolve(import.meta.dirname, "..");
const save = (name: string, lines: string[]) => {
  fs.writeFileSync(path.join(root, "docs", "screenshots", name), `${lines.join("\n")}\n`, "utf8");
  console.log(`wrote docs/screenshots/${name}`);
};

const lines: string[] = [];
if (!verifyEvidence(root, (line) => lines.push(line))) {
  const ledger = readClaims(root);
  console.error(lines.join("\n"), countStatuses(ledger), checkClaims(root, ledger));
  throw new Error("verify failed, so nothing was saved");
}
// Before anything is saved: README.md quotes the first file, so a new one makes it out of date.
const tampered: string[] = [];
if (!tamperCheck(root, (line) => tampered.push(line))) throw new Error("the tamper check failed");
save("11-verify-ok.txt", lines);
save("12-verify-failed-tamper.txt", tampered);
