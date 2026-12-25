import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as parsePost } from "@/app/api/parse/route";
import { POST as runsPost } from "@/app/api/runs/route";
import { ParseResultSchema, type ParseResult } from "@/lib/model";
import { buildRunRequest, createLiveRun, finishedChecks, liveRunReducer, planChecks } from "@/lib/session/live-run";
import { runLiveChecks } from "@/lib/session/run-client";

let run = 0;
/**
 * ZQ words exist nowhere else; each marks one part of the draft. Every run cites
 * other papers, because the paper cache would otherwise answer without a request.
 */
const makeDraft = () => {
  run += 1;
  return [
    "ZQPROSE opens the draft without citing anything.",
    "ZQCLAIM says the Transformer uses only attention [1].",
    "ZQCLAIM adds that an unknown paper agrees [2], and so does an unreadable one [3].",
    "",
    "References",
    "",
    `[1] Vaswani, A. (2017). Attention is all you need. arXiv:1706.0${3000 + run}.`,
    `[2] ZQAUTHOR, B. (2020). ZQTITLE${run} of an unknown paper. Journal of Tests.`,
    "[3] ???",
  ].join("\n");
};
const ANY_DRAFT_TEXT = /ZQ[A-Z]+|Attention is all|Vaswani/iu;
/** Everything except titles, which paper databases must receive to search for them. */
const NEVER_IN_A_URL = /ZQPROSE|ZQCLAIM|ZQAUTHOR/iu;

const GEMINI = "https://generativelanguage.googleapis.com/v1beta/interactions";
const ABSTRACT = "We propose the Transformer based solely on attention mechanisms";
const work = {
  id: "https://openalex.org/W1",
  doi: "https://doi.org/10.48550/arxiv.1706.03762",
  display_name: "Attention is all you need",
  authorships: [{ author: { display_name: "Ashish Vaswani" } }],
  publication_year: 2017,
  abstract_inverted_index: Object.fromEntries(ABSTRACT.split(" ").map((word, index) => [word, [index]])),
};
const server = setupServer(
  http.get("https://api.openalex.org/works", () => HttpResponse.json({ results: [] })),
  http.get("https://api.openalex.org/works/*", () => HttpResponse.json(work)),
  http.get("https://api.crossref.org/works", () => HttpResponse.json({ message: { items: [] } })),
  http.get("*/api/query", () => HttpResponse.text("<feed></feed>")),
  http.post(GEMINI, async ({ request }) => {
    const { input } = (await request.json()) as { input: string };
    const { items = [] } = JSON.parse(input) as { items?: { checkId: string }[] };
    const text = JSON.stringify({
      items: items.map(({ checkId }) => ({
        checkId,
        label: "supported",
        reason: "The abstract states it.",
        evidence: [{ passageId: "p1", sentence: "based solely on attention mechanisms", stance: "supports" }],
      })),
    });
    return HttpResponse.json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text }] }] });
  }),
);

const FS_WRITES = [
  "writeFile", "writeFileSync", "appendFile", "appendFileSync", "createWriteStream", "write", "writeSync", "writev",
  "writevSync", "open", "openSync", "mkdir", "mkdirSync", "copyFile", "copyFileSync", "rename", "renameSync",
] as const;
const PROMISE_WRITES = ["writeFile", "appendFile", "open", "mkdir", "copyFile", "rename"] as const;

const written: string[] = [];
const logged: string[] = [];
const outgoing: { url: string; body: string }[] = [];
const cacheModes: (string | undefined)[] = [];

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" } as never);
  server.events.on("request:start", async ({ request }) => {
    const entry = { url: decodeURIComponent(request.url), body: "" };
    outgoing.push(entry);
    entry.body = await request.clone().text();
  });
});
beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("GEMINI_MODELS", "gemini-small");
  for (const list of [written, logged, outgoing, cacheModes]) list.length = 0;
  const send = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((url, init) => {
    cacheModes.push(init?.cache);
    return send(url, init);
  });
  const text = (value: unknown) => (value instanceof Uint8Array ? Buffer.from(value).toString() : String(value));
  for (const name of FS_WRITES) {
    vi.spyOn(fs, name).mockImplementation(((...args: unknown[]) => void written.push(`${name} ${args.map(text).join(" ")}`)) as never);
  }
  for (const name of PROMISE_WRITES) {
    vi.spyOn(fs.promises, name).mockImplementation((async (...args: unknown[]) => void written.push(`promises.${name} ${args.map(text).join(" ")}`)) as never);
  }
  // Without this, `import { writeFile } from "node:fs"` would not see the spies.
  syncBuiltinESMExports();
  for (const name of ["log", "info", "warn", "error", "debug", "trace", "dir", "table"] as const) {
    vi.spyOn(console, name).mockImplementation((...args) => void logged.push(JSON.stringify(args)));
  }
  for (const stream of [process.stdout, process.stderr]) {
    vi.spyOn(stream, "write").mockImplementation(((chunk: unknown) => (logged.push(text(chunk)), true)) as never);
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  syncBuiltinESMExports();
  vi.unstubAllEnvs();
  server.resetHandlers();
});
afterAll(() => server.close());

