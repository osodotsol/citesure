"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { Reference } from "@/lib/model";

const inputClass =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";

type ReferenceEditorProps = {
  reference: Reference;
  idPrefix: string;
  onSave: (patch: Partial<Reference>) => void;
  onCancel: () => void;
};

/**
 * Inline editor for one reference. Saving updates browser state; the workspace
 * decides whether to recheck.
 */
export function ReferenceEditor({ reference, idPrefix, onSave, onCancel }: ReferenceEditorProps) {
  const [title, setTitle] = useState(reference.title ?? "");
  const [authors, setAuthors] = useState(reference.authors.join(", "));
  const [year, setYear] = useState(reference.year ? String(reference.year) : "");
  const [venue, setVenue] = useState(reference.venue ?? "");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedYear = year.trim();
    let parsedYear: number | undefined;
    if (trimmedYear !== "") {
      const value = Number(trimmedYear);
      if (!Number.isInteger(value) || value < 1000 || value > 9999) {
        setError("Enter a year as a four-digit number.");
        document.getElementById(fieldId("year"))?.focus();
        return;
      }
      parsedYear = value;
    }
    setError(null);
    returnFocus();
    onSave({
      title: title.trim() || undefined,
      authors: authors
        .split(",")
        .map((author) => author.trim())
        .filter(Boolean),
      year: parsedYear,
      venue: venue.trim() || undefined,
      parsedBy: "user",
      readable: title.trim() !== "",
    });
  }

  const fieldId = (name: string) => `${idPrefix}-${name}`;

  /** The form is about to go, so focus moves back to the button that opened it. */
  function returnFocus() {
    document.getElementById(fieldId("edit"))?.focus();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-border bg-background/70 p-4"
      aria-label={`Edit reference ${reference.index ?? ""}`.trim()}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor={fieldId("title")} className="text-xs font-medium text-muted-foreground">
            Title
          </label>
          <input
            id={fieldId("title")}
            className={inputClass}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            autoFocus
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label htmlFor={fieldId("authors")} className="text-xs font-medium text-muted-foreground">
            Authors (comma separated)
          </label>
          <input
            id={fieldId("authors")}
            className={inputClass}
            value={authors}
            onChange={(event) => setAuthors(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={fieldId("year")} className="text-xs font-medium text-muted-foreground">
            Year
          </label>
          <input
            id={fieldId("year")}
            className={inputClass}
            inputMode="numeric"
            value={year}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? fieldId("error") : undefined}
            onChange={(event) => setYear(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={fieldId("venue")} className="text-xs font-medium text-muted-foreground">
            Venue
          </label>
          <input
            id={fieldId("venue")}
            className={inputClass}
            value={venue}
            onChange={(event) => setVenue(event.target.value)}
          />
        </div>
      </div>
      {error && (
        <p id={fieldId("error")} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm">
          Save reference
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => { returnFocus(); onCancel(); }}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
