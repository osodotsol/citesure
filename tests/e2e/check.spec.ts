import { expect, test } from "@playwright/test";
import { evidenceLine } from "../../components/report-data";
import { getSample } from "../../lib/samples";
import { checkCitations, pasteDraft } from "./helpers";

test("landing → real sample → results", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Check my citations" }).click();
  await expect(page).toHaveURL(/\/check$/);
  await expect(page.getByRole("heading", { level: 1, name: "Check a draft" })).toBeVisible();
  await expect(page.getByRole("button", { name: /fixture/u })).toHaveCount(0);

  await expect(page.getByRole("heading", { level: 2, name: "Or open a saved result (instant)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Planted errors demo: 3 caught" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Real run, 24 Dec 2026: language model tuning passage" })).toBeVisible();
  await page.getByRole("button", { name: "Real run, 24 Dec 2026: protein structure passage" }).click();
  await expect(page.getByTestId("sample-label")).toContainText("saved results, not a live run");
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByText("Most urgent first. Open a card for the evidence.")).toBeVisible();
  await expect(page.getByTestId("sample-label")).toContainText("Sample (real run,");
});

test("fixture sample → results", async ({ page }) => {
  await page.goto("/check?sample=transformer");
  await expect(page.getByRole("heading", { level: 1, name: "Review what we read" })).toBeVisible();
  await expect(page.getByTestId("sample-label")).toContainText("Sample (fixture)");
  await expect(page.getByRole("button", { name: "Check 10 citations" })).toBeVisible();

  await page.getByRole("button", { name: "Check 10 citations" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Checking citations" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible({
    timeout: 15_000,
  });

  await expect(page.getByTestId("sample-label")).toContainText("Sample (fixture)");
  await expect(page.getByTestId("results-list")).toBeVisible();
  await expect(
    page.getByTestId("results-list").locator('[data-testid^="check-card-"]'),
  ).toHaveCount(10);

  // F10 cannot_assess with no error shows no Retry.
  const f10 = page.getByTestId("check-card-chk_8");
  await expect(f10.getByText("Found, but no readable text is available.").first()).toBeVisible();
  await expect(f10.getByRole("button", { name: "Retry", exact: true })).toHaveCount(0);

  // Each answer is an icon and words in one of three tones, never colour alone.
  const questions = ["Is the paper real?", "Is it cited correctly?", "Does the source back your claim?"];
  await expect(f10.getByRole("term")).toHaveText(questions);
  const answersOf = (id: string) =>
    page
      .getByTestId(`check-card-${id}`)
      .locator("[data-tone]")
      .evaluateAll((all) => all.map((item) => [item.textContent, item.getAttribute("data-tone"), item.querySelectorAll("svg").length]));
  expect(await answersOf("chk_1")).toEqual([["Yes", "good", 1], ["Yes", "good", 1], ["Supported", "good", 1]]);
  expect(await answersOf("chk_2")).toEqual([
    ["Not found", "problem", 1],
    ["Nothing to compare", "neutral", 1],
    ["Can’t assess: no text to read", "neutral", 1],
  ]);
  expect((await answersOf("chk_4"))[2]).toEqual(["Contradicted", "problem", 1]);
  expect((await answersOf("chk_5"))[2]).toEqual(["Partly supported", "problem", 1]);
  expect((await answersOf("chk_6"))[2]).toEqual(["Not confirmed", "neutral", 1]);

  // Only the fields that differ are listed, with what the record says.
  await expect(page.getByTestId("check-card-chk_3").getByTestId("differing-fields").getByRole("listitem")).toHaveText([
    /^First author: .+ → record says /u,
    /^Year: .+ → record says \d{4}$/u,
    /^Venue: .+ → record says /u,
  ]);
  await expect(page.getByTestId("check-card-chk_1").getByTestId("differing-fields")).toHaveCount(0);

  // Provenance is one line at the end of the list, not repeated on every card.
  const supported = page.getByTestId("check-card-chk_1");
  await supported.locator("summary").click();
  await expect(supported.locator("blockquote")).toBeVisible();
  await expect(supported.getByRole("link", { name: "View record" })).toBeVisible();
  await expect(supported.getByText("AI judgment")).toBeVisible();
  await expect(page.getByTestId("results-list")).not.toContainText(/Abstract via|Retrieved|Open source|Searched:|Judged by|Not checked:/u);
  await expect(page.getByTestId("evidence-line")).toHaveText(evidenceLine(getSample("transformer").checks));
});

test("the four tiles count the cards and filter them", async ({ page }) => {
  await page.goto("/check?sample=transformer&report=1");
  const tiles = page.getByRole("group", { name: "Show citations by result" });
  const cards = page.getByTestId("results-list").locator('[data-testid^="check-card-"]');
  await expect(tiles.getByRole("button")).toHaveText([/^3\s*Needs attention$/u, /^3\s*Review$/u, /^2\s*Looks fine$/u, /^2\s*Couldn’t check$/u, /^10\s*All$/u]);
  await expect(page.getByLabel("Result type")).toHaveCount(0);
  await expect(tiles.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
  for (const [name, attention, count] of [["Needs attention", "needs_attention", 3], ["Looks fine", "looks_fine", 2]] as const) {
    const tile = tiles.getByRole("button", { name });
    await tile.focus();
    await page.keyboard.press("Enter");
    await expect(tile).toHaveAttribute("aria-pressed", "true");
    await expect(cards).toHaveCount(count);
    expect(await cards.evaluateAll((all) => [...new Set(all.map((card) => card.getAttribute("data-attention")))])).toEqual([attention]);
  }
  await tiles.getByRole("button", { name: "All" }).click();
  await expect(cards).toHaveCount(10);
});

test("evidence is open at first only on a card that needs attention and has a quote", async ({ page }) => {
  await page.goto("/check?sample=planted&report=1");
  const cards = page.getByTestId("results-list").locator('[data-testid^="check-card-"]');
  await expect(cards.first()).toBeVisible();
  const seen = await cards.evaluateAll((all) =>
    all.map((card) => ({
      open: card.querySelector("details")!.open,
      expected: card.getAttribute("data-attention") === "needs_attention" && card.querySelector("blockquote mark") !== null,
    })),
  );
  for (const { open, expected } of seen) expect(open).toBe(expected);
  expect(new Set(seen.map(({ open }) => open)).size).toBe(2);
  // The verdict of the wrong year is filled from the reference and the record.
  await expect(page.getByRole("heading", { level: 3, name: /^Your reference says \d{4}\. The record says \d{4}\.$/u })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "The abstract says the opposite." })).toBeVisible();
});

