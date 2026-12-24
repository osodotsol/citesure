import { expect, test } from "@playwright/test";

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
  await expect(page.getByText("Paper found?").first()).toBeVisible();
  await expect(
    page.getByText("Checks abstracts and open-access snippets, not paywalled full text. Never judges honesty."),
  ).toBeVisible();
});
