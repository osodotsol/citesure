/**
 * Take the pictures in docs/screenshots and docs/social-preview.png from the live
 * site. Only saved results are opened, and every call to /api/ is blocked, so no
 * live check runs. Run with `npm run screenshots`, or pass another address.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const site = process.argv[2] ?? "https://citesure-eosin.vercel.app";
const docs = path.join(import.meta.dirname, "..", "docs");
const folder = path.join(docs, "screenshots");
fs.mkdirSync(folder, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const blocked = [];
await context.route("**/api/**", (route) => {
  blocked.push(route.request().url());
  return route.abort();
});

/** @param {string} address */
async function open(address) {
  const page = await context.newPage();
  await page.goto(`${site}${address}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
/** @param {import("@playwright/test").Page} page @param {string} name */
const shoot = (page, name) => page.screenshot({ path: path.join(folder, name) });
/** Bring an element near the top of the window. @param {import("@playwright/test").Locator} target */
const toTop = (target, gap = 24) =>
  target.evaluate((element, space) => window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - space), gap);

const planted = "/check?sample=planted&report=1";
/** @param {string} name @param {number} reference @param {number} [gap] */
async function card(name, reference, gap = 24) {
  const page = await open(planted);
  const target = page.getByTestId(`check-card-chk_${reference}`);
  await target.waitFor();
  await toTop(target, gap);
  await shoot(page, name);
}

await Promise.all([
  open("/").then((page) => shoot(page, "01-landing.png")),
  open("/check").then((page) => shoot(page, "02-check-example.png")),
  open("/check").then(async (page) => {
    const more = page.getByTestId("ai-notice-more");
    await more.locator("summary").click();
    await more.evaluate((element) => element.scrollIntoView({ block: "center" }));
    await shoot(page, "03-consent-read-more.png");
  }),
  open(planted).then(async (page) => {
    await page.getByTestId("check-card-chk_2").waitFor();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shoot(page, "04-results-tiles.png");
  }),
]);
await Promise.all([
  // Higher up, so that the highlighted sentence is in the picture.
  card("05-card-contradicted-evidence.png", 3, -20),
  card("06-card-wrong-year-corrected.png", 2),
  card("07-card-not-found.png", 4),
  open(planted).then(async (page) => {
    await page.evaluate(() => { window.print = () => {}; });
    await page.getByRole("button", { name: "Download PDF" }).click();
    await page.getByRole("heading", { level: 1, name: "CiteSure report" }).waitFor();
    await shoot(page, "08-pdf-report.png");
  }),
  open("/proof").then((page) => shoot(page, "09-proof-summary.png")),
  open("/how-it-works").then((page) => shoot(page, "10-how-it-works.png")),
]);

// GitHub asks for 1280x640. The link preview is 1200x630, so it is centred on white without stretching.
const preview = await context.newPage();
await preview.setViewportSize({ width: 1280, height: 640 });
const address = await open("/").then((page) => page.locator('meta[property="og:image"]').getAttribute("content"));
if (!address) throw new Error("the site has no link preview image");
const image = await context.request.get(address);
if (!image.ok()) throw new Error(`the link preview answered ${image.status()}`);
await preview.setContent(
  `<body style="margin:0;background:#fff;display:grid;place-items:center;height:640px"><img alt="" src="data:image/png;base64,${(await image.body()).toString("base64")}" width="1200" height="630"></body>`,
);
await preview.waitForFunction(() => document.images[0].complete);
await preview.screenshot({ path: path.join(docs, "social-preview.png") });

await browser.close();
if (blocked.length > 0) throw new Error(`pages tried to call ${blocked.join(", ")}`);
console.log("wrote docs/screenshots and docs/social-preview.png");
