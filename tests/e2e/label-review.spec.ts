import { expect, test } from "@playwright/test";
import { readStats } from "../../scripts/lib/stats";

for (const path of ["/proof", "/about"]) {
  test(`${path} shows the author's label review with its counts`, async ({ page }) => {
    await page.goto(path);
    await expect(
      page.getByText(
        "20 cases reviewed by the author (19 agreed, 1 disagreed). Separately, an AI second review agreed with all 20. Not independent third-party verification.",
      ),
    ).toBeVisible();
  });

}

for (const path of ["/proof", "/about", "/check"]) {
  test(`${path} states exactly what privacy covers`, async ({ page }) => {
    await page.goto(path);
    if (path === "/check") await page.getByText("Read more", { exact: true }).click();
    await expect(
      page.getByText(
        "CiteSure does not store your draft. It is held in memory while the check runs. Not covered: Google may use citing sentences sent to the Gemini free tier; Vercel keeps standard request logs (URL, status) that do not contain your draft.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page.getByText("Titles from your reference list are sent to paper databases")).toBeVisible();
  });
}

test("/proof shows every number that npm run stats gives, its misses and its limits", async ({ page }) => {
  const stats = readStats(process.cwd());
  await page.goto("/proof");
  if (!stats.finalDone) await expect(page.getByTestId("final-not-run")).toHaveText("Final benchmark: not yet run.");
  for (const [name, table] of [
    ...(stats.finalDone ? [["Final runs, dev and test cases", stats.final] as const] : []),
    ["Working runs, dev and test cases", stats.working],
    ["Working runs without dev and test cases", stats.whole],
  ] as const) {
    const rows = page.getByRole("region", { name, exact: true }).locator("tbody tr");
    await expect(rows).toHaveCount(table.rows.length);
    expect(await rows.evaluateAll((all) => all.map((row) => [...row.querySelectorAll("th,td")].slice(0, -1).map((cell) => cell.textContent)))).toEqual(
      table.rows.map((row) => [row.claim, ...row.values]),
    );
  }
  for (const { file, tables } of stats.judge) {
    await expect(page.getByText(`${file}, judged by ${tables[0].models.join(", ")}`)).toBeVisible();
    for (const { split, labels, correctPerLabel } of tables) {
      const table = page.getByRole("table", { name: `${file.includes("/runs/") ? "Final" : "Working"} run: ${split} cases, ${labels} labels`, exact: true });
      const correct = await table.locator("tbody tr td:last-child").first().allTextContents();
      expect(correct).toEqual([Object.values(correctPerLabel)[0]]);
    }
  }
  for (const { id } of stats.misses) await expect(page.getByText(id).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "What these numbers do not show" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Known limits" })).toBeVisible();
});

test("/proof fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/proof");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("/proof shows the judge tables whole on a desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto("/proof");
  const tables = page.getByRole("region", { name: /^Table: / });
  await expect(tables.first()).toBeVisible();
  for (const hidden of await tables.evaluateAll((all) => all.map((box) => box.scrollWidth - box.clientWidth))) {
    expect(hidden).toBeLessThanOrEqual(0);
  }
});
