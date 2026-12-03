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

/** Difficulty as a three-step level for the glyph. Advanced and Expert read as the top step; unknown text is the first. */
export function difficultyStep(level: string): 1 | 2 | 3 {
  if (level === "Medium") return 2;
  if (level === "Hard" || level === "Advanced" || level === "Expert") return 3;
  return 1;
}

export type VerdictText = { kind: "match" | "differ"; text: string };

/**
 * The words of a graded verdict, in the psql register: `ROWS MATCH 5/5` for a pass, `ROWS DIFFER 3/5` for a miss (3 of the 5
 * expected rows are in the result). The fraction is expected rows found over expected rows, so it is only printed when the
 * grader reported both counts. A result that has every expected row but in another order or with other column names says so
 * instead of a fraction (all rows are there, so 5/5 would read as a pass). Hidden-data failures say the visible rows were right.
 */
export function verdictText(submit: { correct: boolean; expected_row_count?: number | null; your_row_count?: number | null; hidden_failed?: boolean; diff?: { missingCount: number; extraCount: number } | null }): VerdictText {
  const expected = submit.expected_row_count ?? (submit.correct ? submit.your_row_count ?? null : null);
  if (submit.correct) return { kind: "match", text: expected == null ? "ROWS MATCH" : `ROWS MATCH ${expected}/${expected}` };
  if (submit.hidden_failed) return { kind: "differ", text: "ROWS DIFFER ON HIDDEN DATA" };
  const d = submit.diff;
  if (d && d.missingCount === 0 && d.extraCount === 0) return { kind: "differ", text: "ROW ORDER OR COLUMNS DIFFER" };
  if (expected != null && d) return { kind: "differ", text: `ROWS DIFFER ${Math.max(0, expected - d.missingCount)}/${expected}` };
  return { kind: "differ", text: "ROWS DIFFER" };
}

/** `TESTS PASS 5/5` or `TESTS FAIL 3/5` for a Python check, from the counts of every group that ran. `ok` is the grader's own verdict, used when no counts came back. */
export function pyVerdictText(passed: number, total: number, ok: boolean = total > 0 && passed === total): VerdictText {
  if (!(total > 0)) return ok ? { kind: "match", text: "TESTS PASS" } : { kind: "differ", text: "NO TESTS PASSED" };
  return ok && passed === total ? { kind: "match", text: `TESTS PASS ${passed}/${total}` } : { kind: "differ", text: `TESTS FAIL ${passed}/${total}` };
}

/** Prefix of a column type for a result header: `#` numeric, `Aa` text, `dt` date or time, `T/F` boolean. Guessed from the first non-null value. */
export function columnGlyph(rows: readonly (readonly unknown[])[], col: number): { glyph: string; type: string } {
  for (const r of rows) {
    const v = r[col];
    if (v === null || v === undefined) continue;
    if (typeof v === "number" || typeof v === "bigint") return { glyph: "#", type: "number" };
    if (typeof v === "boolean") return { glyph: "T/F", type: "boolean" };
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)?)?$/.test(v)) return { glyph: "dt", type: "date" };
    if (typeof v === "object") return { glyph: "{}", type: "json" };
    return { glyph: "Aa", type: "text" };
  }
  return { glyph: "", type: "" };
}
