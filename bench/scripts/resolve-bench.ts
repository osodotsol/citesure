import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveReference, createResolveContext } from "../../lib/resolve";
import { getEvidenceForSource } from "../../lib/evidence";
import { extractFields } from "../../lib/parse";
import type { DiffersField } from "../../lib/model";
import type { ResolveRequest } from "../../lib/resolve/types";

type Expected = {
  identity: "found" | "not_found" | "differs" | "ambiguous";
  accuracy: "matches" | "differs" | "not_applicable";
  differs?: DiffersField[];
};

type ManifestCase = {
  id: string;
  raw: string;
  expected: Expected;
};

type Manifest = {
  genuine: { dev: ManifestCase[]; test: ManifestCase[] };
  fabricated: { dev: ManifestCase[]; test: ManifestCase[] };
  altered: { dev: ManifestCase[]; test: ManifestCase[] };
  ambiguous: { dev: ManifestCase[]; test: ManifestCase[] };
  tolerated: { dev: ManifestCase[]; test: ManifestCase[] };
};

type CaseResult = {
  id: string;
  category: string;
  expected: Expected;
  actual: {
    identity: string;
    accuracy: string;
    differs: DiffersField[];
    sourceTitle?: string;
    sourceProvider?: string;
    evidenceScope?: string;
    providerOutcomes: { provider: string; status: string }[];
    providerFailures: {
      provider: string;
      code: string;
      retryable: boolean;
      kind?: string;
      status?: number;
      message?: string;
    }[];
  };
  miss: boolean;
  reason?: string;
};

type SplitMetrics = {
  cases: number;
  genuineRecall: number | null;
  fabricatedFlagged: number | null;
  falseAlarms: number;
  alteredDetected: number | null;
  alteredFields: Record<string, { expected: number; detected: number }>;
  toleratedFalseAlarms: number;
  toleratedFalseAlarmRate: number | null;
  ambiguousHandled: number | null;
  foundWithAbstract: number | null;
  databasesSearched: string[];
  providerRequests: number;
  providerFailures: Record<string, number>;
  providerFailureCauses: { provider: string; code: string; kind?: string; status?: number; count: number }[];
  providerFailureRate: number | null;
  results: CaseResult[];
  misses: CaseResult[];
};

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..", "..");
const manifestPath = path.join(root, "bench", "corpus", "refs", "manifest.json");
const outputPath = path.join(root, "bench", "results", "resolve-bench.json");

function toResolveRequest(raw: string): ResolveRequest {
  const fields = extractFields(raw);
  if (fields.readable && fields.title) {
    return {
      title: fields.title,
      authors: fields.authors,
      year: fields.year,
      venue: fields.venue,
      doi: fields.doi,
      arxivId: fields.arxivId,
      readable: true,
    };
  }
  const firstPeriod = raw.indexOf(".");
  const authorsPart = firstPeriod > 0 ? raw.slice(0, firstPeriod).trim() : raw.trim();
  const yearMatch = raw.match(/\b(19|20)\d{2}\b/u);
  const afterFirst = firstPeriod >= 0 ? raw.slice(firstPeriod + 1).trim() : raw;
  const nextPeriod = afterFirst.indexOf(".");
  const title = nextPeriod > 0 ? afterFirst.slice(0, nextPeriod).trim() : afterFirst.trim();
  const doi = raw.match(/\b10\.\d{4,9}\/[^\s,;]+/u)?.[0];
  const arxivId = raw.match(/\barXiv:\s*(\d{4}\.\d{4,5})(?:v\d+)?/iu)?.[1];
  return {
    title: title || raw,
    authors: authorsPart ? authorsPart.split(/,| and /u).map((part) => part.trim()).filter(Boolean) : [],
    year: yearMatch ? Number.parseInt(yearMatch[0], 10) : undefined,
    doi,
    arxivId,
    readable: true,
  };
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : Number((numerator / denominator).toFixed(4));
}

