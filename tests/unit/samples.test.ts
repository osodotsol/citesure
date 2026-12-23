import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CheckSchema, ParseResultSchema } from "@/lib/model";
import {
  SAMPLE_IDS,
  SAMPLE_LABEL,
  SampleFixtureSchema,
  getSample,
  isSampleId,
  listSamples,
  loadSample,
  type SampleFixture,
} from "@/lib/samples";

const fixturesDir = path.resolve(__dirname, "..", "..", "samples", "fixtures");
const files = fs
  .readdirSync(fixturesDir)
  .filter((name) => name.endsWith(".json"))
  .sort();

function readFixture(file: string): SampleFixture {
  return JSON.parse(fs.readFileSync(path.join(fixturesDir, file), "utf8")) as SampleFixture;
}

const fixtures = files.map((file) => ({ file, fixture: readFixture(file) }));

describe("samples/fixtures", () => {
  it("has the two expected fixture sets", () => {
    expect(files).toEqual(["retrieval.json", "transformer.json"]);
  });

  it.each(fixtures)("$file validates against lib/model", ({ fixture }) => {
    const sample = SampleFixtureSchema.safeParse(fixture);
    expect(sample.error?.issues ?? []).toEqual([]);
    expect(sample.success).toBe(true);
    expect(ParseResultSchema.safeParse(fixture.parse).success).toBe(true);
    for (const check of fixture.checks) {
      expect(CheckSchema.safeParse(check).success).toBe(true);
    }
  });

  it.each(fixtures)("$file is labelled Sample (fixture)", ({ fixture }) => {
    expect(fixture.label).toBe(SAMPLE_LABEL);
  });

  it.each(fixtures)("$file links checks, claims and references consistently", ({ fixture }) => {
    const claimIds = new Set(fixture.parse.claims.map((claim) => claim.id));
    const referenceIds = new Set(fixture.parse.references.map((ref) => ref.id));
    const citationIds = new Set(fixture.parse.citations.map((citation) => citation.id));

    for (const claim of fixture.parse.claims) {
      expect(claim.span[0]).toBeLessThan(claim.span[1]);
      expect(fixture.draft.slice(claim.span[0], claim.span[1])).toBe(claim.text);
      for (const id of claim.citationIds) expect(citationIds.has(id)).toBe(true);
    }
    for (const citation of fixture.parse.citations) {
      expect(claimIds.has(citation.claimId)).toBe(true);
      expect(fixture.draft.slice(citation.span[0], citation.span[1])).toBe(citation.marker);
      for (const id of citation.referenceIds) expect(referenceIds.has(id)).toBe(true);
    }
    for (const check of fixture.checks) {
      expect(claimIds.has(check.claimId)).toBe(true);
      expect(referenceIds.has(check.referenceId)).toBe(true);
      const linked = fixture.parse.citations.some(
        (citation) =>
          citation.claimId === check.claimId && citation.referenceIds.includes(check.referenceId),
      );
      expect(linked).toBe(true);
    }
    expect(fixture.parse.stats).toEqual({
      chars: fixture.draft.length,
      references: fixture.parse.references.length,
      citations: fixture.parse.citations.length,
      claims: fixture.parse.claims.length,
    });
  });

  it("covers every attention level and every support label across the sets", () => {
    const checks = fixtures.flatMap(({ fixture }) => fixture.checks);
    expect(new Set(checks.map((check) => check.attention))).toEqual(
      new Set(["needs_attention", "review", "looks_fine", "couldnt_check"]),
    );
    expect(new Set(checks.map((check) => check.support.label))).toEqual(
      new Set(["supported", "partially_supported", "not_confirmed", "contradicted", "cannot_assess"]),
    );
  });

  it.each(fixtures)("$file covers every attention level and support label", ({ fixture }) => {
    expect(new Set(fixture.checks.map((check) => check.attention))).toEqual(
      new Set(["needs_attention", "review", "looks_fine", "couldnt_check"]),
    );
    expect(new Set(fixture.checks.map((check) => check.support.label))).toEqual(
      new Set(["supported", "partially_supported", "not_confirmed", "contradicted", "cannot_assess"]),
    );
  });

  it.each(fixtures)("$file includes ambiguous, F06, F07 and an F10 cannot_assess card", ({ fixture }) => {
    expect(fixture.checks.some((check) => check.identity === "ambiguous")).toBe(true);

    const orphan = fixture.parse.citations.find((citation) => citation.referenceIds.length === 0);
    expect(orphan).toBeDefined();
    expect(
      fixture.parse.issues.some((issue) => issue.code === "F06" && issue.citationId === orphan?.id),
    ).toBe(true);

    const unreadable = fixture.parse.references.find((ref) => !ref.readable);
    expect(unreadable).toBeDefined();
    expect(
      fixture.parse.issues.some((issue) => issue.code === "F07" && issue.referenceId === unreadable?.id),
    ).toBe(true);
    expect(
      fixture.checks.some(
        (check) => check.referenceId === unreadable?.id && check.identity === "not_checked",
      ),
    ).toBe(true);

    expect(
      fixture.checks.some(
        (check) =>
          check.identity === "found" &&
          check.evidenceScope === "metadata_only" &&
          check.support.label === "cannot_assess" &&
          check.error === undefined,
      ),
    ).toBe(true);
  });

  it("includes a partial run and a retryable failed lookup", () => {
    const partial = fixtures.filter(({ fixture }) => fixture.run.partial);
    expect(partial.length).toBeGreaterThan(0);
    for (const { fixture } of partial) {
      expect(fixture.checks.some((check) => check.attention === "couldnt_check")).toBe(true);
    }
    expect(
      fixtures.some(({ fixture }) =>
        fixture.checks.some(
          (check) => check.stage === "couldnt_check" || check.error?.retryable === true,
        ),
      ),
    ).toBe(true);
  });
});

describe("lib/samples", () => {
  it("lists both sample sets by id", () => {
    expect(listSamples().map((sample) => sample.id)).toEqual([...SAMPLE_IDS]);
  });

  it("recognises sample ids and rejects unknown ones", () => {
    expect(isSampleId("transformer")).toBe(true);
    expect(isSampleId("retrieval")).toBe(true);
    expect(isSampleId("other")).toBe(false);
    expect(isSampleId(null)).toBe(false);
  });

  it("loadSample returns an independent copy", () => {
    const copy = loadSample("transformer");
    const title = copy.parse.references[0].title;
    copy.parse.references[0].title = "Changed";
    expect(getSample("transformer").parse.references[0].title).toBe(title);
  });
});
