/**
 * A small retry queue for account writes, with a status the UI can show.
 *
 * Every write to the account is a task with a key. Writing the same key again replaces the older task (the latest
 * value wins, like the activity queue's id dedupe). Tasks run one after another. A task that fails stays in the queue
 * and is retried with a growing delay, immediately when the browser comes back online, and when the learner presses
 * Retry. Nothing here knows about Supabase: a task is any function that returns a promise or a query result, and a
 * result that carries an `error` counts as a failure (supabase-js reports most failures that way instead of throwing).
 *
 * State (not persisted on purpose): on a page reload the account sync runs again and pushes the union of both sides,
 * so a write that never arrived is re-sent then.
 */
import { useSyncExternalStore } from "react";
import { classifyError } from "./diagnostics";

export type SyncState = "idle" | "syncing" | "synced" | "failed";

export interface SyncSnapshot {
  state: SyncState;
  /** Tasks still waiting (failed or not yet run). */
  pending: number;
  /** ISO time of the last time everything was confirmed on the account. */
  lastSync: string | null;
  lastError: string | null;
  offline: boolean;
}

export const DEFAULT_BACKOFF_MS = [2_000, 5_000, 15_000, 30_000, 60_000];
const MAX_TASKS = 2000;

interface Task {
  run: () => PromiseLike<unknown> | unknown;
  /** A failed barrier task stops the queue: later tasks need it first (the initial pull-merge-push). */
  barrier: boolean;
}

/**
 * Errors that retrying cannot fix or that mean the write already happened, so they must not keep the queue "failing":
 * a unique violation (the earlier attempt of an insert did arrive) and a table that does not exist (a migration that
 * has not been applied yet; the old code ignored these too).
 */
const NOT_RETRYABLE = new Set(["23505", "42P01", "PGRST205"]);
const MISSING_TABLE = /could not find the table|relation .* does not exist/i;

/** Throw when a query result (or a list of them) carries an error. */
export function assertOk(result: unknown): void {
  const list = Array.isArray(result) ? result : [result];
  for (const r of list) {
    if (r && typeof r === "object" && "error" in r) {
      const err = (r as { error?: { message?: string; code?: string } | null }).error;
      if (err && !NOT_RETRYABLE.has(err.code ?? "") && !MISSING_TABLE.test(err.message ?? "")) throw new Error(err.message || "The account did not accept the change.");
    }
  }
}

export interface SyncQueue {
  enqueue(key: string, run: Task["run"], opts?: { barrier?: boolean }): void;
  remove(key: string): void;
  has(key: string): boolean;
  /** Run everything now. Resolves true when nothing is left. Joins a run already in progress. */
  flush(): Promise<boolean>;
  /** Tell the queue the account was read and merged just now (a focus re-pull succeeded). */
  markSynced(): void;
  /** Forget all tasks and timers (sign-out, sign-in as someone else). */
  reset(): void;
  getSnapshot(): SyncSnapshot;
  subscribe(cb: () => void): () => void;
  /** Listen for the browser coming online. Returns the detach function. */
  attach(): () => void;
  setBackoff(ms: number[]): void;
}

