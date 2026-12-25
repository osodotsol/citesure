/**
 * Show that `npm run verify` notices a changed result. Works on a temporary copy;
 * the committed evidence is never written. Run with `npm run verify:tamper`.
 * Exit code 0 when verify refused the changed copy.
 */
import path from "node:path";
import { tamperCheck } from "./lib/tamper";

globalThis.fetch = () => Promise.reject(new Error("verify must not use the network"));
process.exitCode = tamperCheck(path.resolve(import.meta.dirname, ".."), console.log) ? 0 : 1;
