import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { realRunLabel, runSample } from "@/bench/scripts/lib/sample-run";
import { parseDraft } from "@/lib/parse";
import { readRealSamples } from "@/lib/real-samples";
import { pickerLabel, plantedNote, plantedOutcomes, RealSampleSchema, type PlantedError } from "@/lib/samples";
import { planChecks } from "@/lib/session/live-run";
import { fakeDeps, foundPaper, supportedOutcome } from "./run-helpers";

const root = path.resolve(__dirname, "..", "..");
const read = (id: string) => fs.readFileSync(path.join(root, "samples", "drafts", `${id}.txt`), "utf8").trim();
const input = {
  id: "proteins",
  name: "Protein passage",
  source: { title: "A paper", url: "https://example.org/paper.pdf" },
  draft: read("proteins"),
};
const options = { now: () => new Date("2026-12-24T12:00:00Z"), commit: null, script: "test", waitMs: 0 };

describe("sample drafts", () => {
  it.each([["lora", 12, 12], ["proteins", 8, 9], ["planted", 5, 5]])("%s parses fully", async (id, references, checks) => {
    const parse = await parseDraft(read(id));
    expect(parse.references).toHaveLength(references);
    expect(parse.references.every((reference) => reference.readable)).toBe(true);
    expect(parse.issues).toEqual([]);
    expect(planChecks(parse)).toHaveLength(checks);
  });
});

describe("runSample", () => {
  it("labels the output as a real run with its date", async () => {
    const sample = await runSample(input, { ...options, deps: fakeDeps().deps });
    expect(sample.label).toBe("Sample (real run, 24 Dec 2026)");
    expect(sample.run).toMatchObject({ partial: false, passes: 1, judgeModels: ["gemini-small"] });
    expect(RealSampleSchema.safeParse({ ...sample, label: "Sample (fixture)" }).success).toBe(false);
    expect(realRunLabel(new Date("2026-09-05T00:00:00Z"))).toBe("Sample (real run, 5 Sep 2026)");
  });

  it("retries only the checks that failed", async () => {
    const asked: string[] = [];
    const { deps } = fakeDeps({
      judge: async (items) =>
        new Map(
          items.map((item) => {
            asked.push(item.checkId);
            const first = asked.filter((id) => id === item.checkId).length === 1;
            return [
              item.checkId,
              item.checkId === "chk_2" && first
                ? { status: "failed", error: { code: "F15", retryable: true } }
                : supportedOutcome(item),
            ];
          }),
        ),
    });
    const sample = await runSample(input, { ...options, deps });
    expect(sample.run).toMatchObject({ partial: false, passes: 2 });
    expect(asked).toHaveLength(10);
  });

  it("refuses a run where a service failed on more than 20% of checks", async () => {
    const { deps } = fakeDeps({ judge: async () => new Map() });
    await expect(runSample(input, { ...options, deps })).rejects.toThrow("9/9 checks failed");
  });
});

describe("the demo draft with planted errors", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "bench", "corpus", "refs", "manifest.json"), "utf8"));
  const planted: PlantedError[] = [
    { kind: "wrong_year", referenceIndex: 2, corpusId: "alt-dev-07" },
    { kind: "reversed_claim", referenceIndex: 3, corpusId: "gen-dev-06" },
    { kind: "fabricated_reference", referenceIndex: 4, corpusId: "fab-dev-02" },
  ];

  it("copies every reference from the corpus, and the script lists the same three errors", async () => {
    const parse = await parseDraft(read("planted"));
    const corpus = [...manifest.genuine.dev, ...manifest.altered.dev, ...manifest.fabricated.dev];
    const ids = parse.references.map((reference) => corpus.find((entry) => entry.raw === reference.raw)?.id);
    expect(ids).toEqual(["gen-dev-01", "alt-dev-07", "gen-dev-06", "fab-dev-02", "gen-dev-08"]);
    const script = fs.readFileSync(path.join(root, "bench", "scripts", "generate-samples.ts"), "utf8");
    for (const { kind, referenceIndex, corpusId } of planted) {
      expect(script).toContain(`{ kind: "${kind}", referenceIndex: ${referenceIndex}, corpusId: "${corpusId}" }`);
    }
  });

  it("has its own label and reports honestly what the run caught", async () => {
    const { deps } = fakeDeps({
      resolve: async (reference) =>
        reference.index === 4
          ? {
              identity: "not_found",
              accuracy: { status: "not_applicable", differs: [] },
              providerOutcomes: [
                { provider: "openalex", status: "no_match" },
                { provider: "crossref", status: "no_match" },
              ],
            }
          : foundPaper(reference),
    });
    const sample = await runSample({ ...input, id: "planted", draft: read("planted"), planted }, { ...options, deps });
    expect(sample.label).toBe("Demo draft: real pipeline, 3 planted errors");
    expect(pickerLabel(sample)).toBe("Demo draft (planted errors)");
    expect(plantedNote(planted)).toBe(
      "Planted on purpose: [2] wrong year, [3] sentence says the opposite of its source, [4] invented reference.",
    );
    // The fake services miss two of the three, and the report says so.
    expect(plantedOutcomes(sample).map((outcome) => outcome.caught)).toEqual([false, false, true]);
    expect(RealSampleSchema.safeParse({ ...sample, planted: undefined }).success).toBe(false);
    expect(RealSampleSchema.safeParse({ ...sample, label: "Sample (real run, 24 Dec 2026)" }).success).toBe(false);
  });
});

describe("samples/*.json", () => {
  it("are read for the picker, leaving out files that do not exist", () => {
    expect(readRealSamples().map((sample) => sample.id)).toEqual(expect.arrayContaining(["lora", "proteins"]));
    expect(readRealSamples(path.join(root, "samples", "drafts"))).toEqual([]);
  });

  const files = fs.readdirSync(path.join(root, "samples")).filter((file) => file.endsWith(".json"));
  it("are valid, labelled real runs", () => {
    for (const file of files) {
      const sample = JSON.parse(fs.readFileSync(path.join(root, "samples", file), "utf8"));
      expect(RealSampleSchema.safeParse(sample).error?.issues ?? []).toEqual([]);
    }
  });
});
