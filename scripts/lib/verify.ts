import fs from "node:fs";
import path from "node:path";
import { SUMS_FILE, sumProblems } from "../evidence-sums.mjs";
import { checkClaims, countStatuses, CLAIMS_FILE, readClaims } from "./claims";
import { readEvidence, readRuns, type DatedRun, type EvidenceReport } from "./evidence-numbers";
import { generatedOn, renderReadme } from "./stats";

export type Failure = { file: string; reason: string };
export type VerifyOptions = {
  /** Also print one line for each number. */
  details?: boolean;
  /** Also check README.md and the claims ledger. Tests of the evidence files alone turn this off. */
  published?: boolean;
};

/** "run-time.json has changed" names its file first. */
function sumFailure(problem: string): Failure {
  const [file, ...reason] = problem.split(" ");
  return { file: `evidence/${file}`, reason: reason.join(" ") };
}

/** Evidence files that cannot be read as JSON; nothing can be recomputed from those. */
function unreadable(root: string): Failure[] {
  return fs
    .readdirSync(path.join(root, "evidence"), { recursive: true, encoding: "utf8" })
    .map((name) => `evidence/${name.replaceAll("\\", "/")}`)
    .filter((file) => file.endsWith(".json"))
    .flatMap((file) => {
      try {
        JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
        return [];
      } catch {
        return [{ file, reason: "is not valid JSON" }];
      }
    });
}

const reportFailures = ({ file, numbers }: EvidenceReport): Failure[] =>
  numbers.flatMap(({ claim, split, value, reported }) =>
    reported === null || reported === value
      ? []
      : [{ file, reason: `${split ? `${split}: ` : ""}${claim}: ${value} (the file says ${reported})` }],
  );

function readmeFailures(root: string): Failure[] {
  const read = (name: string) => fs.readFileSync(path.join(root, name), "utf8").replace(/\r\n/gu, "\n");
  try {
    const readme = read("README.md");
    const same = readme === renderReadme(read("README.template.md"), root, generatedOn(readme));
    return same ? [] : [{ file: "README.md", reason: "differs from what npm run stats writes" }];
  } catch (error) {
    return [{ file: "README.md", reason: error instanceof Error ? error.message : String(error) }];
  }
}

function logDetails(reports: EvidenceReport[], runs: DatedRun[], log: (line: string) => void) {
  const showNumbers = ({ file, numbers, notes }: EvidenceReport) => {
    for (const { claim, split, value, reported } of numbers) {
      if (reported !== null && reported !== value) continue;
      log(`ok    ${split ? `${split}: ` : ""}${claim}: ${value}${reported === null ? " (computed here, not stored in the file)" : ""}  [${file}]`);
    }
    for (const note of notes) log(`note  ${note}`);
  };
  for (const report of reports) {
    log(report.file);
    if (report.status === "not_run") log("----  not yet run: missing or marked invalid, so it gives no numbers");
    showNumbers(report);
    log("");
  }
  for (const { file, record, report } of runs) {
    log(file);
    const rules = record.followsProtocol ? `followed ${record.protocol?.file}` : `not a final run: ${record.notes.join("; ")}`;
    log(`----  ${record.status}; ${rules}`);
    if (report) showNumbers(report);
    log("");
  }
}

/**
 * Check the hashes, grade the judge's saved replies again, recompute every
 * number, and compare README.md and the claims ledger with them. Prints one line
 * for each step, then VERIFY OK, or VERIFY FAILED with the file and the reason.
 */
export function verifyEvidence(
  root: string,
  log: (line: string) => void,
  { details = false, published = true }: VerifyOptions = {},
): boolean {
  const failures: Failure[] = [];
  const step = (name: string, found: Failure[]) => {
    failures.push(...found);
    log(`${found.length === 0 ? "✔" : "✘"} ${name}`);
  };
  const finish = () => {
    for (const { file, reason } of failures) log(`VERIFY FAILED: ${file} ${reason}`);
    if (failures.length === 0) log("VERIFY OK");
    return failures.length === 0;
  };

  const sums = path.join(root, "evidence", SUMS_FILE);
  const listed = fs.existsSync(sums) ? fs.readFileSync(sums, "utf8").split(/\r?\n/u).filter(Boolean).length : 0;
  step(`evidence checksums match (${listed} files)`, sumProblems(path.join(root, "evidence")).map(sumFailure));

  const broken = unreadable(root);
  if (broken.length > 0) {
    step("evidence files can be read", broken);
    return finish();
  }

  const reports = readEvidence(root);
  const runs = readRuns(root);
  if (details) logDetails(reports, runs, log);

  const inFile = (file: string, problems: string[]) => problems.map((reason) => ({ file, reason }));
  const withReplies = runs.filter(({ file, name, report }) => {
    if (name !== "judge-bench" || !report) return false;
    const { dev, test } = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
    return Boolean(dev?.rawReplies && test?.rawReplies);
  });
  const regraded = withReplies.flatMap(({ file, report, problems }) => [
    ...inFile(file, problems),
    ...reportFailures(report!),
  ]);
  if (withReplies.length > 0) {
    step("judge results re-graded from saved raw replies", regraded);
  } else if (published) {
    step("judge results re-graded from saved raw replies", [
      { file: "evidence/runs/", reason: "holds no judge run with saved raw replies" },
    ]);
  }

  const others = runs.filter((run) => !withReplies.includes(run));
  const numbers = [
    ...reports.flatMap((report) => [...inFile(report.file, report.problems), ...reportFailures(report)]),
    ...others.flatMap(({ file, problems, report }) => [
      ...inFile(file, problems),
      ...(report ? reportFailures(report) : []),
    ]),
  ];
  if (reports.every((report) => report.numbers.length === 0)) {
    numbers.push({ file: "evidence/", reason: "no evidence file gives any number" });
  }
  if (!published) {
    step("numbers match their saved rows", numbers);
    return finish();
  }
  step("README numbers match evidence", [...numbers, ...readmeFailures(root)]);

  try {
    const ledger = readClaims(root);
    const counts = Object.entries(countStatuses(ledger)).map(([status, count]) => `${count} ${status}`);
    step(`claims ledger: ${counts.join(", ")}`, checkClaims(root, ledger));
  } catch (error) {
    step("claims ledger", [{ file: CLAIMS_FILE, reason: error instanceof Error ? error.message : String(error) }]);
  }
  return finish();
}
