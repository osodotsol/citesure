import { expect, test } from "@playwright/test";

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