function getCommit(): string | null {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

async function runSplit(
  manifest: Manifest,
  split: "dev" | "test",
): Promise<SplitMetrics> {
  const categories = ["genuine", "fabricated", "altered", "ambiguous", "tolerated"] as const;
  const cases = categories.flatMap((category) =>
    manifest[category][split].map((item) => ({ ...item, category })),
  );
  const results: CaseResult[] = [];
  const context = createResolveContext({ attempts: 1 });

  for (const item of cases) {
    const request = toResolveRequest(item.raw);
    const resolved = await resolveReference(request, context);
    let evidenceScope: string | undefined;
    if (resolved.identity === "found" && resolved.source) {
      const evidence = await getEvidenceForSource(resolved.source, context);
      evidenceScope = evidence.evidenceScope;
    }
    const actual = {
      identity: resolved.identity,
      accuracy: resolved.accuracy.status,
      differs: resolved.accuracy.differs,
      sourceTitle: resolved.source?.title,
      sourceProvider: resolved.source?.provider,
      evidenceScope,
      providerOutcomes: resolved.providerOutcomes.map((outcome) => ({
        provider: outcome.provider,
        status: outcome.status,
      })),
      providerFailures: resolved.providerFailures ?? [],
    };

    let miss = false;
    let reason: string | undefined;
    if (item.category === "fabricated") {
      // Fabricated references pass when they are flagged as not_found or differs.
      if (actual.identity === "found" && actual.accuracy === "matches") {
        miss = true;
        reason = "fabricated reference was reported as a matching work";
      }
    } else if (item.category === "genuine") {
      if (actual.identity !== "found" || actual.accuracy !== "matches") {
        miss = true;
        reason = `genuine reference expected found/matches, got ${actual.identity}/${actual.accuracy}`;
      }
    } else if (item.category === "tolerated") {
      const flagged =
        actual.identity !== "found" ||
        !["matches", "minor_differences"].includes(actual.accuracy);
      if (flagged) {
        miss = true;
        reason = `tolerated case was flagged as ${actual.identity}/${actual.accuracy}`;
      }
    } else if (actual.identity !== item.expected.identity) {
      miss = true;
      reason = `identity expected ${item.expected.identity}, got ${actual.identity}`;
    } else if (item.expected.accuracy !== "not_applicable" && actual.accuracy !== item.expected.accuracy) {
      miss = true;
      reason = `accuracy expected ${item.expected.accuracy}, got ${actual.accuracy}`;
    } else if (item.expected.differs && item.expected.differs.some((field) => !actual.differs.includes(field))) {
      miss = true;
      reason = `differs fields expected [${item.expected.differs.join(", ")}], got [${actual.differs.join(", ")}]`;
    }

    results.push({
      id: item.id,
      category: item.category,
      expected: item.expected,
      actual,
      miss,
      reason,
    });
  }

  const genuine = results.filter((result) => result.category === "genuine");
  const fabricated = results.filter((result) => result.category === "fabricated");
  const altered = results.filter((result) => result.category === "altered");
  const ambiguous = results.filter((result) => result.category === "ambiguous");

  const genuineFound = genuine.filter((result) => result.actual.identity === "found").length;
  const fabricatedFlagged = fabricated.filter(
    (result) => result.actual.identity === "not_found" || result.actual.accuracy === "differs",
  ).length;
  const falseAlarms =
    genuine.filter((result) => result.actual.identity !== "found" || result.actual.accuracy === "differs")
      .length +
    fabricated.filter((result) => result.actual.identity === "found" && result.actual.accuracy === "matches")
      .length;

  const alteredFields: Record<string, { expected: number; detected: number }> = {};
  for (const result of altered) {
    for (const field of result.expected.differs ?? []) {
      alteredFields[field] ??= { expected: 0, detected: 0 };
      alteredFields[field].expected += 1;
      if (result.actual.differs.includes(field)) alteredFields[field].detected += 1;
    }
  }
  const alteredDetected = altered.filter(
    (result) =>
      result.actual.identity === "found" &&
      result.actual.accuracy === "differs" &&
      (result.expected.differs ?? []).every((field) => result.actual.differs.includes(field)),
  ).length;

  const ambiguousHandled = ambiguous.filter((result) => result.actual.identity === "ambiguous").length;
  const foundWorks = results.filter((result) => result.actual.identity === "found");
  const foundWithAbstract = foundWorks.filter((result) => result.actual.evidenceScope === "abstract_only").length;

  const tolerated = results.filter((result) => result.category === "tolerated");
  const toleratedFalseAlarms = tolerated.filter(
    (result) =>
      result.actual.identity !== "found" ||
      !["matches", "minor_differences"].includes(result.actual.accuracy),
  ).length;

  const providerFailures: Record<string, number> = {};
  const causeCounts = new Map<
    string,
    { provider: string; code: string; kind?: string; status?: number; count: number }
  >();
  let providerRequests = 0;
  const databases = new Set<string>();
  for (const result of results) {
    for (const outcome of result.actual.providerOutcomes) {
      providerRequests += 1;
      databases.add(outcome.provider);
      if (outcome.status === "failed") {
        providerFailures[outcome.provider] = (providerFailures[outcome.provider] ?? 0) + 1;
      }
    }
    for (const failure of result.actual.providerFailures) {
      const key = `${failure.provider}|${failure.code}|${failure.kind ?? ""}|${failure.status ?? ""}`;
      const existing = causeCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        causeCounts.set(key, {
          provider: failure.provider,
          code: failure.code,
          ...(failure.kind ? { kind: failure.kind } : {}),
          ...(failure.status !== undefined ? { status: failure.status } : {}),
          count: 1,
        });
      }
    }
  }
  const totalProviderFailures = Object.values(providerFailures).reduce((sum, value) => sum + value, 0);

  return {
    cases: results.length,
    genuineRecall: ratio(genuineFound, genuine.length),
    fabricatedFlagged: ratio(fabricatedFlagged, fabricated.length),
    falseAlarms,
    alteredDetected: ratio(alteredDetected, altered.length),
    alteredFields,
    toleratedFalseAlarms,
    toleratedFalseAlarmRate: ratio(toleratedFalseAlarms, tolerated.length),
    ambiguousHandled: ratio(ambiguousHandled, ambiguous.length),
    foundWithAbstract: ratio(foundWithAbstract, foundWorks.length),
    databasesSearched: [...databases].sort(),
    providerRequests,
    providerFailures,
    providerFailureCauses: [...causeCounts.values()].sort(
      (a, b) => b.count - a.count || a.provider.localeCompare(b.provider),
    ),
    providerFailureRate: ratio(totalProviderFailures, providerRequests),
    results,
    misses: results.filter((result) => result.miss),
  };
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Manifest;
  const splitArg = process.argv.find((arg) => arg.startsWith("--split="));
  const split = splitArg ? (splitArg.split("=")[1] as "dev" | "test" | "all") : "all";

  const output: Record<string, unknown> = {
    generatedAt: new Date().toISOString(),
    commit: getCommit(),
    script: "bench/scripts/resolve-bench.ts",
    openAlexKeyPresent: Boolean(process.env.OPENALEX_API_KEY),
  };

  if (split === "dev" || split === "all") output.dev = await runSplit(manifest, "dev");
  if (split === "test" || split === "all") output.test = await runSplit(manifest, "test");

  const metricsList = [output.dev, output.test].filter(
    (value): value is SplitMetrics => value !== undefined,
  );
  const totalRequests = metricsList.reduce((sum, metrics) => sum + metrics.providerRequests, 0);
  const totalFailures = metricsList.reduce(
    (sum, metrics) =>
      sum + Object.values(metrics.providerFailures).reduce((inner, value) => inner + value, 0),
    0,
  );
  const overallFailureRate = totalRequests === 0 ? 0 : totalFailures / totalRequests;
  const warnings: string[] = [];
  if (!process.env.OPENALEX_API_KEY) {
    warnings.push(
      "OPENALEX_API_KEY is missing; the full-chain benchmark is not valid until it is run with the key.",
    );
  }
  if (overallFailureRate > 0.2) {
    warnings.push(
      `Provider failure rate is ${(overallFailureRate * 100).toFixed(1)}% (over 20%); results are not valid.`,
    );
  }
  output.valid = warnings.length === 0;
  output.warnings = warnings;
  output.overallProviderFailureRate = Number(overallFailureRate.toFixed(4));

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");

  const dev = output.dev as SplitMetrics | undefined;
  const test = output.test as SplitMetrics | undefined;
  for (const [name, metrics] of Object.entries({ dev, test })) {
    if (!metrics) continue;
    console.log(
      `${name}: genuine recall ${metrics.genuineRecall ?? "n/a"}, fabricated flagged ${metrics.fabricatedFlagged ?? "n/a"}, false alarms ${metrics.falseAlarms}, altered detected ${metrics.alteredDetected ?? "n/a"}, tolerated false alarms ${metrics.toleratedFalseAlarms} (${metrics.toleratedFalseAlarmRate ?? "n/a"}), ambiguous handled ${metrics.ambiguousHandled ?? "n/a"}, found with abstract ${metrics.foundWithAbstract ?? "n/a"}, databases ${metrics.databasesSearched.join(",")}, failures ${JSON.stringify(metrics.providerFailures)}, misses ${metrics.misses.length}`,
    );
  }
  if (!output.valid) {
    console.warn("\n!!! RESOLVE BENCHMARK INVALID !!!");
    for (const warning of warnings) console.warn(`!!! ${warning}`);
    console.warn("!!! Do not report these numbers as valid until fixed.\n");
  }
  console.log(`wrote ${path.relative(root, outputPath)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
