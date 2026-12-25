import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { checkCitations, pasteDraft } from "./helpers";

/** Mocked live mode: the real page and parser, with a hand-driven /api/runs stream. */
type MockRun = { body: { checks: { id: string; claimId: string; referenceId: string; chosenCandidateId?: string }[]; references: { id: string; year?: number }[]; aiNoticeAccepted: boolean }; aborted: boolean };
type MockWindow = Window & {
  mockRuns: (MockRun & { send: (event: unknown) => void; close: () => void })[];
};

const fixture = (name: string) =>
  JSON.parse(fs.readFileSync(path.join("tests", "fixtures", "valid", `${name}.json`), "utf8"));
const looksFine = { ...fixture("check-looks-fine") };
looksFine.judgeModel = looksFine.support.model;
const notConfirmed = fixture("check-review-not-confirmed");
const ambiguous = fixture("check-review-ambiguous");
const lookupFailed = fixture("check-couldnt-check-lookup-failed");

const DRAFT = [
  "Transformers replace recurrence with self-attention [1].",
  "Pre-training improves many language tasks [1, 2].",
  "",
  "References",
  "",
  "[1] Vaswani, A., Shazeer, N., & Polosukhin, I. (2017). Attention is all you need. Advances in Neural Information Processing Systems. arXiv:1706.03762.",
  "[2] Devlin, J., Chang, M.-W., Lee, K., & Toutanova, K. (2019). BERT: Pre-training of deep bidirectional transformers for language understanding. Proceedings of NAACL-HLT. arXiv:1810.04805.",
].join("\n");

async function openDraft(page: Page) {
  await page.addInitScript(() => {
    const target = window as unknown as MockWindow;
    target.mockRuns = [];
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      if (input !== "/api/runs") return realFetch(input, init);
      const encoder = new TextEncoder();
      let controller!: ReadableStreamDefaultController<Uint8Array>;
      const stream = new ReadableStream<Uint8Array>({ start: (value) => void (controller = value) });
      const run = {
        body: JSON.parse(String(init?.body)),
        aborted: false,
        send: (event: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)),
        close: () => controller.close(),
      };
      init?.signal?.addEventListener("abort", () => {
        run.aborted = true;
        controller.error(new DOMException("Aborted", "AbortError"));
      });
      target.mockRuns.push(run);
      return new Response(stream, { status: 200 });
    };
  });
  await page.goto("/check");
  await pasteDraft(page, DRAFT);
}
async function startRun(page: Page) {
  await openDraft(page);
  await checkCitations(page);
  await expect(page.getByRole("heading", { level: 1, name: "Checking citations" })).toBeVisible();
}
const runs = (page: Page): Promise<MockRun[]> =>
  page.evaluate(() => (window as unknown as MockWindow).mockRuns.map(({ body, aborted }) => ({ body, aborted })));
async function send(page: Page, run: number, event: unknown) {
  await expect.poll(async () => (await runs(page)).length).toBeGreaterThan(run);
  await page.evaluate(([index, value]) => (window as unknown as MockWindow).mockRuns[index as number].send(value), [run, event]);
}
const close = (page: Page, run: number) =>
  page.evaluate((index) => (window as unknown as MockWindow).mockRuns[index].close(), run);
/** Answer check `id` with a fixture's result. */
async function answer(page: Page, run: number, id: string, check: object) {
  await expect.poll(async () => (await runs(page)).length).toBeGreaterThan(run);
  const item = (await runs(page))[run].body.checks.find((candidate) => candidate.id === id)!;
  await send(page, run, { type: "check_done", check: { ...check, id, claimId: item.claimId, referenceId: item.referenceId } });
}
const runDone = {
  type: "run_done",
  summary: {
    total: 3, durationMs: 1, partial: false,
    byAttention: { needs_attention: 0, couldnt_check: 0, review: 0, looks_fine: 3 },
    byIdentity: { found: 3, ambiguous: 0, not_found: 0, lookup_failed: 0, not_checked: 0 },
  },
};

const NOTICE = "Because we use Gemini’s free tier, Google may use your citation sentences. Don’t paste confidential work.";

