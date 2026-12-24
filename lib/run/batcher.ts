import type { JudgeItem, JudgeOutcome } from "@/lib/judge";
import { JUDGE_BATCH_SIZE } from "@/lib/judge";

type Waiting = {
  item: JudgeItem;
  resolve: (outcome: JudgeOutcome) => void;
  reject: (reason: unknown) => void;
};

export type JudgeBatcher = {
  judge: (item: JudgeItem) => Promise<JudgeOutcome>;
  /** Call when a check stops approaching the judge without reaching it. */
  settle: () => void;
};

/**
 * Checks run separately but share Gemini requests: the free tier limits
 * requests, not claims. Claims that reach the judge together go in one request.
 * A batch leaves when it is full, when no other running check could still join
 * it, or after `maxWaitMs`.
 */
export function createJudgeBatcher(options: {
  judge: (items: JudgeItem[]) => Promise<Map<string, JudgeOutcome>>;
  /** Running checks that have not reached the judge yet. */
  approaching: () => number;
  maxWaitMs?: number;
}): JudgeBatcher {
  const { judge, approaching, maxWaitMs = 1_500 } = options;
  let waiting: Waiting[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  function flush(): void {
    clearTimeout(timer);
    timer = undefined;
    const batch = waiting;
    waiting = [];
    if (batch.length === 0) return;
    judge(batch.map(({ item }) => item)).then(
      (outcomes) => {
        for (const { item, resolve } of batch) {
          resolve(
            outcomes.get(item.checkId) ?? {
              status: "failed",
              error: { code: "F16", retryable: true },
            },
          );
        }
      },
      (reason) => batch.forEach(({ reject }) => reject(reason)),
    );
  }

  function settle(): void {
    if (waiting.length >= JUDGE_BATCH_SIZE || approaching() === 0) flush();
  }

  return {
    judge: (item) =>
      new Promise((resolve, reject) => {
        waiting.push({ item, resolve, reject });
        timer ??= setTimeout(flush, maxWaitMs);
        settle();
      }),
    settle,
  };
}
