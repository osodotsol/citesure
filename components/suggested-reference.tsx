"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { apaText, type ApaReference } from "@/components/apa-reference";
import { Button } from "@/components/ui/button";

const LABEL = "Suggested reference, built from the record we found. Check it before you use it.";

/** The label and the reference, also used in the printed report. */
export function SuggestedReferenceText({ reference }: { reference: ApaReference }) {
  return (
    <>
      <p className="text-xs text-muted-foreground">{LABEL}</p>
      <p className="mt-1 text-sm break-words" data-testid="suggested-text">
        {reference.lead}
        {reference.venue && (
          <>
            {" "}
            <i>{reference.venue}</i>
          </>
        )}
        {reference.doi && ` ${reference.doi}`}
      </p>
    </>
  );
}

const MESSAGES = {
  idle: "",
  copied: "Suggested reference copied.",
  blocked: "Copying was blocked in this browser. Select the text and copy it.",
};

export function SuggestedReference({ reference }: { reference: ApaReference }) {
  const [state, setState] = useState<keyof typeof MESSAGES>("idle");

  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 3_000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(apaText(reference));
      setState("copied");
    } catch {
      setState("blocked");
    }
  }

  return (
    <div
      className="flex flex-col items-start gap-3 rounded-lg border border-border bg-muted px-4 py-3 sm:flex-row sm:justify-between"
      data-testid="suggested-reference"
    >
      <div className="min-w-0">
        <SuggestedReferenceText reference={reference} />
        <p role="status" className={state === "blocked" ? "mt-1 text-sm text-attention" : "sr-only"}>
          {MESSAGES[state]}
        </p>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={() => void copy()}>
        {state === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {state === "copied" ? "Copied" : "Copy"}
        <span className="sr-only"> suggested reference</span>
      </Button>
    </div>
  );
}
