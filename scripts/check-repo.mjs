/**
 * Block secrets, .env files, hype words and unproven review wording.
 *
 *   npm run check:repo                    every tracked file (CI)
 *   node scripts/check-repo.mjs --staged  what is about to be committed (pre-commit hook)
 *
 * It only reports. It never edits files or commit messages, so AI attribution
 * (Co-Authored-By lines) always stays.
 */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const SECRETS = [
  ["Google API key", /\bAIza[\w-]{35}/u],
  ["OpenAI or Anthropic style key", /\bsk-[\w-]{20,}/u],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{40,})/u],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/u],
  ["Slack token", /\bxox[abprs]-[\w-]{10,}/u],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/u],
  // The names in SECURITY.md with a real-looking value after them.
  ["key with a value", /\b(?:GEMINI_API_KEY|OPENALEX_API_KEY|S2_API_KEY)\s*[=:]\s*["']?[\w-]{16,}/u],
  // How the lookup code sends keys: OpenAlex in the address, the others in a header.
  ["key in a request", /(?:\bapi_key=|\bx-(?:goog-)?api-key["']?\s*[:=]\s*["']?)[\w-]{16,}/iu],
  ["Crossref contact email", /(?:\bCROSSREF_MAILTO\s*[=:]\s*["']?|[?&]mailto=)[\w.+-]+(?:@|%40)(?!example\.)[\w-]+\./iu],
];

const HYPE = /\b(?:seamless(?:ly)?|robust(?:ly|ness)?|revolutionary|guaranteed|game[- ]changing|cutting[- ]edge)\b/iu;
const REVIEW_WORDS = /\b(?:verified|independent(?:ly)?)\b/iu;
/** The one sentence that may use those words. */
export const DISCLAIMER = "Not independent third-party verification.";

/** Other people's words (papers, database and AI replies), and files that must name the words. */
const NOT_OUR_WORDS =
  /^(?:bench\/(?:corpus|results)\/|evidence\/.*\.json$|samples\/|tests\/replies\/|package-lock\.json$|scripts\/check-repo\.mjs$|tests\/unit\/check-repo\.test\.ts$)/u;
/** What visitors and judges read. Code and the logs may say "verified quote", a term from the spec. */
const PUBLIC_COPY = /^(?:[^/]+\.md|evidence\/[^/]+\.(?:md|txt)|docs\/DEPLOY\.md|(?:app|components)\/.+\.tsx?)$/u;
/** Instructions for coding agents, which quote these rules. */
const AGENT_FILES = /^(?:CLAUDE|AGENTS)\.md$/u;

/** @param {string} file */
export const isEnvFile = (file) => /(?:^|\/)\.env(?:\.|$)/u.test(file);

/**
 * Problems in one file, as "file:line: message". The secret itself is never printed.
 * @param {string} file path with forward slashes
 * @param {string} text
 * @returns {string[]}
 */
export function checkText(file, text) {
  const ours = !NOT_OUR_WORDS.test(file);
  const isPublic = ours && PUBLIC_COPY.test(file) && !AGENT_FILES.test(file);
  return text.split(/\r?\n/u).flatMap((line, index) => {
    const at = `${file}:${index + 1}`;
    const found = SECRETS.filter(([, pattern]) => /** @type {RegExp} */ (pattern).test(line)).map(
      ([name]) => `${at}: looks like a secret (${name})`,
    );
    // The review sheet quotes paper abstracts in lines that start with ">".
    const quoted = file === "docs/LABEL-REVIEW.md" && line.startsWith(">");
    const hype = ours && !quoted && line.match(HYPE);
    if (hype) found.push(`${at}: hype word "${hype[0]}"`);
    const claim = isPublic && line.replaceAll(DISCLAIMER, "").match(REVIEW_WORDS);
    if (claim) found.push(`${at}: "${claim[0]}" is only allowed in the review disclaimer`);
    return found;
  });
}

/**
 * @param {string[]} files
 * @param {(file: string) => string} read
 */
export function checkFiles(files, read) {
  return files.flatMap((file) => {
    // Only the name of an env file is checked; its content is never opened.
    if (isEnvFile(file)) return file === ".env.example" ? [] : [`${file}: .env files must not be committed`];
    return checkText(file, read(file));
  });
}

/**
 * Read files as they are in the git index, which can differ from the disk. One
 * git process reads them all; one per file took over 30 s on Windows.
 * @param {string[]} files
 * @returns {Map<string, string>}
 */
function readIndex(files) {
  const output = execFileSync("git", ["cat-file", "--batch"], {
    input: files.map((file) => `:${file}\n`).join(""),
    maxBuffer: 256 * 1024 * 1024,
  });
  const texts = new Map();
  let at = 0;
  for (const file of files) {
    const headerEnd = output.indexOf(10, at);
    const header = output.toString("utf8", at, headerEnd);
    const size = Number(header.match(/^[0-9a-f]+ blob (\d+)$/u)?.[1] ?? NaN);
    if (Number.isNaN(size)) throw new Error(`git could not read ${file}`);
    texts.set(file, output.toString("utf8", headerEnd + 1, headerEnd + 1 + size));
    at = headerEnd + 1 + size + 1;
  }
  return texts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  /** @param {string[]} args */
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const staged = process.argv.includes("--staged");
  const files = (staged ? git("diff", "--cached", "--name-only", "--diff-filter=ACMRT", "-z") : git("ls-files", "-z"))
    .split("\0")
    .filter(Boolean);
  const texts = readIndex(files.filter((file) => !isEnvFile(file)));
  const problems = checkFiles(files, (file) => texts.get(file) ?? "");
  for (const problem of problems) console.error(problem);
  console.log(problems.length === 0 ? `check-repo: ${files.length} files ok` : `check-repo: ${problems.length} problem(s)`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}
