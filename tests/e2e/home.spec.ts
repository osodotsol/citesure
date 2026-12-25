import { expect, test, type Locator } from "@playwright/test";
import { readStats } from "../../scripts/lib/stats";

test("landing shows the headline, actions and a labelled sample card", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("CiteSure: check what your citations claim");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Your references are real. But do they say what you claim?",
    }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Check my citations" })).toBeVisible();
  await expect(page.getByText("Checks whether your sources say what you claim")).toHaveCount(0);
  await expect(page.getByTestId("subhead")).toHaveText(
    "Paste a draft. CiteSure checks every citation three ways and shows the evidence behind each answer.",
  );
  const questions = page.locator("#how-it-works");
  await expect(questions.getByRole("heading", { level: 2, name: "Three questions per citation" })).toBeVisible();
  await expect(questions.getByText("We compare the title, first author and year with the record we found.")).toBeVisible();
  for (const question of ["Is the paper real?", "Is it cited correctly?", "Does the source back your claim?"]) {
    await expect(page.getByRole("term").filter({ hasText: question }).first()).toBeVisible();
  }
  await expect(
    page.getByText(
      "We read the abstract, not the full paper, so many results say “review” instead of giving a verdict.",
    ),
  ).toBeVisible();
});

test("the second button opens the saved demo, labelled as not live", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "See it catch 3 planted errors" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByTestId("sample-label")).toContainText("saved results, not a live run");
  await expect(page.getByText(/Planted on purpose: \[2\].+\[3\].+\[4\]/u)).toBeVisible();
});

test("the subhead takes at most two lines at 1280 px", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const lines = await page.getByTestId("subhead").evaluate((text) => text.clientHeight / parseFloat(getComputedStyle(text).lineHeight));
  expect(Math.round(lines)).toBeLessThanOrEqual(2);
});

test("the headline is large and heavy on a wide screen", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  const style = await page.getByRole("heading", { level: 1 }).evaluate((heading) => {
    const { fontSize, fontWeight, fontFamily } = getComputedStyle(heading);
    const lines = Math.round(heading.clientHeight / parseFloat(getComputedStyle(heading).lineHeight));
    return { size: parseFloat(fontSize), weight: Number(fontWeight), fontFamily, lines };
  });
  expect(style.size).toBeGreaterThanOrEqual(64);
  expect(style.size).toBeLessThanOrEqual(68);
  expect([3, 4]).toContain(style.lines);
  const top = async (item: Locator) => (await item.boundingBox())!.y;
  const heading = await top(page.getByRole("heading", { level: 1 }));
  expect(Math.abs(heading - (await top(page.getByTestId("case-file"))))).toBeLessThanOrEqual(2);
  expect(style.weight).toBeGreaterThanOrEqual(700);
  expect(style.fontFamily).toMatch(/Source Serif/u);
});

test("the landing page has corners of at most 6px, no shadows, and one pill: the verdict", async ({ page }) => {
  await page.goto("/");
  const found = await page.locator("main").evaluate((main) =>
    [...main.querySelectorAll("*")].flatMap((element) => {
      const { borderTopLeftRadius, boxShadow } = getComputedStyle(element);
      const rounded = parseFloat(borderTopLeftRadius) > 6;
      return rounded || boxShadow !== "none" ? [element.textContent?.trim()] : [];
    }),
  );
  expect(found).toEqual(["Needs attention"]);
});

test("the landing copy has no em dash and claims no snippets", async ({ page }) => {
  await page.goto("/");
  expect(await page.locator("main").innerText()).not.toMatch(/—|snippet/iu);
});

for (const [width, height] of [[1366, 768], [1280, 720], [390, 844]]) {
  test(`the first screen holds one line of numbers and no small print at ${width}x${height}`, async ({ page }) => {
    const { final, finalDone } = readStats(process.cwd());
    await page.setViewportSize({ width, height });
    await page.goto("/");
    if (finalDone) {
      const [, onTest] = final.rows.find((row) => row.claim === "Fabricated references flagged")!.values;
      await expect(page.getByTestId("measured-line")).toHaveText(
        `On test references we kept aside, CiteSure flagged ${onTest.replace("/", " of ")} made-up ones. See how we measured`,
      );
      await expect(page.getByTestId("measured-line")).toBeInViewport({ ratio: 1 });
      const buttons = (await page.getByRole("link", { name: "See it catch" }).boundingBox())!;
      const line = (await page.getByTestId("measured-line").boundingBox())!;
      expect(line.y).toBeGreaterThanOrEqual(buttons.y + buttons.height);
      expect(line.y - buttons.y - buttons.height).toBeLessThan(40);
    }
    await expect(page.getByText(/^We read the abstract, not the full paper/u)).not.toBeInViewport();
    await expect(page.getByRole("heading", { name: "Three questions per citation" })).not.toBeInViewport();
    await expect(page.getByText("What we measured")).toHaveCount(0);
  });
}

test("the Proof page opens with four results of the final run", async ({ page }) => {
  const { final, finalDone } = readStats(process.cwd());
  await page.goto("/");
  await page.getByRole("link", { name: "See how we measured" }).click();
  await expect(page).toHaveURL(/\/proof$/u);
  test.skip(!finalDone, "no final run");
  const facts = page.getByRole("region", { name: "What we measured" }).getByRole("listitem");
  const pair = (claim: string) => {
    const [dev, onTest] = final.rows.find((row) => row.claim === claim)!.values;
    return `Dev ${dev} Test ${onTest}`;
  };
  await expect(facts).toHaveCount(4);
  for (const [index, claim] of [
    "Fabricated references flagged",
    "Genuine flagged by mistake",
    "Altered flagged for the right reason",
    "AI judge gave the labelled answer",
  ].entries()) {
    await expect(facts.nth(index)).toContainText(pair(claim));
  }
  const before = final.rows.find((row) => row.claim.includes("before one label was changed"))!.values[1];
  await expect(facts.nth(1)).toContainText(`(${before} before one label was changed)`);
  await expect(facts.nth(3)).toContainText("With author-reviewed labels:");
  await expect(facts.nth(3)).toContainText("Judged by gemini-3.5-flash-lite");
});

test("the header and footer are the same on every page, and the old address leads to How it works", async ({ page }) => {
  await page.goto("/about");
  await expect(page).toHaveURL(/\/how-it-works$/u);
  for (const url of ["/", "/check", "/proof", "/how-it-works"]) {
    await page.goto(url);
    const links = page.getByRole("navigation", { name: "Main" }).getByRole("link");
    expect(await links.evaluateAll((all) => all.map((link) => [link.textContent, link.getAttribute("href")]))).toEqual([
      ["How it works", "/how-it-works"],
      ["Proof", "/proof"],
      ["GitHub", "https://github.com/osodotsol/citesure"],
      ["Check a draft", "/check"],
    ]);
    await expect(page.getByRole("contentinfo")).toHaveText(
      "Built for SLAY HACKS 2026 · Source on GitHub · Data from OpenAlex, Crossref and arXiv",
    );
    expect(await page.locator("body").innerText(), url).not.toMatch(/—|snippet|semantic scholar/iu);
  }
});
