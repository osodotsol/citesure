import { expect, test } from "@playwright/test";

test("the header shows the mark beside the wordmark", async ({ page }) => {
  await page.goto("/");
  const home = page.getByRole("banner").getByRole("link", { name: "CiteSure home" });
  await expect(home).toHaveText("CiteSure");
  await expect(home.locator("svg")).toBeVisible();
  await expect(home.locator("svg")).toHaveAttribute("aria-hidden", "true");
});

test("the icons and link previews load and are linked from the page", async ({ page, request }) => {
  for (const [path, type] of [
    ["/icon.svg", "image/svg+xml"],
    ["/apple-icon.png", "image/png"],
    ["/opengraph-image", "image/png"],
    ["/twitter-image", "image/png"],
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"], path).toContain(type);
  }
  await page.goto("/");
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", /\/icon\.svg/);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", /\/apple-icon\.png/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/opengraph-image/);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", /\/twitter-image/);
});
