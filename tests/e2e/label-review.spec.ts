import { expect, test } from "@playwright/test";
import { finalMisses } from "../../components/proof-misses";
import { readStats } from "../../scripts/lib/stats";

test("/proof shows the author's label review with its counts", async ({ page }) => {
  await page.goto("/proof");
  await expect(
    page.getByText(
      "20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification.",
    ),
  ).toBeVisible();
});

test("/how-it-works states exactly what privacy covers, and /proof links to it", async ({ page }) => {
  await page.goto("/proof");
  await page.getByRole("link", { name: "How we handle your draft" }).click();
  await expect(page).toHaveURL(/\/how-it-works#privacy$/u);
  await expect(
    page.getByText(
      "CiteSure does not store your draft. It is held in memory while the check runs. Not covered: Google may use citing sentences sent to the Gemini free tier; Vercel keeps standard request logs (URL, status) that do not contain your draft.",
      { exact: true },
    ),
  ).toBeVisible();
  for (const line of [
    "To Google Gemini: sentences with citations, and a reference only if our code can’t read it. Google may use them.",
    "To paper databases: reference titles, DOIs and arXiv numbers, as search terms.",
    "We ask first: Check stays off until you agree.",
  ]) {
    await expect(page.getByText(line, { exact: true })).toBeVisible();
  }
});

test("/proof shows the final run's misses and tables, and no working run", async ({ page }) => {
  const stats = readStats(process.cwd());
  await page.goto("/proof");
  const misses = finalMisses(process.cwd());
  await expect(page.getByTestId("misses").getByRole("listitem")).toHaveCount(misses.length);
  for (const { id, sentence } of misses) await expect(page.getByRole("listitem").filter({ hasText: id })).toContainText(sentence);
  const limits = page.getByRole("region", { name: "Limits" }).getByRole("listitem");
  expect(await limits.count()).toBeLessThanOrEqual(7);

  const all = page.getByTestId("all-numbers");
  await expect(all.getByRole("table")).toHaveCount(0);
  await all.locator("summary").focus();
  await page.keyboard.press("Enter");
  for (const [name, table] of [["Final run", stats.final], ["Other measurements", stats.whole]] as const) {
    const rows = page.getByRole("region", { name, exact: true }).locator("tbody tr");
    await expect(rows).toHaveCount(table.rows.length);
    expect(await rows.evaluateAll((items) => items.map((row) => [...row.querySelectorAll("th,td")].map((cell) => cell.textContent)))).toEqual(
      table.rows.map((row) => [row.claim, ...row.values]),
    );
  }
  const { tables } = stats.judge.find(({ file }) => file.startsWith("evidence/runs/"))!;
  await expect(all.getByRole("table")).toHaveCount(2 + tables.length);
  for (const { split, labels, correctPerLabel } of tables) {
    const table = page.getByRole("table", { name: `Final run: ${split} cases, ${labels} labels`, exact: true });
    expect(await table.locator("tbody tr td:last-child").allTextContents()).toEqual(Object.values(correctPerLabel));
  }
  const files = await all.getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(new Set(files).size).toBe(files.length);
  expect(files.join()).not.toMatch(/evidence\/(?:judge|resolve)-bench/u);
  await expect(page.getByText(/working run/iu)).toHaveCount(0);
});

test("/proof fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/proof");
  await page.getByText("Show all numbers").click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("/proof shows the judge tables whole on a desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto("/proof");
  await page.getByText("Show all numbers").click();
  const tables = page.getByRole("region", { name: /^Table: / });
  await expect(tables.first()).toBeVisible();
  for (const hidden of await tables.evaluateAll((all) => all.map((box) => box.scrollWidth - box.clientWidth))) {
    expect(hidden).toBeLessThanOrEqual(0);
  }
});
