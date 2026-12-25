import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authorLabels } from "@/bench/scripts/lib/label-review";
import { readEvidence } from "@/scripts/lib/evidence-numbers";
import { verifyEvidence } from "@/scripts/lib/verify";
import { copyEvidenceRoot, repoRoot } from "./evidence-root";

let copy: ReturnType<typeof copyEvidenceRoot>;
beforeEach(() => {
  copy = copyEvidenceRoot();
});
afterEach(() => {
  copy.cleanup();
  vi.unstubAllGlobals();
});

function verify(root = copy.root) {
  const lines: string[] = [];
  const ok = verifyEvidence(root, (line) => lines.push(line));
  expect(lines.at(-1)).toBe(ok ? "VERIFY OK" : "VERIFY FAILED");
  return { ok, failures: lines.filter((line) => line.startsWith("FAIL")).join("\n"), text: lines.join("\n") };
}

describe("verifyEvidence", () => {
  it("passes on the committed evidence, without network, naming the file of each number", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { ok, text } = verify(repoRoot);
    expect(ok).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    for (const line of text.split("\n").filter((item) => /\d+\/\d+/u.test(item) && item.startsWith("ok"))) {
      expect(line).toMatch(/\[evidence\/(?:runs\/[\w-]+\/)?[\w-]+\.json\]$/u);
    }
  });

  it("fails when a file changed after its hash was written", () => {
    copy.edit("run-time.json", (json) => (json.note = "x"), false);
    expect(verify().failures).toContain("run-time.json has changed");
  });

  it("fails when a listed file is missing", () => {
    copy.remove("judge-bench.json");
    expect(verify().failures).toContain("judge-bench.json is listed but missing");
  });

  it("fails when a stored summary does not match its rows", () => {
    copy.edit("judge-bench.json", (json) => (json.dev.all.correct = "17/17"));
    copy.edit("resolve-bench.json", (json) => (json.test.fabricatedFlaggedCount = 10));
    copy.edit("run-time.json", (json) => (json.summary.medianMs = 60_000));
    copy.edit("parse-accuracy.json", (json) => (json.markerLinkAccuracy.correct = 18));
    const { ok, failures } = verify();
    expect(ok).toBe(false);
    expect(failures.split("\n")).toHaveLength(4);
    expect(failures).toContain("16/17 (the file says 17/17)");
    expect(failures).toContain("9/10 (the file says 10/10)");
  });

  it("grades against the corpus labels, not the labels copied into the file", () => {
    copy.edit("judge-bench.json", (json) => {
      const miss = json.dev.results.find((row: { id: string }) => row.id === "par-dev-04");
      miss.expected = miss.final;
      json.dev.all.correct = "17/17";
    });
    expect(verify().failures).toContain("16/17 (the file says 17/17)");
  });

  it("fails when cases were left out or a verdict does not follow from the model label", () => {
    copy.edit("resolve-bench.json", (json) => json.test.results.pop());
    copy.edit("judge-bench.json", (json) => (json.test.results[0].final = "contradicted"));
    const { failures } = verify();
    expect(failures).toContain("not the cases in bench/corpus");
    expect(failures).toContain("does not follow from the model's label");
  });

  it("fails when a file claims to be valid with too many failed requests", () => {
    copy.edit("resolve-bench.json", (json) => {
      for (const row of json.dev.results) row.actual.providerOutcomes = [{ provider: "openalex", status: "failed" }];
    });
    expect(verify().failures).toContain('dev: "valid" does not match');
  });

  it("fails when a timed run is marked valid although checks are missing", () => {
    copy.edit("run-time.json", (json) => (json.runs[0].finished = 12));
    const { failures } = verify();
    expect(failures).toContain('"valid" does not match the counts of this run');
    expect(failures).toContain("2/3 (the file says 3/3)");
  });

  it("repeats the quote checks when the model's quotes were saved", () => {
    const save = (sentence: string) =>
      copy.edit("judge-bench.json", (json) => {
        for (const split of ["dev", "test"]) {
          for (const row of json[split].results) row.modelQuotes = [];
        }
        const row = json.dev.results.find((item: { id: string }) => item.id === "sup-dev-04");
        const passage = JSON.parse(
          fs.readFileSync(path.join(copy.root, "bench/corpus/abstracts", `${row.paperId}.json`), "utf8"),
        ).passage;
        row.modelQuotes = [{ passageId: passage.id, sentence, stance: "supports" }];
      });
    save("LoRA mitigates forgetting more than common regularization techniques");
    expect(verify().failures).not.toContain("sup-dev-04");
    save("A sentence that is not in the abstract at all.");
    const { failures, text } = verify();
    expect(failures).toContain("sup-dev-04: the quote checks now give not_confirmed, not supported");
    expect(text).not.toContain("did not save Gemini's raw replies");
  });

  it("gives no numbers for a file marked invalid", () => {
    copy.edit("judge-bench.json", (json) => (json.valid = false));
    const { text } = verify();
    expect(text).toContain("not yet run");
    expect(text).not.toContain("AI judge gave");
  });

  it("fails when nothing gives a number", () => {
    for (const name of ["judge-bench.json", "resolve-bench.json", "parse-accuracy.json"]) {
      copy.edit(name, (json) => (json.valid = false));
    }
    copy.edit("run-time.json", (json) => (json.summary = null));
    expect(verify().failures).toContain("no evidence file gives any number");
  });
});

describe("readEvidence", () => {
  it("says when the judge's raw replies were not saved", () => {
    const judge = readEvidence(repoRoot).find((report) => report.file.includes("judge"));
    expect(judge?.notes.join()).toContain("did not save Gemini's raw replies");
  });
});

describe("authorLabels", () => {
  it("reads the label written next to a ticked Disagree box only", () => {
    const sheet = (box: string) => `## sup-dev-03\n\n- [ ] Agree\n- [${box}] Disagree. Correct label: \`partially_supported\` why\n`;
    expect([...authorLabels(sheet("x"))]).toEqual([["sup-dev-03", "partially_supported"]]);
    expect(authorLabels(sheet(" ")).size).toBe(0);
  });
});
