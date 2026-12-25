import Link from "next/link";
import { NOT_RUN, readStats, type StatsRow } from "@/scripts/lib/stats";

/** What the Proof page shows first. The claims are the row names in the README and Proof tables. */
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

/** Dev and test values of these rows in the final runs, or null when there is no final run. */
function finalValues(claims: string[]): Map<string, [string, string]> | null {
  const { final } = readStats(process.cwd());
  const values = claims.map((claim): [string, [string, string]] => {
    const row: StatsRow | undefined = final.rows.find((item) => item.claim === claim);
    if (!row) throw new Error(`"${claim}" is not a row of npm run stats`);
    return [claim, [row.values[0], row.values[1]]];
  });
  return values.some(([, pair]) => pair.includes(NOT_RUN)) ? null : new Map(values);
}

/** One line for the landing page, read with the code of `npm run stats`. */
export function MeasuredLine() {
  const claim = "Fabricated references flagged";
  const pair = finalValues([claim])?.get(claim);
  if (!pair) return null;
  return (
    <p className="text-xs text-muted-foreground sm:text-sm" data-testid="measured-line">
      On our own test sets: {pair[0]} made-up references flagged on dev, {pair[1]} on test.{" "}
      <Link href="/proof" className="rounded-sm whitespace-nowrap text-primary underline underline-offset-4">
        See the proof
      </Link>
      .
    </p>
  );
}

/** Three facts from the final runs, at the top of the Proof page. */
export function MeasuredFacts() {
  const values = finalValues(FACTS.flatMap(({ rows }) => rows.map(({ claim }) => claim)));
  if (!values) return null;
  return (
    <section aria-labelledby="measured-heading" className="space-y-4">
      <h2 id="measured-heading" className="text-xl font-semibold">
        What we measured
      </h2>
      <ul className="grid gap-6 sm:grid-cols-3">
        {FACTS.map(({ title, rows }) => (
          <li key={title} className="border-t border-border pt-4">
            <h3 className="text-base leading-snug font-semibold">{title}</h3>
            {rows.map(({ claim, label }) => (
              <div key={label} className="mt-2">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="tabular-nums">
                  Dev {values.get(claim)![0]} · Test {values.get(claim)![1]}
                </p>
              </div>
            ))}
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Small test sets, correct out of all cases. We built with the dev cases. Some changes came after we saw
        test results.
      </p>
    </section>
  );
}
