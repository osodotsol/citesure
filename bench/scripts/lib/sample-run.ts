import { sleep } from "../../../lib/abort";
import type { Check } from "../../../lib/model";
import { parseDraft } from "../../../lib/parse";
import { runChecks, type RunDeps } from "../../../lib/run";
import { canRetry } from "../../../lib/rules/attention";
import { PLANTED_LABEL, RealSampleSchema, type PlantedError, type RealSample } from "../../../lib/samples";
import { buildRunRequest, planChecks } from "../../../lib/session/live-run";

export type SampleDraft = {
  id: string;
  name: string;
  source: { title: string; url: string };
  draft: string;
  planted?: PlantedError[];
};

export type SampleRunOptions = {
  deps: RunDeps;
  now: () => Date;
  commit: string | null;
  script: string;
  /** Failed checks are retried like a user pressing Retry, after this wait. */
  maxPasses?: number;
  waitMs?: number;
  onProgress?: (line: string) => void;
};

/** Above this share of failed services, the run is not worth showing. */
const MAX_FAILED_SHARE = 0.2;

export function realRunLabel(date: Date): string {
  const text = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    // Some versions of the en-GB data write "Sept"; labels use three letters.
  })
    .format(date)
    .replace("Sept", "Sep");
  return `Sample (real run, ${text})`;
}

/**
 * Run one draft through the same code as the app. Results are kept as they
 * come: only checks a service failed on are run again, never a check with a
 * result. Throws when too many still failed.
 */
export async function runSample(input: SampleDraft, options: SampleRunOptions): Promise<RealSample> {
  const { deps, maxPasses = 3, waitMs = 60_000, onProgress } = options;
  const started = Date.now();
  const parse = await parseDraft(input.draft);
  const items = planChecks(parse);
  if (items.length === 0) throw new Error(`${input.id}: no citation matches a reference`);

  const results = new Map<string, Check>();
  let remaining = items;
  let passes = 0;
  while (remaining.length > 0 && passes < maxPasses) {
    if (passes > 0) {
      onProgress?.(`${input.id}: ${remaining.length} failed, retrying in ${Math.round(waitMs / 1000)} s`);
      await sleep(waitMs);
    }
    passes += 1;
    await runChecks(buildRunRequest(parse, remaining), {
      runId: `sample_${input.id}_${passes}`,
      deps,
      emit: (event) => {
        if (event.type !== "check_done") return;
        results.set(event.check.id, event.check);
        onProgress?.(`${input.id}: ${results.size}/${items.length} ${event.check.attention}`);
      },
    });
    remaining = items.filter((item) => {
      const check = results.get(item.id);
      return !check || canRetry(check);
    });
  }

  const missing = items.filter((item) => !results.has(item.id)).length;
  if (missing > 0 || remaining.length / items.length > MAX_FAILED_SHARE) {
    throw new Error(`${input.id}: ${remaining.length}/${items.length} checks failed (limit 20%)`);
  }
  const checks = items.map((item) => results.get(item.id)!);
  const now = options.now();
  return RealSampleSchema.parse({
    id: input.id,
    name: input.name,
    label: input.planted ? PLANTED_LABEL : realRunLabel(now),
    ...(input.planted ? { planted: input.planted } : {}),
    source: input.source,
    generatedAt: now.toISOString(),
    commit: options.commit,
    script: options.script,
    draft: input.draft,
    parse,
    checks,
    run: {
      partial: remaining.length > 0,
      durationMs: Date.now() - started,
      passes,
      judgeModels: [...new Set(checks.flatMap((check) => check.judgeModel ?? []))],
    },
  });
}
