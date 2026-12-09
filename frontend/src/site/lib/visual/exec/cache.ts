/**
 * Stage-result cache. A stage query's result is a pure function of (dataset, dataset content, SQL, parameters): every run is rolled
 * back, so the data never changes during a session. Entries are dropped when a dataset is reloaded or replaced (`clearStageCache`).
 * Queries that read the clock (now(), current_date …) are never cached: their value belongs to one transaction.
 */
import type { BatchOutcome } from "./batch";

const MAX = 400;
const store = new Map<string, Extract<BatchOutcome, { ok: true }>>();

const CLOCK = /\b(now|current_date|current_time|current_timestamp|localtime|localtimestamp|statement_timestamp|transaction_timestamp|clock_timestamp|timeofday)\b/i;
export const cacheable = (sql: string) => !CLOCK.test(sql);

export function cacheKey(dataset: string, sql: string, params?: unknown[]): string {
  return `${dataset}\u0000${sql}\u0000${params?.length ? JSON.stringify(params) : ""}`;
}

export function getCached(key: string): Extract<BatchOutcome, { ok: true }> | undefined {
  const v = store.get(key);
  if (v) { store.delete(key); store.set(key, v); }
  return v;
}

export function putCached(key: string, v: BatchOutcome): void {
  if (!v.ok) return;
  store.set(key, v);
  while (store.size > MAX) store.delete(store.keys().next().value as string);
}

/** Forget a dataset's entries (or everything): call when the dataset is reset or its content changes. */
export function clearStageCache(dataset?: string): void {
  if (!dataset) return store.clear();
  for (const k of [...store.keys()]) if (k.startsWith(`${dataset}\u0000`)) store.delete(k);
}

export const stageCacheSize = () => store.size;
