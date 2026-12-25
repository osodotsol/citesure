import { sleep } from "@/lib/abort";
import { CITATIONS_PER_RUN } from "@/lib/limits";
import type { RunCheck, RunRequest } from "@/lib/model";
import { readEvents } from "@/lib/run/ndjson";
import type { LiveRunAction } from "./live-run";

const RECONNECT_DELAY_MS = 1_000;

export type RunClientOptions = {
  items: RunCheck[];
  buildRequest: (items: RunCheck[]) => RunRequest;
  dispatch: (action: LiveRunAction) => void;
  signal: AbortSignal;
  fetchImpl?: typeof fetch;
  reconnectDelayMs?: number;
};

type Ending = { kind: "done" } | { kind: "paused" } | { kind: "dropped" } | { kind: "failed"; message: string; limited?: boolean };

const SERVER_ERROR = "Something broke on our side; results so far are kept.";

async function errorMessage(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { error?: { message?: unknown } } | null;
  const message = payload?.error?.message;
  return typeof message === "string" ? message : SERVER_ERROR;
}

/**
 * Run these checks and dispatch what happens. If the connection drops, the
 * unfinished checks are sent again once (F23); finished ones never are. A run
 * the server paused at its time limit continues at once, as often as needed.
 * Always dispatches `finish`, so no check is left in progress.
 */
export async function runLiveChecks(options: RunClientOptions): Promise<void> {
  const { buildRequest, dispatch, signal, fetchImpl = fetch } = options;
  let remaining = options.items;
  let reconnected = false;
  let error: string | undefined;
  let limited = false;

  async function streamOnce(batch: RunCheck[]): Promise<Ending> {
    let response: Response;
    try {
      response = await fetchImpl("/api/runs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildRequest(batch)),
        signal,
      });
    } catch {
      return { kind: "dropped" };
    }
    if (!response.ok || !response.body) {
      return { kind: "failed", message: await errorMessage(response), limited: response.status === 429 };
    }
    try {
      for await (const event of readEvents(response.body)) {
        if (signal.aborted) return { kind: "dropped" };
        if (event.type === "check_done") {
          remaining = remaining.filter((item) => item.id !== event.check.id);
        }
        dispatch({ type: "event", event });
        if (event.type === "run_done") return { kind: "done" };
        if (event.type === "paused") return { kind: "paused" };
        if (event.type === "run_error") return { kind: "failed", message: event.message };
      }
    } catch {
      // The stream broke, or a line was not a valid event.
    }
    return { kind: "dropped" };
  }

  while (remaining.length > 0 && !signal.aborted) {
    const before = remaining.length;
    const ending = await streamOnce(remaining.slice(0, CITATIONS_PER_RUN));
    if (signal.aborted) break;
    if (ending.kind === "failed") {
      error = ending.message;
      limited = ending.limited ?? false;
      break;
    }
    if (ending.kind === "dropped") {
      if (remaining.length === 0) break;
      if (reconnected) {
        error = "The connection dropped. Results so far are kept.";
        break;
      }
      reconnected = true;
      dispatch({ type: "reconnecting" });
      await sleep(options.reconnectDelayMs ?? RECONNECT_DELAY_MS, signal).catch(() => undefined);
    } else if (remaining.length === before) {
      // A run that ends without any result would repeat forever.
      error = SERVER_ERROR;
      break;
    }
  }
  dispatch({ type: "finish", cancelled: signal.aborted, error, limited });
}
