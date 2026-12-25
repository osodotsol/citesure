import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { checkCitations, pasteDraft } from "./helpers";

/** axe-core comes with eslint-config-next, so this adds no dependency. */
const AXE = path.join("node_modules", "axe-core", "axe.min.js");
type AxeResult = { violations: { id: string; nodes: { target: string[]; failureSummary?: string }[] }[] };

async function problems(page: Page) {
  await page.addScriptTag({ path: AXE });
  const { violations } = await page.evaluate(
    () =>
      (window as unknown as { axe: { run: (root: Document, options: object) => Promise<AxeResult> } }).axe.run(document, {
        runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"],
      }),
  );
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => `${node.target.join(" ")} (${node.failureSummary?.split("\n")[1]?.trim()})`).join("; ")}`);
}

const DRAFT = "A claim [1].\n\nReferences\n\n[1] Vaswani, A. (2017). Attention is all you need. NeurIPS.\n[2] ???";
const SCREENS: [string, (page: Page) => Promise<void>][] = [
  ["landing", async (page) => void (await page.goto("/"))],
  ["proof", async (page) => void (await page.goto("/proof"))],
  ["how it works", async (page) => void (await page.goto("/how-it-works"))],
  [
    "proof with all numbers open",
    async (page) => {
      await page.goto("/proof");
      await page.getByText("Show all numbers").click();
      await expect(page.getByRole("region", { name: "Final run", exact: true })).toBeVisible();
    },
  ],
  ["check input with the example", async (page) => void (await page.goto("/check"))],
  [
    "check input with Read more open",
    async (page) => {
      await page.goto("/check");
      await page.getByText("Read more", { exact: true }).click();
      await expect(page.getByText("Reference titles, DOIs and arXiv numbers are searched in paper databases.")).toBeVisible();
    },
  ],
  [
    "check input with an error",
    async (page) => {
      await page.goto("/check");
      await page.getByRole("button", { name: "Clear and paste your own" }).click();
      await checkCitations(page);
      await expect(page.locator("#draft-messages").getByRole("alert")).toBeVisible();
    },
  ],
  [
    "check review with an editor open",
    async (page) => {
      await page.goto("/check");
      await pasteDraft(page, DRAFT);
      await checkCitations(page);
      await page.getByRole("button", { name: "Edit reference 1" }).click();
      await page.getByLabel("Year").fill("x");
      await page.getByRole("button", { name: "Save reference" }).click();
      await expect(page.getByText("Enter a year as a four-digit number.")).toBeVisible();
    },
  ],
  [
    "check running",
    async (page) => {
      await page.route("**/api/runs", () => undefined);
      await page.goto("/check");
      await pasteDraft(page, DRAFT);
      // The unreadable entry [2] stops at the review step.
      await checkCitations(page);
      await page.getByRole("button", { name: "Check 1 citation" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Checking citations" })).toBeVisible();
    },
  ],
  [
    "the report view",
    async (page) => {
      await page.goto("/check?sample=transformer&report=1");
      await page.getByRole("button", { name: "Download PDF" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "CiteSure report" })).toBeVisible();
    },
  ],
  [
    "results with every panel open",
    async (page) => {
      await page.goto("/check?sample=transformer&report=1");
      const cards = page.getByTestId("results-list");
      await cards.locator("details").evaluateAll((all) => all.forEach((item) => void ((item as HTMLDetailsElement).open = true)));
      await cards.getByRole("button", { name: "Choose match" }).first().click();
      await cards.getByRole("button", { name: "Edit reference" }).first().click();
    },
  ],
];

// The site has one light theme. A dark system setting must not change it.
for (const colorScheme of ["light", "dark"] as const) {
  for (const [name, open] of SCREENS) {
    test(`axe finds nothing on ${name}, with a ${colorScheme} system setting`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await open(page);
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(255, 255, 255)");
      expect(await problems(page)).toEqual([]);
    });
  }
}

for (const colorScheme of ["light", "dark"] as const) {
  for (const url of ["/", "/check", "/check?sample=transformer&report=1", "/proof", "/how-it-works"]) {
    test(`every stop of the Tab key on ${url} is visible, in page order, with a ${colorScheme} system setting`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const ring = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement("i"));
        probe.style.color = "var(--ring)";
        const { color } = getComputedStyle(probe);
        probe.remove();
        return color;
      });
      let stops = 0;
      for (; stops < 80; stops += 1) {
        await page.keyboard.press("Tab");
        const stop = await page.evaluate(() => {
          const target = window as unknown as { last?: Element };
          const element = document.activeElement;
          if (!element || element === document.body || element.closest("nextjs-portal")) return null;
          const before = target.last;
          target.last = element;
          const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(element);
          return {
            name: element.outerHTML.slice(0, 120),
            inOrder: !before || Boolean(before.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING),
            outline: `${outlineStyle} ${outlineWidth} ${outlineColor}`,
          };
        });
        if (!stop) break;
        expect(stop, stop.name).toMatchObject({ inOrder: true, outline: `solid 2px ${ring}` });
      }
      expect(stops).toBeGreaterThan(5);
    });
  }
}

test("focus returns to Edit reference after saving and cancelling, and an error names its field", async ({ page }) => {
  await page.goto("/check?sample=transformer&report=1");
  const edit = page.getByTestId("check-card-chk_1").getByRole("button", { name: "Edit reference" });
  const card = page.getByTestId("check-card-chk_1");
  await edit.click();
  await expect(card.getByLabel("Title")).toBeFocused();
  await card.getByLabel("Year").fill("x");
  await card.getByRole("button", { name: "Save reference" }).click();
  await expect(card.getByLabel("Year")).toBeFocused();
  await expect(card.getByLabel("Year")).toHaveAccessibleDescription("Enter a year as a four-digit number.");
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(edit).toBeFocused();
  await edit.click();
  await card.getByRole("button", { name: "Save reference" }).click();
  await expect(edit).toBeFocused();
});

test("axe finds nothing on landing in the middle and at the end of the animation", async ({ page }) => {
  await page.goto("/");
  for (const time of [4_000, 10_000]) {
    await page.evaluate((ms) => {
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getTiming().duration !== 12_400) continue;
        animation.pause();
        animation.currentTime = ms;
      }
    }, time);
    expect(await problems(page)).toEqual([]);
  }
});

test("button borders reach 3:1 and a chosen tile has a dark border", async ({ page }) => {
  await page.goto("/check?sample=transformer&report=1");
  const borderOf = (name: RegExp) =>
    page.getByRole("button", { name }).first().evaluate((button) => getComputedStyle(button).borderTopColor);
  // --input and --foreground; tests/unit/contrast.test.ts checks their contrast.
  expect(await borderOf(/Needs attention$/u)).toBe("rgb(134, 140, 149)");
  expect(await borderOf(/All$/u)).toBe("rgb(21, 23, 26)");
});

test("reduced motion stops transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/check");
  const duration = await page
    .getByRole("button", { name: "Clear and paste your own" })
    .evaluate((button) => parseFloat(getComputedStyle(button).transitionDuration));
  expect(duration).toBeLessThan(0.001);
});

test("each page has its own title", async ({ page }) => {
  const titles: string[] = [];
  for (const url of ["/", "/check", "/proof", "/how-it-works"]) {
    await page.goto(url);
    titles.push(await page.title());
  }
  expect(new Set(titles).size).toBe(4);
});
