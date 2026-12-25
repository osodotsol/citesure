import type { Check, SourceRecord } from "@/lib/model";

/** Names with these words belong to a group, so they are not split into family name and initials. */
const GROUP = /\b(?:team|consortium|collaboration|group|institute|university|society|association|organi[sz]ation|committee|initiative|project|network|laboratory|inc|ltd)\b/iu;
const SUFFIX = /^(?:jr|sr|ii|iii|iv)\.?$/iu;
/** Written in lower case, these are part of the family name: "van der Maaten". */
const PARTICLE = /^(?:van|von|der|den|de|del|della|di|da|dos|du|la|le|ten|ter|el|al|bin|ibn)$/u;

/** "Jean-Luc" gives "J.-L.", "J.E." and "JE" give "J. E." */
function initialsOf(given: string[]): string {
  return given
    .flatMap((name) => (/^\p{Lu}{2,3}$/u.test(name) ? [...name] : name.split(".")))
    .filter(Boolean)
    .map((name) =>
      name
        .split(/[-‐‑]/u)
        .filter(Boolean)
        .map((part) => `${[...part][0].toUpperCase()}.`)
        .join("-"),
    )
    .join(" ");
}

/** One author of the record as "Family, G. N." A name we cannot split stays as the record has it. */
export function apaAuthor(name: string): string {
  const clean = name.replace(/\s+/gu, " ").trim();
  if (GROUP.test(clean)) return clean;
  let family: string;
  let given: string[];
  let suffix = "";
  if (clean.includes(",")) {
    const [first, ...rest] = clean.split(",").map((part) => part.trim());
    family = first;
    given = rest.join(" ").split(" ").filter(Boolean);
  } else {
    const parts = clean.split(" ");
    if (parts.length > 2 && SUFFIX.test(parts[parts.length - 1])) suffix = parts.pop()!;
    let start = parts.length - 1;
    while (start > 1 && PARTICLE.test(parts[start - 1])) start -= 1;
    family = parts.slice(start).join(" ");
    given = parts.slice(0, start);
  }
  const initials = initialsOf(given);
  return [family, initials, suffix].filter(Boolean).join(", ");
}

/** APA 7: up to 20 authors in full; from 21 on, the first 19, an ellipsis and the last. */
export function apaAuthors(names: string[]): string {
  const authors = names.filter((name) => name.trim()).map(apaAuthor);
  if (authors.length < 2) return authors.join("");
  const last = authors[authors.length - 1];
  if (authors.length > 20) return `${authors.slice(0, 19).join(", ")}, . . . ${last}`;
  return `${authors.slice(0, -1).join(", ")}, & ${last}`;
}

const sentence = (text: string) => (/[.?!]$/u.test(text) ? text : `${text}.`);
const plain = (text: string | undefined) => (text ?? "").replace(/<\/?[a-z][^>]*>/giu, "").replace(/\s+/gu, " ").trim();

/** APA 7 in three parts, because the venue is set in italics. */
export type ApaReference = { lead: string; venue: string; doi: string };

/** Built from the record's own fields. A field the record does not have is left out, never filled in. */
export function apaReference(source: Pick<SourceRecord, "authors" | "year" | "title" | "venue" | "doi">): ApaReference {
  const authors = apaAuthors(source.authors);
  const year = source.year === undefined ? "" : `(${source.year}).`;
  const title = sentence(plain(source.title));
  const venue = plain(source.venue);
  const doi = (source.doi ?? "").trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/iu, "");
  // Without authors, the title takes their place in front of the year.
  const lead = authors ? [year ? authors : sentence(authors), year, title] : [title, year];
  return {
    lead: lead.filter(Boolean).join(" "),
    venue: venue && sentence(venue),
    doi: doi && `https://doi.org/${doi}`,
  };
}

export const apaText = ({ lead, venue, doi }: ApaReference): string => [lead, venue, doi].filter(Boolean).join(" ");

/** Only for a paper we found whose reference differs from its record. */
export function suggestedReference(check: Check): ApaReference | null {
  if (check.identity !== "found" || check.accuracy.status !== "differs" || !check.source) return null;
  return apaReference(check.source);
}
