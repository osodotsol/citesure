import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { JudgeOutcome } from "@/lib/judge";
import { parseDraft } from "@/lib/parse";
import { attentionReason, formatFound, formatSupport, notCheckedNote } from "@/lib/presentation";
import { assembleCheck } from "@/lib/rules/assemble";
import { planChecks } from "@/lib/session/live-run";
import { SUPPORT_QUOTE_TEXT, makePassage } from "./helpers";
import { collectRun, fakeDeps, foundPaper, makeReference, makeRunRequest } from "./run-helpers";

const root = path.resolve(__dirname, "..", "..");
const judged = (label: "supported" | "not_confirmed", sentence: string): JudgeOutcome => ({
  status: "judged",
  judgment: {
    label,
    reason: "Model reason.",
    quotes: [{ passageId: "psg_1", sentence, stance: "supports" }],
    model: "gemini-test",
    promptVersion: "judge-v1",
  },
});
const assemble = (judgment: JudgeOutcome) =>
  assembleCheck({
    id: "chk_1", claimId: "clm_1", referenceId: "ref_1",
    resolved: foundPaper(makeReference(1)),
    evidence: { passages: [makePassage()], evidenceScope: "abstract_only" },
    judged: judgment,
  }).check;

describe("failure states without a test elsewhere", () => {
  it("F02: a citation of reference 61 is flagged, never checked", async () => {
    const entries = Array.from({ length: 61 }, (_, i) => `[${i + 1}] Author${i + 1}, A. (2020). Title number ${i + 1}. Venue.`);
    const parse = await parseDraft(`First claim [1]. Last claim [61].\n\nReferences\n\n${entries.join("\n")}`);
    expect(planChecks(parse).map((check) => check.referenceId)).toEqual(["ref_1"]);
    expect(parse.issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(["F02", "F06"]));
  });

  it("F03/F04: no page or route accepts a file", () => {
    const sources = ["app", "components"].flatMap((folder) =>
      fs
        .readdirSync(path.join(root, folder), { recursive: true, encoding: "utf8" })
        .filter((file) => /\.tsx?$/u.test(file))
        .map((file) => fs.readFileSync(path.join(root, folder, file), "utf8")),
    );
    expect(sources.join("\n")).not.toMatch(/type="file"|type=\{"file"\}|onDrop|formData\(|FileReader/u);
  });

  it("F09: not found says what was searched, and never calls the paper fake", async () => {
    const { deps } = fakeDeps({
      resolve: async () => ({
        identity: "not_found",
        accuracy: { status: "not_applicable", differs: [] },
        providerOutcomes: [
          { provider: "openalex", status: "no_match" },
          { provider: "crossref", status: "no_match" },
        ],
      }),
    });
    const { checks } = await collectRun(makeRunRequest([[1, 1]]), deps);
    const shown = [attentionReason(checks[0]), formatFound(checks[0]).detail, notCheckedNote(checks[0])].join(" ");
    expect(shown).toContain("No database we searched has this paper.");
    expect(shown).not.toMatch(/fake|fabricat|invented/iu);
    expect(checks[0].support.label).toBe("cannot_assess");
  });

  it("F11: a result from the abstract says the full text was not checked", () => {
    const check = assemble(judged("supported", SUPPORT_QUOTE_TEXT));
    expect(check.evidenceScope).toBe("abstract_only");
    expect(formatSupport(check).value).toBe("Supported");
    expect(notCheckedNote(check)).toBe("full text.");
  });

  it("F12: a claim the text doesn't cover is not confirmed, never not supported", () => {
    const check = assemble(judged("not_confirmed", SUPPORT_QUOTE_TEXT));
    expect(check.attention).toBe("review");
    expect(attentionReason(check)).toBe("The available text doesn’t cover this claim.");
    expect(`${formatSupport(check).value} ${attentionReason(check)}`).not.toMatch(/not supported|unsupported/iu);
  });

  it("F18: the card says the evidence couldn't be verified and shows no model quote", () => {
    const check = assemble(judged("supported", "A sentence the model made up."));
    expect(check.support).toMatchObject({ label: "not_confirmed", downgradedBy: "R4", quotes: [] });
    expect(formatSupport(check).detail).toMatch(/evidence couldn.t be verified/iu);
    expect(attentionReason(check)).toBe("We couldn’t match the AI’s evidence to the source text.");
    expect(JSON.stringify(check)).not.toContain("made up");
  });
});

describe("docs/FAILURE-STATES.md", () => {
  const rows = fs
    .readFileSync(path.join(root, "docs", "FAILURE-STATES.md"), "utf8")
    .split(/\r?\n/u)
    .filter((line) => /^\| F\d\d \|/u.test(line));

  it("has one row for each of F01 to F23", () => {
    const ids = Array.from({ length: 23 }, (_, index) => `F${String(index + 1).padStart(2, "0")}`);
    expect(rows.map((row) => row.slice(2, 5))).toEqual(ids);
  });

  it("names only tests that exist", () => {
    for (const row of rows) {
      const tests = [...row.matchAll(/`(tests\/[^`]+)`: “([^”]+)”/gu)];
      expect(tests.length, row).toBeGreaterThan(0);
      for (const [, file, name] of tests) {
        expect(fs.readFileSync(path.join(root, file), "utf8"), `${file}: ${name}`).toContain(name);
      }
    }
  });
});
