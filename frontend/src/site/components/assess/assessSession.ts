/**
 * The in-progress practice assessment: a small pure state machine plus its local storage. Nothing here renders, grades or reads
 * the clock (callers pass `now`). The finished run stays in the key until the learner starts a new one, so a reload on the
 * results screen keeps the results; the durable record is the `assess` events (assess.ts), not this key.
 *
 * Honesty rules, pinned by siteAssessSession.test.ts:
 *  - An item the learner never submitted before time ran out, or before "Finish now", is NOT REACHED, not a miss.
 *  - An item the learner skipped on purpose, or tried and did not pass, is a miss.
 *  - Time per item is the wall-clock time between opening and closing it (capped), never an estimate of effort.
 *  - "Passed" and "passed on the first try" are kept apart (H-06): `ok` on a result is "passed eventually"; `firstTry` is true only
 *    when the FIRST graded submission passed. Accuracy and mastery use first-try passes; a retried pass holds the adaptive
 *    difficulty (`assistedHints`) instead of stepping up.
 *  - Skip is ignored when the open item was opened less than SKIP_GUARD_MS ago and has no attempt (a double click would
 *    otherwise close the next item, unread, as a miss).
 */
import type { AssessmentSpec, ItemRef } from "../../lib/learning/contract";

export const ACTIVE_KEY = "sqlp.assess.practice.active";
export const codeKey = (slug: string) => `sqlp.assess.practice.code.${slug}`;
/** Longest time credited to one item, in seconds (a tab left open overnight is not a 9-hour solve). */
export const MAX_ITEM_SEC = 2 * 60 * 60;

/** A skip within this long of the item opening, with no attempt, is a double click and is ignored. */
export const SKIP_GUARD_MS = 800;

/** `ok`: passed (on any try). `firstTry`: the first graded submission passed (absent on runs saved before it existed). */
export interface RunItem { ref: string; topic: string; difficulty: ItemRef["difficulty"]; ok: boolean; sec: number | null; hints: number; attempts: number; firstTry?: boolean }

/** True when the item passed on its first graded submission. Runs saved before the flag existed read it from `ok` and `attempts`. */
export const firstTryOf = (i: Pick<RunItem, "ok" | "attempts" | "firstTry">): boolean => i.firstTry ?? (i.ok && i.attempts <= 1);

/** Hints for `nextDifficulty`: the hint stage reached, plus one when the pass needed more than one try (it holds, it does not step up). */
export const assistedHints = (i: Pick<RunItem, "ok" | "attempts" | "firstTry" | "hints">): number => i.hints + (i.ok && !firstTryOf(i) ? 1 : 0);

export interface ActiveRun {
  v: 1;
  id: string;
  seed: string;
  spec: AssessmentSpec;
  startedAt: number;
  /** Epoch ms when the countdown ends; null when untimed. */
  endsAt: number | null;
  /** Items in order, as far as they are decided (all of them for a fixed run; one more per result for an adaptive run). */
  plan: ItemRef[];
  /** How many items the run is meant to have (the planned count, capped by the pool). */
  target: number;
  results: RunItem[];
  /** The open item, or null once the run is finished. */
  current: { startedAt: number; attempts: number; passed: boolean; /** The first graded submission passed. */ first?: boolean } | null;
  /** Refs solved before the run started: unsolved items are preferred. */
  solved: string[];
  finishedAt?: number;
  timedOut?: boolean;
}

export const startRun = (a: { id: string; seed: string; spec: AssessmentSpec; plan: ItemRef[]; target: number; solved: string[]; now: number }): ActiveRun => ({
  v: 1, id: a.id, seed: a.seed, spec: a.spec, startedAt: a.now, endsAt: a.spec.minutes ? a.now + a.spec.minutes * 60_000 : null,
  plan: a.plan, target: a.target, results: [], current: a.plan.length ? { startedAt: a.now, attempts: 0, passed: false } : null, solved: a.solved,
});

/** The open item of the run, from the plan. */
export const currentItem = (r: ActiveRun): ItemRef | null => (r.current ? r.plan[r.results.length] ?? null : null);

/** A graded submission on the open item. `passed` stays true once it has been true; `first` records the first submission's verdict. */
export function withAttempt(r: ActiveRun, passed: boolean): ActiveRun {
  if (!r.current) return r;
  const first = r.current.attempts === 0 ? passed : r.current.first;
  return { ...r, current: { ...r.current, attempts: r.current.attempts + 1, passed: r.current.passed || passed, ...(first === undefined ? {} : { first }) } };
}

