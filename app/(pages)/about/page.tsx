import type { Metadata } from "next";
import { LabelReviewNote } from "@/components/label-review-note";
import { RESULT_QUESTIONS } from "@/lib/presentation";
import { PrivacyClaim } from "@/components/privacy-claim";
import { Card, CardContent } from "@/components/ui/card";

const PIPELINE = [
  { name: "Parse", detail: "Split references, link markers and extract citing sentences." },
  { name: "Resolve", detail: "Search OpenAlex, Crossref, Semantic Scholar and arXiv for each reference." },
  { name: "Evidence", detail: "Read the abstract or open-access snippet, and record its scope." },
  { name: "Judge", detail: "The AI makes a claim-support judgment from that text." },
  { name: "Ground", detail: "Code checks that every quote exists in the retrieved source text." },
  { name: "Rules", detail: "Code applies R1–R9 and derives the attention level." },
];

export const metadata: Metadata = { title: "How it works | CiteSure" };

export default function AboutPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <div className="space-y-8">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">About</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">How CiteSure works</h1>
          <p className="max-w-2xl text-muted-foreground">
            CiteSure checks whether each cited paper exists, whether the reference describes it
            correctly, and whether the text we could read supports the sentence that cites it.
          </p>
        </div>

        <section aria-labelledby="pipeline-heading" className="space-y-3">
          <h2 id="pipeline-heading" className="text-xl font-semibold">
            The pipeline
          </h2>
          <ol className="grid gap-3 sm:grid-cols-2">
            {PIPELINE.map((step, index) => (
              <li key={step.name} className="rounded-xl border border-border bg-card px-4 py-3">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Step {index + 1}
                </p>
                <p className="font-serif text-lg font-semibold">{step.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">{step.detail}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="results-heading" className="space-y-3">
          <h2 id="results-heading" className="text-xl font-semibold">
            The results, kept separate
          </h2>
          <dl className="space-y-3">
            <div className="border-t border-border pt-3">
              <dt className="font-medium">{RESULT_QUESTIONS.found}</dt>
              <dd className="text-sm text-muted-foreground">
                Does a matching published work exist? The answer can be yes, not found, two possible matches, a
                failed lookup, or not checked. “Not found” means that no database we searched has it. It does not
                mean the paper is fake.
              </dd>
            </div>
            <div className="border-t border-border pt-3">
              <dt className="font-medium">{RESULT_QUESTIONS.details}</dt>
              <dd className="text-sm text-muted-foreground">
                Do the title, authors, year and venue in the reference describe the record found?
              </dd>
            </div>
            <div className="border-t border-border pt-3">
              <dt className="font-medium">{RESULT_QUESTIONS.support}</dt>
              <dd className="text-sm text-muted-foreground">
                Does the abstract or open-access snippet back the claim? The answer always says what text
                was available, and what was not checked.
              </dd>
            </div>
          </dl>
          <p className="text-sm text-muted-foreground">
            The attention level is derived from those results by fixed rules in code, never by the AI.
          </p>
        </section>

        <section aria-labelledby="privacy-heading" className="space-y-3">
          <h2 id="privacy-heading" className="text-xl font-semibold">
            What is sent where
          </h2>
          <Card>
            <CardContent className="space-y-2 pt-5 text-sm text-muted-foreground sm:pt-6">
              <PrivacyClaim />
              <p>
                When you check a draft, the citing sentences are sent to Google’s Gemini free tier, where
                Google may use them to improve its products and people may read them. A reference entry is
                sent there only if our own code can’t read it. We ask before anything is sent.
              </p>
              <p>
                Reference metadata is looked up through OpenAlex, Crossref, Semantic Scholar and arXiv.
              </p>
            </CardContent>
          </Card>
        </section>

        <section aria-labelledby="responsible-heading" className="space-y-3">
          <h2 id="responsible-heading" className="text-xl font-semibold">
            Responsible AI commitments
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>Never accuses. Results describe evidence, never honesty.</li>
            <li>Shows the source’s own words, with where they came from.</li>
            <li>States what wasn’t checked on every card.</li>
            <li>The person decides. No automatic grading, reporting or sharing.</li>
            <li>Sends the minimum to third parties.</li>
            <li>Publishes its accuracy, including failures, from reproducible benchmarks.</li>
            <li>
              Resists manipulation: instructions injected into a claim or passage cannot create
              evidence, because evidence must exist in the retrieved text.
            </li>
          </ul>
        </section>

        <LabelReviewNote />

        <section aria-labelledby="sources-heading" className="space-y-3">
          <h2 id="sources-heading" className="text-xl font-semibold">
            Data sources and attribution
          </h2>
          <p className="text-sm text-muted-foreground">
            OpenAlex, Crossref, Semantic Scholar and arXiv. Semantic Scholar data is used under its API
            terms; credit to Semantic Scholar (Allen Institute for AI) when its data is displayed.
          </p>
        </section>

      </div>
    </main>
  );
}
