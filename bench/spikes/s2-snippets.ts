/**
 * M0 spike: Semantic Scholar snippet search restricted to known papers.
 *
 * Decides whether full-text snippets are in scope (D9). Official docs
 * (https://api.semanticscholar.org/graph/v1/swagger.json, fetched 2026-12-23):
 *
 *   GET https://api.semanticscholar.org/graph/v1/snippet/search
 *     query     (required)  natural-language claim
 *     paperIds  (optional)  comma-separated IDs to restrict snippets to one paper;
 *                           accepts the Semantic Scholar paperId (<sha>), CorpusId:, DOI:,
 *                           ARXIV:, MAG:, ACL:, PMID:, PMCID:, URL:
 *     limit     (optional)  default 10, max 1000
 *     fields    (optional)  snippet.* fields; default: text, snippetKind, section,
 *                           snippetOffset, annotations.refMentions, annotations.sentences
 *   Response: { data: [{ snippet: { text, snippetKind, section, ... }, score, paper }] }
 *   Snippets are excerpts of about 500 words from title, abstract and body text,
 *   excluding figure captions and the bibliography.
 *
 *   GET https://api.semanticscholar.org/graph/v1/paper/search
 *     query=<title>&limit=5&fields=title,paperId,corpusId,year,isOpenAccess
 *   Used to find each paper's ID by title.
 *
 * Auth: S2_API_KEY if set, sent as the `x-api-key` header (never logged).
 * Pacing: >= 1.1 s between requests; on 429 back off 2 s, 4 s, 8 s.
 *
 * Run: npm run spike   (needs network; writes bench/results/spike-s2-snippets.json)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const BASE = "https://api.semanticscholar.org/graph/v1";
const MIN_DELAY_MS = 1100;
const BACKOFF_MS = [2000, 4000, 8000];
const MAX_429_RETRIES = BACKOFF_MS.length;
const OUT_FILE = path.resolve(process.cwd(), "bench/results/spike-s2-snippets.json");

const API_KEY = process.env.S2_API_KEY;

type PaperCase = { title: string; claim: string; expectedId: string };

const PAPERS: PaperCase[] = [
  {
    title: "Attention Is All You Need",
    expectedId: "ARXIV:1706.03762",
    claim:
      "The Transformer architecture relies solely on attention mechanisms and avoids recurrence and convolutions.",
  },
  {
    title: "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding",
    expectedId: "ARXIV:1810.04826",
    claim: "BERT is pre-trained with masked language modeling and next sentence prediction.",
  },
  {
    title: "Deep Residual Learning for Image Recognition",
    expectedId: "ARXIV:1512.03385",
    claim: "Residual connections allow training networks with over 100 layers on ImageNet.",
  },
  {
    title: "Adam: A Method for Stochastic Optimization",
    expectedId: "ARXIV:1412.6980",
    claim:
      "Adam computes adaptive learning rates for each parameter from estimates of the first and second moments of the gradients.",
  },
  {
    title: "Denoising Diffusion Probabilistic Models",
    expectedId: "ARXIV:2006.11239",
    claim:
      "Denoising diffusion probabilistic models generate images by reversing a gradual noising process.",
  },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastRequestAt = 0;

type FetchResult = { status: number; body: unknown; latencyMs: number; count429: number; url: string };

async function pacedGet(url: string): Promise<FetchResult> {
  let count429 = 0;
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequestAt + MIN_DELAY_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();
    const started = Date.now();
    const headers: Record<string, string> = { Accept: "application/json" };
    if (API_KEY) headers["x-api-key"] = API_KEY;
    const res = await fetch(url, { headers });
    const latencyMs = Date.now() - started;
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text.slice(0, 500) };
    }
    if (res.status === 429) {
      count429++;
      if (attempt < MAX_429_RETRIES) {
        await sleep(BACKOFF_MS[attempt]);
        continue;
      }
    }
    return { status: res.status, body, latencyMs, count429, url };
  }
}

function normalise(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenOverlap(claim: string, snippet: string): number {
  const stop = new Set([
    "the", "a", "an", "and", "or", "of", "for", "to", "in", "on", "by", "with", "from", "is",
    "are", "be", "that", "this", "it", "its", "as", "at", "over", "each", "using", "used",
  ]);
  const claimTerms = new Set(normalise(claim).split(" ").filter((w) => w.length > 2 && !stop.has(w)));
  const snippetTerms = new Set(normalise(snippet).split(" "));
  let hits = 0;
  for (const t of claimTerms) if (snippetTerms.has(t)) hits++;
  return hits;
}

type PaperResult = {
  title: string;
  expectedId: string;
  paperId: string | null;
  corpusId: number | null;
  idMatch: "exact" | "close" | "none";
  idLookupUrl: string;
  claim: string;
  snippetUrl: string;
  snippetReturned: boolean;
  snippetKind: string | null;
  section: string | null;
  textLength: number;
  termOverlap: number;
  relevant: boolean;
  snippetPreview: string;
  httpStatus: number;
  latencyMs: number;
  rateLimit429: number;
};

async function runPaper(p: PaperCase): Promise<PaperResult> {
  const lookupUrl = `${BASE}/paper/search?query=${encodeURIComponent(p.title)}&limit=5&fields=title,paperId,corpusId,year,isOpenAccess`;
  const lookup = await pacedGet(lookupUrl);
  const lookupData =
    (lookup.body as { data?: { title: string; paperId: string; corpusId?: number }[] } | null)?.data ?? [];
  const wanted = normalise(p.title);
  const picked =
    lookupData.find((d) => normalise(d.title) === wanted) ??
    lookupData.find((d) => normalise(d.title).startsWith(wanted.split(" ").slice(0, 4).join(" "))) ??
    lookupData[0];
  const idMatch: PaperResult["idMatch"] = !picked
    ? "none"
    : normalise(picked.title) === wanted
      ? "exact"
      : "close";

  if (!picked) {
    return {
      title: p.title,
      expectedId: p.expectedId,
      paperId: null,
      corpusId: null,
      idMatch,
      idLookupUrl: lookupUrl,
      claim: p.claim,
      snippetUrl: "",
      snippetReturned: false,
      snippetKind: null,
      section: null,
      textLength: 0,
      termOverlap: 0,
      relevant: false,
      snippetPreview: "",
      httpStatus: lookup.status,
      latencyMs: lookup.latencyMs,
      rateLimit429: lookup.count429,
    };
  }

  const snippetUrl = `${BASE}/snippet/search?query=${encodeURIComponent(p.claim)}&paperIds=${encodeURIComponent(picked.paperId)}&limit=3&fields=snippet.text,snippet.snippetKind,snippet.section`;
  const snip = await pacedGet(snippetUrl);
  const data =
    (snip.body as { data?: { snippet?: { text?: string; snippetKind?: string; section?: string } }[] } | null)
      ?.data ?? [];
  const first = data[0]?.snippet;
  const text = first?.text ?? "";
  const overlap = text ? tokenOverlap(p.claim, text) : 0;

  return {
    title: p.title,
    expectedId: p.expectedId,
    paperId: picked.paperId,
    corpusId: picked.corpusId ?? null,
    idMatch,
    idLookupUrl: lookupUrl,
    claim: p.claim,
    snippetUrl,
    snippetReturned: Boolean(text),
    snippetKind: first?.snippetKind ?? null,
    section: first?.section ?? null,
    textLength: text.length,
    termOverlap: overlap,
    // Heuristic: a snippet counts as relevant when it is returned and shares
    // at least 3 content terms with the claim; the preview lets a human check.
    relevant: Boolean(text) && overlap >= 3,
    snippetPreview: text.slice(0, 400),
    httpStatus: snip.status,
    latencyMs: snip.latencyMs,
    rateLimit429: lookup.count429 + snip.count429,
  };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

async function main() {
  const results: PaperResult[] = [];
  for (const p of PAPERS) {
    const r = await runPaper(p);
    results.push(r);
    console.log(
      `${r.snippetReturned ? "hit " : "MISS"} ${r.title.slice(0, 40).padEnd(40)} len=${r.textLength} latency=${r.latencyMs}ms 429=${r.rateLimit429}`,
    );
  }

  const relevantCount = results.filter((r) => r.relevant).length;
  const total429 = results.reduce((n, r) => n + r.rateLimit429, 0);
  const medLatency = median(results.filter((r) => r.snippetReturned).map((r) => r.latencyMs));
  const criteria = { relevantAtLeast: "4/5", max429: 1, medianLatencyMsMax: 3000 };
  const pass = relevantCount >= 4 && total429 <= criteria.max429 && medLatency <= criteria.medianLatencyMsMax;
  const recommendation = pass ? "IN" : "OUT";

  const payload = {
    spike: "s2-snippets",
    date: new Date().toISOString(),
    endpoint: {
      base: BASE,
      idLookup: "GET /paper/search?query=<title>&limit=5&fields=title,paperId,corpusId,year,isOpenAccess",
      snippetSearch:
        "GET /snippet/search?query=<claim>&paperIds=<paperId>&limit=3&fields=snippet.text,snippet.snippetKind,snippet.section",
      paperIdsAccepts: ["<paperId sha>", "CorpusId:<id>", "DOI:<doi>", "ARXIV:<id>", "MAG:<id>", "ACL:<id>", "PMID:<id>", "PMCID:<id>", "URL:<url>"],
      docsSource: "https://api.semanticscholar.org/graph/v1/swagger.json (fetched 2026-12-23)",
    },
    pacing: { minDelayMs: MIN_DELAY_MS, backoffMs: BACKOFF_MS },
    usedApiKey: Boolean(API_KEY),
    papers: results,
    summary: {
      papers: results.length,
      papersWithSnippet: results.filter((r) => r.snippetReturned).length,
      papersWithRelevantSnippet: relevantCount,
      total429,
      medianSnippetLatencyMs: medLatency,
      maxSnippetLatencyMs: Math.max(0, ...results.map((r) => r.latencyMs)),
    },
    criteria,
    recommendation,
    recommendationReason: `${relevantCount}/${results.length} papers returned a relevant snippet, ${total429} rate-limit 429s, median snippet latency ${medLatency} ms (criteria: >=4/5 relevant, <=1 429, median <=3000 ms) -> ${recommendation}`,
  };

  const contentHash = crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  const output = { ...payload, contentHash };
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(output, null, 2) + "\n");
  console.log(`\nRecommendation: ${recommendation} — ${payload.recommendationReason}`);
  console.log(`Wrote ${OUT_FILE}`);
}

main().catch((err) => {
  console.error("Spike failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