test("keyboard path through Results", async ({ page }) => {
  await page.goto("/check?sample=transformer&report=1");
  const heading = page.getByRole("heading", { level: 1, name: "Results" });
  await expect(heading).toBeVisible();
  // A page opened directly starts at the top, so the skip link and header come first.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();

  let reachedEvidence = false;
  for (let index = 0; index < 40; index += 1) {
    await page.keyboard.press("Tab");
    const label = await page.evaluate(() => (document.activeElement?.textContent ?? "").trim());
    if (label === "Evidence") {
      reachedEvidence = true;
      break;
    }
  }
  expect(reachedEvidence).toBe(true);
  const firstCard = page
    .getByTestId("results-list")
    .locator('[data-testid^="check-card-"]')
    .first();
  await expect(firstCard.getByText("Needs attention")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(firstCard.getByText("No source text was available to show.")).toBeVisible();

  await page.keyboard.press("Tab"); // Recheck
  await page.keyboard.press("Tab"); // Edit reference
  await page.keyboard.press("Tab"); // Mark reviewed
  const activeLabel = await page.evaluate(() => (document.activeElement?.textContent ?? "").trim());
  expect(activeLabel).toBe("Mark reviewed");
  await page.keyboard.press("Enter");
  await expect(firstCard.getByRole("button", { name: "Reviewed" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("partial fixture shows the partial banner and Retry only when retryable", async ({ page }) => {
  await page.goto("/check?sample=retrieval&report=1");
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByText("3 of 10 couldn’t be checked.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry those" })).toBeVisible();

  const failed = page.getByTestId("check-card-chk_8");
  await expect(failed.getByRole("button", { name: "Retry", exact: true })).toBeVisible();

  const metadataOnly = page.getByTestId("check-card-chk_7");
  await expect(
    metadataOnly.getByRole("button", { name: "Retry", exact: true }),
  ).toHaveCount(0);
});

test("typed draft is parsed through /api/parse and shown in Review", async ({ page }) => {
  await page.goto("/check");
  const draft = [
    "Transformers replace recurrence with self-attention [1].",
    "A missing entry is cited too [9].",
    "",
    "References",
    "",
    "[1] Vaswani, A., Shazeer, N., & Polosukhin, I. (2017). Attention is all you need. Advances in Neural Information Processing Systems. arXiv:1706.03762.",
  ].join("\n");
  await pasteDraft(page, draft);
  await checkCitations(page);

  await expect(page.getByRole("heading", { level: 1, name: "Review what we read" })).toBeVisible();
  await expect(page.getByText("Attention is all you need")).toBeVisible();
  await expect(page.getByText("[9] has no matching reference")).toBeVisible();
  await expect(page.getByRole("button", { name: "Check 1 citation" })).toBeEnabled();
  await expect(page.getByTestId("sample-label")).toHaveCount(0);
});

test("F05 fallback lets the user paste a missing reference list", async ({ page }) => {
  await page.goto("/check");
  await pasteDraft(page, "Transformers replace recurrence with self-attention [1].");
  await checkCitations(page);

  await expect(page.getByRole("heading", { level: 1, name: "Review what we read" })).toBeVisible();
  await expect(page.getByText("F05").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Add the reference list" })).toBeVisible();

  await page
    .getByRole("textbox", { name: "Reference list" })
    .fill(
      "[1] Vaswani, A., Shazeer, N., & Polosukhin, I. (2017). Attention is all you need. Advances in Neural Information Processing Systems. arXiv:1706.03762.",
    );
  await page.getByRole("button", { name: "Use this list" }).click();

  await expect(page.getByText("Attention is all you need")).toBeVisible();
  await expect(page.getByText("F05")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Check 1 citation" })).toBeEnabled();
});

test("a reference list that cannot be sent goes back to the box with the draft and the reason", async ({ page }) => {
  await page.goto("/check");
  await pasteDraft(page, "Transformers replace recurrence with self-attention [1].");
  await checkCitations(page);
  await page.getByRole("textbox", { name: "Reference list" }).fill("[1] Vaswani, A. (2017). Attention is all you need. NeurIPS.");
  await page.route("**/api/parse", (route) => route.abort());
  await page.getByRole("button", { name: "Use this list" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check a draft" })).toBeVisible();
  await expect(page.locator("#draft-messages").getByRole("alert")).toContainText("couldn’t reach the parser");
  await expect(page.getByLabel("Paste your draft, including the reference list.")).toHaveValue(/self-attention \[1\][\s\S]+Attention is all you need/u);
});

test("input blocks empty and over-limit drafts in the browser", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("button", { name: "Clear and paste your own" }).click();
  await checkCitations(page);
  await expect(page.locator("#draft-messages").getByRole("alert")).toHaveText(
    "Paste your draft to begin.",
  );

  await page.getByLabel("Paste your draft, including the reference list.").fill("x".repeat(60_001));
  await checkCitations(page);
  await expect(page.locator("#draft-messages").getByRole("alert")).toContainText(
    "60,000 characters",
  );
});

for (const width of [1440, 1024, 390]) {
  test(`landing, check and results fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const landingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(landingOverflow).toBeLessThanOrEqual(0);

    await page.goto("/check");
    await expect(page.getByRole("button", { name: /^Real run/u }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    await page.goto("/check?sample=transformer&report=1");
    await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
    const resultsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(resultsOverflow).toBeLessThanOrEqual(0);
  });
}
