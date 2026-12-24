import type { Check, Provider, Reference } from "@/lib/model";
import { REQUIRED_PROVIDERS } from "@/lib/rules/invariants";
import { LruCache } from "./cache";
import { lookupArxiv } from "./adapters/arxiv";
import { lookupCrossref } from "./adapters/crossref";
import { lookupOpenAlex } from "./adapters/openalex";
import { lookupS2 } from "./adapters/s2";
import { differsFields, matchCandidates, scoreCandidate, toSourceRecord, verdictFor, type MatchVerdict } from "./matching";
import { Pacer } from "./pacer";
import type { ProviderCandidate, ProviderLookup, ResolveContext, ResolveRequest } from "./types";

export type ProviderFailureDetail = {
  provider: Provider;
  code: string;
  retryable: boolean;
  required: boolean;
  kind?: string;
  status?: number;
  message?: string;
};

export type ResolveResult = Pick<
  Check,
  "identity" | "source" | "candidates" | "accuracy" | "providerOutcomes" | "error"
> & {
  providerFailures?: ProviderFailureDetail[];
  databasesSearched?: Provider[];
  requiredProviders?: Provider[];
};

const DEFAULT_PROVIDERS: Provider[] = ["openalex", "crossref", "s2", "arxiv"];

function providersFor(context: ResolveContext): Provider[] {
  if (context.providers) return context.providers;
  if (context.env?.S2_API_KEY) return DEFAULT_PROVIDERS;
  return DEFAULT_PROVIDERS.filter((provider) => provider !== "s2");
}

/**
 * Required providers under R9: OpenAlex and Crossref. Semantic Scholar and
 * arXiv (id lookup and title search) are optional and never block not_found.
 */
export function isRequiredProvider(provider: Provider): boolean {
  return REQUIRED_PROVIDERS.includes(provider);
}

/**
 * arXiv ids resolve through OpenAlex first. The arXiv API is then only asked
 * when the earlier providers gave no clean match, for example when OpenAlex
 * lacks the preprint or has merged it into a later journal version.
 */
function canSkipArxiv(reference: ResolveRequest, lookups: ProviderLookup[]): boolean {
  if (!reference.arxivId) return false;
  const candidates = lookups.flatMap((lookup) => lookup.candidates);
  return matchCandidates(reference, candidates).kind === "matches";
}

function notApplicableAccuracy() {
  return { status: "not_applicable" as const, differs: [] };
}

function providerOutcomes(
  lookups: ProviderLookup[],
  selected: Set<Provider>,
  required: Set<Provider>,
): Check["providerOutcomes"] {
  return lookups
    .filter(
      (lookup) =>
        lookup.status !== "failed" ||
        required.has(lookup.provider) ||
        selected.has(lookup.provider),
    )
    .map((lookup) => ({
      provider: lookup.provider,
      status:
        selected.has(lookup.provider)
          ? "matched"
          : lookup.status === "failed"
            ? "failed"
            : "no_match",
    }));
}

/**
 * The record the user picked (F08). It is found again in our own lookup, so the
 * browser can only choose among records the databases returned. Undefined when
 * it is no longer there, and the normal matching rule applies.
 */
function chosenVerdict(
  reference: ResolveRequest,
  candidates: ProviderCandidate[],
  chosenCandidateId: string | undefined,
): MatchVerdict | undefined {
  if (!chosenCandidateId) return undefined;
  const candidate = candidates.find(
    (item) => toSourceRecord(item, scoreCandidate(reference, item)).id === chosenCandidateId,
  );
  if (!candidate) return undefined;
  const score = scoreCandidate(reference, candidate);
  const verdict = verdictFor(reference, candidate, score);
  return verdict.kind === "no_match"
    ? { kind: "differs", candidate, score, differs: differsFields(reference, candidate, score) }
    : verdict;
}

