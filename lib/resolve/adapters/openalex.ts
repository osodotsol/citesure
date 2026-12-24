import type { Provider } from "@/lib/model";
import { ProviderError } from "../errors";
import { fetchProvider, readJson } from "../http";
import { MATCH_THRESHOLDS, normalizeTitle, titleSimilarity } from "../matching";
import type { ProviderCandidate, ProviderLookup, ResolveContext, ResolveRequest } from "../types";
import { arxivDoi, assertOk, isNoMatch, withApiKey } from "./shared";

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
  const title = normalizeTitle(reference.title ?? "");
  // The title is part of the key: an id hit for another work adds a title search.
  if (reference.arxivId) return `openalex:arxiv:${reference.arxivId}:${title}`;
  return `openalex:title:${title}`;
}

async function fetchCandidates(url: string, context: ResolveContext): Promise<ProviderCandidate[]> {
  const response = await fetchProvider(withApiKey(url, context.env?.OPENALEX_API_KEY), {
    provider: PROVIDER,
    fetchImpl: context.fetchImpl,
    pacer: context.pacer,
    timeoutMs: context.timeoutMs,
    attempts: context.attempts,
    retryBackoffMs: context.retryBackoffMs,
    signal: context.signal,
  });
  if (isNoMatch(response)) return [];
  assertOk(response, PROVIDER);
  const payload = (await readJson(response, PROVIDER)) as OpenAlexWork | { results?: OpenAlexWork[] };
  const results = (payload as { results?: OpenAlexWork[] }).results;
  const works = Array.isArray(results) ? results : [payload as OpenAlexWork];
  return works
    .map(toCandidate)
    .filter((candidate): candidate is ProviderCandidate => candidate !== null);
}

/** Encoded so that "?" or "#" in a DOI cannot change the rest of the address. */
export function openAlexDoiPath(doi: string): string {
  return `doi:${encodeURIComponent(doi).replace(/%2F/gu, "/")}`;
}

/**
 * Look a reference up by DOI, then by arXiv id, then by title. arXiv ids use
 * the arXiv DOI (10.48550/arXiv.<id>). When that DOI is unknown or belongs to
 * a work with another title, the title search runs too, so a mistyped id does
 * not hide a real paper.
 */
export async function lookupOpenAlex(
  reference: ResolveRequest,
  context: ResolveContext = {},
): Promise<ProviderLookup> {
  if (!reference.doi && !reference.arxivId && !reference.title) {
    return { provider: PROVIDER, status: "no_match", candidates: [] };
  }
  const key = cacheKey(reference);
  const cached = context.cache?.get(key);
  if (cached) return cached;

  const candidates: ProviderCandidate[] = [];
  try {
    if (reference.doi) {
      candidates.push(...(await fetchCandidates(`${BASE}/${openAlexDoiPath(reference.doi)}`, context)));
    } else {
      if (reference.arxivId) {
        candidates.push(
          ...(await fetchCandidates(`${BASE}/${openAlexDoiPath(arxivDoi(reference.arxivId))}`, context)),
        );
      }
      const title = reference.title;
      const idMatched =
        candidates.length > 0 &&
        (!title ||
          candidates.some(
            (candidate) => titleSimilarity(title, candidate.title) >= MATCH_THRESHOLDS.foundTitle,
          ));
      if (title && !idMatched) {
        candidates.push(
          ...(await fetchCandidates(
            `${BASE}?search=${encodeURIComponent(title)}&per-page=5`,
            context,
          )),
        );
      }
    }
    const result: ProviderLookup = {
      provider: PROVIDER,
      status: candidates.length > 0 ? "matched" : "no_match",
      candidates,
    };
    context.cache?.set(key, result);
    return result;
  } catch (error) {
    // Keep any record the id lookup already returned; the lookup still counts as failed.
    if (error instanceof ProviderError) {
      return {
        provider: PROVIDER,
        status: "failed",
        candidates,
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
      candidates,
      error: { code: "F15", retryable: true },
    };
  }
}
