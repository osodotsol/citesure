import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { generatedOn, readStats, realSampleSupport, renderReadme, resultsTable, sampleOutcome, samplesTable, renderStats, STATS_END, STATS_START } from "@/scripts/lib/stats";
import { copyEvidenceRoot, repoRoot } from "./evidence-root";

let copy: ReturnType<typeof copyEvidenceRoot>;
beforeEach(() => {
  copy = copyEvidenceRoot();
});
afterEach(() => copy.cleanup());

const row = (text: string, claim: string) =>
  text.split("\n").find((line) => line.startsWith(`| ${claim} |`))?.split("|").map((cell) => cell.trim()) ?? [];

describe("renderStats", () => {
  it("shows dev and test apart as counts, with command and file", () => {
    expect(row(renderStats(copy.root), "Fabricated references flagged")).toEqual([
      "", "Fabricated references flagged", "10/10", "9/10",
      "`npm run bench:resolve`", "[resolve-bench.json](evidence/resolve-bench.json)", "",
    ]);
  });

  it("gives the judge's answers by label under both label versions, with the model", () => {
    const [{ tables }] = readStats(copy.root).judge;
    expect(tables.map(({ split, labels }) => `${split} ${labels}`)).toEqual([
      "dev original", "dev author-reviewed", "test original", "test author-reviewed",
    ]);
    for (const { models, confusion } of tables) {
      expect(models).toEqual(["gemini-3.5-flash-lite"]);
      expect(Object.values(confusion).flatMap((row) => Object.values(row)).reduce((sum, n) => sum + n, 0)).toBe(17);
    }
    // The author's label moves one dev case from supported to partially supported.
    expect(tables[0].correctPerLabel.supported).toBe("5/5");
    expect(tables[1].correctPerLabel).toMatchObject({ supported: "4/4", partially_supported: "3/5" });
  });

  it("never writes a percentage", () => {
    expect(renderStats(copy.root)).not.toMatch(/\d\s*%|per ?cent/iu);
  });

  it("writes 'not yet run' for a missing file and for valid: false", () => {
    copy.remove("resolve-bench.json");
    copy.edit("judge-bench.json", (json) => (json.valid = false));
    copy.edit("run-time.json", (json) => (json.summary = null));
    const text = renderStats(copy.root);
    expect(row(text, "Fabricated references flagged").slice(2, 4)).toEqual(["not yet run", "not yet run"]);
    expect(row(text, "AI judge gave the labelled answer").slice(2, 4)).toEqual(["not yet run", "not yet run"]);
    expect(row(text, "Median time of the valid runs")[2]).toBe("not yet run");
    expect(row(text, "Citation markers linked correctly (same drafts)")[2]).toBe("19/19");
  });

  it("uses recomputed numbers, not the stored summary, and refuses to guess", () => {
    copy.edit("judge-bench.json", (json) => (json.dev.all.correct = "17/17"));
    expect(row(renderStats(copy.root), "AI judge gave the labelled answer")[2]).toBe("16/17");
    copy.edit("judge-bench.json", (json) => json.dev.results.pop());
    expect(() => renderStats(copy.root)).toThrow(/cannot be recomputed/u);
  });
});

describe("resultsTable", () => {
  it("shows items and correct answers for dev and test, with the receipt", () => {
    const text = resultsTable(repoRoot);
    expect(row(text, "Fabricated references flagged").slice(2, 4)).toEqual(["10 / 10", "**10 / 9**"]);
    // Rows that count mistakes are turned round, and the earlier count stays visible.
    expect(row(text, "Genuine references not falsely flagged")[3]).toBe("**10 / 10**");
    expect(row(text, "Genuine references not falsely flagged")[4]).toContain("Before one label changed after the test: 10/10 and 9/10.");
    expect(row(text, "“Supported” right when shown")[4]).toContain("With the author’s label: 4/5 and 5/5.");
    expect(text).toContain("(evidence/runs/2026-12-25-5567bb1/judge-bench.json)");
  });

  it("says not yet run when there is no final run", () => {
    expect(row(resultsTable(copy.root), "Ambiguous references").slice(2, 4)).toEqual(["not yet run", "not yet run"]);
  });
});

