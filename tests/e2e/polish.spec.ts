import { expect, test, type Page } from "@playwright/test";

const spotlight = (page: Page) => page.getByTestId("spotlight");
const spot = (page: Page) =>
  spotlight(page).evaluate((item) => [item.style.getPropertyValue("--spot-x"), item.style.getPropertyValue("--spot-y")].map(parseFloat));

test("the spotlight is under the pointer everywhere on the page, and never takes a click", async ({ page }) => {
  await page.goto("/");
  await expect(spotlight(page)).toHaveCSS("opacity", "0");
  // Repeated until the page has hydrated and listens to the pointer.
  await expect(async () => {
    await page.mouse.move(300, 300);
    await page.mouse.move(305, 300);
    await expect(spotlight(page)).toHaveAttribute("data-active", "true", { timeout: 500 });
  }).toPass();
  await expect(spotlight(page)).toHaveCSS("opacity", "1");
  for (const target of [
    page.getByRole("heading", { level: 1 }),
    page.getByTestId("case-file"),
    page.getByRole("heading", { level: 2, name: "Three questions per citation" }),
    page.getByRole("contentinfo"),
    page.getByRole("banner"),
  ]) {
    await target.scrollIntoViewIfNeeded();
    const box = (await target.boundingBox())!;
    const point = [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
    await page.mouse.move(point[0], point[1]);
    await expect.poll(() => spot(page)).toEqual(point);
    // Nothing between the pointer and the page may hide the glow, except buttons and highlights.
    const covers = await target.evaluate((element) => {
      const found: string[] = [];
      for (let node: Element | null = element; node && node !== document.body; node = node.parentElement) {
        if (getComputedStyle(node).backgroundColor !== "rgba(0, 0, 0, 0)") found.push(node.className);
      }
      return found;
    });
    expect(covers).toEqual([]);
  }
  for (const id of ["dot-grid", "spotlight"]) {
    await expect(page.getByTestId(id)).toHaveCSS("pointer-events", "none");
    const size = (await page.getByTestId(id).boundingBox())!;
    expect(size.height).toBe(page.viewportSize()!.height);
  }
});

test("reduced motion keeps the still grid and turns the spotlight and lift off", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByTestId("dot-grid")).toBeVisible();
  await expect(spotlight(page)).toBeHidden();
  await page.waitForLoadState("networkidle");
  await page.mouse.move(300, 300);
  await page.mouse.move(320, 300);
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
  await expect(page.getByTestId("dot-grid")).toBeVisible();
  await expect(spotlight(page)).toBeHidden();
  await context.close();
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
