import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { realRunLabel, runSample } from "@/bench/scripts/lib/sample-run";
import { parseDraft } from "@/lib/parse";
import { RealSampleSchema } from "@/lib/samples";
import { planChecks } from "@/lib/session/live-run";
import { fakeDeps, supportedOutcome } from "./run-helpers";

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
  it.each([["lora", 12, 12], ["proteins", 8, 9]])("%s parses fully", async (id, references, checks) => {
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

describe("samples/*.json", () => {
  const files = fs.readdirSync(path.join(root, "samples")).filter((file) => file.endsWith(".json"));
  it("are valid, labelled real runs", () => {
    for (const file of files) {
      const sample = JSON.parse(fs.readFileSync(path.join(root, "samples", file), "utf8"));
      expect(RealSampleSchema.safeParse(sample).error?.issues ?? []).toEqual([]);
    }
  });
});
