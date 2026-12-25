import { expect, test, type Page } from "@playwright/test";

const spotlight = (page: Page) => page.getByTestId("hero-spotlight");
const center = async (page: Page) => {
  const box = (await page.getByTestId("hero").boundingBox())!;
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + 60), box };
};

test("the spotlight follows the pointer, takes no clicks and hides when the pointer leaves", async ({ page }) => {
  await page.goto("/");
  await expect(spotlight(page)).toHaveCSS("opacity", "0");
  const { x, y, box } = await center(page);
  // Repeated until the page has hydrated and listens to the pointer.
  await expect(async () => {
    await page.mouse.move(x - 5, y);
    await page.mouse.move(x, y);
    await expect(spotlight(page)).toHaveAttribute("data-active", "true", { timeout: 500 });
  }).toPass();
  await expect
    .poll(() => spotlight(page).evaluate((item) => [item.style.getPropertyValue("--spot-x"), item.style.getPropertyValue("--spot-y")].map(parseFloat)))
    .toEqual([x - box.x, y - box.y]);
  await expect(spotlight(page)).toHaveCSS("opacity", "0.25");
  for (const id of ["hero-grid", "hero-spotlight"]) await expect(page.getByTestId(id)).toHaveCSS("pointer-events", "none");
  await page.mouse.move(x, 5);
  await expect(spotlight(page)).toHaveCSS("opacity", "0");
});

test("reduced motion keeps the still grid and turns the spotlight and lift off", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByTestId("hero-grid")).toBeVisible();
  await expect(spotlight(page)).toBeHidden();
  const { x, y } = await center(page);
  await page.waitForLoadState("networkidle");
  await page.mouse.move(x, y);
  await page.mouse.move(x + 20, y);
  await expect(spotlight(page)).not.toHaveAttribute("data-active");
  await page.goto("/check?sample=transformer&report=1");
  const card = page.getByTestId("check-card-chk_1");
  await card.hover();
  await expect(card).toHaveCSS("translate", "none");
});

test("a touch device gets the still grid only", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/");
  expect(await page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(true);
  await expect(page.getByTestId("hero-grid")).toBeVisible();
  await expect(spotlight(page)).toBeHidden();
  await context.close();
});

test("no hero text has dots behind it, so its contrast is unchanged", async ({ page }) => {
  await page.goto("/");
  const bare = await page.getByTestId("hero").evaluate((hero) => {
    const found: string[] = [];
    const walker = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent?.trim()) continue;
      let node = walker.currentNode.parentElement;
      while (node && node !== hero && /^(?:rgba\(.*, 0\)|transparent)$/u.test(getComputedStyle(node).backgroundColor)) node = node.parentElement;
      if (!node || node === hero) found.push(walker.currentNode.textContent);
    }
    return found;
  });
  expect(bare).toEqual([]);
});

test("result cards and saved-result buttons lift, and links slide an underline in", async ({ page }) => {
  await page.goto("/check?sample=transformer&report=1");
  const card = page.getByTestId("check-card-chk_1");
  await expect(card).toHaveCSS("translate", "none");
  await card.hover();
  await expect(card).toHaveCSS("translate", "0px -1px");
  await expect(card).not.toHaveCSS("box-shadow", "none");

  await page.goto("/check");
  const saved = page.getByRole("button", { name: "Planted errors demo: 3 caught" });
  await saved.hover();
  await expect(saved).toHaveCSS("translate", "0px -1px");

  const link = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Proof" });
  await expect(link).toHaveCSS("background-size", "0px 2px");
  await link.hover();
  await expect(link).toHaveCSS("background-size", "100% 2px");
  // Links inside a sentence keep a line at rest.
  await expect(page.getByRole("link", { name: "Source on GitHub" })).toHaveCSS("background-size", "0px 2px, 100% 1px");
});
