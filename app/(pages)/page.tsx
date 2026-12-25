import Link from "next/link";
import { RESULT_QUESTIONS } from "@/lib/presentation";
import { buttonVariants } from "@/components/ui/button";
import { CaseFile } from "@/components/case-file";
import { buildCaseFile } from "@/components/case-file-data";
import { HeroBackdrop } from "@/components/hero-backdrop";
import { MeasuredLine } from "@/components/measured";
import { readRealSamples } from "@/lib/real-samples";
import { plantedOutcomes } from "@/lib/samples";
import { cn } from "@/lib/utils";

const QUESTIONS = [
  {
    question: RESULT_QUESTIONS.found,
    detail:
      "We search OpenAlex, Crossref and arXiv for a matching paper. Not found does not mean fake.",
  },
  {
    question: RESULT_QUESTIONS.details,
    detail: "We compare the title, first author and year with the record we found.",
  },
  {
    question: RESULT_QUESTIONS.support,
    detail:
      "An AI model compares your sentence with the abstract. Our code then checks that every quote it gives is in that abstract.",
  },
];

/** Hero text sits on solid white, so the dots never run behind the words. */
const clear = "bg-background";

export default function Home() {
  const demo = readRealSamples().find((item) => item.planted);
  const caseFile = demo ? buildCaseFile(demo) : null;
  // The link promises only what the saved run did.
  const planted = demo ? plantedOutcomes(demo) : [];
  const caught = planted.length > 0 && planted.every((outcome) => outcome.caught);

  return (
    <main id="main-content" className="flex-1">
      {/* The first screen holds one idea; everything else starts below it. */}
      <div className="relative isolate overflow-hidden" data-testid="hero">
      <HeroBackdrop />
      <section className="mx-auto w-full max-w-6xl px-4 pt-3 pb-10 sm:px-6 sm:pt-10 lg:flex lg:min-h-[calc(100svh-3.25rem)] lg:items-center lg:py-6">
        <div className="grid w-full gap-3 sm:gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-start lg:gap-14">
          <div className="space-y-4 sm:space-y-6">
            <h1 className={cn("font-serif text-[clamp(2.4rem,4.8vw,4.125rem)] leading-none font-extrabold tracking-[-0.035em]", clear)}>
              Your references are real. But do they say what you claim?
            </h1>
            <p className={cn("max-w-xl text-sm text-muted-foreground sm:text-base", clear)} data-testid="subhead">
              Paste a draft. CiteSure checks every citation three ways and shows the evidence behind each answer.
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
            <div className={cn("max-w-xl space-y-2", clear)}>
              <MeasuredLine />
              <p className="max-w-xl text-xs text-muted-foreground">
                In January 2026, GPTZero reported fabricated citations in papers accepted at NeurIPS 2025.
                Real-looking references are not enough.
              </p>
            </div>
          </div>

          {caseFile && (
            <div className={cn("min-w-0", clear)}>
              <CaseFile data={caseFile} />
            </div>
          )}
        </div>
      </section>
      </div>

      <section id="how-it-works" className="scroll-mt-6 border-t border-border bg-background">
        <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Three questions per citation</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">Three separate answers, never one blended score.</p>
          <dl className="mt-10">
            {QUESTIONS.map(({ question, detail }) => (
              <div key={question} className="grid gap-x-12 gap-y-1 border-t border-border py-6 sm:grid-cols-[1fr_1.35fr]">
                <dt className="font-serif text-xl leading-snug font-semibold">{question}</dt>
                <dd className="text-muted-foreground">{detail}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-border pt-6 text-sm text-muted-foreground">
            We read the abstract, not the full paper, so many results say “review” instead of giving a verdict.
          </p>
        </div>
      </section>
    </main>
  );
}
