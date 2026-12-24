import { openAlexDoiPath } from "@/lib/resolve/adapters/openalex";
import type { CheckError, EvidencePassage, EvidenceScope, SourceRecord } from "@/lib/model";
import { isProviderError } from "@/lib/resolve/errors";
import { fetchProvider, readJson, readText, type FetchLike } from "@/lib/resolve/http";
import { arxivDoi, arxivIdFromDoi, assertOk } from "@/lib/resolve/adapters/shared";
import { MATCH_THRESHOLDS, titleSimilarity } from "@/lib/resolve/matching";
import { Pacer } from "@/lib/resolve/pacer";
import { rebuildOpenAlexAbstract, stripJats } from "./text";

export type EvidenceContext = {
  fetchImpl?: FetchLike;
  pacer?: Pacer;
  env?: { S2_API_KEY?: string; OPENALEX_API_KEY?: string; CROSSREF_MAILTO?: string };
  timeoutMs?: number;
  attempts?: number;
  signal?: AbortSignal;
};

export type EvidenceResult = {
  passages: EvidencePassage[];
  evidenceScope: EvidenceScope;
  /** Set when no text was found and a database failed, so the gap may be temporary (R5). */
  error?: CheckError;
};

function nowIso(): string {
  return new Date().toISOString();
}

function passage(
  source: SourceRecord,
  provider: EvidencePassage["provider"],
  url: string,
  text: string,
): EvidencePassage {
  return {
    id: `psg_${source.id}_${provider}`,
    sourceId: source.id,
    kind: "abstract",
    section: "Abstract",
    text,
    provider,
    url,
    retrievedAt: nowIso(),
  };
}

/**
 * A title search can return a different paper, so its abstract is only used
 * when the titles agree. Id and DOI lookups do not need this check.
 */
function isSameWork(source: SourceRecord, title: string | undefined): boolean {
  return title !== undefined && titleSimilarity(source.title, title) >= MATCH_THRESHOLDS.foundTitle;
}

