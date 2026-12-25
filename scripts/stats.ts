/**
 * Write README.md from README.template.md, with the numbers in evidence/ between
 * the stats markers. Run with `npm run stats`. Edit the template, never README.md.
 */
import fs from "node:fs";
import path from "node:path";
import { renderReadme } from "./lib/stats";

const root = path.resolve(import.meta.dirname, "..");
const template = fs.readFileSync(path.join(root, "README.template.md"), "utf8");
fs.writeFileSync(path.join(root, "README.md"), renderReadme(template, root, new Date().toISOString().slice(0, 10)), "utf8");
console.log("wrote README.md from README.template.md and evidence/");