test("nothing can run until the Gemini notice is accepted", async ({ page }) => {
  const reads: string[] = [];
  page.on("request", (request) => void (request.url().endsWith("/api/parse") && reads.push(request.url())));
  await openDraft(page);
  const box = page.getByLabel("I understand");
  const check = page.getByRole("button", { name: "Check citations" });
  await expect(page.getByText(NOTICE)).toBeVisible();
  await expect(box).not.toBeChecked();
  await expect(box).toHaveAttribute("required", "");
  await expect(check).toBeDisabled();
  await expect(page.getByText("Tick the box first.")).toBeVisible();
  await check.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  expect([reads, await runs(page)]).toEqual([[], []]);
  await box.check();
  await expect(check).toBeEnabled();
  await expect(page.getByText("Results appear as each citation is checked.")).toBeVisible();
  await box.uncheck();
  await expect(check).toBeDisabled();
});

test("the notice, Read more, the box, the button and the helper come in that order", async ({ page }) => {
  await page.goto("/check");
  const tops = await Promise.all(
    [
      page.getByText(NOTICE),
      page.getByText("Read more", { exact: true }),
      page.getByLabel("I understand"),
      page.getByRole("button", { name: "Check citations" }),
      page.getByText("Tick the box first."),
    ].map(async (item) => (await item.boundingBox())!.y),
  );
  expect(tops).toEqual([...tops].sort((left, right) => left - right));
});

