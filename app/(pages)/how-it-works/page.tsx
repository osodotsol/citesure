import type { Metadata } from "next";
import { REPO_URL, repoFile } from "@/components/links";
import { PRIVACY_CLAIM } from "@/components/privacy-claim";
import { Chip } from "@/components/ui/chip";
import { RESULT_QUESTIONS } from "@/lib/presentation";

export const metadata: Metadata = { title: "How it works | CiteSure" };

const STEPS = [
  { name: "Read your draft", detail: "Code splits the reference list and links each citation to its sentence." },
  { name: "Find each paper", detail: "Code searches OpenAlex, Crossref and arXiv for it." },
  { name: "Get the abstract", detail: "Code fetches the paper’s abstract. We do not read the full paper." },
  { name: "Ask the AI", detail: "Gemini says whether the abstract supports your sentence, and quotes the words it relied on.", ai: true },
  { name: "Check the quotes", detail: "Code looks for each quote in the abstract. A quote that is not there is dropped." },
  { name: "Set the result", detail: "Fixed rules in code decide what needs your attention, never the AI." },
];

const ANSWERS = [
  {
    question: RESULT_QUESTIONS.found,
    detail: "Does a paper database have it? Not found does not mean fake.",
    answers: ["Yes", "Not found", "Two or three possible matches", "Couldn’t look up", "Not checked"],
  },
  {
    question: RESULT_QUESTIONS.details,
    detail:
      "Do the title, first author and year agree with the record? Years one apart count as the same. A different venue on its own is not flagged.",
    answers: ["Yes", "What differs, such as “Year differs”", "Nothing to compare"],
  },
  {
    question: RESULT_QUESTIONS.support,
    detail: "Does the abstract say what your sentence says?",
    answers: ["Supported", "Partly supported", "Not confirmed", "Contradicted", "Can’t assess"],
  },
];

const SENT = [
  "To Google Gemini: sentences with citations, and a reference only if our code can’t read it. Google may use them.",
  "To paper databases: reference titles, DOIs and arXiv numbers, as search terms.",
  "We ask first: Check stays off until you agree.",
];

const COMMITMENTS = [
  "Never accuses. Results describe evidence, never honesty.",
  "Shows the source’s own words, with where they came from.",
  "States what wasn’t checked on every card.",
  "The person decides. No automatic grading, reporting or sharing.",
  "From your draft, sends the AI only sentences with citations, and references our code can’t read. Never the whole draft.",
  "Publishes its accuracy, including failures, from benchmarks anyone can recalculate.",
  "Resists manipulation. Instructions hidden in a sentence or an abstract cannot create evidence, because every quote must exist in the abstract.",
];

const h2Class = "text-2xl font-semibold tracking-tight";
const linkClass = "rounded-sm text-primary underline underline-offset-4";

export default function HowItWorksPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <div className="space-y-14">
        <div className="space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">How it works</h1>
          <p className="max-w-2xl text-lg text-muted-foreground">
            For every citation, CiteSure answers three questions separately and shows the text behind each
            answer.
          </p>
        </div>

        <section aria-labelledby="steps-heading" className="space-y-6">
          <h2 id="steps-heading" className={h2Class}>
            Six steps, in order
          </h2>
          <ol>
            {STEPS.map((step, index) => (
              <li key={step.name} className="grid grid-cols-[2.5rem_1fr] gap-x-4 sm:gap-x-6">
                <div aria-hidden="true" className="flex flex-col items-center">
                  <span className="font-serif text-4xl leading-none font-semibold tabular-nums">{index + 1}</span>
                  {index < STEPS.length - 1 && <span className="my-2 w-px flex-1 bg-input" />}
                </div>
                <div className="pb-8">
                  <h3 className="flex flex-wrap items-center gap-2 text-xl leading-9 font-semibold">
                    {step.name}
                    {step.ai && <Chip className="border-primary font-sans text-primary">AI</Chip>}
                  </h3>
                  <p className="text-muted-foreground">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="answers-heading" className="space-y-4">
          <h2 id="answers-heading" className={h2Class}>
            Three separate answers
          </h2>
          <dl>
            {ANSWERS.map(({ question, detail, answers }) => (
              <div key={question} className="space-y-1 border-t border-border py-4">
                <dt className="font-serif text-lg font-semibold">{question}</dt>
                <dd className="text-muted-foreground">{detail}</dd>
                <dd className="text-sm">
                  <span className="text-muted-foreground">Possible answers:</span> {answers.join(" · ")}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="privacy" aria-labelledby="privacy-heading" className="scroll-mt-6 space-y-4">
          <h2 id="privacy-heading" className={h2Class}>
            What is sent where
          </h2>
          <p>{PRIVACY_CLAIM}</p>
          <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
            {SENT.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="responsible-heading" className="space-y-4">
          <h2 id="responsible-heading" className={h2Class}>
            Responsible AI
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
            {COMMITMENTS.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="author-heading" className="space-y-4">
          <h2 id="author-heading" className={h2Class}>
            Who built it
          </h2>
          <p className="text-muted-foreground">
            Built solo by Samuel, a mechanical engineering student at FUTO, Nigeria, during SLAY HACKS 2026, with
            Claude Code as the coding assistant.{" "}
            <a href={repoFile("AI_USAGE.md")} className={linkClass}>
              AI_USAGE.md
            </a>{" "}
            lists what AI tools did. The code is in the{" "}
            <a href={REPO_URL} className={linkClass}>
              repository
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
