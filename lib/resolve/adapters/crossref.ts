import type { Provider } from "@/lib/model";
import { ProviderError } from "../errors";
import { fetchProvider, readJson } from "../http";
import { normalizeTitle } from "../matching";
import type { ProviderCandidate, ProviderLookup, ResolveContext, ResolveRequest } from "../types";
import { assertOk, isNoMatch } from "./shared";

const PROVIDER: Provider = "crossref";
const BASE = "https://api.crossref.org/works";

type CrossrefItem = {
  DOI?: string;
  title?: string[];
  author?: { given?: string; family?: string; name?: string }[];
  issued?: { "date-parts"?: number[][] };
  published?: { "date-parts"?: number[][] };
  "container-title"?: string[];
  URL?: string;
  resource?: { primary?: { URL?: string } };
};

type CrossrefResponse = {
  message?: CrossrefItem | { items?: CrossrefItem[] };
};

function toCandidate(item: CrossrefItem): ProviderCandidate | null {
  const title = item.title?.[0];
  if (!title) return null;
  const doi = item.DOI;
  const year = item.issued?.["date-parts"]?.[0]?.[0] ?? item.published?.["date-parts"]?.[0]?.[0];
  const authors = (item.author ?? []).map((author) => {
    if (author.name) return author.name;
    return [author.given, author.family].filter(Boolean).join(" ");
  }).filter(Boolean);
  const url = item.resource?.primary?.URL ?? item.URL ?? (doi ? `https://doi.org/${doi}` : "https://www.crossref.org");
  return {
    provider: PROVIDER,
    providerId: doi ?? item.URL ?? title,
    url,
    title,
    authors,
    year,
    venue: item["container-title"]?.[0],
    doi,
  };
}

function cacheKey(reference: ResolveRequest): string {
  if (reference.doi) return `crossref:doi:${reference.doi.toLowerCase()}`;
  if (reference.arxivId) return `crossref:arxiv:${reference.arxivId}`;
  return `crossref:title:${normalizeTitle(reference.title ?? "")}`;
}

export async function lookupCrossref(
  reference: ResolveRequest,
  context: ResolveContext = {},
): Promise<ProviderLookup> {
  const key = cacheKey(reference);
  const cached = context.cache?.get(key);
  if (cached) return cached;

  let url: string;
  if (reference.doi) {
    url = `${BASE}/${encodeURIComponent(reference.doi)}`;
  } else if (reference.title) {
    url = `${BASE}?query.bibliographic=${encodeURIComponent(reference.title)}&rows=5`;
  } else if (reference.arxivId) {
    url = `${BASE}?query.bibliographic=${encodeURIComponent(reference.arxivId)}&rows=5`;
  } else {
    return { provider: PROVIDER, status: "no_match", candidates: [] };
  }
  if (context.env?.CROSSREF_MAILTO) {
    url += `${url.includes("?") ? "&" : "?"}mailto=${encodeURIComponent(context.env.CROSSREF_MAILTO)}`;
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
      headers: context.env?.CROSSREF_MAILTO
        ? { "User-Agent": `CiteSure/0.1 (mailto:${context.env.CROSSREF_MAILTO})` }
        : undefined,
    });
    if (isNoMatch(response)) {
      const result: ProviderLookup = { provider: PROVIDER, status: "no_match", candidates: [] };
      context.cache?.set(key, result);
      return result;
    }
    assertOk(response, PROVIDER);
    const payload = (await readJson(response, PROVIDER)) as CrossrefResponse;
    const message = payload.message;
    const items = Array.isArray((message as { items?: CrossrefItem[] } | undefined)?.items)
      ? (message as { items: CrossrefItem[] }).items
      : [message as CrossrefItem];
    const candidates = items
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
