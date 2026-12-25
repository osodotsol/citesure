import Link from "next/link";
import { RESULT_QUESTIONS } from "@/lib/presentation";
import { buttonVariants } from "@/components/ui/button";
import { MeasuredLine } from "@/components/measured";
import { SampleCard } from "@/components/sample-card";
import { Chip } from "@/components/ui/chip";
import { readRealSamples } from "@/lib/real-samples";
import { getSample, pickerLabel, plantedOutcomes, type WorkspaceSample } from "@/lib/samples";
import { cn } from "@/lib/utils";

export default function Home() {
  // The hero is a real result once the demo draft has been run and caught the reversed sentence.
  const contradicted = (item: WorkspaceSample) =>
    item.checks.find((check) => check.support.label === "contradicted");
  const demo = readRealSamples().find((item) => item.planted && contradicted(item));
  const sample: WorkspaceSample = demo ?? getSample("transformer");
  // The link promises only what the saved run did.
  const planted = demo ? plantedOutcomes(demo) : [];
  const demoLabel =
    planted.length > 0 && planted.every(({ caught }) => caught)
      ? `See it catch ${planted.length} planted errors`
      : "See a sample report";
  const heroCheck = contradicted(sample) ?? sample.checks[0];
  const claim = sample.parse.claims.find((item) => item.id === heroCheck.claimId);
  const citation = sample.parse.citations.find(
    (item) => item.claimId === heroCheck.claimId && item.referenceIds.includes(heroCheck.referenceId),
  );
  const reference = sample.parse.references.find((item) => item.id === heroCheck.referenceId);

  return (
    <main id="main-content" className="flex-1">
      {/* The first screen holds one idea; everything else starts below it. */}
      <section className="mx-auto w-full max-w-6xl px-4 pt-3 pb-10 sm:px-6 sm:pt-10 lg:flex lg:min-h-[calc(100svh-3.25rem)] lg:items-center lg:py-6">
        <div className="grid w-full gap-3 sm:gap-8 lg:grid-cols-2 lg:items-center lg:gap-16">
          <div className="space-y-2.5 sm:space-y-6">
            <p className="w-fit rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
              Checks whether your sources say what you claim
            </p>
            <h1 className="max-w-2xl font-serif text-[1.7rem] leading-[1.12] font-semibold tracking-tight sm:text-5xl">
              Your references are real. But do they say what you claim?
            </h1>
            <p className="max-w-xl text-sm text-muted-foreground sm:text-base" data-testid="subhead">
              Paste a draft. For each citation, see whether the paper is real, cited correctly, and says what
              you claim, with the evidence.
            </p>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <Link href="/check" className={cn(buttonVariants({ size: "lg" }), "max-sm:h-9 max-sm:px-4 max-sm:text-sm")}>
                Check my citations
              </Link>
              <Link
                href={`/check?sample=${sample.id}&report=1`}
                className={cn(buttonVariants({ size: "lg", variant: "outline" }), "max-sm:h-9 max-sm:px-4 max-sm:text-sm")}
              >
                {demoLabel}
              </Link>
            </div>
            <MeasuredLine />
          </div>

          <div className="space-y-2">
            <h2 className="sr-only">Example result</h2>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="sample">{pickerLabel(sample)}</Chip>
              <span className="text-xs text-muted-foreground">Card from a sample report</span>
            </div>
            <SampleCard check={heroCheck} claim={claim} citation={citation} reference={reference} />
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-6 border-t border-border bg-background">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-semibold">What we check</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Each citation gets separate results, never merged into a single verdict.
          </p>
          <dl className="mt-8 grid gap-6 sm:grid-cols-3">
            <div className="border-t border-border pt-4">
              <dt className="font-serif text-xl font-semibold">{RESULT_QUESTIONS.found}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">
                Does a matching published work exist in the databases we search? Not found does not mean fake.
              </dd>
            </div>
            <div className="border-t border-border pt-4">
              <dt className="font-serif text-xl font-semibold">{RESULT_QUESTIONS.details}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">
                Do the title, authors, year and venue describe the record we found?
              </dd>
            </div>
            <div className="border-t border-border pt-4">
              <dt className="font-serif text-xl font-semibold">{RESULT_QUESTIONS.support}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">
                Does the abstract or open-access snippet back the sentence that cites it?
              </dd>
            </div>
          </dl>
          <p className="mt-10 max-w-2xl text-sm text-muted-foreground">
            We check the abstract or open-access snippets, not paywalled full text. We judge whether the text
            supports your sentence, not whether you are honest.
          </p>
        </div>
      </section>

    </main>
  );
}
