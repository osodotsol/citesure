import type { Metadata } from "next";
import Link from "next/link";
import path from "node:path";
import { ChevronDown } from "lucide-react";
import { ConfusionTable } from "@/components/confusion-table";
import { repoFile } from "@/components/links";
import { MeasuredFacts } from "@/components/measured";
import { finalMisses } from "@/components/proof-misses";
import { StatsTable } from "@/components/stats-table";
import { readStats, realSampleSupport, type StatsTable as Stats } from "@/scripts/lib/stats";

export const metadata: Metadata = { title: "Proof | CiteSure" };

const h2Class = "text-2xl font-semibold tracking-tight";
const linkClass = "rounded-sm text-primary underline underline-offset-4";

/** Each file once, however many rows it has. */
function FileLinks({ table }: { table: Stats }) {
  return [...new Set(table.rows.map((row) => row.file))].map((file, index) => (
    <span key={file}>
      {index > 0 && ", "}
      <a href={repoFile(file)} className={linkClass}>
        {path.posix.basename(file)}
      </a>
    </span>
  ));
}

/** No number is written on this page: all of them come from evidence/ or samples/ when it is built. */
export default function ProofPage() {
  const root = process.cwd();
  const stats = readStats(root);
  const judge = stats.judge.find(({ file }) => file.startsWith("evidence/runs/"));
  const judgeModel = [...new Set(judge?.tables.flatMap((table) => table.models))].join(", ");
  const misses = finalMisses(root);
  const limits = [
    `The AI reads abstracts only, and many claims rest on details that only the full paper has. In our two saved runs on real passages, ${realSampleSupport(root)} checks came back supported.`,
    "The test references come from machine learning papers and one published table of fabricated references. We have not tested student drafts.",
    "An invented co-author on a real paper can go unnoticed.",
    "Only paper databases are searched, so blogs and websites show as not found. Not found does not mean fake.",
    "One small model did all the judging. The larger models in our list never answered on the free tier. Answers can change from run to run.",
    "A quote that is in the abstract shows that the words are real, not that the AI understood them.",
    `An AI assistant wrote the test sentences and their labels. ${stats.labels}`,
  ];

  return (
    <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <div className="space-y-14">
        <div className="space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">How well it works, and where it fails</h1>
          <p className="max-w-3xl text-muted-foreground">
            Small, hand-built test sets. We built CiteSure on the dev cases and kept the test cases aside. Some
            code, scoring and one label changed after we saw test results; the{" "}
            <a href={repoFile("docs/DECISIONS.md")} className={linkClass}>
              decision log
            </a>{" "}
            lists each change. Every number here is recalculated from the saved result files.
          </p>
        </div>

        <MeasuredFacts judgeModel={judgeModel} />

        <section aria-labelledby="misses-heading" className="space-y-4">
          <h2 id="misses-heading" className={h2Class}>
            What it got wrong
          </h2>
          {misses.length === 0 ? (
            <p className="text-muted-foreground">No case in the final run.</p>
          ) : (
            <ul className="divide-y divide-border border-y border-border" data-testid="misses">
              {misses.map(({ id, split, sentence }) => (
                <li key={id} className="py-3">
                  {sentence}{" "}
                  <span className="text-sm whitespace-nowrap text-muted-foreground">
                    ({split} case {id})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="limits-heading" className="space-y-4">
          <h2 id="limits-heading" className={h2Class}>
            Limits
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
            {limits.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <details className="group border-y border-border" data-testid="all-numbers">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-4 [&::-webkit-details-marker]:hidden">
            <h2 className={h2Class}>Show all numbers</h2>
            <ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="space-y-8 pt-2 pb-6">
            {stats.finalDone && (
              <StatsTable
                label="Final run"
                table={stats.final}
                caption={
                  <>
                    Final run, under{" "}
                    <a href={repoFile("evidence/README.md")} className={linkClass}>
                      pass rules
                    </a>{" "}
                    written first. Files: <FileLinks table={stats.final} />
                  </>
                }
              />
            )}
            {judge && (
              <div className="space-y-3">
                <h3 className="text-lg font-semibold">The AI’s answers, label by label</h3>
                <p className="text-sm text-muted-foreground">
                  Each row is the label a case has, each column the answer CiteSure showed.
                </p>
                {judge.tables.map((table) => (
                  <ConfusionTable key={`${table.split}-${table.labels}`} run="Final run" table={table} />
                ))}
              </div>
            )}
            <div className="space-y-3">
              <h3 className="text-lg font-semibold">Other measurements (no pass rules written first)</h3>
              <StatsTable
                label="Other measurements"
                table={stats.whole}
                caption={
                  <>
                    Times were measured on our machine, not including the visitor’s internet. Files:{" "}
                    <FileLinks table={stats.whole} />
                  </>
                }
              />
            </div>
          </div>
        </details>

        <section aria-labelledby="reproduce-heading" className="space-y-4">
          <h2 id="reproduce-heading" className={h2Class}>
            Check it yourself
          </h2>
          <p className="text-muted-foreground">
            In a copy of the repository, run <code>npm run verify</code>. It recalculates every number here with no
            keys and no network.
          </p>
          <p>
            <Link href="/how-it-works#privacy" className={linkClass}>
              How we handle your draft
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
