import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { computeSums, SUMS_FILE } from "@/scripts/evidence-sums.mjs";
import { proveFinalRun, PROOF_LABEL, RUN_FOLDER } from "@/scripts/lib/proof";
import { copyForVerify } from "@/scripts/lib/tamper";
import { repoRoot } from "./evidence-root";

function prove(root: string) {
  const lines: string[] = [];
  return { ok: proveFinalRun(root, (line) => lines.push(line)), lines, text: lines.join("\n") };
}
/** Prove a copy whose saved file was changed. */
function withChange(name: string, change: (text: string) => string) {
  const { root, cleanup } = copyForVerify(repoRoot);
  try {
    const file = path.join(root, name);
    fs.writeFileSync(file, change(fs.readFileSync(file, "utf8")));
    fs.writeFileSync(path.join(root, "evidence", SUMS_FILE), computeSums(path.join(root, "evidence")));
    return prove(root);
  } finally {
    cleanup();
  }
}

describe("npm run proof", () => {
  it("replays the final run offline: twelve classes, dev and test apart, with every wrong case", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { ok, lines, text } = prove(repoRoot);
    vi.unstubAllGlobals();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(ok).toBe(true);
    expect(lines[0]).toBe(PROOF_LABEL);
    expect(lines.at(-1)).toBe("ALL PASS RULES MET");
    expect(lines.filter((line) => /^✔ \d+\./u.test(line))).toHaveLength(12);
    expect(text).toMatch(/3\.\s+Fabricated references flagged\s+dev 10\/10\s+test 9\/10\s+wrong: fab-test-09/u);
    expect(text).toMatch(/9\.\s+Judge agreement, author labels\s+dev 15\/17\s+test 17\/17\s+wrong: par-dev-04, sup-dev-03/u);
  });

  it("says that the rules set no minimum score", () => {
    expect(prove(repoRoot).text).toContain("They set no minimum score.");
  });

  it("names the rule that is broken when a count was changed", () => {
    const { ok, lines } = withChange(`${RUN_FOLDER}resolve-bench.json`, (text) =>
      text.replace('"fabricatedFlaggedCount": 9', '"fabricatedFlaggedCount": 8'));
    expect(ok).toBe(false);
    expect(lines.at(-1)).toBe("PASS RULES NOT MET: resolve: counts recomputed from the saved rows equal the saved counts");
  });

  it("refuses rules that were changed after the run", () => {
    const { ok, lines } = withChange("evidence/PROTOCOL-judge.txt", (text) => `${text}Any score is fine.\n`);
    expect(ok).toBe(false);
    expect(lines.at(-1)).toMatch(/^PASS RULES NOT MET: judge: rules unchanged since/u);
  });
});
