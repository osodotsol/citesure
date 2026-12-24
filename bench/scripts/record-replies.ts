import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lookupArxiv } from "../../lib/resolve/adapters/arxiv";
import { lookupCrossref } from "../../lib/resolve/adapters/crossref";
import { lookupOpenAlex } from "../../lib/resolve/adapters/openalex";
import { lookupS2 } from "../../lib/resolve/adapters/s2";
import { LruCache } from "../../lib/resolve/cache";
import { Pacer } from "../../lib/resolve/pacer";
import type { FetchLike } from "../../lib/resolve/http";
import type { ProviderLookup } from "../../lib/resolve/types";
import { toResolveRequest } from "./lib/request";

type ManifestCase = {
  id: string;
  raw: string;
};

type Manifest = {
  genuine: { dev: ManifestCase[]; test: ManifestCase[] };
  fabricated: { dev: ManifestCase[]; test: ManifestCase[] };
  altered: { dev: ManifestCase[]; test: ManifestCase[] };
  ambiguous: { dev: ManifestCase[]; test: ManifestCase[] };
};

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..", "..");
const manifestPath = path.join(root, "bench", "corpus", "refs", "manifest.json");
const repliesDir = path.join(root, "tests", "replies");

function sanitizeBody(body: unknown): unknown {
  if (Array.isArray(body)) return body.map(sanitizeBody);
  if (body && typeof body === "object") {
    const source = body as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(source)) {
      if (/^(api_key|x-api-key|authorization|mailto|email|notice)$/iu.test(key)) continue;
      output[key] = sanitizeBody(value);
    }
    return output;
  }
  return body;
}

function providerFromUrl(url: string): "openalex" | "crossref" | "s2" | "arxiv" {
  if (url.includes("openalex.org")) return "openalex";
  if (url.includes("crossref.org")) return "crossref";
  if (url.includes("semanticscholar.org")) return "s2";
  return "arxiv";
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Manifest;
  const split = process.argv.includes("--test") ? "test" : "dev";
  const cases = [
    ...manifest.genuine[split],
    ...manifest.fabricated[split],
    ...manifest.altered[split],
    ...manifest.ambiguous[split],
  ];

  const recordings: { provider: string; caseId: string; status: number; body: unknown }[] = [];
  const recordingFetch: FetchLike = async (url, init) => {
    const response = await fetch(url, init);
    const provider = providerFromUrl(url);
    const clone = response.clone();
    const text = await clone.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    recordings.push({ provider, caseId: currentCaseId, status: response.status, body });
    return response;
  };

  let currentCaseId = "unknown";
  const pacer = new Pacer({ openalex: 100, crossref: 333, arxiv: 3_000 });
  const cache = new LruCache<ProviderLookup>(500);
  const env = {
    OPENALEX_API_KEY: process.env.OPENALEX_API_KEY,
    CROSSREF_MAILTO: process.env.CROSSREF_MAILTO,
    S2_API_KEY: process.env.S2_API_KEY,
  };

  for (const item of cases) {
    currentCaseId = item.id;
    const request = toResolveRequest(item.raw);
    const context = { fetchImpl: recordingFetch, pacer, cache, env, attempts: 1 };
    await lookupOpenAlex(request, context);
    await lookupCrossref(request, context);
    if (env.S2_API_KEY) await lookupS2(request, context);
    await lookupArxiv(request, context);
  }

  fs.mkdirSync(repliesDir, { recursive: true });
  for (const recording of recordings) {
    if (recording.caseId === "pending" || recording.caseId === "unknown") continue;
    const providerDir = path.join(repliesDir, recording.provider);
    fs.mkdirSync(providerDir, { recursive: true });
    const filePath = path.join(providerDir, `${recording.caseId}.json`);
    fs.writeFileSync(
      filePath,
      `${JSON.stringify({ status: recording.status, body: sanitizeBody(recording.body) }, null, 2)}\n`,
      "utf8",
    );
  }

  console.log(`recorded ${recordings.length} replies for ${cases.length} ${split} cases`);
  console.log(`wrote ${path.relative(root, repliesDir)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
