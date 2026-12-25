import { expect, test, type Page } from "@playwright/test";
import { apaText, suggestedReference } from "../../components/apa-reference";
import { readRealSamples } from "../../lib/real-samples";

const planted = readRealSamples().find((item) => item.planted)!;
const checkOf = (index: number) => {
  const reference = planted.parse.references.find((item) => item.index === index)!;
  return planted.checks.find((check) => check.referenceId === reference.id)!;
};
const block = (page: Page, id: string) => page.getByTestId(`check-card-${id}`).getByTestId("suggested-reference");

test("the wrong year gets a suggestion with the record's year, and Copy works from the keyboard", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/check?sample=planted&report=1");
  const wrongYear = checkOf(2);
  const suggestion = block(page, wrongYear.id);
  await expect(suggestion).toContainText("Suggested reference, built from the record we found. Check it before you use it.");
  await expect(suggestion.getByTestId("suggested-text")).toContainText("(2021)");
  await expect(suggestion.getByTestId("suggested-text")).not.toContainText("2018");

  await expect(suggestion.getByRole("status")).toHaveText("");
  await suggestion.getByRole("button", { name: "Copy suggested reference" }).focus();
  await page.keyboard.press("Enter");
  await expect(suggestion.getByRole("button", { name: "Copied" })).toBeFocused();
  await expect(suggestion.getByRole("status")).toHaveText("Suggested reference copied.");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(apaText(suggestedReference(wrongYear)!));
  await expect(suggestion.getByTestId("suggested-text")).toHaveText(copied);
  await expect(suggestion.getByRole("button", { name: "Copy suggested reference" })).toBeVisible();
});

test("a blocked clipboard says so", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("blocked")) } });
  });
  await page.goto("/check?sample=planted&report=1");
  const suggestion = block(page, checkOf(2).id);
  await suggestion.getByRole("button", { name: "Copy suggested reference" }).click();
  await expect(suggestion.getByRole("status")).toHaveText("Copying was blocked in this browser. Select the text and copy it.");
  await expect(suggestion.getByRole("button", { name: "Copied" })).toHaveCount(0);
});

test("no suggestion when the paper was not found, matches, or has two possible matches", async ({ page }) => {
  await page.goto("/check?sample=planted&report=1");
  await expect(page.getByTestId(`check-card-${checkOf(4).id}`)).toBeVisible();
  await expect(block(page, checkOf(4).id)).toHaveCount(0);
  await expect(page.getByTestId("suggested-reference")).toHaveCount(1);

  await page.goto("/check?sample=transformer&report=1");
  await expect(page.getByTestId("check-card-chk_10")).toContainText("Two possible matches");
  await expect(block(page, "chk_10")).toHaveCount(0);
  await expect(block(page, "chk_3")).toHaveCount(1);
  await expect(page.getByTestId("suggested-reference")).toHaveCount(1);
});