test("Read more is closed at first, opens and closes with the keyboard, and has three lines", async ({ page }) => {
  await page.goto("/check");
  await expect(page.getByText(NOTICE)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const more = page.getByTestId("ai-notice-more");
  const lines = more.locator("p");
  await expect(lines.first()).toBeHidden();

  await page.getByLabel("Paste your draft, including the reference list.").focus();
  await page.keyboard.press("Tab");
  await expect(more.locator("summary")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(lines).toHaveText([
    "Gemini only gets the sentences that have citations, plus any reference our code can’t read, never your whole draft.",
    "Reference titles, DOIs and arXiv numbers are searched in paper databases.",
    "We don’t store your draft. Details on How it works.",
  ]);
  await expect(lines.first()).toBeVisible();
  await expect(more.getByRole("link", { name: "How it works" })).toHaveAttribute("href", "/how-it-works#privacy");
  await page.keyboard.press("Space");
  await expect(lines.first()).toBeHidden();
});

test("live run streams cards, groups references, names the judge and stores nothing", async ({ page }) => {
  const addresses: string[] = [];
  page.on("request", (request) => void addresses.push(decodeURIComponent(request.url())));
  await startRun(page);
  await expect(page.getByTestId("sample-label")).toHaveCount(0);
  expect((await runs(page))[0].body.aiNoticeAccepted).toBe(true);
  await send(page, 0, { type: "run_started", runId: "run_1", total: 3 });
  await expect(page.getByText("Checking claims (0/3)")).toBeVisible();
  await answer(page, 0, "chk_1", looksFine);
  await expect(page.getByTestId("check-card-chk_1")).toBeVisible();
  await expect(page.getByText("Checking claims (1/3)")).toBeVisible();

  await answer(page, 0, "chk_2", notConfirmed);
  await expect(page.getByText("1 of 2 references checked so far.")).toBeVisible();
  await answer(page, 0, "chk_3", notConfirmed);
  await send(page, 0, runDone);
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();

  const group = page.getByTestId("claim-group-clm_2");
  await expect(group.locator('[data-testid^="check-card-"]')).toHaveCount(2);
  await expect(group.getByText("None of these references backs this sentence")).toBeVisible();
  await expect(page.getByTestId("evidence-line")).toContainText(`Judged by ${looksFine.support.model}.`);

  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie);
  expect(stored).not.toMatch(/Transformers|Vaswani|Pre-training/u);
  expect(addresses.some((url) => url.endsWith("/api/parse"))).toBe(true);
  expect(addresses.join("\n")).not.toMatch(/Transformers|Vaswani|Pre-training/u);
});

test("cancel keeps finished cards and resume sends only the rest", async ({ page }) => {
  await startRun(page);
  await answer(page, 0, "chk_1", looksFine);
  await expect(page.getByTestId("check-card-chk_1")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Stopped: 1 of 3 checked.")).toBeVisible();
  expect((await runs(page))[0].aborted).toBe(true);

  await page.getByRole("button", { name: "Resume remaining" }).click();
  await expect(page.getByText("Checking claims (0/2)")).toBeVisible();
  await answer(page, 1, "chk_2", looksFine);
  expect((await runs(page))[1].body.checks.map((check) => check.id)).toEqual(["chk_2", "chk_3"]);
  await answer(page, 1, "chk_3", looksFine);
  await send(page, 1, runDone);
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Resume remaining" })).toHaveCount(0);
});

test("a dropped connection continues once with the unfinished checks", async ({ page }) => {
  await startRun(page);
  await answer(page, 0, "chk_2", looksFine);
  await close(page, 0);
  await answer(page, 1, "chk_1", looksFine);
  expect((await runs(page))[1].body.checks.map((check) => check.id)).toEqual(["chk_1", "chk_3"]);
  await close(page, 1);
  await expect(page.getByText("The connection dropped. Results so far are kept.")).toBeVisible();
  await expect(page.getByText("Not finished: 2 of 3 checked.")).toBeVisible();
  expect(await runs(page)).toHaveLength(2);
});

test("retry, recheck and choose match rerun only the checks they affect", async ({ page }) => {
  await startRun(page);
  await answer(page, 0, "chk_1", ambiguous);
  await answer(page, 0, "chk_2", ambiguous);
  await answer(page, 0, "chk_3", lookupFailed);
  await send(page, 0, runDone);

  // Retry one failed check.
  const failed = page.getByTestId("check-card-chk_3");
  await failed.getByRole("button", { name: "Retry", exact: true }).click();
  await answer(page, 1, "chk_3", looksFine);
  await send(page, 1, runDone);
  expect((await runs(page))[1].body.checks.map((check) => check.id)).toEqual(["chk_3"]);
  await expect(failed).toHaveAttribute("data-attention", "looks_fine");

  // Recheck gives another result: the card says so (F19).
  // While it runs, no other card can start a choice that would interrupt it.
  const choose = page.getByTestId("check-card-chk_1").getByRole("button", { name: "Choose match" });
  await expect(choose).toBeEnabled();
  await failed.getByRole("button", { name: "Recheck" }).click();
  await expect(choose).toBeDisabled();
  await answer(page, 2, "chk_3", notConfirmed);
  await send(page, 2, runDone);
  await expect(failed.getByText("Result changed on recheck.")).toBeVisible();

  // Choosing a paper applies to both sentences that cite reference 1 (R8).
  const first = page.getByTestId("check-card-chk_1");
  await first.getByRole("button", { name: "Choose match" }).click();
  await first.getByRole("button", { name: "Choose this match" }).first().click();
  await expect.poll(async () => (await runs(page)).length).toBe(4);
  expect((await runs(page))[3].body.checks).toMatchObject([
    { id: "chk_1", chosenCandidateId: ambiguous.candidates[0].id },
    { id: "chk_2", chosenCandidateId: ambiguous.candidates[0].id },
  ]);
});

test("editing a reference reruns every check that cites it, with the new details", async ({ page }) => {
  await startRun(page);
  for (const id of ["chk_1", "chk_2", "chk_3"]) await answer(page, 0, id, notConfirmed);
  await send(page, 0, runDone);

  const card = page.getByTestId("check-card-chk_1");
  await card.getByRole("button", { name: "Edit reference" }).click();
  await card.getByLabel("Year").fill("2018");
  await card.getByRole("button", { name: "Save reference" }).click();
  await answer(page, 1, "chk_1", looksFine);
  await answer(page, 1, "chk_2", looksFine);
  await send(page, 1, runDone);

  const { body } = (await runs(page))[1];
  expect(body.checks.map((check) => check.id)).toEqual(["chk_1", "chk_2"]);
  expect(body.references).toMatchObject([{ id: "ref_1", year: 2018 }]);
  await expect(card).toHaveAttribute("data-attention", "looks_fine");
  await expect(page.getByText("Result changed on recheck.")).toHaveCount(0);
});

const PAUSED = "Live checks are paused to protect the free quota. Open the saved sample or try later.";
const refusal = { status: 429, json: { error: { code: "LIVE_OFF", message: PAUSED } } };

test("a refused read shows the paused card and keeps the draft", async ({ page }) => {
  await page.route("**/api/parse", (route) => route.fulfill(refusal));
  await page.goto("/check");
  const box = page.getByLabel("Paste your draft, including the reference list.");
  await pasteDraft(page, DRAFT);
  await checkCitations(page);
  await expect(page.getByTestId("live-paused")).toContainText(PAUSED);
  await expect(box).toHaveValue(DRAFT);

  const opened = page.waitForEvent("popup");
  await page.getByTestId("live-paused").getByRole("link", { name: "Open the saved sample" }).click();
  await expect((await opened).getByTestId("sample-label")).toContainText("saved results, not a live run");
});

test("a refused run shows the paused card and offers the rest again", async ({ page }) => {
  await page.route("**/api/runs", (route) => route.fulfill(refusal));
  await page.goto("/check");
  await pasteDraft(page, DRAFT);
  await checkCitations(page);
  await expect(page.getByTestId("live-paused")).toContainText(PAUSED);
  await expect(page.getByText("Not finished: 0 of 3 checked.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Resume remaining" })).toBeVisible();
});

test("F20: a blocked download copies the report instead, and says when that fails too", async ({ page }) => {
  await page.addInitScript(() => {
    URL.createObjectURL = () => {
      throw new Error("blocked");
    };
    const target = window as unknown as { copied: string[]; copyBlocked: boolean };
    target.copied = [];
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          if (target.copyBlocked) throw new Error("blocked");
          target.copied.push(text);
        },
      },
    });
  });
  await startRun(page);
  await answer(page, 0, "chk_1", looksFine);
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Download data (JSON)" }).click();
  await expect(page.getByText("Download blocked; copied instead.")).toBeVisible();
  const [report] = await page.evaluate(() => (window as unknown as { copied: string[] }).copied);
  expect(JSON.parse(report)).toMatchObject({
    partial: true,
    partialReasons: ["The run was cancelled: 1 of 3 citations have a result."],
  });

  await page.evaluate(() => void ((window as unknown as { copyBlocked: boolean }).copyBlocked = true));
  await page.getByRole("button", { name: "Download data (JSON)" }).click();
  await expect(page.getByText("Nothing was exported.")).toBeVisible();
});

