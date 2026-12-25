import type { Metadata } from "next";
import { LabelReviewNote } from "@/components/label-review-note";
import { MeasuredFacts } from "@/components/measured";
import { PrivacyClaim } from "@/components/privacy-claim";
import { ConfusionTable } from "@/components/confusion-table";
import { StatsTable } from "@/components/stats-table";
import { NOT_RUN, readStats, realSampleSupport, WORKING_RUNS } from "@/scripts/lib/stats";

export const metadata: Metadata = { title: "Benchmarks and limits | CiteSure" };

/** No number is written on this page: all of them come from evidence/ or samples/ when it is built. */
export default function ProofPage() {
  const stats = readStats(process.cwd());
  const notShown = [
    "How CiteSure does on student drafts. The test references come from machine learning papers and one published table of fabricated references.",
    "How the judge does with full papers. Every judge case uses an abstract.",
    "What someone outside the project would say. An AI assistant wrote the judge’s claims and labels, and the author reviewed some of them.",
    "How much answers vary. The model can answer differently next time, and paper databases change.",
    "Results on untouched test cases. Some code, scoring and one label changed after we had seen test results. The decision log lists each change.",
    "How long a visitor would wait. The times leave out the internet between browser and server.",
  ];
  const limits = [
    `The judge reads abstracts only, and many claims rest on details that only the full paper has. In our two saved runs on real passages, ${realSampleSupport(process.cwd())} checks came back supported.`,
    "An invented co-author on a real paper can go unnoticed.",
    "Blogs and websites show as not found, because only paper databases are searched. Not found does not mean fake.",
    "One small model did all the judging. The larger models in our list never answered on the free tier.",
    "A quote that is in the abstract shows that the words are real, not that the AI understood them.",
  ];

  return (
    <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <div className="space-y-10">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Proof</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Benchmarks and limits</h1>
          <p className="max-w-2xl text-muted-foreground">
            Counts are cases out of all cases. Dev cases were used while building; test cases were kept
            apart. Every number is worked out again from the saved results when this page is built.
          </p>
        </div>

        <MeasuredFacts />

        <section aria-labelledby="final-heading" className="space-y-3">
          <h2 id="final-heading" className="text-xl font-semibold">
            Final runs, under pass rules written first
          </h2>
          {stats.finalDone ? (
            <StatsTable caption="Final runs, dev and test cases" table={stats.final} />
          ) : (
            <p className="font-serif text-lg font-semibold" data-testid="final-not-run">
              Final benchmark: {NOT_RUN}.
            </p>
          )}
        </section>

        <section aria-labelledby="working-heading" className="space-y-3">
          <h2 id="working-heading" className="text-xl font-semibold">
            Working runs
          </h2>
          <p className="text-sm text-muted-foreground">{WORKING_RUNS}</p>
          <StatsTable caption="Working runs, dev and test cases" table={stats.working} />
          <StatsTable caption="Working runs without dev and test cases" table={stats.whole} />
          {stats.runs.length > 0 && <p className="text-sm text-muted-foreground">Runs: {stats.runs.join("; ")}.</p>}
          {stats.notes.map(({ file, note }) => (
            <p key={`${file}-${note}`} className="text-sm text-muted-foreground">
              Note on {file}: {note}.
            </p>
          ))}
        </section>

        <section aria-labelledby="labels-heading" className="space-y-3">
          <h2 id="labels-heading" className="text-xl font-semibold">
            The judge, label by label
          </h2>
          <p className="text-sm text-muted-foreground">
            Each row is the label a case has, each column the result CiteSure showed. The tables come in
            pairs, because the author disagreed with some original labels.
          </p>
          {stats.judge.length === 0 && <p className="font-serif text-lg font-semibold">Judge benchmark: {NOT_RUN}.</p>}
          {stats.judge.map(({ file, tables }) => (
            <div key={file} className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {file}, judged by {[...new Set(tables.flatMap((table) => table.models))].join(", ")}
              </p>
              <div className="grid gap-4">
                {tables.map((table) => (
                  <ConfusionTable
                    key={`${table.split}-${table.labels}`}
                    run={file.startsWith("evidence/runs/") ? "Final run" : "Working run"}
                    table={table}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>

        <section aria-labelledby="misses-heading" className="space-y-3">
          <h2 id="misses-heading" className="text-xl font-semibold">
            Cases it got wrong
          </h2>
          {stats.misses.length === 0 ? (
            <p className="text-sm text-muted-foreground">None in the runs shown above.</p>
          ) : (
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {stats.misses.map(({ id, what, file }) => (
                <li key={`${file}-${id}`}>
                  <span className="font-medium text-foreground">{id}</span>: {what} ({file})
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">Judge cases are compared with the original labels here.</p>
        </section>

        <section aria-labelledby="not-shown-heading" className="space-y-3">
          <h2 id="not-shown-heading" className="text-xl font-semibold">
            What these numbers do not show
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {notShown.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="limits-heading" className="space-y-3">
          <h2 id="limits-heading" className="text-xl font-semibold">
            Known limits
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {limits.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <LabelReviewNote />

        <section aria-labelledby="reproduce-heading" className="space-y-3">
          <h2 id="reproduce-heading" className="text-xl font-semibold">
            Check it yourself
          </h2>
          <p className="text-sm text-muted-foreground">
            In a copy of the repository, <code>npm run verify</code> works out every number here again. It
            needs no keys and no network.
          </p>
        </section>

        <section aria-labelledby="privacy-heading" className="space-y-3">
          <h2 id="privacy-heading" className="text-xl font-semibold">
            Privacy
          </h2>
          <div className="text-sm text-muted-foreground">
            <PrivacyClaim />
          </div>
        </section>
      </div>
    </main>
  );
}
