import type { Provider } from "@/lib/model";
import { ProviderError } from "../errors";
import { fetchProvider, readJson } from "../http";
import { normalizeTitle } from "../matching";
import type { ProviderCandidate, ProviderLookup, ResolveContext, ResolveRequest } from "../types";
import { assertOk, isNoMatch, withApiKey } from "./shared";

const PROVIDER: Provider = "openalex";
const BASE = "https://api.openalex.org/works";

type OpenAlexWork = {
  id?: string;
  doi?: string | null;
  display_name?: string;
  title?: string;
  authorships?: { author?: { display_name?: string } }[];
  publication_year?: number;
  primary_location?: { source?: { display_name?: string } };
  host_venue?: { display_name?: string };
  open_access?: { is_oa?: boolean };
  abstract_inverted_index?: Record<string, number[]> | null;
};

function toCandidate(work: OpenAlexWork): ProviderCandidate | null {
  const title = work.display_name ?? work.title;
  if (!title) return null;
  const providerId = (work.id ?? "").replace("https://openalex.org/", "");
  const doi = work.doi ? work.doi.replace("https://doi.org/", "") : undefined;
  return {
    provider: PROVIDER,
    providerId: providerId || doi || title,
    url: work.id ?? (doi ? `https://doi.org/${doi}` : "https://openalex.org"),
    title,
    authors: (work.authorships ?? [])
      .map((authorship) => authorship.author?.display_name ?? "")
      .filter(Boolean),
    year: work.publication_year,
    venue: work.primary_location?.source?.display_name ?? work.host_venue?.display_name,
    doi,
    isOpenAccess: work.open_access?.is_oa,
  };
}

function cacheKey(reference: ResolveRequest): string {
  if (reference.doi) return `openalex:doi:${reference.doi.toLowerCase()}`;
  if (reference.arxivId) return `openalex:arxiv:${reference.arxivId}`;
  return `openalex:title:${normalizeTitle(reference.title ?? "")}`;
}

export async function lookupOpenAlex(
  reference: ResolveRequest,
  context: ResolveContext = {},
): Promise<ProviderLookup> {
  const key = cacheKey(reference);
  const cached = context.cache?.get(key);
  if (cached) return cached;

  let url: string;
  if (reference.doi) {
    url = `${BASE}/doi:${reference.doi}`;
  } else if (reference.title) {
    url = `${BASE}?search=${encodeURIComponent(reference.title)}&per-page=5`;
  } else if (reference.arxivId) {
    url = `${BASE}?search=${encodeURIComponent(reference.arxivId)}&per-page=5`;
  } else {
    return { provider: PROVIDER, status: "no_match", candidates: [] };
  }
  url = withApiKey(url, context.env?.OPENALEX_API_KEY);

  try {
    const response = await fetchProvider(url, {
      provider: PROVIDER,
      fetchImpl: context.fetchImpl,
      pacer: context.pacer,
      timeoutMs: context.timeoutMs,
      attempts: context.attempts,
      retryBackoffMs: context.retryBackoffMs,
    });
    if (isNoMatch(response)) {
      const result: ProviderLookup = { provider: PROVIDER, status: "no_match", candidates: [] };
      context.cache?.set(key, result);
      return result;
    }
    assertOk(response, PROVIDER);
    const payload = (await readJson(response, PROVIDER)) as
      | OpenAlexWork
      | { results?: OpenAlexWork[] };
    const works = Array.isArray((payload as { results?: OpenAlexWork[] }).results)
      ? (payload as { results: OpenAlexWork[] }).results
      : [payload as OpenAlexWork];
    const candidates = works.map(toCandidate).filter((candidate): candidate is ProviderCandidate => candidate !== null);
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
