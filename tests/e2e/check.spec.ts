import { expect, test } from "@playwright/test";

test("landing → real sample → results", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Check my citations" }).click();
  await expect(page).toHaveURL(/\/check$/);
  await expect(page.getByRole("heading", { level: 1, name: "Check a draft" })).toBeVisible();
  await expect(page.getByRole("button", { name: /fixture/u })).toHaveCount(0);

  await page.getByRole("button", { name: /^Sample \(real run, .+\) · Protein structure passage$/u }).click();
  await expect(page.getByTestId("sample-label")).toContainText("saved results, not a live run");
  await page.getByRole("button", { name: /^Check \d+ citations$/u }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByText("the abstract doesn’t mention this detail; check the full text")).toBeVisible();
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
    page.getByText(
      "10 references: 7 found, 1 not found, 1 needs a choice, 1 not checked. 10 citations: 3 need attention, 3 to review, 2 look fine, 2 couldn’t be checked. 1 of the 3 to review: the abstract doesn’t mention this detail; check the full text.",
    ),
  ).toBeVisible();
  await expect(
    page.getByTestId("results-list").locator('[data-testid^="check-card-"]'),
  ).toHaveCount(10);

  // F10 cannot_assess with no error shows no Retry.
  const f10 = page.getByTestId("check-card-chk_8");
  await expect(f10.getByText("Found, but no readable text is available.").first()).toBeVisible();
  await expect(f10.getByRole("button", { name: "Retry", exact: true })).toHaveCount(0);

  // The three results carry the same names on the card, in the filter and on About.
  const questions = ["Is the paper real?", "Is it cited correctly?", "Does the source back your claim?"];
  await expect(f10.locator("dl").last().getByRole("term")).toHaveText(questions);
  const filter = page.getByLabel("Result type");
  await expect(filter.locator("option")).toContainText([questions[0], questions[1]]);
  await filter.selectOption({ label: "Is the paper real? Not found" });
  await expect(page.getByTestId("results-list").locator('[data-testid^="check-card-"]')).toHaveCount(1);
  await expect(page.getByTestId("results-list").getByRole("definition").filter({ hasText: /^Not found/u })).toHaveCount(1);
  await filter.selectOption("all");

  // Evidence panel expands on a card that has a passage.
  const supported = page.getByTestId("check-card-chk_1");
  await supported.locator("summary").click();
  await expect(supported.getByText("Abstract via OpenAlex")).toBeVisible();
  await expect(supported.getByText("Open source")).toBeVisible();
  await expect(supported.getByText("What we didn’t read")).toBeVisible();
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
  await page.keyboard.press("Enter");

  const firstCard = page
    .getByTestId("results-list")
    .locator('[data-testid^="check-card-"]')
    .first();
  await expect(firstCard.getByText("Needs attention")).toBeVisible();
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
  await page.getByLabel("Paste your draft, including the reference list.").fill(draft);
  await page.getByRole("button", { name: "Read my references" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Review what we read" })).toBeVisible();
  await expect(page.getByText("Attention is all you need")).toBeVisible();
  await expect(page.getByText("[9] has no matching reference")).toBeVisible();
  await expect(page.getByRole("button", { name: "Check 1 citation" })).toBeDisabled();
  await expect(page.getByTestId("sample-label")).toHaveCount(0);
});

test("F05 fallback lets the user paste a missing reference list", async ({ page }) => {
  await page.goto("/check");
  await page
    .getByLabel("Paste your draft, including the reference list.")
    .fill("Transformers replace recurrence with self-attention [1].");
  await page.getByRole("button", { name: "Read my references" }).click();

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
  await expect(page.getByRole("button", { name: "Check 1 citation" })).toBeDisabled();
});

test("input blocks empty and over-limit drafts in the browser", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("button", { name: "Read my references" }).click();
  await expect(page.locator("#draft-messages").getByRole("alert")).toHaveText(
    "Paste your draft to begin.",
  );

  await page
    .getByLabel("Paste your draft, including the reference list.")
    .fill("x".repeat(60_001));
  await page.getByRole("button", { name: "Read my references" }).click();
  await expect(page.locator("#draft-messages").getByRole("alert")).toContainText(
    "60,000 characters",
  );
});

for (const width of [1440, 1024, 390]) {
  test(`landing and results fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const landingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(landingOverflow).toBeLessThanOrEqual(0);

    await page.goto("/check?sample=transformer&report=1");
    await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
    const resultsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(resultsOverflow).toBeLessThanOrEqual(0);
  });
}
