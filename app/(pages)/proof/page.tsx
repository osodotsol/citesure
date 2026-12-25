import { LabelReviewNote } from "@/components/label-review-note";
import { PrivacyClaim } from "@/components/privacy-claim";
import { Card, CardContent } from "@/components/ui/card";

export default function ProofPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <div className="space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Proof</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Benchmarks and limits</h1>
        </div>

        <Card>
          <CardContent className="space-y-3 pt-5 sm:pt-6">
            <p className="font-serif text-xl font-semibold">Benchmarks not yet run.</p>
            <p className="text-muted-foreground">
              No benchmark numbers are shown here until the benchmark has run and written its results
              file. This page will then read only those results, including failures.
            </p>
          </CardContent>
        </Card>

        <section aria-labelledby="planned-heading" className="space-y-3">
          <h2 id="planned-heading" className="text-xl font-semibold">
            What will appear here
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>The NeurIPS 2025 replay: caught, missed and false alarms on real references.</li>
            <li>Claim-support accuracy for each label, with a confusion table.</li>
            <li>Hard-case results with failures listed.</li>
            <li>The run date, commit, model and the reproduce command.</li>
            <li>Known limits.</li>
          </ul>
        </section>

        <LabelReviewNote />

        <section aria-labelledby="privacy-heading" className="space-y-3">
          <h2 id="privacy-heading" className="text-xl font-semibold">
            Privacy
          </h2>
          <div className="text-sm text-muted-foreground">
            <PrivacyClaim />
          </div>
        </section>

        <p className="max-w-2xl text-sm text-muted-foreground">
          Checks abstracts and open-access snippets, not paywalled full text. Never judges honesty.
        </p>
      </div>
    </main>
  );
}
