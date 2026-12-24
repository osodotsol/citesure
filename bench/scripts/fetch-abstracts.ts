/**
 * Fetch public abstracts for 15 genuine references (8 dev, 7 test) into
 * bench/corpus/abstracts/<paperId>.json. Existing files are never overwritten,
 * because the support labels are written from their text.
 *
 * Run with `npm run corpus:abstracts` (needs OPENALEX_API_KEY in .env.local).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createResolveContext } from "../../lib/resolve";
import {
  ABSTRACT_QUOTAS,
  AbstractRecordSchema,
  collectSplit,
  type GenuineCase,
  type Split,
} from "./lib/abstracts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const manifestPath = path.join(root, "bench", "corpus", "refs", "manifest.json");
const outDir = path.join(root, "bench", "corpus", "abstracts");
const SPLITS: Split[] = ["dev", "test"];

function readExisting(): Set<string> {
  if (!fs.existsSync(outDir)) return new Set();
  const files = fs.readdirSync(outDir).filter((file) => file.endsWith(".json"));
  return new Set(
    files.map((file) => {
      const parsed = AbstractRecordSchema.safeParse(
        JSON.parse(fs.readFileSync(path.join(outDir, file), "utf8")),
      );
      if (!parsed.success) throw new Error(`${file} is not a valid abstract record`);
      return parsed.data.paperId;
    }),
  );
}

async function main() {
  if (!process.env.OPENALEX_API_KEY) throw new Error("OPENALEX_API_KEY is missing");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    genuine: Record<Split, GenuineCase[]>;
  };
  const existing = readExisting();
  const context = createResolveContext();
  fs.mkdirSync(outDir, { recursive: true });

  const counts = await Promise.all(
    SPLITS.map(async (split) => {
      const cases = manifest.genuine[split];
      const quota = ABSTRACT_QUOTAS[split];
      let count = cases.filter((item) => existing.has(item.id)).length;
      if (count > 0) console.log(`${split}: kept ${count} existing files`);
      for (const outcome of await collectSplit(cases, split, quota, existing, context)) {
        if ("skipped" in outcome) {
          console.log(`${split}: skipped ${outcome.paperId}: ${outcome.skipped}`);
          continue;
        }
        const { record } = outcome;
        fs.writeFileSync(
          path.join(outDir, `${record.paperId}.json`),
          `${JSON.stringify(record, null, 2)}\n`,
          { encoding: "utf8", flag: "wx" },
        );
        count += 1;
        console.log(
          `${split}: wrote ${record.paperId} (${record.passage.provider}, ${record.passage.text.length} characters)`,
        );
      }
      return { split, count, quota };
    }),
  );

  for (const { split, count, quota } of counts) console.log(`${split}: ${count}/${quota} abstracts`);
  if (counts.some(({ count, quota }) => count < quota)) {
    console.error("Some abstracts are missing. Run the script again to retry only those.");
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
