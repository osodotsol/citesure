/**
 * Check evidence/ without keys or network: hashes, the judge's saved replies,
 * every number recomputed from the saved rows, README.md and the claims ledger.
 *
 *   npm run verify                 one line for each step
 *   npm run verify -- --details    also one line for each number
 *
 * Exit code 0 for VERIFY OK, 1 for VERIFY FAILED.
 */
import path from "node:path";
import { verifyEvidence } from "./lib/verify";

globalThis.fetch = () => Promise.reject(new Error("verify must not use the network"));
const root = path.resolve(import.meta.dirname, "..");
const details = process.argv.includes("--details");
process.exitCode = verifyEvidence(root, console.log, { details }) ? 0 : 1;
