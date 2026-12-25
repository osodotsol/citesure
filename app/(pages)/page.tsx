import Link from "next/link";
import { RESULT_QUESTIONS } from "@/lib/presentation";
import { buttonVariants } from "@/components/ui/button";
import { CaseFile } from "@/components/case-file";
import { buildCaseFile } from "@/components/case-file-data";
import { MeasuredLine } from "@/components/measured";
import { readRealSamples } from "@/lib/real-samples";
import { plantedOutcomes } from "@/lib/samples";
import { cn } from "@/lib/utils";

export default function Home() {
  const demo = readRealSamples().find((item) => item.planted);
  const caseFile = demo ? buildCaseFile(demo) : null;
  // The link promises only what the saved run did.
  const planted = demo ? plantedOutcomes(demo) : [];
  const caught = planted.length > 0 && planted.every((outcome) => outcome.caught);

  return (
    <main id="main-content" className="flex-1">
      {/* The first screen holds one idea; everything else starts below it. */}
      <section className="mx-auto w-full max-w-6xl px-4 pt-3 pb-10 sm:px-6 sm:pt-10 lg:flex lg:min-h-[calc(100svh-3.25rem)] lg:items-center lg:py-6">
        <div className="grid w-full gap-3 sm:gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-center lg:gap-14">
          <div className="space-y-4 sm:space-y-7">
            <h1 className="font-serif text-[clamp(2.4rem,5.4vw,5.25rem)] leading-[0.98] font-extrabold tracking-[-0.035em]">
              Your references are real. But do they say what you claim?
            </h1>
            <p className="max-w-xl text-sm text-muted-foreground sm:text-base" data-testid="subhead">
              Paste a draft. For each citation, see whether the paper is real, cited correctly, and says what
              you claim, with the evidence.
            </p>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <Link href="/check" className={cn(buttonVariants({ size: "lg" }), "rounded-sm max-sm:h-10 max-sm:px-4 max-sm:text-sm")}>
                Check my citations
              </Link>
              {demo && (
                <Link
                  href={`/check?sample=${demo.id}&report=1`}
                  className={cn(buttonVariants({ size: "lg", variant: "outline" }), "rounded-sm max-sm:h-10 max-sm:px-4 max-sm:text-sm")}
                >
                  {caught ? `See it catch ${planted.length} planted errors` : "See a sample report"}
                </Link>
              )}
            </div>
            <MeasuredLine />
          </div>

          {caseFile && (
            <div className="min-w-0">
              <h2 className="sr-only">One result, step by step</h2>
              <CaseFile data={caseFile} />
            </div>
          )}
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-6 border-t border-border bg-background">
        <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">What we check</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Each citation gets three separate answers. We never merge them into one score.
          </p>
          <dl className="mt-10">
            <div className="grid gap-x-12 gap-y-1 border-t border-border py-6 sm:grid-cols-[1fr_1.35fr]">
              <dt className="font-serif text-xl leading-snug font-semibold">{RESULT_QUESTIONS.found}</dt>
              <dd className="text-muted-foreground">
                We search OpenAlex and Crossref for a matching paper, and arXiv when they give no clear match.
                Not found does not mean fake.
              </dd>
            </div>
            <div className="grid gap-x-12 gap-y-1 border-t border-border py-6 sm:grid-cols-[1fr_1.35fr]">
              <dt className="font-serif text-xl leading-snug font-semibold">{RESULT_QUESTIONS.details}</dt>
              <dd className="text-muted-foreground">
                We compare the title, authors, year and venue with the record we found.
              </dd>
            </div>
            <div className="grid gap-x-12 gap-y-1 border-t border-border py-6 sm:grid-cols-[1fr_1.35fr]">
              <dt className="font-serif text-xl leading-snug font-semibold">{RESULT_QUESTIONS.support}</dt>
              <dd className="text-muted-foreground">
                An AI model compares your sentence with the abstract. Our code then checks that every quote it
                gives is in that abstract.
              </dd>
            </div>
          </dl>
          <p className="border-t border-border pt-6 text-sm text-muted-foreground">
            We read the abstract, not the full paper. We judge whether that text supports your sentence, not
            whether you are honest.
          </p>
        </div>
      </section>

    </main>
  );
}
