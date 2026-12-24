---
name: data-model
description: Use when touching any data shape, zod schema, fixture or sample (lib/model, samples/, bench/ output, API request/response bodies). Holds the entity table, id prefixes, validation rules (zod refinements) and field provenance from internal/PLAN.md; the full types live in lib/model.
---

# Data model

Source: `internal/PLAN.md` → Canonical data model, with the M0 plan corrections (logged in `docs/DECISIONS.md`). The types and zod schemas live in `lib/model/` (the only definitions of data shapes).

- Export inferred TypeScript types from the zod schemas so there is one source.
- Changing `lib/model` requires a dated entry in `docs/DECISIONS.md`.
- CI validates every fixture and sample against the schemas. Fixtures are labelled "Sample (fixture)" until M4; samples carry a visible "Sample" label.

## Canonical data model

One set of types in `lib/model/`, with zod schemas derived from them, used unchanged by the API routes, the UI, the tests, the fixtures and the benchmark scripts. CI validates every fixture and sample against the schemas, so no screen can depend on a shape the engine doesn’t produce.

### Entities and relationships

| Entity | Id prefix | Lives | Relationships |
| --- | --- | --- | --- |
| Session | `ses_` | Browser memory only | Has one ParseResult and many Checks |
| Reference | `ref_` | Session | Cited by many Citations |
| Claim | `clm_` | Session | The sentence containing one or more Citations |
| Citation | `cit_` | Session | One marker; links one Claim to zero or more References (zero = orphan, F06) |
| Check | `chk_` | Session; streamed from server | One per (Claim, Reference) pair |
| SourceRecord | `src_` | Inside a Check | The matched work, or a candidate |
| EvidencePassage | `psg_` | Inside a Check | Text from a SourceRecord |
| Quote | none | Inside a Check’s support | A span of one EvidencePassage |
| ProcessingEvent | none | Server logs, browser | Stage outcome for one Check; never contains user text |

### Validation rules (zod refinements, tested)

Updated in M0 (see `docs/DECISIONS.md`, 2026-12-23); implemented in `lib/model/check.ts`.

- `support.label` in {supported, partially\_supported, contradicted} requires `identity = "found"`, an evidence scope of abstract\_only or full\_text\_snippets, and at least one verified quote (R1). Quote stance: supported and partially\_supported need at least one verified quote with stance `"supports"`; contradicted needs at least one with stance `"contradicts"` (R1).
- Every Quote’s `text` must equal `passage.text.slice(start, end)`, and its `passageId` must exist in `passages`.
- `identity` other than found requires `support.label = "cannot_assess"` and `accuracy.status = "not_applicable"` (R2).
- `evidenceScope` metadata\_only or none requires `support.label = "cannot_assess"` (R3).
- `providerOutcomes: { provider: Provider; status: "matched" | "no_match" | "failed" }[]` is required on every Check. `identity = "not_found"` requires at least one outcome and every outcome `"no_match"`; any `"failed"` with no match means `"lookup_failed"` (R9). `identity = "lookup_failed"` requires at least one `"failed"` outcome.
- `accuracy.differs` lists the differing fields when `status = "differs"` (non-empty) and is empty otherwise.
- `attention` is present only when `stage` is `"done"` or `"couldnt_check"`, and must equal the value computed from the other fields (`deriveAttention` in `lib/rules/attention.ts`, Verification model).
- `stage = "done"` requires every result field to be set; `couldnt_check` requires `error.retryable = true`.

### Provenance

| Field | Source |
| --- | --- |
| Reference fields with `parsedBy: "ai"` | AI-generated, shown with a small “read by AI” mark |
| `support.label`, `support.reason` | AI-generated |
| SourceRecord, EvidencePassage | Provider data, authoritative |
| Quote | Code: located in provider text |
| identity, accuracy, evidenceScope, attention | Code rules |

<!-- from PLAN.md → Architecture → API contracts -->

### API contracts

| Route | Request | Response | Limits |
| --- | --- | --- | --- |
| `POST /api/parse` | `{ text }` | `ParseResult { references, citations, claims, issues, stats }` | 60,000 chars; under 10 s |
| `POST /api/runs` | `{ references, claims, checks: [{ id, claimId, referenceId, chosenCandidateId? }] }` | Stream of newline-delimited JSON events (below) | 80 checks; 300 s |

Run events: `run_started {runId, total}` · `check_progress {checkId, stage}` · `check_done {check}` · `run_done {summary}` · `run_error {code, message}`. A recheck is a run with one check (and an edited reference, if changed). The server runs 3 checks at a time and paces each provider separately.
