import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { readEvidence, readFinalRuns } from "./evidence-numbers";
import type { Failure } from "./verify";

export const CLAIMS_FILE = "evidence/claims.json";
export const STATUSES = ["SUPPORTED", "PARTIAL", "UNMEASURED", "NOT_CLAIMED"] as const;

/** A number the claim rests on, named as `npm run stats` names it. */
const NumberSchema = z
  .object({
    file: z.string().describe("Evidence file the number is recomputed from"),
    name: z.string().describe("Name of the row, as in npm run stats"),
    split: z.enum(["dev", "test"]).nullable(),
    value: z.string(),
  })
  .strict();

const ClaimSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/u),
    claim: z.string().min(1),
    status: z.enum(STATUSES),
    evidence: z
      .array(z.string())
      .describe("Paths in this repository. A test is written as path#name of the test"),
    evidenceClass: z
      .enum(["cached_replay", "live_observation", "fixture", "test"])
      .nullable()
      .describe("null when there is no evidence"),
    numbers: z.array(NumberSchema).optional(),
    limits: z.string().min(1),
  })
  .strict();

export const ClaimsSchema = z.object({ note: z.string(), claims: z.array(ClaimSchema).min(1) }).strict();
export type Claims = z.infer<typeof ClaimsSchema>;

/** Throws when the file is missing or does not have the right shape. */
export function readClaims(root: string): Claims {
  const file = path.join(root, CLAIMS_FILE);
  if (!fs.existsSync(file)) throw new Error("is missing");
  const parsed = ClaimsSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8")));
  if (parsed.success) return parsed.data;
  const [{ path: at, message }] = parsed.error.issues;
  throw new Error(`${at.join(".")}: ${message}`);
}

export function countStatuses({ claims }: Claims): Record<(typeof STATUSES)[number], number> {
  const count = (status: string) => claims.filter((item) => item.status === status).length;
  return Object.fromEntries(STATUSES.map((status) => [status, count(status)])) as Record<(typeof STATUSES)[number], number>;
}

/** Counts such as 9/10. A claim may only write one that it also lists under `numbers`. */
const COUNT = /\b\d+\/\d+\b/gu;

/** Missing evidence, tests that do not exist, and numbers that differ from the evidence. */
export function checkClaims(root: string, { claims }: Claims): Failure[] {
  const known = [...readEvidence(root), ...readFinalRuns(root)].flatMap(({ file, numbers }) =>
    numbers.map((item) => ({ ...item, file })),
  );
  const seen = new Set<string>();
  const problems = claims.flatMap(({ id, claim, status, evidence, evidenceClass, numbers = [], limits }) => {
    const found: string[] = [];
    if (seen.has(id)) found.push("appears twice");
    seen.add(id);
    const backed = status === "SUPPORTED" || status === "PARTIAL";
    if (backed && evidence.length === 0) found.push(`is ${status} without evidence`);
    if ((evidence.length === 0) !== (evidenceClass === null)) {
      found.push("needs an evidenceClass exactly when it has evidence");
    }
    for (const item of evidence) {
      const at = item.indexOf("#");
      const [file, name] = at === -1 ? [item, ""] : [item.slice(0, at), item.slice(at + 1)];
      const full = path.join(root, file);
      if (!fs.existsSync(full)) found.push(`${file} does not exist`);
      else if (name && !fs.readFileSync(full, "utf8").includes(name)) found.push(`${file} has no test "${name}"`);
    }
    for (const { file, name, split, value } of numbers) {
      const match = known.find((item) => item.file === file && item.claim === name && item.split === split);
      if (!match) found.push(`${file} gives no number "${name}"`);
      else if (match.value !== value) found.push(`${name} is ${match.value}, not ${value}`);
      if (!evidence.includes(file)) found.push(`${file} is missing from its evidence`);
    }
    for (const count of `${claim} ${limits}`.match(COUNT) ?? []) {
      if (!numbers.some(({ value }) => value === count)) found.push(`writes ${count} without listing it under numbers`);
    }
    return found.map((reason) => `${id}: ${reason}`);
  });
  return problems.map((reason) => ({ file: CLAIMS_FILE, reason }));
}
