import { useEffect, useState } from "react";

/**
 * Start-up state of each dataset's PGlite worker, and the "Stop" switch for the query running on it.
 *
 * Kept apart from browserDb.ts on purpose: many tests replace browserDb with a mock, and the practice panel still needs to read the
 * start-up progress and ask for a stop. With browserDb mocked nothing publishes here, so the status simply stays "idle".
 */

/** First start of a dataset: engine + ~5.8 MB of SQL over the network, then loading it. The limit is time without any progress, not the
 * whole start-up (a slow connection may need minutes), and is apart from the 8 s per query. */
export const STARTUP_TIMEOUT_MS = 60_000;

export type DbPhase = "idle" | "loading" | "ready" | "error";

export interface DbStatus {
  phase: DbPhase;
  /** While loading: engine = the PGlite engine starts, download = the engine's files and the dataset are downloading, load = the tables are being created. */
  stage?: "engine" | "download" | "load";
  /** Bytes downloaded so far (engine and dataset), and how many there are in total (0 = unknown). */
  loaded?: number;
  total?: number;
  /** Plain-language reason when phase is "error". */
  message?: string;
}

/**
 * A run or submit that never reached a verdict: the query ran out of time, the learner stopped it, the database did not start, or
 * its worker crashed while the query ran.
 * None of these says anything about the learner's SQL being right or wrong, so none counts as a (wrong) attempt.
 */
export type RuntimeFailure = "TIMEOUT" | "STOPPED" | "STARTUP" | "CRASHED";
const RUNTIME_FAILURES = new Set<string>(["TIMEOUT", "STOPPED", "STARTUP", "CRASHED"]);

/** The runtime failure a run or submit result carries (`error_type`), or null for a real result. */
export function runtimeFailureOf(r: unknown): RuntimeFailure | null {
  const t = (r as { error_type?: unknown } | null | undefined)?.error_type;
  return typeof t === "string" && RUNTIME_FAILURES.has(t) ? (t as RuntimeFailure) : null;
}

const IDLE: DbStatus = { phase: "idle" };
const statuses = new Map<string, DbStatus>();
const listeners = new Map<string, Set<(s: DbStatus) => void>>();

export function getDbStatus(dataset: string): DbStatus {
  return statuses.get(dataset) ?? IDLE;
}

export function setDbStatus(dataset: string, status: DbStatus): void {
  statuses.set(dataset, status);
  listeners.get(dataset)?.forEach((fn) => fn(status));
}

export function subscribeDbStatus(dataset: string, fn: (s: DbStatus) => void): () => void {
  let set = listeners.get(dataset);
  if (!set) listeners.set(dataset, (set = new Set()));
  set.add(fn);
  return () => { set!.delete(fn); };
}

/** The live start-up status of a dataset (re-renders on every change). */
export function useDbStatus(dataset: string): DbStatus {
  const [s, setS] = useState(() => getDbStatus(dataset));
  useEffect(() => {
    setS(getDbStatus(dataset));
    return subscribeDbStatus(dataset, setS);
  }, [dataset]);
  return s;
}

const stoppers = new Map<string, Set<() => void>>();

/** browserDb: register how to stop a query in flight on `dataset`. Returns the unregister function. */
export function registerStopper(dataset: string, stop: () => void): () => void {
  let set = stoppers.get(dataset);
  if (!set) stoppers.set(dataset, (set = new Set()));
  set.add(stop);
  return () => { set!.delete(stop); };
}

/** Stop every query in flight on `dataset` (the worker is terminated; the next query starts a fresh one). True if one was running. */
export function stopQueries(dataset: string): boolean {
  const set = stoppers.get(dataset);
  if (!set?.size) return false;
  for (const stop of [...set]) stop();
  return true;
}
