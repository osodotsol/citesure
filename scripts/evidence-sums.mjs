/**
 * Write evidence/SHA256SUMS, one line for each .json and .txt file in evidence/ and its folders.
 * The format is the one `sha256sum -c` reads. Run with `npm run evidence:sums`.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const SUMS_FILE = "SHA256SUMS";

/** @param {string} dir */
export function computeSums(dir) {
  return fs
    .readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((name) => name.replaceAll("\\", "/"))
    .filter((name) => /\.(?:json|txt)$/u.test(name))
    .sort()
    .map((name) => {
      const hash = createHash("sha256").update(fs.readFileSync(path.join(dir, name))).digest("hex");
      return `${hash}  ${name}\n`;
    })
    .join("");
}

/**
 * Every changed, missing or unlisted file; empty when the sums match.
 * @param {string} dir
 * @returns {string[]}
 */
export function sumProblems(dir) {
  const file = path.join(dir, SUMS_FILE);
  if (!fs.existsSync(file)) return [`${SUMS_FILE} is missing`];
  /** @param {string} text */
  const read = (text) =>
    new Map(text.split(/\r?\n/u).filter(Boolean).map((line) => [line.slice(66), line.slice(0, 64)]));
  const listed = read(fs.readFileSync(file, "utf8"));
  const actual = read(computeSums(dir));
  return [...new Set([...listed.keys(), ...actual.keys()])].flatMap((name) => {
    if (!actual.has(name)) return [`${name} is listed but missing`];
    if (!listed.has(name)) return [`${name} is not listed in ${SUMS_FILE}`];
    return listed.get(name) === actual.get(name) ? [] : [`${name} has changed`];
  });
}

/**
 * @param {string} dir
 * @returns {number} how many files are listed
 */
export function writeSums(dir) {
  const sums = computeSums(dir);
  fs.writeFileSync(path.join(dir, SUMS_FILE), sums, "utf8");
  return sums.split("\n").length - 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.join(import.meta.dirname, "..", "evidence");
  console.log(`wrote evidence/${SUMS_FILE} (${writeSums(dir)} files)`);
}
