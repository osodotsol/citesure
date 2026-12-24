/**
 * Check evidence/ without keys or network: hashes, then every headline number
 * recomputed from the saved rows and the labels in bench/corpus.
 * Run with `npm run verify`. Exit code 0 for VERIFY OK, 1 for VERIFY FAILED.
 */
import path from "node:path";
import { verifyEvidence } from "./lib/verify";

globalThis.fetch = () => Promise.reject(new Error("verify must not use the network"));
const root = path.resolve(import.meta.dirname, "..");
process.exitCode = verifyEvidence(root, console.log) ? 0 : 1;
