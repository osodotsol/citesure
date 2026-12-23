import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseDraft } from "../../lib/parse";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..", "..");
const docsDir = path.join(root, "bench", "corpus", "docs");
const expectedDir = path.join(root, "bench", "corpus", "expected");
const resultsDir = path.join(root, "bench", "results");
const outputPath = path.join(resultsDir, "parse-accuracy.json");

type ExpectedReference = {
  key: string;
  index: number | null;
  raw: string;
  title: string | null;
  authors: string[];
  year?: number;
  doi?: string;
  arxivId?: string;
  readable: boolean;
};

type ExpectedMarker = {
  marker: string;
  claimIndex: number;
  referenceKeys: string[];
};

type ExpectedDocument = {
  id: string;
  category: string[];
  description: string;
  style: string | null;
  referenceCount: number;
  totalEntriesInDraft: number;
  references: ExpectedReference[];
  claims: string[];
  markers: ExpectedMarker[];
  issues: string[];
};

type DocumentResult = {
  id: string;
  category: string[];
  description: string;
  references: { expected: number; parsed: number };
  entries: { correct: number; total: number; accuracy: number | null };
  markers: { correct: number; total: number; accuracy: number | null };
  claims: { expected: number; parsed: number };
  issues: { expected: string[]; parsed: string[] };
  failures: string[];
};

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function ratio(correct: number, total: number): number | null {
  return total === 0 ? null : Number((correct / total).toFixed(4));
}

