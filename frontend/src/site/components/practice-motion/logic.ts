/**
 * Pure logic for the practice motion layer (Phase 4, agent P). No React and no DOM here, so it is unit tested directly.
 */
import { markHeavyWork } from "../../lib/anim/heavyWork";

/** Storage key for "which solved questions the list has already shown". Additive, never part of the synced Progress object. */
export const SEEN_SOLVED_KEY = "df.p4.seenSolved";

/**
 * Questions solved since the list was last shown. `previous` is null on the very first visit (nothing is celebrated then, the
 * learner did not just solve them) and for unreadable storage. Result is sorted and never contains an unsolved number.
 */
export function newlySolved(previous: readonly number[] | null, solved: readonly number[]): number[] {
  if (previous === null) return [];
  const had = new Set(previous);
  return [...new Set(solved)].filter((n) => !had.has(n)).sort((a, b) => a - b);
}

export function parseSeen(raw: string | null): number[] | null {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return null;
    return v.filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  } catch {
    return null;
  }
}

export type Verdict = "ok" | "bad" | "none";

/** What a submit (or run) says, for the feedback layer: a correct submit, a wrong or failed one, or nothing yet. */
export function verdictOf(submit: { correct: boolean } | null | undefined, runFailed = false): Verdict {
  if (submit) return submit.correct ? "ok" : "bad";
  return runFailed ? "bad" : "none";
}

/** Fraction 0..1 for a progress fill. Finite for any input. */
export function fillFraction(done: number, total: number): number {
  if (!(total > 0) || !Number.isFinite(done)) return 0;
  return Math.max(0, Math.min(1, done / total));
}

/** Run `fn` with the heavy-work flag set for `key`; the flag is cleared when it settles, even if it throws. */
export async function withHeavyWork<T>(key: string, fn: () => Promise<T>): Promise<T> {
  markHeavyWork(key, true);
  try {
    return await fn();
  } finally {
    markHeavyWork(key, false);
  }
}

/** The stagger delay (ms) of item `i` in a short list: 40 ms steps, at most 6 steps, so the last never lags far. */
export function staggerDelay(i: number, stepMs = 40, maxSteps = 6): number {
  return Math.min(Math.max(0, i), maxSteps) * stepMs;
}

export type PyFailure = { test: string; error: string; got?: string };

/** The visible failures a result carries, first three only. Hidden failures carry no test text and are never listed. */
export function visibleFailures(counts: { visible?: { failures: PyFailure[] } } | undefined): PyFailure[] {
  return (counts?.visible?.failures ?? []).filter((f) => f.test.trim() !== "").slice(0, 3);
}