function arxivIdOf(source: SourceRecord): string | undefined {
  if (source.provider === "arxiv") return source.providerId;
  const match = source.url.match(/arxiv\.org\/abs\/([^/?#]+)/i);
  return match?.[1]?.replace(/v\d+$/u, "") ?? arxivIdFromDoi(source.doi);
}

async function tryOpenAlex(
  source: SourceRecord,
  context: EvidenceContext,
): Promise<EvidencePassage | undefined> {
  const arxivId = arxivIdOf(source);
  let url: string | undefined;
  if (source.doi) {
    url = `https://api.openalex.org/works/${openAlexDoiPath(source.doi)}`;
  } else if (source.provider === "openalex" && source.providerId) {
    url = `https://api.openalex.org/works/${encodeURIComponent(source.providerId)}`;
  } else if (arxivId) {
    url = `https://api.openalex.org/works/${openAlexDoiPath(arxivDoi(arxivId))}`;
  } else if (source.title) {
    url = `https://api.openalex.org/works?search=${encodeURIComponent(source.title)}&per-page=1`;
  }
  if (!url) return undefined;
  if (context.env?.OPENALEX_API_KEY) {
    url += url.includes("?") ? "&" : "?";
    url += `api_key=${encodeURIComponent(context.env.OPENALEX_API_KEY)}`;
  }

  const response = await fetchProvider(url, {
    provider: "openalex",
    fetchImpl: context.fetchImpl,
    pacer: context.pacer,
    timeoutMs: context.timeoutMs,
    attempts: context.attempts,
    signal: context.signal,
  });
  if (response.status === 404) return undefined;
  assertOk(response, "openalex");
  type Work = {
    id?: string;
    display_name?: string;
    abstract_inverted_index?: Record<string, number[]> | null;
  };
  const payload = (await readJson(response, "openalex")) as Work & { results?: Work[] };
  const searched = Array.isArray(payload.results);
  const work = searched ? payload.results?.[0] : payload;
  if (searched && !isSameWork(source, work?.display_name)) return undefined;
  const text = rebuildOpenAlexAbstract(work?.abstract_inverted_index);
  if (!text) return undefined;
  return passage(source, "openalex", work?.id ?? source.url, text);
}

async function tryS2(
  source: SourceRecord,
  context: EvidenceContext,
): Promise<EvidencePassage | undefined> {
  if (!context.env?.S2_API_KEY) return undefined;
  let url: string | undefined;
  if (source.doi) {
    url = `https://api.semanticscholar.org/graph/v1/paper/DOI:${encodeURIComponent(source.doi)}?fields=abstract,url`;
  } else if (arxivIdOf(source)) {
    url = `https://api.semanticscholar.org/graph/v1/paper/arXiv:${encodeURIComponent(arxivIdOf(source) ?? "")}?fields=abstract,url`;
  } else if (source.title) {
    url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(source.title)}&limit=1&fields=title,abstract,url`;
  }
  if (!url) return undefined;

  const response = await fetchProvider(url, {
    provider: "s2",
    fetchImpl: context.fetchImpl,
    pacer: context.pacer,
    timeoutMs: context.timeoutMs,
    attempts: context.attempts,
    signal: context.signal,
    headers: { "x-api-key": context.env.S2_API_KEY },
  });
  if (response.status === 404) return undefined;
  assertOk(response, "s2");
  const payload = (await readJson(response, "s2")) as {
    abstract?: string;
    url?: string;
    data?: { title?: string; abstract?: string; url?: string }[];
  };
  const searched = Array.isArray(payload.data);
  const item = searched ? payload.data?.[0] : payload;
  if (searched && !isSameWork(source, payload.data?.[0]?.title)) return undefined;
  const text = item?.abstract?.trim();
  if (!text) return undefined;
  return passage(source, "s2", item?.url ?? source.url, text);
}

async function tryArxiv(
  source: SourceRecord,
  context: EvidenceContext,
): Promise<EvidencePassage | undefined> {
  const arxivId = arxivIdOf(source);
  let url: string | undefined;
  if (arxivId) {
    url = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}&max_results=1`;
  } else if (source.title) {
    url = `https://export.arxiv.org/api/query?search_query=ti:${encodeURIComponent(`"${source.title}"`)}&max_results=1`;
  }
  if (!url) return undefined;

  const response = await fetchProvider(url, {
    provider: "arxiv",
    fetchImpl: context.fetchImpl,
    pacer: context.pacer,
    timeoutMs: context.timeoutMs,
    attempts: context.attempts,
    signal: context.signal,
  });
  if (response.status === 404) return undefined;
  assertOk(response, "arxiv");
  const xml = await readText(response, "arxiv");
  const entry = xml.match(/<entry[\s\S]*?<\/entry>/i)?.[0] ?? "";
  const match = entry.match(/<summary[\s\S]*?>([\s\S]*?)<\/summary>/i);
  if (!match) return undefined;
  const entryTitle = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  if (!arxivId && !isSameWork(source, entryTitle)) return undefined;
  const text = match[1]
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&amp;/gu, "&")
    .replace(/\s+/gu, " ")
    .trim();
  if (!text) return undefined;
  const absUrl = arxivId ? `https://arxiv.org/abs/${arxivId}` : source.url;
  return passage(source, "arxiv", absUrl, text);
}

async function tryCrossref(
  source: SourceRecord,
  context: EvidenceContext,
): Promise<EvidencePassage | undefined> {
  let url: string | undefined;
  if (source.doi) {
    url = `https://api.crossref.org/works/${encodeURIComponent(source.doi)}`;
  } else if (source.title) {
    url = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(source.title)}&rows=1`;
  }
  if (!url) return undefined;

  const response = await fetchProvider(url, {
    provider: "crossref",
    fetchImpl: context.fetchImpl,
    pacer: context.pacer,
    timeoutMs: context.timeoutMs,
    attempts: context.attempts,
    signal: context.signal,
    headers: context.env?.CROSSREF_MAILTO
      ? { "User-Agent": `CiteSure/0.1 (mailto:${context.env.CROSSREF_MAILTO})` }
      : undefined,
  });
  if (response.status === 404) return undefined;
  assertOk(response, "crossref");
  const payload = (await readJson(response, "crossref")) as {
    message?: { abstract?: string; URL?: string; items?: { title?: string[]; abstract?: string; URL?: string }[] };
  };
  const items = payload.message?.items;
  const item = Array.isArray(items) ? items[0] : payload.message;
  if (Array.isArray(items) && !isSameWork(source, items[0]?.title?.[0])) return undefined;
  const raw = item?.abstract;
  if (!raw) return undefined;
  const text = stripJats(raw);
  if (!text) return undefined;
  return passage(source, "crossref", item?.URL ?? source.url, text);
}

/**
 * Get the abstract for a resolved source. OpenAlex's inverted index is tried
 * first, then Semantic Scholar, arXiv and Crossref. If no abstract is
 * available, the scope is metadata_only (or none when there is no source); if
 * a database also failed, the result carries a retryable error.
 */
export async function getEvidenceForSource(
  source: SourceRecord | undefined,
  context: EvidenceContext = {},
): Promise<EvidenceResult> {
  if (!source) return { passages: [], evidenceScope: "none" };

  const providers = [tryOpenAlex, tryS2, tryArxiv, tryCrossref];
  let error: CheckError | undefined;
  for (const provider of providers) {
    try {
      const result = await provider(source, context);
      if (result) return { passages: [result], evidenceScope: "abstract_only" };
    } catch (cause) {
      context.signal?.throwIfAborted();
      error ??= { code: isProviderError(cause) ? cause.code : "F15", retryable: true };
    }
  }
  return { passages: [], evidenceScope: "metadata_only", ...(error ? { error } : {}) };
}