test("a cancelled run downloads a report marked partial", async ({ page }) => {
  await startRun(page);
  await answer(page, 0, "chk_1", looksFine);
  await page.getByRole("button", { name: "Cancel" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download data (JSON)" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("citesure-partial-report.json");
  const data = JSON.parse(fs.readFileSync(await file.path(), "utf8"));
  expect(data.note).toContain("Full text not checked.");
  expect(data.checks).toHaveLength(1);

  // The PDF view says it too.
  await page.getByRole("button", { name: "Download PDF" }).click();
  await expect(page.getByTestId("report-partial")).toHaveText(
    "Partial report. The run was cancelled: 1 of 3 citations have a result.",
  );
  await expect(page).toHaveTitle("CiteSure partial report");
});

test("the example is loaded and labelled, and runs live only after the box and Check", async ({ page }) => {
  const example = JSON.parse(fs.readFileSync(path.join("samples", "planted.json"), "utf8"));
  const bodies: { aiNoticeAccepted: boolean; checks: unknown[] }[] = [];
  let reads = 0;
  page.on("request", (request) => void (request.url().endsWith("/api/parse") && (reads += 1)));
  await page.route("**/api/runs", (route) => void bodies.push(route.request().postDataJSON()));
  await page.goto("/check");
  await expect(page.getByTestId("example-label")).toHaveText(/^Example loaded: a short draft with 3 planted errors\./u);
  await expect(page.getByLabel("Paste your draft, including the reference list.")).toHaveValue(example.draft);

  const check = page.getByRole("button", { name: "Check citations" });
  await expect(check).toBeDisabled();
  await check.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  expect([reads, bodies.length]).toEqual([0, 0]);

  await page.getByLabel("I understand").check();
  await page.waitForTimeout(300);
  expect([reads, bodies.length]).toEqual([0, 0]);
  await check.click();
  await expect(page.getByRole("heading", { level: 1, name: "Checking citations" })).toBeVisible();
  await expect.poll(() => bodies.length).toBe(1);
  expect(reads).toBe(1);
  expect(bodies[0].aiNoticeAccepted).toBe(true);
  expect(bodies[0].checks).toHaveLength(example.checks.length);
  // A live run must not carry the label of saved results.
  await expect(page.getByTestId("sample-label")).toHaveCount(0);
});

test("clearing the example empties the box for the visitor's own draft", async ({ page }) => {
  await page.goto("/check");
  await page.getByRole("button", { name: "Clear and paste your own" }).click();
  const box = page.getByLabel("Paste your draft, including the reference list.");
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(page.getByTestId("example-label")).toHaveCount(0);
  await box.fill(DRAFT);
  await expect(page.getByRole("button", { name: "Check citations" })).toBeDisabled();
});