export async function resolveReference(
  reference: ResolveRequest,
  context: ResolveContext = {},
  chosenCandidateId?: string,
): Promise<ResolveResult> {
  const providers = providersFor(context);
  const requiredProviders = providers.filter(isRequiredProvider);
  const required = new Set<Provider>(requiredProviders);
  if (!reference.readable || (!reference.title && !reference.doi && !reference.arxivId)) {
    return {
      identity: "not_checked",
      accuracy: notApplicableAccuracy(),
      providerOutcomes: [],
      databasesSearched: [],
      requiredProviders,
    };
  }
  if (providers.length === 0) {
    return {
      identity: "lookup_failed",
      accuracy: notApplicableAccuracy(),
      providerOutcomes: [],
      requiredProviders,
      databasesSearched: [],
      error: { code: "F13", retryable: true },
    };
  }

  const lookups: ProviderLookup[] = [];
  for (const provider of providers) {
    if (provider === "openalex") lookups.push(await lookupOpenAlex(reference, context));
    if (provider === "crossref") lookups.push(await lookupCrossref(reference, context));
    if (provider === "s2") lookups.push(await lookupS2(reference, context));
    if (provider === "arxiv" && !canSkipArxiv(reference, lookups)) {
      lookups.push(await lookupArxiv(reference, context));
    }
  }

  const allCandidates = lookups.flatMap((lookup) => lookup.candidates);
  const verdict =
    chosenVerdict(reference, allCandidates, chosenCandidateId) ??
    matchCandidates(reference, allCandidates);
  const failed = lookups.some(
    (lookup) => lookup.status === "failed" && required.has(lookup.provider),
  );
  const databasesSearched = lookups
    .filter((lookup) => lookup.status !== "failed")
    .map((lookup) => lookup.provider);
  const providerFailures: ProviderFailureDetail[] = lookups
    .filter((lookup) => lookup.status === "failed" && lookup.error)
    .map((lookup) => ({
      provider: lookup.provider,
      code: lookup.error?.code ?? "F15",
      retryable: lookup.error?.retryable ?? true,
      required: required.has(lookup.provider),
      ...(lookup.error?.kind ? { kind: lookup.error.kind } : {}),
      ...(lookup.error?.status !== undefined ? { status: lookup.error.status } : {}),
      ...(lookup.error?.message ? { message: lookup.error.message } : {}),
    }));

  const base = {
    databasesSearched: databasesSearched,
    requiredProviders,
  };

  if (verdict.kind === "matches" || verdict.kind === "differs") {
    const source = toSourceRecord(verdict.candidate, verdict.score);
    const selected = new Set<Provider>([source.provider]);
    return {
      ...base,
      identity: "found",
      source,
      accuracy:
        verdict.kind === "matches"
          ? { status: "matches", differs: [] }
          : verdict.differs.length > 0
            ? { status: "differs", differs: verdict.differs }
            : { status: "minor_differences", differs: [] },
      providerOutcomes: providerOutcomes(lookups, selected, required),
      ...(providerFailures.length > 0 ? { providerFailures } : {}),
    };
  }

  if (verdict.kind === "ambiguous") {
    const candidates = verdict.candidates.map((candidate, index) =>
      toSourceRecord(candidate, verdict.scores[index]),
    );
    const selected = new Set<Provider>(candidates.map((candidate) => candidate.provider));
    return {
      ...base,
      identity: "ambiguous",
      candidates,
      accuracy: notApplicableAccuracy(),
      providerOutcomes: providerOutcomes(lookups, selected, required),
      ...(providerFailures.length > 0 ? { providerFailures } : {}),
    };
  }

  return {
    ...base,
    identity: failed ? "lookup_failed" : "not_found",
    accuracy: notApplicableAccuracy(),
    providerOutcomes: providerOutcomes(lookups, new Set<Provider>(), required),
    ...(providerFailures.length > 0 ? { providerFailures } : {}),
    ...(failed ? { error: { code: "F13", retryable: true } } : {}),
  };
}

export function createResolveContext(options: ResolveContext = {}): Required<
  Pick<ResolveContext, "pacer" | "cache" | "env">
> & ResolveContext {
  return {
    ...options,
    pacer: options.pacer ?? new Pacer(),
    cache: options.cache ?? new LruCache<ProviderLookup>(500),
    env: options.env ?? {
      OPENALEX_API_KEY: process.env.OPENALEX_API_KEY,
      CROSSREF_MAILTO: process.env.CROSSREF_MAILTO,
      S2_API_KEY: process.env.S2_API_KEY,
    },
  };
}

export type ResolveReferenceInput = Reference;
