import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseDraft } from "../../lib/parse";

type PaperMeta = {
  id: string;
  file: string;
  source: string;
};

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..", "..");
const papersDir = path.join(root, "bench", "corpus", "real-papers");
const outputPath = path.join(root, "bench", "results", "parse-spot-check.json");

const PAPERS: PaperMeta[] = [
  {
    id: "primacy-magnitude",
    file: "01-primacy-magnitude.txt",
    source:
      "https://papers.neurips.cc/paper_files/paper/2025/file/0010665e949927b74faf6e3ada6d7f72-Paper-Conference.pdf",
  },
  {
    id: "neuralplexer3",
    file: "02-neuralplexer3.txt",
    source:
      "https://papers.neurips.cc/paper_files/paper/2025/file/0010031a1b4910aa67edbda26a705518-Paper-Conference.pdf",
  },
  {
    id: "come",
    file: "03-come.txt",
    source:
      "https://papers.neurips.cc/paper_files/paper/2025/file/00194580e10ce254fc5cefb93d3dd996-Paper-Conference.pdf",
  },
];

function normalize(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/\f/g, "\n");
}

function countActualReferences(text: string): number {
  const normalized = normalize(text);
  const heading = normalized.match(/^References$/m);
  if (!heading || heading.index === undefined) return 0;
  const after = normalized.slice(heading.index);
  const end = after.match(/^(Appendix|NeurIPS Paper Checklist)/m);
  const section = end && end.index !== undefined ? after.slice(0, end.index) : after;
  const matches = section.matchAll(/^[ \t]*(?:\[(\d+)\]|(\d+)[.)])[ \t]/gm);
  let max = 0;
  for (const match of matches) {
    const value = Number.parseInt(match[1] ?? match[2] ?? "0", 10);
    if (value > max && value <= 200) max = value;
  }
  return max;
}

function getCommit(): string | null {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

async function main() {
  const results = [];
  for (const paper of PAPERS) {
    const text = fs.readFileSync(path.join(papersDir, paper.file), "utf8");
    const parsed = await parseDraft(text);
    const actual = countActualReferences(text);
    results.push({
      id: paper.id,
      source: paper.source,
      actualReferenceCount: actual,
      parsedReferenceCount: parsed.references.length,
      cappedAt60: parsed.issues.some((issue) => issue.code === "F02"),
      stats: parsed.stats,
      firstTen: parsed.references.slice(0, 10).map((reference, index) => ({
        index: index + 1,
        raw: reference.raw,
        title: reference.title ?? null,
        readable: reference.readable,
      })),
    });
  }

  const report = {
    generatedAt: new Date().toISOString(),
    commit: getCommit(),
    script: "bench/scripts/parse-spot-check.ts",
    papers: results,
  };

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  for (const paper of results) {
    console.log(
      `${paper.id}: parsed ${paper.parsedReferenceCount} / actual ${paper.actualReferenceCount}${paper.cappedAt60 ? " (capped at 60)" : ""}`,
    );
  }
  console.log(`wrote ${path.relative(root, outputPath)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