function sameArray(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function getCommit(): string | null {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

async function main() {
  const expectedFiles = fs
    .readdirSync(expectedDir)
    .filter((name) => name.endsWith(".json"))
    .sort();

  const perDocument: DocumentResult[] = [];
  const allFailures: string[] = [];
  let totalEntries = 0;
  let correctEntries = 0;
  let totalMarkers = 0;
  let correctMarkers = 0;

  for (const expectedFile of expectedFiles) {
    const expected = JSON.parse(
      fs.readFileSync(path.join(expectedDir, expectedFile), "utf8"),
    ) as ExpectedDocument;
    const docPath = path.join(docsDir, `${expected.id}.txt`);
    const failures: string[] = [];

    if (!fs.existsSync(docPath)) {
      const failure = `${expected.id}: missing document ${path.relative(root, docPath)}`;
      allFailures.push(failure);
      perDocument.push({
        id: expected.id,
        category: expected.category,
        description: expected.description,
        references: { expected: expected.referenceCount, parsed: 0 },
        entries: { correct: 0, total: expected.referenceCount, accuracy: 0 },
        markers: { correct: 0, total: expected.markers.length, accuracy: 0 },
        claims: { expected: expected.claims.length, parsed: 0 },
        issues: { expected: [...expected.issues].sort(), parsed: [] },
        failures: [failure],
      });
      totalEntries += expected.referenceCount;
      totalMarkers += expected.markers.length;
      continue;
    }

    const text = fs.readFileSync(docPath, "utf8");
    const parsed = await parseDraft(text);

    // Reference count and entry splits (raw text + number).
    if (parsed.references.length !== expected.referenceCount) {
      failures.push(
        `reference count: expected ${expected.referenceCount}, parsed ${parsed.references.length}`,
      );
    }

    const parsedByPosition = parsed.references;
    const entriesTotal = expected.references.length;
    let entriesCorrect = 0;
    for (let i = 0; i < entriesTotal; i += 1) {
      const expectedRef = expected.references[i];
      const parsedRef = parsedByPosition[i];
      if (!parsedRef) {
        failures.push(`entry ${i + 1} (${expectedRef.key}): missing`);
        continue;
      }
      const rawMatches = normalize(parsedRef.raw) === normalize(expectedRef.raw);
      const indexMatches = parsedRef.index === expectedRef.index;
      if (rawMatches && indexMatches) {
        entriesCorrect += 1;
      } else {
        failures.push(
          `entry ${i + 1} (${expectedRef.key}): ${
            !rawMatches ? "raw text differs" : "reference number differs"
          }`,
        );
      }

      // Field extraction is reported separately from entry splitting.
      if ((parsedRef.title ?? null) !== (expectedRef.title ?? null)) {
        failures.push(
          `field title (${expectedRef.key}): expected ${JSON.stringify(expectedRef.title)}, parsed ${JSON.stringify(parsedRef.title ?? null)}`,
        );
      }
      if (!sameArray(parsedRef.authors, expectedRef.authors)) {
        failures.push(
          `field authors (${expectedRef.key}): expected ${JSON.stringify(expectedRef.authors)}, parsed ${JSON.stringify(parsedRef.authors)}`,
        );
      }
      if ((parsedRef.year ?? null) !== (expectedRef.year ?? null)) {
        failures.push(
          `field year (${expectedRef.key}): expected ${expectedRef.year ?? null}, parsed ${parsedRef.year ?? null}`,
        );
      }
      if ((parsedRef.doi ?? null) !== (expectedRef.doi ?? null)) {
        failures.push(
          `field doi (${expectedRef.key}): expected ${expectedRef.doi ?? null}, parsed ${parsedRef.doi ?? null}`,
        );
      }
      if ((parsedRef.arxivId ?? null) !== (expectedRef.arxivId ?? null)) {
        failures.push(
          `field arxivId (${expectedRef.key}): expected ${expectedRef.arxivId ?? null}, parsed ${parsedRef.arxivId ?? null}`,
        );
      }
    }

    // Marker links: map parsed reference ids to expected reference keys by position.
    const keyByParsedId = new Map<string, string>();
    for (let i = 0; i < expected.references.length; i += 1) {
      const parsedRef = parsedByPosition[i];
      if (parsedRef) keyByParsedId.set(parsedRef.id, expected.references[i].key);
    }

    const markersTotal = expected.markers.length;
    let markersCorrect = 0;
    for (let i = 0; i < markersTotal; i += 1) {
      const expectedMarker = expected.markers[i];
      const parsedCitation = parsed.citations[i];
      if (!parsedCitation) {
        failures.push(`marker ${i + 1} ${expectedMarker.marker}: missing citation`);
        continue;
      }
      const parsedKeys = parsedCitation.referenceIds.map(
        (id) => keyByParsedId.get(id) ?? `unmapped:${id}`,
      );
      const expectedKeys = [...expectedMarker.referenceKeys].sort();
      const actualKeys = [...parsedKeys].sort();
      if (parsedCitation.marker === expectedMarker.marker && sameArray(actualKeys, expectedKeys)) {
        markersCorrect += 1;
      } else {
        failures.push(
          `marker ${i + 1}: expected ${expectedMarker.marker} -> [${expectedKeys.join(", ")}], parsed ${parsedCitation.marker} -> [${actualKeys.join(", ")}]`,
        );
      }
    }
    if (parsed.citations.length !== markersTotal) {
      failures.push(`citation count: expected ${markersTotal}, parsed ${parsed.citations.length}`);
    }

    // Claims and issues are reported for transparency.
    const parsedClaims = parsed.claims.map((claim) => normalize(claim.text));
    const expectedClaims = expected.claims.map((claim) => normalize(claim));
    if (!sameArray(parsedClaims, expectedClaims)) {
      failures.push(
        `claims differ: expected ${expectedClaims.length}, parsed ${parsedClaims.length}`,
      );
    }
    const parsedIssues = parsed.issues.map((issue) => issue.code).sort();
    const expectedIssues = [...expected.issues].sort();
    if (!sameArray(parsedIssues, expectedIssues)) {
      failures.push(
        `issues differ: expected [${expectedIssues.join(", ")}], parsed [${parsedIssues.join(", ")}]`,
      );
    }

    totalEntries += entriesTotal;
    correctEntries += entriesCorrect;
    totalMarkers += markersTotal;
    correctMarkers += markersCorrect;
    for (const failure of failures) allFailures.push(`${expected.id}: ${failure}`);

    perDocument.push({
      id: expected.id,
      category: expected.category,
      description: expected.description,
      references: { expected: expected.referenceCount, parsed: parsed.references.length },
      entries: {
        correct: entriesCorrect,
        total: entriesTotal,
        accuracy: ratio(entriesCorrect, entriesTotal),
      },
      markers: {
        correct: markersCorrect,
        total: markersTotal,
        accuracy: ratio(markersCorrect, markersTotal),
      },
      claims: { expected: expectedClaims.length, parsed: parsedClaims.length },
      issues: { expected: expectedIssues, parsed: parsedIssues },
      failures,
    });
  }

  const report = {
    generatedAt: new Date().toISOString(),
    commit: getCommit(),
    script: "bench/scripts/parse-accuracy.ts",
    corpus: {
      documents: expectedFiles.length,
      docsDir: "bench/corpus/docs",
      expectedDir: "bench/corpus/expected",
    },
    entrySplitAccuracy: {
      correct: correctEntries,
      total: totalEntries,
      accuracy: ratio(correctEntries, totalEntries),
    },
    markerLinkAccuracy: {
      correct: correctMarkers,
      total: totalMarkers,
      accuracy: ratio(correctMarkers, totalMarkers),
    },
    perDocument,
    failures: allFailures,
  };

  fs.mkdirSync(resultsDir, { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  const entryPct = totalEntries === 0 ? "n/a" : `${((correctEntries / totalEntries) * 100).toFixed(1)}%`;
  const markerPct = totalMarkers === 0 ? "n/a" : `${((correctMarkers / totalMarkers) * 100).toFixed(1)}%`;
  console.log(`entry-split accuracy: ${correctEntries}/${totalEntries} (${entryPct})`);
  console.log(`marker-link accuracy: ${correctMarkers}/${totalMarkers} (${markerPct})`);
  if (allFailures.length > 0) {
    console.log(`failures: ${allFailures.length}`);
    for (const failure of allFailures.slice(0, 20)) console.log(`  - ${failure}`);
  }
  console.log(`wrote ${path.relative(root, outputPath)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