describe("README.md", () => {
  it("names only tests that exist in the table of tested behaviour", () => {
    const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
    const rows = [...readme.matchAll(/^\| .+ \| “(.+)” \| \[[^\]]+\]\((tests\/[^)]+)\) \|$/gmu)];
    expect(rows.length).toBeGreaterThan(7);
    for (const [, name, file] of rows) expect(fs.readFileSync(path.join(repoRoot, file), "utf8"), name).toContain(name);
  });

  it("JUDGES.md and AI_USAGE.md give the computed counts", () => {
    const read = (file: string) => fs.readFileSync(path.join(repoRoot, file), "utf8");
    const { labels } = readStats(repoRoot);
    expect(read("JUDGES.md")).toContain(labels);
    expect(read("AI_USAGE.md")).toContain(labels);
    const demo = sampleOutcome(repoRoot, "planted");
    expect(read("JUDGES.md").replaceAll("**", "").replaceAll("'", "’")).toContain(demo);
    const planted = JSON.parse(read("samples/planted.json")) as { planted: unknown[] };
    expect(demo).toContain(`${planted.planted.length} Needs attention`);
    const [attention, , fine] = demo.split(", ");
    expect(read("README.md")).toContain(`You should see **${attention}** and **${fine}**`);
  });

  it("links only to files that exist", () => {
    const files = ["README.md", "JUDGES.md", "REPRODUCE.md", "PRIVACY.md", "THREAT_MODEL.md", "AI_USAGE.md", "evidence/README.md", "docs/README.md", "docs/hackathon.md"];
    const missing = files.flatMap((file) => {
      const text = fs.readFileSync(path.join(repoRoot, file), "utf8");
      return [...text.matchAll(/(?:\]\(|src=")(?!https?:|#|mailto:)([^)#"\s]+)/gu)]
        .map(([, link]) => path.posix.join(path.posix.dirname(file), link))
        .filter((link) => !fs.existsSync(path.join(repoRoot, link)))
        .map((link) => `${file}: ${link}`);
    });
    expect(missing).toEqual([]);
  });
});

describe("samplesTable", () => {
  it("takes every date, commit and count from the sample file", () => {
    const file = path.join(copy.root, "samples", "lora.json");
    const sample = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify({ ...sample, generatedAt: "2026-01-02T03:04:05.000Z", commit: "abcdef0123", checks: sample.checks.slice(0, 2) }));
    const rows = samplesTable(copy.root).split("\n");
    expect(rows).toHaveLength(5);
    expect(rows[3]).toContain("| 2 | 2026-01-02 03:04 UTC | `abcdef0` |");
    expect(rows[2]).toContain("3 planted errors");
  });
});

describe("renderReadme", () => {
  it("replaces only the text between the markers", () => {
    const text = renderReadme(`before\r\n${STATS_START}\nold 99/99\n${STATS_END}\nafter {{real-sample-support}}\n`, copy.root, "2026-01-02");
    expect(text.startsWith(`before\n${STATS_START}\n`)).toBe(true);
    expect(text).not.toContain("99/99");
    expect(generatedOn(text)).toBe("2026-01-02");
    expect(text.endsWith(`${STATS_END}\nafter ${realSampleSupport(copy.root)}\n`)).toBe(true);
  });

  it("rejects missing markers and unknown placeholders", () => {
    expect(() => renderReadme("no markers", copy.root, "2026-01-02")).toThrow(/markers/u);
    expect(() => renderReadme(`${STATS_START}${STATS_END}{{typo}}`, copy.root, "2026-01-02")).toThrow(/typo/u);
  });

  it("README.md is exactly what npm run stats writes", () => {
    const read = (name: string) => fs.readFileSync(path.join(repoRoot, name), "utf8").replace(/\r\n/gu, "\n");
    expect(read("README.md")).toBe(renderReadme(read("README.template.md"), repoRoot, generatedOn(read("README.md"))));
  });
});
