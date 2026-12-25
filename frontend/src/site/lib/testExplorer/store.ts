/**
 * Tiny per-document store between the page that runs / grades code (the host) and the Tests panel. The host publishes after its
 * own run or submit (`publishTestResults`) and may share its Python tests (`publishTestSpec`) so the panel can rerun them.
 * Results stay in memory only (no localStorage): they describe the code on screen now. Bounded to the most recent documents.
 */
import { useSyncExternalStore } from "react";
import type { PythonTestSpec, TestRun } from "./types";

interface Entry { run: TestRun | null; spec: PythonTestSpec | null }

const MAX_DOCS = 24;
const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

function touch(docKey: string): Entry {
  const e = entries.get(docKey) ?? { run: null, spec: null };
  entries.delete(docKey); // re-insert: Map order is the recency order
  entries.set(docKey, e);
  while (entries.size > MAX_DOCS) entries.delete(entries.keys().next().value as string);
  return e;
}

function emit() { for (const fn of [...listeners]) fn(); }

/** Replace the results shown for `docKey` (null clears them). */
export function publishTestResults(docKey: string, run: TestRun | null): void {
  const e = touch(docKey);
  entries.set(docKey, { ...e, run });
  emit();
}

/** Share (or withdraw, with null) the Python tests of `docKey` so the panel can run them without grading. */
export function publishTestSpec(docKey: string, spec: PythonTestSpec | null): void {
  const e = touch(docKey);
  entries.set(docKey, { ...e, spec });
  emit();
}

export function getTestResults(docKey: string): TestRun | null { return entries.get(docKey)?.run ?? null; }
export function getTestSpec(docKey: string): PythonTestSpec | null { return entries.get(docKey)?.spec ?? null; }

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function useTestResults(docKey: string): TestRun | null {
  return useSyncExternalStore(subscribe, () => getTestResults(docKey), () => null);
}

export function useTestSpec(docKey: string): PythonTestSpec | null {
  return useSyncExternalStore(subscribe, () => getTestSpec(docKey), () => null);
}

/** Tests only. */
export function __clearTestStore() { entries.clear(); emit(); }