export function createSyncQueue(options: { backoff?: number[]; now?: () => number } = {}): SyncQueue {
  let backoff = options.backoff ?? DEFAULT_BACKOFF_MS;
  const now = options.now ?? Date.now;
  const tasks = new Map<string, Task>();
  const listeners = new Set<() => void>();
  let running: Promise<boolean> | null = null;
  let kick: ReturnType<typeof setTimeout> | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;
  let active = false;
  let lastSync: string | null = null;
  let lastError: string | null = null;
  let snap: SyncSnapshot = { state: "idle", pending: 0, lastSync: null, lastError: null, offline: false };

  const offlineNow = () => typeof navigator !== "undefined" && navigator.onLine === false;

  function publish() {
    const state: SyncState = !active ? "idle" : running ? "syncing" : tasks.size > 0 ? "failed" : "synced";
    const next: SyncSnapshot = { state, pending: tasks.size, lastSync, lastError: state === "failed" ? lastError : null, offline: offlineNow() };
    if (next.state === snap.state && next.pending === snap.pending && next.lastSync === snap.lastSync && next.lastError === snap.lastError && next.offline === snap.offline) return;
    snap = next;
    listeners.forEach((l) => l());
  }

  const clearTimers = () => {
    if (kick) clearTimeout(kick);
    if (retry) clearTimeout(retry);
    kick = retry = null;
  };

  function drain(): Promise<boolean> {
    if (running) return running;
    if (kick) { clearTimeout(kick); kick = null; }
    if (retry) { clearTimeout(retry); retry = null; }
    const p: Promise<boolean> = (async () => {
      await Promise.resolve(); // `running` is assigned before the first task starts
      const failed = new Map<string, Task>();
      let error: unknown = null;
      for (;;) {
        const next = [...tasks.entries()].find(([k, t]) => failed.get(k) !== t);
        if (!next) break;
        const [key, task] = next;
        try {
          assertOk(await task.run());
          if (tasks.get(key) === task) tasks.delete(key);
        } catch (e) {
          failed.set(key, task);
          error ??= e;
          if (task.barrier) break;
        }
      }
      if (tasks.size === 0) {
        failures = 0;
        lastSync = new Date(now()).toISOString();
        lastError = null;
        return true;
      }
      failures++;
      lastError = error instanceof Error ? error.message : "The account could not be reached.";
      // One diagnostic event per streak of failures, not one per retry.
      if (failures === 1) classifyError(error ?? new Error(lastError), "DATABASE_SYNC_ERROR", "account_sync");
      retry = setTimeout(() => void drain(), backoff[Math.min(failures - 1, backoff.length - 1)]);
      return false;
    })().finally(() => {
      running = null;
      // A task added in the instant between the last check and here would otherwise wait for the next trigger.
      if (tasks.size > 0 && !retry && !kick) kick = setTimeout(() => { kick = null; void drain(); }, 0);
      publish();
    });
    running = p;
    publish();
    return p;
  }

  const onOnline = () => { if (active && tasks.size > 0) void drain(); else publish(); };
  const onOffline = () => publish();

  return {
    enqueue(key, run, opts) {
      if (tasks.size >= MAX_TASKS && !tasks.has(key)) tasks.delete(tasks.keys().next().value as string); // drop the oldest
      tasks.delete(key);
      tasks.set(key, { run, barrier: Boolean(opts?.barrier) });
      active = true;
      publish();
      // Coalesce a burst of writes into one run. A waiting retry timer is left alone; online and Retry cut it short.
      if (!running && !retry && !kick) kick = setTimeout(() => { kick = null; void drain(); }, 0);
    },
    remove(key) { tasks.delete(key); publish(); },
    has: (key) => tasks.has(key),
    flush() {
      if (!active && tasks.size === 0) return Promise.resolve(true);
      // Join a run in progress; only start another if it succeeded but more tasks arrived meanwhile.
      return running ? running.then((ok) => (!ok ? false : tasks.size === 0 ? true : drain())) : drain();
    },
    markSynced() {
      active = true;
      if (tasks.size === 0) { lastSync = new Date(now()).toISOString(); lastError = null; }
      publish();
    },
    reset() {
      clearTimers();
      tasks.clear();
      failures = 0;
      active = false;
      lastSync = null;
      lastError = null;
      publish();
    },
    getSnapshot: () => snap,
    subscribe(cb) { listeners.add(cb); return () => { listeners.delete(cb); }; },
    attach() {
      if (typeof window === "undefined") return () => undefined;
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);
      return () => { window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); };
    },
    setBackoff(ms) { backoff = ms.length ? ms : DEFAULT_BACKOFF_MS; },
  };
}

/** The queue the app uses. Tests make their own with createSyncQueue. */
export const syncQueue: SyncQueue = createSyncQueue();

const IDLE: SyncSnapshot = { state: "idle", pending: 0, lastSync: null, lastError: null, offline: false };

export function useSyncStatus(): SyncSnapshot {
  return useSyncExternalStore(syncQueue.subscribe, syncQueue.getSnapshot, () => IDLE);
}
