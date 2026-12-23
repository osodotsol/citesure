import { expect, test } from "@playwright/test";

test("home page shows the product name and tagline", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("CiteSure");
  await expect(page.getByRole("heading", { level: 1, name: "CiteSure" })).toBeVisible();
  await expect(
    page.getByText("Your references are real. But do they say what you claim?"),
  ).toBeVisible();
});
