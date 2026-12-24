import type { Provider, Reference } from "@/lib/model";
import type { FetchLike } from "./http";
import type { LruCache } from "./cache";
import type { Pacer } from "./pacer";

/** Raw provider metadata before matching; internal to lib/resolve. */
export type ProviderCandidate = {
  provider: Provider;
  providerId: string;
  url: string;
  title: string;
  authors: string[];
  year?: number;
  venue?: string;
  doi?: string;
  arxivId?: string;
  isOpenAccess?: boolean;
};

export type ProviderLookup = {
  provider: Provider;
  status: "matched" | "no_match" | "failed";
  candidates: ProviderCandidate[];
  error?: {
    code: string;
    retryable: boolean;
    kind?: string;
    status?: number;
    message?: string;
  };
};

export type ResolveEnvironment = {
  OPENALEX_API_KEY?: string;
  CROSSREF_MAILTO?: string;
  S2_API_KEY?: string;
};

export type ResolveContext = {
  fetchImpl?: FetchLike;
  pacer?: Pacer;
  cache?: LruCache<ProviderLookup>;
  env?: ResolveEnvironment;
  providers?: Provider[];
  timeoutMs?: number;
  attempts?: number;
  retryBackoffMs?: number[];
  signal?: AbortSignal;
};

export type ResolveRequest = Pick<
  Reference,
  "title" | "authors" | "year" | "venue" | "doi" | "arxivId" | "readable"
>;
