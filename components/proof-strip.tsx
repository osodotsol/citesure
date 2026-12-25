import Link from "next/link";
import { NOT_RUN, readStats, type StatsRow } from "@/scripts/lib/stats";

/** What the strip shows. The claims are the row names in the README and Proof tables. */
const FACTS = [
  {
    title: "Finds made-up references",
    rows: [{ claim: "Fabricated references flagged", label: "Fabricated references flagged" }],
  },
  {
    title: "Names what is wrong in a reference",
    rows: [{ claim: "Altered flagged for the right reason", label: "Planted mistakes named correctly" }],
  },
  {
    title: "Judges support like our labels",
    // The pass rules say never to show one version of the labels alone.
    rows: [
      { claim: "AI judge gave the labelled answer", label: "Original labels" },
      { claim: "The same, using the author’s label where the author disagreed", label: "Author-reviewed labels" },
    ],
  },
];

/** Three facts from the final runs, read with the code of `npm run stats`. Hidden until those runs exist. */
export function ProofStrip() {
  const { final } = readStats(process.cwd());
  const find = (claim: string): StatsRow => {
    const row = final.rows.find((item) => item.claim === claim);
    if (!row) throw new Error(`the proof strip needs "${claim}", which npm run stats does not give`);
    return row;
  };
  const facts = FACTS.map(({ title, rows }) => ({
    title,
    rows: rows.map(({ claim, label }) => ({ label, values: find(claim).values })),
  }));
  if (facts.some(({ rows }) => rows.some(({ values }) => values.includes(NOT_RUN)))) return null;

  return (
    <section aria-labelledby="proof-strip-heading" className="border-t border-border">
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <h2 id="proof-strip-heading" className="text-2xl font-semibold">
          What we measured
        </h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Small test sets, counted as correct out of all cases. We built with the dev cases and kept the
          test cases apart, but some changes came after we saw test results.
        </p>
        <ul className="mt-8 grid gap-6 sm:grid-cols-3">
          {facts.map(({ title, rows }) => (
            <li key={title} className="border-t border-border pt-4">
              <h3 className="text-xl font-semibold">{title}</h3>
              {rows.map(({ label, values: [dev, test] }) => (
                <div key={label} className="mt-2">
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="tabular-nums">
                    Dev {dev} · Test {test}
                  </p>
                </div>
              ))}
            </li>
          ))}
        </ul>
        <Link
          href="/proof"
          className="mt-8 inline-block rounded-sm text-base text-primary underline underline-offset-4 hover:text-primary/80"
        >
          See all results, misses and limits
        </Link>
      </div>
    </section>
  );
}
