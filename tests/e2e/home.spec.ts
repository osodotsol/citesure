import { expect, test } from "@playwright/test";
import { readStats } from "../../scripts/lib/stats";

test("landing shows the headline, actions and a labelled sample card", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("CiteSure");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Your references are real. But do they say what you claim?",
    }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Check my citations" })).toBeVisible();
  await expect(page.getByText("Checks whether your sources say what you claim", { exact: true })).toBeVisible();
  await expect(page.getByTestId("subhead")).toHaveText(
    "Paste a draft. For each citation, see whether the paper is real, cited correctly, and says what you claim, with the evidence.",
  );
  await expect(page.getByText(/^(Sample \(|Demo draft \()/u).first()).toBeVisible();
  for (const question of ["Is the paper real?", "Is it cited correctly?", "Does the source back your claim?"]) {
    await expect(page.getByRole("term").filter({ hasText: question }).first()).toBeVisible();
  }
  await expect(
    page.getByText(
      "We check the abstract or open-access snippets, not paywalled full text. We judge whether the text supports your sentence, not whether you are honest.",
    ),
  ).toBeVisible();
});

test("the second button opens the saved demo, labelled as not live", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "See it catch 3 planted errors" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByTestId("sample-label")).toContainText("saved results, not a live run");
  await expect(page.getByText(/Planted on purpose: \[2\].+\[3\].+\[4\]/u)).toBeVisible();
});

test("the subhead takes at most two lines at 1280 px", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const lines = await page.getByTestId("subhead").evaluate((text) => text.clientHeight / parseFloat(getComputedStyle(text).lineHeight));
  expect(Math.round(lines)).toBeLessThanOrEqual(2);
});

for (const [width, height] of [[1280, 720], [390, 844]]) {
  test(`the sample card fits above the fold at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const card = page.getByTestId("sample-card");
    const box = (await card.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    for (const text of ["Demo draft (planted errors)", "Card from a sample report", "Your sentence", "The available text contradicts the claim.", "Record found", "View record"]) {
      await expect(page.getByText(text, { exact: true })).toBeInViewport({ ratio: 1 });
    }
  });
}

test("reference details are closed at first and open from the keyboard", async ({ page }) => {
  await page.goto("/");
  const card = page.getByTestId("sample-card");
  await expect(card.getByText("Reference as written")).toBeHidden();
  await expect(card.getByText("Authors:")).toBeHidden();
  const toggle = card.locator("summary", { hasText: "Show reference details" });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(card.getByText("Reference as written")).toBeVisible();
  await expect(card.getByText("Title:")).toBeVisible();
  await expect(card.getByText("Authors:")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(card.getByText("Authors:")).toBeHidden();
});

test("on a desktop the numbers sit directly under the buttons", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const button = (await page.getByRole("link", { name: "See it catch" }).boundingBox())!;
  const strip = (await page.getByRole("region", { name: "What we measured" }).boundingBox())!;
  expect(strip.y - (button.y + button.height)).toBeGreaterThan(0);
  expect(strip.y - (button.y + button.height)).toBeLessThan(60);
});

test("landing strip shows three facts from the final runs, dev and test apart", async ({ page }) => {
  const { final, finalDone } = readStats(process.cwd());
  await page.goto("/");
  const strip = page.getByRole("region", { name: "What we measured" });
  if (!finalDone) {
    await expect(strip).toHaveCount(0);
    return;
  }
  await expect(strip.getByRole("listitem")).toHaveCount(3);
  const shown = await strip.getByText(/^Dev /u).allTextContents();
  const valuesOf = (claim: string) => final.rows.find((row) => row.claim === claim)!.values;
  expect(shown).toEqual(
    [
      "Fabricated references flagged",
      "Altered flagged for the right reason",
      "AI judge gave the labelled answer",
      "The same, using the author’s label where the author disagreed",
    ].map((claim) => `Dev ${valuesOf(claim)[0]} · Test ${valuesOf(claim)[1]}`),
  );
  await strip.getByRole("link", { name: "See the proof" }).click();
  await expect(page).toHaveURL(/\/proof$/u);
});
