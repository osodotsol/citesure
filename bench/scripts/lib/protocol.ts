import { createHash } from "node:crypto";

/** The benchmarks that have pass rules in evidence/PROTOCOL-<name>.txt. */
export const PROTOCOL_FILES: Record<string, string> = {
  "resolve-bench": "PROTOCOL-resolve.txt",
  "judge-bench": "PROTOCOL-judge.txt",
};

export type RunRecord = {
  /** "failed": the script stopped before it could write results. */
  status: "valid" | "invalid" | "failed";
  /** The rules that were committed before this run, or null. */
  protocol: { file: string; sha256: string; commit: string } | null;
  /** True when the run followed the protocol, so it may count as a final run. */
  followsProtocol: boolean;
  /** Why it does not. */
  notes: string[];
};

export const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