const send = (route: (request: Request) => Promise<Response>, body: unknown) =>
  route(new Request("http://localhost/api", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

/** Paste, read, check: the browser's own client against the real routes and pipeline. */
async function fullRun() {
  const responses: Response[] = [];
  const requested: string[] = [];
  const read = await send(parsePost, { text: makeDraft(), aiNoticeAccepted: true });
  responses.push(read);
  const parse: ParseResult = ParseResultSchema.parse(await read.json());
  const items = planChecks(parse);
  let state = liveRunReducer(createLiveRun(parse), { type: "start", ids: items.map((item) => item.id) });
  await runLiveChecks({
    items,
    buildRequest: (batch) => buildRunRequest(parse, batch),
    dispatch: (action) => (state = liveRunReducer(state, action)),
    signal: new AbortController().signal,
    fetchImpl: async (url, init) => {
      requested.push(String(url));
      const response = await send(runsPost, init?.body);
      responses.push(response);
      return response;
    },
  });
  return { parse, state, responses, requested };
}

// Lookups on arXiv wait for the real spacing between requests.
describe("privacy of a full run", { timeout: 30_000 }, () => {
  it("the spies notice a write, whichever way fs is imported", async () => {
    const named = await import("node:fs");
    named.writeFileSync("never-created.txt", "ZQPROSE");
    await fs.promises.writeFile("never-created.txt", "ZQPROSE");
    expect(written).toHaveLength(2);
  });

  it("writes nothing to disk, logs no draft text and marks every reply no-store", async () => {
    const { parse, state, responses } = await fullRun();
    // The run really went through every stage.
    expect(parse.references).toHaveLength(3);
    expect(finishedChecks(state).map((check) => [check.identity, check.support.label])).toEqual([
      ["found", "supported"], ["not_found", "cannot_assess"], ["not_checked", "cannot_assess"],
    ]);

    expect(written).toEqual([]);
    expect(logged.length).toBeGreaterThan(0);
    expect(logged.join("\n")).not.toMatch(ANY_DRAFT_TEXT);
    expect(responses).toHaveLength(2);
    for (const response of responses) expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("puts no draft text in our addresses, and only titles in searches, and little in Gemini requests", async () => {
    const { requested } = await fullRun();
    expect(requested).toEqual(["/api/runs"]);
    const hosts = new Set(outgoing.map(({ url }) => new URL(url).hostname));
    expect(hosts).toContain("api.crossref.org");
    expect(hosts).toContain("generativelanguage.googleapis.com");
    for (const { url } of outgoing) expect(url).not.toMatch(NEVER_IN_A_URL);
    // Next.js may save any other request in its data cache.
    expect(cacheModes).toHaveLength(outgoing.length);
    expect(new Set(cacheModes)).toEqual(new Set(["no-store"]));

    // Gemini gets only citing sentences and unreadable entries, with storage off.
    const bodies = outgoing.filter(({ url }) => url === GEMINI).map(({ body }) => body);
    expect(bodies.some((body) => body.includes("ZQCLAIM"))).toBe(true);
    for (const body of bodies) {
      expect(body).not.toMatch(/ZQPROSE|ZQAUTHOR|ZQTITLE/u);
      expect(JSON.parse(body).store).toBe(false);
    }
  });

  it("keeps draft text out of the logs when services fail", async () => {
    server.use(
      http.get("https://api.openalex.org/works/*", () => HttpResponse.text("ZQTITLE", { status: 400 })),
      http.get("https://api.crossref.org/works", () => HttpResponse.text("not json ZQTITLE")),
      http.post(GEMINI, () => HttpResponse.text("ZQCLAIM", { status: 400 })),
    );
    await fullRun();
    expect(written).toEqual([]);
    expect(logged.join("\n")).toContain('\\"fail\\"');
    expect(logged.join("\n")).not.toMatch(ANY_DRAFT_TEXT);
  });
});

describe("refused requests", () => {
  it.each([
    ["parse", parsePost, "{ZQPROSE", 400],
    ["parse", parsePost, { text: "ZQPROSE".repeat(10_000) }, 400],
    ["parse", parsePost, { text: " " }, 400],
    ["runs", runsPost, "{ZQPROSE", 400],
    ["runs", runsPost, { aiNoticeAccepted: true, claims: ["ZQCLAIM"] }, 400],
    ["runs", runsPost, "ZQPROSE".repeat(80_000), 413],
  ] as const)("%s: no-store, and the text is not repeated", async (_name, route, body, status) => {
    const response = await send(route, body);
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect((await response.text()) + logged.join()).not.toMatch(ANY_DRAFT_TEXT);
    expect(written).toEqual([]);
  });
});
