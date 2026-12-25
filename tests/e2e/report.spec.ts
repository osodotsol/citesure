import { expect, test } from "@playwright/test";
import { evidenceLine } from "../../components/report-data";
import { readRealSamples } from "../../lib/real-samples";

const planted = readRealSamples().find((item) => item.planted)!;

test("Download PDF opens a report with every card and prints it once", async ({ page }) => {
  await page.addInitScript(() => {
    const target = window as unknown as { printed: string[] };
    target.printed = [];
    // What is on the page at the moment the print dialog opens.
    window.print = () => void target.printed.push(document.querySelector("[data-report]")?.textContent ?? "");
  });
  await page.goto("/check?sample=planted&report=1");
  // A filter on the page must not leave cards out of the report.
  await page.getByRole("button", { name: /Looks fine$/u }).click();
  await page.getByRole("button", { name: "Download PDF" }).click();

  const heading = page.getByRole("heading", { level: 1, name: "CiteSure report" });
  await expect(heading).toBeFocused();
  await expect(page).toHaveTitle("CiteSure report");
  const cards = page.locator('[data-testid^="report-card-"]');
  await expect(cards).toHaveCount(planted.checks.length);
  for (const check of planted.checks) {
    const card = page.getByTestId(`report-card-${check.id}`);
    await expect(card).toContainText(planted.parse.claims.find((claim) => claim.id === check.claimId)!.text);
    await expect(card.getByRole("term")).toHaveText(["Is the paper real?", "Is it cited correctly?", "Does the source back your claim?"]);
    await expect(card.getByRole("heading", { level: 2 })).toHaveCount(1);
    await expect(card.locator("blockquote")).toHaveCount(check.support.quotes.length);
    for (const quote of check.support.quotes) await expect(card).toContainText(quote.text);
  }
  // The suggestion is printed for the reference that differs, and for no other.
  const differing = planted.checks.filter((check) => check.accuracy.status === "differs");
  await expect(page.getByTestId("suggested-text")).toHaveCount(differing.length);
  await expect(page.getByTestId(`report-card-${differing[0].id}`).getByTestId("suggested-text")).toContainText("(2021)");
  await expect(page.getByTestId("report-counts")).toHaveText("5 citations: 3 Needs attention · 0 Review · 2 Looks fine · 0 Couldn’t check");
  await expect(page.getByTestId("report-footer")).toHaveText(`${evidenceLine(planted.checks)} CiteSure does not judge honesty.`);
  await expect(page.locator("[data-report]")).toContainText(planted.label);
  await expect(page.getByTestId("report-partial")).toHaveCount(0);

  const printed = await page.evaluate(() => (window as unknown as { printed: string[] }).printed);
  expect(printed).toHaveLength(1);
  expect(printed[0]).toContain("CiteSure does not judge honesty.");

  await page.getByRole("button", { name: "Back to results" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeFocused();
  await expect(page).toHaveTitle("Check a draft | CiteSure");
});

test("the printed report has no navigation or buttons, and no card is split", async ({ page }) => {
  await page.goto("/check?sample=planted&report=1");
  await page.getByRole("button", { name: "Download PDF" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "CiteSure report" })).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("link")).toHaveCount(0);
  const cards = page.locator('[data-testid^="report-card-"]');
  expect(new Set(await cards.evaluateAll((all) => all.map((card) => getComputedStyle(card).breakInside)))).toEqual(new Set(["avoid"]));
  const family = await page.getByRole("heading", { level: 2 }).first().evaluate((item) => getComputedStyle(item).fontFamily);
  expect(family).toMatch(/Source Serif/u);
});
