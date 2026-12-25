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
  await expect(page.getByRole("link", { name: "See a sample report" })).toBeVisible();
  await expect(page.getByText(/^(Sample \(|Demo draft \()/u).first()).toBeVisible();
  for (const question of ["Is the paper real?", "Is it cited correctly?", "Does the source back your claim?"]) {
    await expect(page.getByRole("term").filter({ hasText: question }).first()).toBeVisible();
  }
  await expect(
    page.getByText("Checks abstracts and open-access snippets, not paywalled full text. Never judges honesty."),
  ).toBeVisible();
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
