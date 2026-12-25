/**
 * Replay the final benchmark run from its saved files, without keys or network,
 * and compare it with the pass rules committed before it. Run with `npm run proof`.
 * Exit code 0 for ALL PASS RULES MET, 1 for PASS RULES NOT MET.
 */
import path from "node:path";
import { proveFinalRun } from "./lib/proof";

globalThis.fetch = () => Promise.reject(new Error("proof must not use the network"));
process.exitCode = proveFinalRun(path.resolve(import.meta.dirname, ".."), console.log) ? 0 : 1;
