import type { Provider } from "@/lib/model";
import { ProviderError } from "../errors";
import { fetchProvider, readText } from "../http";
import { normalizeTitle } from "../matching";
import type { ProviderCandidate, ProviderLookup, ResolveContext, ResolveRequest } from "../types";
import { assertOk, isNoMatch } from "./shared";

const PROVIDER: Provider = "arxiv";
const BASE = "https://export.arxiv.org/api/query";

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function tagValue(block: string, tag: string): string | undefined {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? decodeXml(match[1].replace(/\s+/g, " ").trim()) : undefined;
}

function parseEntries(xml: string): ProviderCandidate[] {
  const candidates: ProviderCandidate[] = [];
  const entries = xml.match(/<entry[\s\S]*?<\/entry>/gi) ?? [];
  for (const entry of entries) {
    const title = tagValue(entry, "title");
    if (!title) continue;
    const idUrl = tagValue(entry, "id") ?? "";
    const idMatch = idUrl.match(/arxiv\.org\/abs\/([^/?#]+)/i);
    const providerId = (idMatch?.[1] ?? idUrl).replace(/v\d+$/u, "");
    const published = tagValue(entry, "published");
    const year = published ? Number.parseInt(published.slice(0, 4), 10) : undefined;
    const authors = [...entry.matchAll(/<author[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/gi)]
      .map((match) => decodeXml(match[1].replace(/\s+/g, " ").trim()))
      .filter(Boolean);
    const doi = tagValue(entry, "arxiv:doi");
    candidates.push({
      provider: PROVIDER,
      providerId,
      url: idMatch ? `https://arxiv.org/abs/${providerId}` : idUrl || "https://arxiv.org",
      title,
      authors,
      year: year !== undefined && !Number.isNaN(year) ? year : undefined,
      venue: "arXiv",
      doi: doi || undefined,
      arxivId: providerId,
    });
  }
  return candidates;
}

function cacheKey(reference: ResolveRequest): string {
  if (reference.arxivId) return `arxiv:id:${reference.arxivId}`;
  return `arxiv:title:${normalizeTitle(reference.title ?? "")}`;
}

export async function lookupArxiv(
  reference: ResolveRequest,
  context: ResolveContext = {},
): Promise<ProviderLookup> {
  const key = cacheKey(reference);
  const cached = context.cache?.get(key);
  if (cached) return cached;

  let url: string;
  if (reference.arxivId) {
    url = `${BASE}?id_list=${encodeURIComponent(reference.arxivId)}&max_results=1`;
  } else if (reference.title) {
    url = `${BASE}?search_query=ti:${encodeURIComponent(`"${reference.title}"`)}&max_results=5`;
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
    });
    if (isNoMatch(response)) {
      const result: ProviderLookup = { provider: PROVIDER, status: "no_match", candidates: [] };
      context.cache?.set(key, result);
      return result;
    }
    assertOk(response, PROVIDER);
    const xml = await readText(response, PROVIDER);
    const candidates = parseEntries(xml);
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
