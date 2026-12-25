import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { writeSums } from "../../../scripts/evidence-sums.mjs";
import { PROTOCOL_FILES, sha256, type RunRecord } from "./protocol";

/** Files a benchmark run writes itself, so they do not make the tree unclean. */
const OUTPUTS = ["evidence/runs", "evidence/SHA256SUMS", "bench/results"];
/** Everything that can change a result. */
const FROZEN = ["app", "components", "lib", "bench/scripts", "bench/corpus", "scripts", "package.json", "package-lock.json", "docs/LABEL-REVIEW.md"];

/** Call before the run starts: a file edited during the run must not be missed. */
export function beginRun(root: string, name: string, now = new Date()) {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const commit = git("rev-parse", "HEAD");
  const notes: string[] = [];
  let protocol: RunRecord["protocol"] = null;

  const changed = git("status", "--porcelain", "--", ".", ...OUTPUTS.map((item) => `:(exclude)${item}`));
  if (changed) notes.push("the tree had uncommitted changes");
  const file = PROTOCOL_FILES[name];
  const rulesCommit = file ? git("log", "-1", "--format=%H", "--", `evidence/${file}`) : "";
  if (rulesCommit) {
    protocol = { file, commit: rulesCommit, sha256: sha256(fs.readFileSync(path.join(root, "evidence", file))) };
    if (git("diff", "--name-only", rulesCommit, "HEAD", "--", ...FROZEN)) {
      notes.push("code, corpus or labels changed after the rules were committed");
    }
  } else {
    notes.push("no pass rules were committed before this run");
  }

  return {
    commit,
    generatedAt: now.toISOString(),
    /** Write one raw output file. An earlier file is never replaced. */
    save(output: object, status: RunRecord["status"], extraNotes: string[] = []): string {
      const folder = `evidence/runs/${now.toISOString().slice(0, 10)}-${commit.slice(0, 7)}`;
      fs.mkdirSync(path.join(root, folder), { recursive: true });
      const all = [...notes, ...extraNotes];
      const record: RunRecord = { status, protocol, followsProtocol: all.length === 0, notes: all };
      const text = `${JSON.stringify({ run: record, generatedAt: now.toISOString(), commit, ...output }, null, 2)}\n`;
      for (let number = 1; ; number += 1) {
        const target = `${folder}/${name}${number === 1 ? "" : `-${number}`}.json`;
        try {
          fs.writeFileSync(path.join(root, target), text, { encoding: "utf8", flag: "wx" });
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "EEXIST") continue;
          throw error;
        }
        writeSums(path.join(root, "evidence"));
        return target;
      }
    },
  };
}
