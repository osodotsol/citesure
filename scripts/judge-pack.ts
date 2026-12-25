/**
 * Write docs/CiteSure-judge-pack.pdf, a short PDF for judges. The steps come from
 * JUDGES.md, the promise and limits from README.template.md, and every result is
 * recomputed from evidence/. Run with `npm run judge-pack`. Needs Playwright's Chromium.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { missesList, readStats, resultsTable } from "./lib/stats";

const root = path.resolve(import.meta.dirname, "..");
const OUT = "docs/CiteSure-judge-pack.pdf";
const LIVE = "https://citesure-eosin.vercel.app";
const VIDEO = "https://youtu.be/mWIi7nonmlo";
const CODE = "https://github.com/osodotsol/citesure";

const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/gu, "\n");
const readme = read("README.template.md");
const judges = read("JUDGES.md");

/** One match that must exist, so a changed source stops the script instead of leaving a hole. */
function pick(text: string, pattern: RegExp, what: string): string {
  const found = text.match(pattern)?.[1];
  if (!found) throw new Error(`cannot find ${what}`);
  return found.trim();
}
const section = (text: string, heading: string) => {
  const start = text.indexOf(`\n## ${heading}`);
  if (start === -1) throw new Error(`cannot find the section "${heading}"`);
  const end = text.indexOf("\n## ", start + 4);
  return text.slice(start, end === -1 ? undefined : end);
};
const href = (link: string) =>
  link.startsWith("http") ? link : link.startsWith("#") ? `${CODE}${link}` : `${CODE}/blob/main/${link}`;
