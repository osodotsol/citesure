import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolveReference, createResolveContext } from "../../lib/resolve";
import { getEvidenceForSource } from "../../lib/evidence";
import { extractFields } from "../../lib/parse";
import type { DiffersField } from "../../lib/model";
import type { ResolveRequest } from "../../lib/resolve/types";
import {
  countLabel,
  isFabricatedFlagged,
  isGenuineFalseAlarm,
  isSplitValid,
  splitValidityWarnings,
  totalProviderFailures,
} from "./lib/validity";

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

type Relabel = {
  id: string;
  postHoc: boolean;
  before: Expected;
  after: Expected;
  evidence: string;
};

type Manifest = {
  genuine: { dev: ManifestCase[]; test: ManifestCase[] };
  fabricated: { dev: ManifestCase[]; test: ManifestCase[] };
  altered: { dev: ManifestCase[]; test: ManifestCase[] };
  ambiguous: { dev: ManifestCase[]; test: ManifestCase[] };
  tolerated: { dev: ManifestCase[]; test: ManifestCase[] };
  relabels?: Relabel[];
};

type CaseResult = {
  id: string;
  category: string;
  expected: Expected;
  expectedBefore?: Expected;
  actual: {
    identity: string;
    accuracy: string;
    differs: DiffersField[];
    sourceTitle?: string;
    sourceProvider?: string;
    sourceAuthors?: string[];
    sourceYear?: number;
    sourceDoi?: string;
    sourceUrl?: string;
    sourceScore?: { title: number; authorOverlap: number; yearDelta: number | null };
    evidenceScope?: string;
    providerOutcomes: { provider: string; status: string }[];
    requiredProviders?: string[];
    databasesSearched?: string[];
    providerFailures: {
      provider: string;
      code: string;
      retryable: boolean;
      required?: boolean;
      kind?: string;
      status?: number;
      message?: string;
    }[];
  };
  miss: boolean;
  reason?: string;
};