/**
 * Closes the open item. `how` is "answer" (Next after a pass or a try), "skip" (a deliberate give-up: a miss even with no
 * attempt) or "stop" (time ran out or Finish now: with no attempt the item is not reached and not recorded).
 * Returns the result to store, or null when the item is not reached.
 */
export function closeCurrent(r: ActiveRun, how: "answer" | "skip" | "stop", now: number): { run: ActiveRun; item: RunItem | null } {
  const it = currentItem(r);
  if (!r.current || !it) return { run: r, item: null };
  if (how === "stop" && r.current.attempts === 0) return { run: { ...r, current: null }, item: null };
  if (how === "skip" && r.current.attempts === 0 && now - r.current.startedAt < SKIP_GUARD_MS) return { run: r, item: null }; // double click
  const sec = Math.max(0, Math.min(MAX_ITEM_SEC, Math.round((now - r.current.startedAt) / 1000)));
  const item: RunItem = {
    ref: it.ref, topic: it.topic, difficulty: it.difficulty, ok: r.current.passed, sec, hints: 0, attempts: r.current.attempts,
    firstTry: r.current.first ?? (r.current.passed && r.current.attempts === 1),
  };
  return { run: { ...r, results: [...r.results, item], current: null }, item };
}

/** Opens the next item (already added to the plan by the caller for an adaptive run). */
export function openNext(r: ActiveRun, next: ItemRef | null, now: number): ActiveRun {
  if (!next) return { ...r, current: null, finishedAt: now };
  const plan = r.plan.length > r.results.length ? r.plan : [...r.plan, next];
  return { ...r, plan, current: { startedAt: now, attempts: 0, passed: false } };
}

export function finishRun(r: ActiveRun, now: number, timedOut = false): { run: ActiveRun; item: RunItem | null } {
  if (r.finishedAt) return { run: r, item: null };
  const closed = closeCurrent(r, "stop", now);
  return { run: { ...closed.run, current: null, finishedAt: now, timedOut }, item: closed.item };
}

/** Items the learner was never shown a result for: planned (target) minus closed. Zero for a run that ended after the last item. */
export const unreachedOf = (r: ActiveRun): number => Math.max(0, r.target - r.results.length);

export const secondsLeft = (r: ActiveRun, now: number): number | null => (r.endsAt === null ? null : Math.max(0, Math.ceil((r.endsAt - now) / 1000)));

export const formatClock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

// ---- storage (browser only; every call is guarded) --------------------------------------------------------------------
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Shape check of a stored run: a value that fails is discarded (the page shows the setup) rather than trusted into events. */
function runOk(r: unknown): r is ActiveRun {
  if (!isObj(r) || r.v !== 1 || typeof r.id !== "string" || typeof r.seed !== "string" || !isObj(r.spec)) return false;
  if (!isNum(r.startedAt) || !isNum(r.target) || !(r.endsAt === null || isNum(r.endsAt))) return false;
  if (!(r.finishedAt === undefined || isNum(r.finishedAt)) || !Array.isArray(r.plan) || !Array.isArray(r.results)) return false;
  if (!r.plan.every((p) => isObj(p) && typeof p.ref === "string" && typeof p.topic === "string" && typeof p.difficulty === "string")) return false;
  if (!r.results.every((i) => isObj(i) && typeof i.ref === "string" && typeof i.ok === "boolean" && isNum(i.attempts) && isNum(i.hints) && (i.sec === null || isNum(i.sec)))) return false;
  const c = r.current;
  return c === null || (isObj(c) && isNum(c.startedAt) && isNum(c.attempts) && typeof c.passed === "boolean");
}

export function loadRun(): ActiveRun | null {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    if (!raw) return null;
    const r: unknown = JSON.parse(raw);
    return runOk(r) ? r : null;
  } catch { return null; }
}
export function saveRun(r: ActiveRun | null): void {
  try {
    if (r) localStorage.setItem(ACTIVE_KEY, JSON.stringify(r));
    else localStorage.removeItem(ACTIVE_KEY);
  } catch { /* storage blocked: the run continues in memory */ }
}
export function clearRunStorage(r: ActiveRun | null): void {
  try { for (const it of r?.plan ?? []) if (it.ref.startsWith("py:")) localStorage.removeItem(codeKey(it.ref.slice(3))); } catch { /* ignore */ }
  saveRun(null);
}