/** The few Markdown marks these texts use. */
const html = (text: string) =>
  text
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/gu, (_, label: string, link: string) => `<a href="${href(link)}">${label}</a>`)
    .replace(/`([^`]+)`/gu, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/gu, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/gu, "<em>$1</em>");

const promise = pick(readme, /^\*\*(Checks whether .+)\*\*$/mu, "the promise");
const tagline = pick(readme, /^(Your references are real\..+)$/mu, "the tagline");
const audience = pick(readme, /^(Built for students and researchers .+)$/mu, "the audience line");

const steps = [...judges.matchAll(/^## \d+\. (.+)$/gmu)].slice(0, 4).map(([, title], index) => {
  const body = section(judges, `${index + 1}. ${title}`);
  const kept = body.split("\n\n").map((part) => part.trim()).filter((part) => /^(?:Open |You need |\*\*You should see|\*\*Card )/u.test(part));
  const commands = body.match(/```bash\n([\s\S]+?)\n```/u)?.[1];
  if (commands) kept.splice(1, 0, `Run ${commands.split("\n").map((line) => `\`${line}\``).join(", ")}.`);
  if (!kept.some((part) => part.includes("ou should see"))) throw new Error(`step ${index + 1} does not say what to see`);
  return `<li><h3>${html(title)}</h3>${kept.map((part) => `<p>${html(part)}</p>`).join("")}</li>`;
});

const rows = resultsTable(root).split("\n").map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
const [head, , ...body] = rows;
const table = `<table><thead><tr>${head.slice(0, 4).map((cell) => `<th>${html(cell)}</th>`).join("")}</tr></thead><tbody>${body
  .map((cells) => `<tr>${cells.slice(0, 4).map((cell) => `<td>${html(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const receipts = [...new Set(body.map((cells) => cells[4]))].join(" and ");
const misses = missesList(root).split("\n").map((line) => `<li>${html(line.replace(/^- /u, ""))}</li>`).join("");

const limits = section(readme, "Limits and safety").split("\n### ")[0].split("\n").filter((line) => line.startsWith("- "));
if (limits.length !== 5) throw new Error(`README has ${limits.length} limits, not 5`);
const limitItems = limits
  .map((line) => line.slice(2).replace(/ Read its numbers with that in mind:$/u, " Read its numbers with that in mind. [Each change is listed in the README](#limits-and-safety)."))
  .map((line) => `<li>${html(line)}</li>`).join("");

const figure = (file: string) => {
  const image = fs.readFileSync(path.join(root, "docs/screenshots", file)).toString("base64");
  const [, alt, caption] = readme.match(new RegExp(`<img src="docs/screenshots/${file}" alt="([^"]+)"[^>]*>\\n\\n\\*(.+)\\*`, "u")) ?? [];
  if (!caption) throw new Error(`${file} has no caption in the README`);
  return `<figure><img src="data:image/png;base64,${image}" alt="${alt}"><figcaption>${html(caption)}</figcaption></figure>`;
};
const link = (url: string) => `<a href="${url}">${url.replace("https://", "")}</a>`;

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>CiteSure: judge pack</title><style>
  body { font: 9.6pt/1.42 "Segoe UI", Arial, sans-serif; color: #1a1a1a; background: #fff; margin: 0; }
  h1, h2, h3 { font-family: "Source Serif 4", Georgia, serif; line-height: 1.2; break-after: avoid; }
  h1 { font-size: 27pt; margin: 0; display: flex; align-items: center; gap: 9pt; }
  h1 svg { width: 27pt; height: 27pt; }
  h2 { font-size: 14pt; margin: 11pt 0 4pt; } h3 { font-size: 10.8pt; margin: 0 0 2pt; }
  p { margin: 0 0 4pt; } a { color: #166534; }
  .tagline { font: 14pt/1.3 "Source Serif 4", Georgia, serif; margin: 5pt 0; }
  .links a { white-space: nowrap; } .links { font-size: 9.2pt; border-block: 0.75pt solid #ccc; padding: 5pt 0; margin-top: 8pt; }
  ol, ul { margin: 0; padding-left: 15pt; } ol > li { margin-bottom: 7pt; break-inside: avoid; } ul li { margin-bottom: 2.5pt; }
  code { font: 8.6pt Consolas, monospace; background: #f3f3f1; padding: 0 2pt; }
  .page { break-before: page; } .page > h2:first-child { margin-top: 0; }
  figure { margin: 0 0 11pt; display: grid; grid-template-columns: 126mm 1fr; gap: 12pt; break-inside: avoid; }
  /* The pictures are 1440 x 900 with the card in the middle: show the card only. */
  figure img { width: 126mm; height: 114mm; object-fit: cover; box-sizing: border-box; border: 0.75pt solid #ccc; } figcaption { align-self: center; }
  table { border-collapse: collapse; width: 100%; font-size: 8.4pt; line-height: 1.3; } th:first-child { width: 33%; } th, td { text-align: left; vertical-align: top; padding: 2.2pt 6pt 2.2pt 0; border-bottom: 0.5pt solid #ccc; }
  th:nth-child(2), th:nth-child(3), td:nth-child(2), td:nth-child(3) { white-space: nowrap; } tr { break-inside: avoid; }
  .small { font-size: 8.7pt; margin-top: 5pt; } .keep { break-inside: avoid; }
</style></head><body>
<h1>${read("app/icon.svg").replace(/<\?xml[^>]*>/u, "")}CiteSure</h1>
<p class="tagline">${html(tagline)}</p>
<p>${html(promise)}</p>
<p>${html(audience)}</p>
<p class="links"><strong>Live demo:</strong> ${link(LIVE)} (no login) · <strong>Video:</strong> ${link(VIDEO)} · <strong>Code:</strong> ${link(CODE)}</p>
<h2>${html(`Judges: your path in ${pick(judges, /^# For judges: CiteSure in (.+)$/mu, "the length")}`)}</h2>
<ol>${steps.join("")}</ol>
<section class="page"><h2>What a result looks like</h2>${figure("05-card-contradicted-evidence.png")}${figure("06-card-wrong-year-corrected.png")}</section>
<section class="page"><h2>Results of the final run</h2>
${table}
<p class="small">Recomputed from ${html(receipts)}. The rules were committed before the run and set no minimum score. The dev cases were used while building.</p>
<div class="keep"><h3 style="margin-top:7pt">What it got wrong</h3><ul class="small">${misses}</ul></div>
<p class="small"><strong>Labels.</strong> ${html(readStats(root).labels)}</p>
<section class="keep"><h2>How the AI is used</h2>
<p>Gemini does one step: it reads your sentence and the paper's abstract, says whether the abstract backs the sentence, and quotes the words it relied on. Code checks every quote against the abstract. A quote that is not there is dropped, and a verdict left without a quote becomes "Not confirmed". Code also decides whether the paper exists, whether its details match, and which level the card gets. The only other use of Gemini is to split a reference entry that our code cannot read.</p></section>
<section class="keep"><h2>Limits</h2><ul>${limitItems}</ul></section></section>
</body></html>`;

async function main() {
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage();
    await tab.setContent(page, { waitUntil: "load" });
    const pdf = await tab.pdf({
      path: path.join(root, OUT),
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: `<div style="font:7.5pt Arial;color:#555;width:100%;padding:0 15mm;display:flex;justify-content:space-between"><span>Built for SLAY HACKS 2026 · MIT licence</span><span class="pageNumber"></span></div>`,
      margin: { top: "13mm", bottom: "15mm", left: "15mm", right: "15mm" },
    });
    console.log(`wrote ${OUT} (${pdf.toString("latin1").match(/\/Type\s*\/Page\b(?!s)/gu)?.length} pages)`);
  } finally {
    await browser.close();
  }
}
void main();