type SplitMetrics = {
  valid: boolean;
  validityWarnings: string[];
  cases: number;
  genuineTotal: number;
  genuineFound: number;
  genuineRecall: number | null;
  falseAlarms: number;
  falseAlarmCases: string[];
  fabricatedTotal: number;
  fabricatedFlagged: number | null;
  fabricatedFlaggedCount: number;
  fabricatedMissedCount: number;
  missedFabricatedCases: string[];
  alteredTotal: number;
  alteredDetected: number | null;
  alteredDetectedCount: number;
  alteredDetectedRightReason: number | null;
  alteredDetectedRightReasonCount: number;
  alteredFields: Record<string, { expected: number; detected: number }>;
  toleratedTotal: number;
  toleratedFalseAlarms: number;
  toleratedFalseAlarmRate: number | null;
  ambiguousTotal: number;
  ambiguousHandled: number | null;
  ambiguousHandledCount: number;
  foundWorks: number;
  foundWithAbstract: number | null;
  foundWithAbstractCount: number;
  databasesSearched: string[];
  providerRequests: number;
  requiredProviderRequests: number;
  requiredProviderFailures: Record<string, number>;
  optionalProviderFailures: Record<string, number>;
  providerFailures: Record<string, number>;
  providerFailureCauses: { provider: string; code: string; kind?: string; status?: number; count: number }[];
  providerFailureRate: number | null;
  requiredProviderFailureRate: number | null;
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
  keyPresent: boolean,
): Promise<SplitMetrics> {
  const categories = ["genuine", "fabricated", "altered", "ambiguous", "tolerated"] as const;
  const relabelMap = new Map((manifest.relabels ?? []).map((relabel) => [relabel.id, relabel]));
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
      sourceAuthors: resolved.source?.authors,
      sourceYear: resolved.source?.year,
      sourceDoi: resolved.source?.doi,
      sourceUrl: resolved.source?.url,
      sourceScore: resolved.source?.score,
      evidenceScope,
      providerOutcomes: resolved.providerOutcomes.map((outcome) => ({
        provider: outcome.provider,
        status: outcome.status,
      })),
      requiredProviders: resolved.requiredProviders ?? [],
      databasesSearched: resolved.databasesSearched ?? [],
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
      if (item.expected.accuracy === "matches") {
        if (actual.identity !== "found" || actual.accuracy !== "matches") {
          miss = true;
          reason = `genuine reference expected found/matches, got ${actual.identity}/${actual.accuracy}`;
        }
      } else if (actual.identity !== item.expected.identity) {
        miss = true;
        reason = `genuine reference expected ${item.expected.identity}, got ${actual.identity}`;
      } else if (actual.accuracy !== item.expected.accuracy) {
        miss = true;
        reason = `genuine reference expected ${item.expected.accuracy}, got ${actual.accuracy}`;
      } else if (
        item.expected.differs &&
        item.expected.differs.some((field) => !actual.differs.includes(field))
      ) {
        miss = true;
        reason = `differs fields expected [${item.expected.differs.join(", ")}], got [${actual.differs.join(", ")}]`;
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
      expectedBefore: relabelMap.get(item.id)?.before ?? item.expected,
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
  const fabricatedFlaggedCount = fabricated.filter((result) =>
    isFabricatedFlagged(result.actual),
  ).length;
  const missedFabricatedResults = fabricated.filter(
    (result) => !isFabricatedFlagged(result.actual),
  );
  const falseAlarmResults = genuine.filter(
    (result) =>
      result.expected.accuracy === "matches" && isGenuineFalseAlarm(result.actual),
  );
  const falseAlarms = falseAlarmResults.length;

  const alteredFields: Record<string, { expected: number; detected: number }> = {};
  for (const result of altered) {
    for (const field of result.expected.differs ?? []) {
      alteredFields[field] ??= { expected: 0, detected: 0 };
      alteredFields[field].expected += 1;
      if (result.actual.differs.includes(field)) alteredFields[field].detected += 1;
    }
  }
  const alteredDetectedCount = altered.filter((result) =>
    isGenuineFalseAlarm(result.actual),
  ).length;
  const alteredDetectedRightReasonCount = altered.filter(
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
  const requiredProviderFailures: Record<string, number> = {};
  const optionalProviderFailures: Record<string, number> = {};
  const causeCounts = new Map<
    string,
    { provider: string; code: string; kind?: string; status?: number; count: number }
  >();
  let providerRequests = 0;
  let requiredProviderRequests = 0;
  const databases = new Set<string>();
  for (const result of results) {
    const requiredSet = new Set(result.actual.requiredProviders ?? ["openalex", "crossref"]);
    requiredProviderRequests += requiredSet.size;
    for (const outcome of result.actual.providerOutcomes) {
      providerRequests += 1;
      databases.add(outcome.provider);
      if (outcome.status === "failed") {
        providerFailures[outcome.provider] = (providerFailures[outcome.provider] ?? 0) + 1;
        if (requiredSet.has(outcome.provider)) {
          requiredProviderFailures[outcome.provider] =
            (requiredProviderFailures[outcome.provider] ?? 0) + 1;
        }
      }
    }
    for (const failure of result.actual.providerFailures) {
      const isRequired = failure.required ?? requiredSet.has(failure.provider);
      if (!isRequired) {
        optionalProviderFailures[failure.provider] =
          (optionalProviderFailures[failure.provider] ?? 0) + 1;
      }
      const key = `${failure.provider}|${failure.code}|${failure.kind ?? ""}|${failure.status ?? ""}|${isRequired ? "required" : "optional"}`;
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
  const totalFailures = totalProviderFailures(providerFailures);
  const requiredFailures = totalProviderFailures(requiredProviderFailures);
  const valid = isSplitValid(keyPresent, requiredProviderRequests, requiredProviderFailures);
  const validityWarnings = splitValidityWarnings(
    keyPresent,
    requiredProviderRequests,
    requiredProviderFailures,
  );

  return {
    valid,
    validityWarnings,
    cases: results.length,
    genuineTotal: genuine.length,
    genuineFound,
    genuineRecall: ratio(genuineFound, genuine.length),
    falseAlarms,
    falseAlarmCases: falseAlarmResults.map((result) => result.id),
    fabricatedTotal: fabricated.length,
    fabricatedFlagged: ratio(fabricatedFlaggedCount, fabricated.length),
    fabricatedFlaggedCount,
    fabricatedMissedCount: missedFabricatedResults.length,
    missedFabricatedCases: missedFabricatedResults.map((result) => result.id),
    alteredTotal: altered.length,
    alteredDetected: ratio(alteredDetectedCount, altered.length),
    alteredDetectedCount,
    alteredDetectedRightReason: ratio(alteredDetectedRightReasonCount, altered.length),
    alteredDetectedRightReasonCount,
    alteredFields,
    toleratedTotal: tolerated.length,
    toleratedFalseAlarms,
    toleratedFalseAlarmRate: ratio(toleratedFalseAlarms, tolerated.length),
    ambiguousTotal: ambiguous.length,
    ambiguousHandled: ratio(ambiguousHandled, ambiguous.length),
    ambiguousHandledCount: ambiguousHandled,
    foundWorks: foundWorks.length,
    foundWithAbstract: ratio(foundWithAbstract, foundWorks.length),
    foundWithAbstractCount: foundWithAbstract,
    databasesSearched: [...databases].sort(),
    providerRequests,
    requiredProviderRequests,
    requiredProviderFailures,
    optionalProviderFailures,
    providerFailures,
    providerFailureCauses: [...causeCounts.values()].sort(
      (a, b) => b.count - a.count || a.provider.localeCompare(b.provider),
    ),
    providerFailureRate: ratio(totalFailures, providerRequests),
    requiredProviderFailureRate: ratio(requiredFailures, requiredProviderRequests),
    results,
    misses: results.filter((result) => result.miss),
  };
}

function summarizeResults(
  results: CaseResult[],
  expectedFor: (result: CaseResult) => Expected,
) {
  const genuine = results.filter((result) => result.category === "genuine");
  const fabricated = results.filter((result) => result.category === "fabricated");
  const altered = results.filter((result) => result.category === "altered");
  const tolerated = results.filter((result) => result.category === "tolerated");
  const ambiguous = results.filter((result) => result.category === "ambiguous");
  const falseAlarmResults = genuine.filter(
    (result) =>
      expectedFor(result).accuracy === "matches" && isGenuineFalseAlarm(result.actual),
  );
  const flaggedFabricated = fabricated.filter((result) => isFabricatedFlagged(result.actual));
  const missedFabricated = fabricated.filter((result) => !isFabricatedFlagged(result.actual));
  const alteredDetected = altered.filter((result) => isGenuineFalseAlarm(result.actual));
  const alteredRightReason = altered.filter(
    (result) =>
      result.actual.identity === "found" &&
      result.actual.accuracy === "differs" &&
      (expectedFor(result).differs ?? []).every((field) =>
        result.actual.differs.includes(field),
      ),
  );
  const toleratedFalseAlarms = tolerated.filter(
    (result) =>
      result.actual.identity !== "found" ||
      !["matches", "minor_differences"].includes(result.actual.accuracy),
  );
  const ambiguousHandled = ambiguous.filter(
    (result) => result.actual.identity === "ambiguous",
  );
  const foundWorks = results.filter((result) => result.actual.identity === "found");
  const foundWithAbstract = foundWorks.filter(
    (result) => result.actual.evidenceScope === "abstract_only",
  );
  return {
    genuineFound: countLabel(
      genuine.filter((result) => result.actual.identity === "found").length,
      genuine.length,
    ),
    falseAlarms: countLabel(falseAlarmResults.length, genuine.length),
    falseAlarmCases: falseAlarmResults.map((result) => result.id),
    fabricatedFlagged: countLabel(flaggedFabricated.length, fabricated.length),
    fabricatedMissed: countLabel(missedFabricated.length, fabricated.length),
    missedFabricatedCases: missedFabricated.map((result) => result.id),
    alteredDetected: countLabel(alteredDetected.length, altered.length),
    alteredDetectedRightReason: countLabel(alteredRightReason.length, altered.length),
    toleratedFalseAlarms: countLabel(toleratedFalseAlarms.length, tolerated.length),
    ambiguousHandled: countLabel(ambiguousHandled.length, ambiguous.length),
    foundWithAbstract: countLabel(foundWithAbstract.length, foundWorks.length),
  };
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Manifest;
  const splitArg = process.argv.find((arg) => arg.startsWith("--split="));
  const split = splitArg ? (splitArg.split("=")[1] as "dev" | "test" | "all") : "all";
  const keyPresent = Boolean(process.env.OPENALEX_API_KEY);

  const output: Record<string, unknown> = {
    generatedAt: new Date().toISOString(),
    commit: getCommit(),
    script: "bench/scripts/resolve-bench.ts",
    openAlexKeyPresent: keyPresent,
    relabelsApplied: (manifest.relabels ?? []).map((relabel) => ({
      id: relabel.id,
      postHoc: relabel.postHoc,
      before: relabel.before,
      after: relabel.after,
      evidence: relabel.evidence,
    })),
  };

  if (split === "dev" || split === "all") output.dev = await runSplit(manifest, "dev", keyPresent);
  if (split === "test" || split === "all") output.test = await runSplit(manifest, "test", keyPresent);

  const metricsList = [output.dev, output.test].filter(
    (value): value is SplitMetrics => value !== undefined,
  );
  const totalRequests = metricsList.reduce(
    (sum, metrics) => sum + metrics.requiredProviderRequests,
    0,
  );
  const totalFailures = metricsList.reduce(
    (sum, metrics) => sum + totalProviderFailures(metrics.requiredProviderFailures),
    0,
  );
  const overallFailureRate = totalRequests === 0 ? 0 : totalFailures / totalRequests;
  const warnings = metricsList.flatMap((metrics) =>
    metrics.validityWarnings.map((warning) => `${metrics === output.dev ? "dev" : "test"}: ${warning}`),
  );
  output.valid = metricsList.every((metrics) => metrics.valid);
  output.warnings = warnings;
  output.overallProviderFailureRate = Number(overallFailureRate.toFixed(4));

  const dev = output.dev as SplitMetrics | undefined;
  const test = output.test as SplitMetrics | undefined;
  if (test) {
    output.testMetricsBeforeRelabels = summarizeResults(
      test.results,
      (result) => result.expectedBefore ?? result.expected,
    );
    output.testMetricsAfterRelabels = summarizeResults(
      test.results,
      (result) => result.expected,
    );
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");

  for (const [name, metrics] of Object.entries({ dev, test })) {
    if (!metrics) continue;
    if (!metrics.valid) {
      console.warn(
        `!!! ${name}: INVALID — ${metrics.validityWarnings.join("; ")} — numbers hidden`,
      );
      continue;
    }
    console.log(
      `${name}: genuine ${countLabel(metrics.genuineFound, metrics.genuineTotal)}, false alarms ${countLabel(metrics.falseAlarms, metrics.genuineTotal)}, fabricated flagged ${countLabel(metrics.fabricatedFlaggedCount, metrics.fabricatedTotal)} (missed ${countLabel(metrics.fabricatedMissedCount, metrics.fabricatedTotal)}), altered detected ${countLabel(metrics.alteredDetectedCount, metrics.alteredTotal)} (right reason ${countLabel(metrics.alteredDetectedRightReasonCount, metrics.alteredTotal)}), tolerated false alarms ${countLabel(metrics.toleratedFalseAlarms, metrics.toleratedTotal)}, ambiguous ${countLabel(metrics.ambiguousHandledCount, metrics.ambiguousTotal)}, found with abstract ${countLabel(metrics.foundWithAbstractCount, metrics.foundWorks)}, databases ${metrics.databasesSearched.join(",")}, required failures ${JSON.stringify(metrics.requiredProviderFailures)}, optional failures ${JSON.stringify(metrics.optionalProviderFailures)}`,
    );
  }
  if (!output.valid) {
    console.warn("\n!!! RESOLVE BENCHMARK INVALID !!!");
    for (const warning of warnings) console.warn(`!!! ${warning}`);
    console.warn("!!! Invalid split numbers must not be shown or reported.\n");
  }
  console.log(`wrote ${path.relative(root, outputPath)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
