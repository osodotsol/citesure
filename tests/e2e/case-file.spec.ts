import { expect, test, type Page } from "@playwright/test";

const LOOP_MS = 12_400;
/** Put every part of the loop at the same moment and hold it there. */
const seek = (page: Page, ms: number) =>
  page.evaluate(
    ([time, loop]) => {
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getTiming().duration !== loop) continue;
        animation.pause();
        animation.currentTime = time;
      }
    },
    [ms, LOOP_MS],
  );
/** Opacity of the first element in the stage with this text, including its parents. */
const opacityOf = (page: Page, text: string) =>
  page
    .getByTestId("case-file-stage")
    .getByText(text, { exact: true })
    .first()
    .evaluate((element) => {
      let opacity = 1;
      for (let node: Element | null = element; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
      return opacity;
    });
const LAST = ["Is the paper real?", "Is it cited correctly?", "Does the source back your claim?", "Needs attention"];

test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1280, height: 720 }));

test("the steps appear in order, and the final state holds for 3 seconds", async ({ page }) => {
  await page.goto("/");
  await seek(page, 3_600);
  expect(await opacityOf(page, "In the draft")).toBe(1);
  for (const text of LAST) expect(await opacityOf(page, text), text).toBe(0);
  for (const [ms, shown] of [[6_000, 1], [7_000, 2], [8_000, 3], [8_950, 4]]) {
    await seek(page, ms);
    for (const [index, text] of LAST.entries()) expect(await opacityOf(page, text), `${text} at ${ms}`).toBe(index < shown ? 1 : 0);
  }
  await seek(page, 11_990);
  for (const text of LAST) expect(await opacityOf(page, text), text).toBe(1);
});

test("the loop moves only opacity and transform, repeats, and never shifts the layout", async ({ page }) => {
  await page.goto("/");
  const animations = await page.evaluate((loop) =>
    document
      .getAnimations()
      .filter((animation) => animation.effect?.getTiming().duration === loop)
      .map((animation) => ({
        properties: (animation.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame)),
        repeats: animation.effect!.getTiming().iterations === Infinity,
      })), LOOP_MS);
  expect(animations).toHaveLength(9);
  expect(animations.every(({ repeats }) => repeats)).toBe(true);
  const meta = ["offset", "computedOffset", "easing", "composite"];
  const properties = new Set(animations.flatMap((item) => item.properties).filter((name) => !meta.includes(name)));
  expect([...properties].sort()).toEqual(["opacity", "transform"]);

  const layout = () =>
    page.getByTestId("case-file").evaluate((figure) =>
      [figure, ...figure.querySelectorAll<HTMLElement>("p, div, button")].map((item) =>
        [(item as HTMLElement).offsetTop, (item as HTMLElement).offsetHeight].join(),
      ),
    );
  await seek(page, 0);
  const start = await layout();
  for (const ms of [2_500, 5_000, 9_000, 12_300]) {
    await seek(page, ms);
    expect(await layout()).toEqual(start);
  }
});

test("Pause and Play work from the keyboard", async ({ page }) => {
  await page.goto("/");
  const states = () =>
    page.evaluate((loop) => [...new Set(document.getAnimations().filter((item) => item.effect?.getTiming().duration === loop).map((item) => item.playState))], LOOP_MS);
  await expect.poll(states).toEqual(["running"]);
  await page.getByRole("link", { name: "See the proof" }).focus();
  await page.keyboard.press("Tab");
  const pause = page.getByRole("button", { name: "Pause the animation" });
  await expect(pause).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(states).toEqual(["paused"]);
  const play = page.getByRole("button", { name: "Play the animation" });
  await expect(play).toBeFocused();
  await page.keyboard.press("Space");
  await expect.poll(states).toEqual(["running"]);
});

test("reduced motion shows the final state, still and without a Pause button", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(await page.evaluate((loop) => document.getAnimations().filter((item) => item.effect?.getTiming().duration === loop).length, LOOP_MS)).toBe(0);
  for (const text of ["In the draft", ...LAST, "Contradicted by the abstract"]) expect(await opacityOf(page, text), text).toBe(1);
  await expect(page.getByRole("button", { name: /the animation/u })).toHaveCount(0);
  await expect(page.getByText("Saved result from the planted demo draft. Not a live run.")).toBeVisible();
});

test("screen readers get the whole result as plain text", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("case-file")).toMatchAriaSnapshot(`
    - figure:
      - paragraph: /Sentence in the draft. .+ \\[3\\]\\./
      - paragraph: /Source. .+ \\(\\d{4}\\)/
      - blockquote: /The abstract says. .+/
      - list:
        - listitem: Is the paper real? Yes
        - listitem: Is it cited correctly? Match
        - listitem: Does the source back your claim? Contradicted by the abstract
      - paragraph: "Needs attention: The available text contradicts the claim."
      - text: Saved result from the planted demo draft. Not a live run.
      - button "Pause the animation"
  `);
});

for (const [width, height] of [[1280, 720], [390, 844]]) {
  test(`the case file fits at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const box = (await page.getByTestId("case-file").boundingBox())!;
    const buttons = (await page.getByRole("link", { name: "See it catch" }).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (width > 1000) {
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    } else {
      // On a phone it stacks under the buttons, and all of it fits on one screen.
      expect(box.y).toBeGreaterThan(buttons.y + buttons.height);
      expect(box.height).toBeLessThanOrEqual(height);
    }
  });
}
