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

  test(`${path} states exactly what privacy covers`, async ({ page }) => {
    await page.goto(path);
    await expect(
      page.getByText(
        "CiteSure does not store your draft. It is held in memory while the check runs. Not covered: Google may use citing sentences sent to the Gemini free tier; Vercel keeps standard request logs (URL, status) that do not contain your draft.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page.getByText("Titles from your reference list are sent to paper databases")).toBeVisible();
  });
}
