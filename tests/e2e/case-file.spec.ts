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
const ALWAYS = ["In the draft", "Is the paper real?", "Is it cited correctly?", "Does the source back your claim?", "Result"];
/** Opacity of the three answers and the verdict, in order. */
const answers = (page: Page) =>
  page.getByTestId("case-file-stage").evaluate((stage) =>
    [...stage.querySelectorAll("[class*='row'], [class*='verdict']")].map((item) => Number(getComputedStyle(item).opacity)),
  );

test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1280, height: 720 }));

test("the steps appear in order, and the final state holds for 3 seconds", async ({ page }) => {
  await page.goto("/");
  await seek(page, 3_600);
  expect(await answers(page)).toEqual([0, 0, 0, 0]);
  for (const [ms, shown] of [[6_000, 1], [7_000, 2], [8_000, 3], [8_950, 4]]) {
    await seek(page, ms);
    expect(await answers(page), `at ${ms}`).toEqual([0, 1, 2, 3].map((index) => (index < shown ? 1 : 0)));
  }
  await seek(page, 11_990);
  expect(await answers(page)).toEqual([1, 1, 1, 1]);
});

for (const width of [1280, 390]) {
  test(`no part of the panel is empty at any moment, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    for (const ms of [0, 1_000, 3_600, 6_500, 9_000, 12_399]) {
      await seek(page, ms);
      for (const text of ALWAYS) expect(await opacityOf(page, text), `${text} at ${ms}`).toBe(1);
      // The largest vertical gap between lines of visible text, down to the panel's bottom edge.
      const gap = await page.getByTestId("case-file-stage").evaluate((stage) => {
        const boxes: DOMRect[] = [];
        const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          let shown = true;
          for (let node = walker.currentNode.parentElement; node && node !== stage; node = node.parentElement) {
            if (Number(getComputedStyle(node).opacity) < 0.05) shown = false;
          }
          if (!shown) continue;
          const range = document.createRange();
          range.selectNodeContents(walker.currentNode);
          boxes.push(...range.getClientRects());
        }
        boxes.sort((a, b) => a.top - b.top);
        const edge = stage.getBoundingClientRect();
        let [bottom, largest] = [edge.top, 0];
        for (const box of boxes) {
          largest = Math.max(largest, box.top - bottom);
          bottom = Math.max(bottom, box.bottom);
        }
        return Math.max(largest, edge.bottom - bottom);
      });
      expect(gap, `gap at ${ms}`).toBeLessThanOrEqual(56);
    }
  });
}

test("the loop changes only opacity, transform and colours, repeats, and never shifts the layout", async ({ page }) => {
  await page.goto("/");
  const animations = await page.evaluate((loop) =>
    document
      .getAnimations()
      .filter((animation) => animation.effect?.getTiming().duration === loop)
      .map((animation) => ({
        properties: (animation.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame)),
        repeats: animation.effect!.getTiming().iterations === Infinity,
      })), LOOP_MS);
  expect(animations).toHaveLength(7);
  expect(animations.every(({ repeats }) => repeats)).toBe(true);
  const meta = ["offset", "computedOffset", "easing", "composite"];
  const properties = new Set(animations.flatMap((item) => item.properties).filter((name) => !meta.includes(name)));
  expect([...properties].sort()).toEqual(["backgroundColor", "opacity", "textDecorationColor", "transform"]);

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
  await page.getByRole("link", { name: "See how we measured" }).focus();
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
  for (const text of [...ALWAYS, "Contradicted", "Needs attention"]) expect(await opacityOf(page, text), text).toBe(1);
  await expect(page.getByRole("button", { name: /the animation/u })).toHaveCount(0);
  await expect(page.getByTestId("case-file")).not.toContainText("Saved result");
});

test("screen readers get the whole result once, with no hidden copy", async ({ page }) => {
  await page.goto("/");
  const figure = page.getByTestId("case-file");
  await expect(figure).toMatchAriaSnapshot(`
    - figure:
      - heading "A real catch from our demo draft" [level=2]
      - paragraph: In the draft
      - paragraph: /.+/
      - paragraph: /In the abstract of .+ \\(\\d{4}\\)/
      - paragraph: /.+/
      - paragraph: Is the paper real? Yes
      - paragraph: Is it cited correctly? Yes
      - paragraph: Does the source back your claim? Contradicted
      - text: Result Needs attention The abstract says the opposite.
      - button "Pause the animation"
  `);
  const [text, hidden] = await figure.evaluate((item) => [
    item.textContent!,
    [...item.querySelectorAll('[aria-hidden="true"]')].map((part) => part.textContent).join(""),
  ]);
  expect(hidden).toBe("");
  for (const once of ["The abstract says the opposite.", "Contradicted", "[3]", "Is the paper real?"]) {
    expect(text.split(once), once).toHaveLength(2);
  }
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
