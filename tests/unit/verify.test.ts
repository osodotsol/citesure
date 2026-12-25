import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authorLabels } from "@/bench/scripts/lib/label-review";
import { readEvidence } from "@/scripts/lib/evidence-numbers";
import { verifyEvidence } from "@/scripts/lib/verify";
import { checkClaims, readClaims, type Claims } from "@/scripts/lib/claims";
import { copyForVerify, flipOneByte, tamperCheck, TAMPERED_FILE } from "@/scripts/lib/tamper";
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
  // These tests change the evidence files alone; README.md and the ledger have their own below.
  const ok = verifyEvidence(root, (line) => lines.push(line), { details: true, published: false });
  expect(lines.at(-1)).toMatch(ok ? /^VERIFY OK$/u : /^VERIFY FAILED: evidence\/\S* ./u);
  return { ok, failures: lines.filter((line) => line.startsWith("VERIFY FAILED")).join("\n"), text: lines.join("\n") };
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

describe("npm run verify", () => {
  const run = (root: string) => {
    const lines: string[] = [];
    return { ok: verifyEvidence(root, (line) => lines.push(line)), lines };
  };

  it("prints one line for each step, then VERIFY OK", () => {
    const { ok, lines } = run(repoRoot);
    expect(ok).toBe(true);
    expect(lines).toHaveLength(5);
    expect(lines[0]).toMatch(/^✔ evidence checksums match \(\d+ files\)$/u);
    expect(lines[1]).toBe("✔ judge results re-graded from saved raw replies");
    expect(lines[2]).toBe("✔ README numbers match evidence");
    expect(lines[3]).toMatch(/^✔ claims ledger: \d+ SUPPORTED, \d+ PARTIAL, \d+ UNMEASURED, \d+ NOT_CLAIMED$/u);
    expect(lines[4]).toBe("VERIFY OK");
  });

  it("names the file and the reason when README.md was edited by hand", () => {
    const { root, cleanup } = copyForVerify(repoRoot);
    try {
      const file = path.join(root, "README.md");
      fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("**10 / 9**", "**10 / 10**"));
      const { ok, lines } = run(root);
      expect(ok).toBe(false);
      expect(lines).toContain("✘ README numbers match evidence");
      expect(lines.at(-1)).toBe("VERIFY FAILED: README.md differs from what npm run stats writes");
    } finally {
      cleanup();
    }
  });

  it("names a file that is no longer valid JSON", () => {
    const { root, cleanup } = copyForVerify(repoRoot);
    try {
      fs.writeFileSync(path.join(root, "evidence", "run-time.json"), "{");
      expect(run(root).lines).toContain("VERIFY FAILED: evidence/run-time.json is not valid JSON");
    } finally {
      cleanup();
    }
  });
});

describe("npm run verify:tamper", () => {
  it("is refused by verify, and leaves the committed file alone", () => {
    const file = path.join(repoRoot, TAMPERED_FILE);
    const before = fs.readFileSync(file);
    const lines: string[] = [];
    expect(tamperCheck(repoRoot, (line) => lines.push(line))).toBe(true);
    expect(lines).toContain(`VERIFY FAILED: ${TAMPERED_FILE} has changed`);
    expect(lines.at(-1)).toMatch(/^TAMPER CHECK OK/u);
    expect(fs.readFileSync(file).equals(before)).toBe(true);
  });

  it("changes exactly one byte", () => {
    const { root, cleanup } = copyForVerify(repoRoot);
    try {
      const file = path.join(root, TAMPERED_FILE);
      const before = fs.readFileSync(file);
      const { offset } = flipOneByte(file);
      const after = fs.readFileSync(file);
      expect(after).toHaveLength(before.length);
      expect([...after.keys()].filter((index) => after[index] !== before[index])).toEqual([offset]);
    } finally {
      cleanup();
    }
  });
});

describe("the claims ledger", () => {
  const ledger = readClaims(repoRoot);
  /** The committed ledger with one claim changed. */
  const change = (id: string, edit: Partial<Claims["claims"][number]>): string[] =>
    checkClaims(repoRoot, {
      ...ledger,
      claims: ledger.claims.map((item) => (item.id === id ? { ...item, ...edit } : item)),
    }).map(({ reason }) => reason);

  it("lists what is not measured", () => {
    const unmeasured = ledger.claims.filter(({ status }) => status === "UNMEASURED").map(({ id }) => id);
    expect(unmeasured).toEqual(["live-time-vercel", "student-draft-accuracy", "full-text-checking", "retracted-papers", "non-english-sources"]);
  });

  it("refuses a missing file, a missing test and a claim without evidence", () => {
    expect(change("pdf-report", { evidence: ["tests/e2e/none.spec.ts"] })).toEqual(["pdf-report: tests/e2e/none.spec.ts does not exist"]);
    expect(change("pdf-report", { evidence: ["tests/e2e/report.spec.ts#no such test"] })).toEqual([
      'pdf-report: tests/e2e/report.spec.ts has no test "no such test"',
    ]);
    expect(change("pdf-report", { evidence: [], evidenceClass: null })).toEqual(["pdf-report: is SUPPORTED without evidence"]);
  });

  it("refuses a number that differs from the evidence, or that is written but not listed", () => {
    const item = ledger.claims.find(({ id }) => id === "fabricated-detection")!;
    const numbers = item.numbers!.map((number) => (number.split === "test" ? { ...number, value: "10/10" } : number));
    expect(change(item.id, { numbers })).toContain("fabricated-detection: Fabricated references flagged is 9/10, not 10/10");
    expect(change("pdf-report", { claim: "It works 5/5 times." })).toEqual(["pdf-report: writes 5/5 without listing it under numbers"]);
  });
});
