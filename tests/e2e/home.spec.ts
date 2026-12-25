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
  await strip.getByRole("link", { name: "See all results, misses and limits" }).click();
  await expect(page).toHaveURL(/\/proof$/u);
});
