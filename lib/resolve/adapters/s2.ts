import type { Provider } from "@/lib/model";
import { ProviderError } from "../errors";
import { fetchProvider, readJson } from "../http";
import { normalizeTitle } from "../matching";
import type { ProviderCandidate, ProviderLookup, ResolveContext, ResolveRequest } from "../types";
import { assertOk, isNoMatch } from "./shared";

const PROVIDER: Provider = "s2";
const BASE = "https://api.semanticscholar.org/graph/v1/paper";
const FIELDS = "title,authors,year,venue,externalIds,openAccessPdf,url";

type S2Paper = {
  paperId?: string;
  title?: string;
  authors?: { name?: string }[];
  year?: number;
  venue?: string;
  externalIds?: { DOI?: string; ArXiv?: string };
  openAccessPdf?: { url?: string } | null;
  url?: string;
};

type S2Response = S2Paper | { data?: S2Paper[] };

function toCandidate(paper: S2Paper): ProviderCandidate | null {
  if (!paper.title) return null;
  const providerId = paper.paperId ?? paper.externalIds?.DOI ?? paper.title;
  return {
    provider: PROVIDER,
    providerId,
    url: paper.url ?? `https://www.semanticscholar.org/paper/${providerId}`,
    title: paper.title,
    authors: (paper.authors ?? []).map((author) => author.name ?? "").filter(Boolean),
    year: paper.year,
    venue: paper.venue,
    doi: paper.externalIds?.DOI,
    arxivId: paper.externalIds?.ArXiv,
    isOpenAccess: Boolean(paper.openAccessPdf),
  };
}

function cacheKey(reference: ResolveRequest): string {
  if (reference.doi) return `s2:doi:${reference.doi.toLowerCase()}`;
  if (reference.arxivId) return `s2:arxiv:${reference.arxivId}`;
  return `s2:title:${normalizeTitle(reference.title ?? "")}`;
}

export async function lookupS2(
  reference: ResolveRequest,
  context: ResolveContext = {},
): Promise<ProviderLookup> {
  const key = cacheKey(reference);
  const cached = context.cache?.get(key);
  if (cached) return cached;

  let url: string;
  if (reference.doi) {
    url = `${BASE}/DOI:${encodeURIComponent(reference.doi)}?fields=${FIELDS}`;
  } else if (reference.arxivId) {
    url = `${BASE}/arXiv:${encodeURIComponent(reference.arxivId)}?fields=${FIELDS}`;
  } else if (reference.title) {
    url = `${BASE}/search?query=${encodeURIComponent(reference.title)}&limit=5&fields=${FIELDS}`;
  } else {
    return { provider: PROVIDER, status: "no_match", candidates: [] };
  }

  try {
    const response = await fetchProvider(url, {
      provider: PROVIDER,
      fetchImpl: context.fetchImpl,
      pacer: context.pacer,
      timeoutMs: context.timeoutMs,
      attempts: context.attempts,
      retryBackoffMs: context.retryBackoffMs,
      signal: context.signal,
      headers: context.env?.S2_API_KEY ? { "x-api-key": context.env.S2_API_KEY } : undefined,
    });
    if (isNoMatch(response)) {
      const result: ProviderLookup = { provider: PROVIDER, status: "no_match", candidates: [] };
      context.cache?.set(key, result);
      return result;
    }
    assertOk(response, PROVIDER);
    const payload = (await readJson(response, PROVIDER)) as S2Response;
    const papers = Array.isArray((payload as { data?: S2Paper[] }).data)
      ? (payload as { data: S2Paper[] }).data
      : [payload as S2Paper];
    const candidates = papers
      .map(toCandidate)
      .filter((candidate): candidate is ProviderCandidate => candidate !== null);
    const result: ProviderLookup = {
      provider: PROVIDER,
      status: candidates.length > 0 ? "matched" : "no_match",
      candidates,
    };
    context.cache?.set(key, result);
    return result;
  } catch (error) {
    if (error instanceof ProviderError) {
      return {
        provider: PROVIDER,
        status: "failed",
        candidates: [],
        error: {
          code: error.code,
          retryable: error.retryable,
          kind: error.kind,
          status: error.status,
          message: error.message,
        },
      };
    }
    return {
      provider: PROVIDER,
      status: "failed",
      candidates: [],
      error: { code: "F15", retryable: true },
    };
  }
}
