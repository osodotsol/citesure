import { type Page } from "@playwright/test";

/** Replace the example with another draft, the way the page offers it. */
export async function pasteDraft(page: Page, text: string) {
  await page.getByRole("button", { name: "Clear and paste your own" }).click();
  await page.getByLabel("Paste your draft, including the reference list.").fill(text);
}

/** Agree to the notice, then press the one button that sends the draft. */
export async function checkCitations(page: Page) {
  await page.getByLabel("I understand").check();
  await page.getByRole("button", { name: "Check citations" }).click();
}
