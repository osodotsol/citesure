import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkFiles, checkText, DISCLAIMER } from "@/scripts/check-repo.mjs";
import { repoRoot } from "./evidence-root";

const script = path.join(repoRoot, "scripts", "check-repo.mjs");
// Built from parts so that this file holds nothing shaped like a key.
const googleKey = `AI${"za"}${"a1B2_".repeat(7)}`;

describe("checkText", () => {
  it.each([
    googleKey,
    `sk-${"ant-api03-"}${"x".repeat(24)}`,
    `gh${"p_"}${"a".repeat(36)}`,
    `-----BEGIN RSA ${"PRIVATE"} KEY-----`,
    `GEMINI_API_KEY${"="}${"q".repeat(24)}`,
    `https://api.openalex.org/works?api_key${"="}${"q".repeat(22)}`,
    `x-api-key: ${"q".repeat(40)}`,
    `https://api.crossref.org/works?mailto${"="}someone@mail.test`,
  ])("finds a secret in any file, and never prints it", (secret) => {
    for (const file of ["lib/a.ts", "evidence/a.json", "bench/corpus/a.txt", "public/a.png"]) {
      const [problem] = checkText(file, `ok\nconst x = "${secret}";`);
      expect(problem).toContain(`${file}:2: looks like a secret`);
      expect(problem).not.toContain(secret);
    }
  });

  it("accepts key names without a value", () => {
    expect(checkText("lib/a.ts", "if (!env.GEMINI_API_KEY) return;\nGEMINI_API_KEY=\n`OPENALEX_API_KEY`: string")).toEqual([]);
  });

  it.each(["seamless", "Robust", "revolutionary", "guaranteed", "game-changing", "cutting-edge"])(
    "finds the hype word %s in our own text only",
    (word) => {
      expect(checkText("README.md", `A ${word} tool`)).toHaveLength(1);
      expect(checkText("lib/a.ts", `// ${word}`)).toHaveLength(1);
      expect(checkText("bench/corpus/abstracts/a.json", word)).toEqual([]);
      expect(checkText("docs/LABEL-REVIEW.md", `> ${word}`)).toEqual([]);
      expect(checkText("docs/LABEL-REVIEW.md", word)).toHaveLength(1);
    },
  );

  it("allows verified and independent in public copy only inside the exact disclaimer", () => {
    for (const file of ["README.md", "JUDGES.md", "evidence/README.md", "app/(pages)/page.tsx", "components/a.tsx"]) {
      expect(checkText(file, DISCLAIMER)).toEqual([]);
      expect(checkText(file, "Labels are verified.")).toHaveLength(1);
      expect(checkText(file, "Not independent verification.")).toHaveLength(1);
      expect(checkText(file, `${DISCLAIMER} It was independently checked.`)).toHaveLength(1);
    }
    expect(checkText("lib/ground/index.ts", "a verified quote")).toEqual([]);
    expect(checkText("README.md", "npm run verify, unverified")).toEqual([]);
  });

  it("leaves AI attribution alone", () => {
    expect(checkText("AI_USAGE.md", "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>")).toEqual([]);
  });
});

describe("checkFiles", () => {
  it("blocks .env files by name without opening them", () => {
    const read = (file: string) => {
      throw new Error(`opened ${file}`);
    };
    expect(checkFiles([".env", ".env.local", "app/.env.production"], read)).toHaveLength(3);
    expect(checkFiles([".env.example"], read)).toEqual([]);
  });
});

describe("the --staged mode used by the hook", () => {
  it("reads the staged version, not the file on disk, and exits 1 on a problem", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "citesure-hook-"));
    // Inside a hook, git sets GIT_DIR and GIT_INDEX_FILE; they must not point back at this repository.
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))) as NodeJS.ProcessEnv;
    const run = (command: string, ...args: string[]) =>
      execFileSync(command, args, { cwd: dir, encoding: "utf8", env, stdio: "pipe" });
    try {
      run("git", "init", "-q");
      fs.writeFileSync(path.join(dir, "ü note.txt"), "fine\n");
      fs.writeFileSync(path.join(dir, "a.txt"), `${googleKey}\n`);
      run("git", "add", ".");
      fs.writeFileSync(path.join(dir, "a.txt"), "clean on disk\n");
      expect(() => run(process.execPath, script, "--staged")).toThrow(/a\.txt:1: looks like a secret/u);
      run("git", "add", ".");
      expect(run(process.execPath, script, "--staged")).toContain("2 files ok");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("is what the pre-commit hook runs", () => {
    const hook = fs.readFileSync(path.join(repoRoot, ".githooks", "pre-commit"), "utf8");
    expect(hook).toContain("scripts/check-repo.mjs --staged");
    expect(hook).not.toMatch(/Co-Authored-By/iu);
  });
});
