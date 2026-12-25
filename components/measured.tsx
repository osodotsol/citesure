import Link from "next/link";
import { FALSE_ALARMS_BEFORE } from "@/scripts/lib/evidence-numbers";
import { NOT_RUN, readStats, type StatsRow } from "@/scripts/lib/stats";

type Pair = { dev: string; test: string };

/** Looks up rows of the final runs by the name `npm run stats` gives them; null when there is no final run. */
function finalNumbers(): ((claim: string) => Pair) | null {
  const { final } = readStats(process.cwd());
  if (final.rows.some((row) => row.values.includes(NOT_RUN))) return null;
  return (claim) => {
    const row: StatsRow | undefined = final.rows.find((item) => item.claim === claim);
    if (!row) throw new Error(`"${claim}" is not a row of npm run stats`);
    return { dev: row.values[0], test: row.values[1] };
  };
}

/** One line for the landing page, from the test cases of the final run. */
export function MeasuredLine() {
  const numbers = finalNumbers();
  if (!numbers) return null;
  const [flagged, total] = numbers("Fabricated references flagged").test.split("/");
  return (
    <p className="max-w-xl text-sm sm:text-base" data-testid="measured-line">
      On test references we kept aside, CiteSure flagged {flagged} of {total} made-up ones.{" "}
      <Link href="/proof" className="rounded-sm whitespace-nowrap text-primary underline underline-offset-4">
        See how we measured
      </Link>
    </p>
  );
}

function Numbers({ pair }: { pair: Pair }) {
  return (
    <p className="font-serif text-2xl font-semibold tabular-nums">
      <span className="font-sans text-sm font-normal text-muted-foreground">Dev</span> {pair.dev}{" "}
      <span className="ml-3 font-sans text-sm font-normal text-muted-foreground">Test</span> {pair.test}
    </p>
  );
}

/** The four results of the final run, at the top of the Proof page. */
export function MeasuredFacts({ judgeModel }: { judgeModel: string }) {
  const numbers = finalNumbers();
  if (!numbers) {
    return <p className="font-serif text-lg font-semibold" data-testid="final-not-run">Final benchmark: {NOT_RUN}.</p>;
  }
  const reviewed = numbers("The same, using the author’s label where the author disagreed");
  const facts = [
    {
      title: "Flags made-up references",
      pair: numbers("Fabricated references flagged"),
      unit: "made-up references flagged",
    },
    {
      title: "Leaves real references alone",
      pair: numbers("Genuine flagged by mistake"),
      unit: "real references wrongly flagged",
      note: `(${numbers(FALSE_ALARMS_BEFORE).test} before one label was changed)`,
    },
    {
      title: "Names what is wrong",
      pair: numbers("Altered flagged for the right reason"),
      unit: "planted mistakes named correctly",
    },
    {
      title: "Says whether the source backs the claim",
      pair: numbers("AI judge gave the labelled answer"),
      unit: "answers that match the original labels",
      // The pass rules say never to show one version of the labels alone.
      note: `With author-reviewed labels: dev ${reviewed.dev}, test ${reviewed.test}. Judged by ${judgeModel}.`,
    },
  ];
  return (
    <section aria-labelledby="measured-heading">
      <h2 id="measured-heading" className="sr-only">
        What we measured
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2">
        {facts.map(({ title, pair, unit, note }) => (
          <li key={title} className="space-y-2 rounded-lg border border-border bg-card p-5">
            <h3 className="text-lg leading-snug font-semibold">{title}</h3>
            <Numbers pair={pair} />
            <p className="text-sm text-muted-foreground">{unit}</p>
            {note && <p className="text-xs text-muted-foreground">{note}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
