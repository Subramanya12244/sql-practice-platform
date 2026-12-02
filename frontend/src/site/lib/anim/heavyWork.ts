/**
 * "Heavy work in progress" flag. A SQL query (PGlite) or a Python run (Pyodide) must stay responsive, so scenes pause or
 * simplify while one runs. The code that starts the work calls `markHeavyWork(key, true)` and `markHeavyWork(key, false)` in
 * a `finally`; scenes read `isHeavyWorkBusy()` or `useHeavyWorkBusy()`. Keys let two overlapping runs coexist.
 */
import { useSyncExternalStore } from "react";

const active = new Set<string>();
const listeners = new Set<() => void>();
let snapshot = false;

function emit() {
  const next = active.size > 0;
  if (next === snapshot) return;
  snapshot = next;
  listeners.forEach((l) => l());
}

export function markHeavyWork(key: string, busy: boolean): void {
  if (busy) active.add(key);
  else active.delete(key);
  emit();
}

export const isHeavyWorkBusy = (): boolean => snapshot;

export function subscribeHeavyWork(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** True while any marked work runs. Server and first render: false. */
export function useHeavyWorkBusy(): boolean {
  return useSyncExternalStore(subscribeHeavyWork, isHeavyWorkBusy, () => false);
}

/** Test helper: forget everything. */
export function resetHeavyWork(): void {
  active.clear();
  emit();
}
