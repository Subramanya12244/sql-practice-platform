import { useSyncExternalStore } from "react";
import { track } from "./activity";
import { RULES, advancedToday, claimReviewSchedule, inReviewScope, nextRevision, scheduleRevision, understoodRevision, type Outcome, type RevItem } from "./revision";
import { activeTiming, getActive, mergeSessions, noteHint, type SolveSession } from "./solveSessions";
import { hintStageLogged, stageOfLevel } from "./learning/hintStages";
import { nextEvents, resetEventDedupe, type AttemptEvent, type NewEvent } from "./learning/events";
import { mergeStudy } from "./dailyStudy";
import { applyMistake, applySolved, applyUnderstood, type MistakeInput } from "./mistakes";
import { isLabRef } from "./lab/refs";
import { mergeProgress, mockToRow, progressToRows, progressToState } from "./account";
import { mergePyStats, sanitizePyStats, type PyStat } from "./pyStats";
import { dropBadEvents, summarizeProgress, validateProgress, type ProgressSummary } from "./progressValidate";
import { noteNewerVersion, noteStorageFailure, noteStorageRecovered, noteUnreadable } from "./syncNotices";
import { STREAK_RULE, browserOffsetMin, dayKey, setDayOffset, streakOf } from "./learnerDay";

// The learner's day and the one streak rule live in learnerDay.ts; they are exported from here for the rest of the app.
export { STREAK_RULE, dayKey, longestStreakOf, streakOf } from "./learnerDay";

/** Per-visitor progress, kept in localStorage. Every access is guarded: storage may be unavailable. */

export interface QuestionProgress {
  attempts: number;
  solvedAt?: string;
  lastSql?: string;
  revealed?: boolean;
  /** Re-solve schedule for the review queue (Leitner box 1–5, next due day). */
  reviewBox?: number;
  reviewDue?: string;
  /** Submitted in the editor at least once (evidence). Repo/account imports don't set this. */
  practiced?: boolean;
  /** Came from an import (e.g. solved in the GitHub repo), not from practice here. */
  imported?: boolean;
  /** Highest assistance level used: 1 concept … 5 full solution. */
  hintLevel?: number;
  /** The first solve happened after hints ≥ 2 or a revealed solution. Never counts as independent. */
  assisted?: boolean;
  /** First interaction time, and seconds from it to the first solve. */
  startedAt?: string;
  solveSec?: number;
  /** Counts of classified errors on failed submits ("Column not grouped", "Wrong result", …). */
  errorKinds?: Record<string, number>;
}

export interface ProgressOwner {
  userId: string;
  resetAt?: string;
}

export interface Progress {
  version: 1;
  questions: Record<string, QuestionProgress>;
  /** ISO dates (YYYY-MM-DD) on which the visitor solved at least one question or reviewed cards. */
  activeDays: string[];
  /** Flashcard Leitner box per question number (1 = review soon … 5 = mastered). */
  cards: Record<string, { box: number; due: string }>;
  /** Finished mock interviews, newest last. */
  mocks?: { date: string; solved: number; total: number; usedSec: number; durationMin: number; topics?: { topic: string; label: string; solved: number; total: number }[] }[];
  /** Learning-path exercises passed, keyed "lesson-slug#index" → ISO time. */
  lessons?: Record<string, string>;
  /** Saved items, keyed "note:<slug>", "pattern:<slug>", "map:<slug>", "q:<number>". */
  bookmarks?: string[];
  /** Recently opened learning pages, newest first. */
  recent?: { key: string; title: string; path: string; at: string }[];
  /** Theory notes marked as read: slug → ISO time. */
  read?: Record<string, string>;
  /** Daily goal: learning actions (solves, reviews, notes read, exercises) per day. */
  dailyGoal?: number;
  /** Learning actions per day, for the goal meter. */
  dayCounts?: Record<string, number>;
  /** Tutor behaviour: the highest assistance level it may show, and whether level 5 asks first. */
  tutor?: { maxLevel: number; confirmSolution: boolean };
  /** Study planner settings (career planner). Progress is read from evidence, not stored here. */
  plan?: import("./career").PlanSettings;
  /** Interview answer practice: Leitner box per "note-slug#index". Answer text stays on this device. */
  answers?: Record<string, import("./career").AnswerState>;
  /** Name and headline shown on the portfolio. */
  portfolio?: { name: string; headline: string };
  /** Flashcard keys reviewed per day (UTC), for review XP and missions; last 30 days kept. */
  reviews?: Record<string, string[]>;
  /** One-off data migrations already applied to this record. */
  migrations?: string[];
  /**
   * The account this browser copy was last synced with, and the account's reset marker (profiles.state.resetAt) it has
   * seen. Set by lib/progressSync.ts after a successful read of the account; never sent to the account, never exported.
   * A copy owned by another account, or one that has not seen the account's latest reset, is not merged in.
   */
  owner?: ProgressOwner;
  /** Revision schedule per problem ("sql:25", "py:<slug>"), see lib/revision.ts. */
  revision?: Record<string, import("./revision").RevItem>;
  /** Concepts or topics the learner marked for revision. */
  revisionMarks?: string[];
  /** Finished solve sessions (timer, attempts, hints, outcome), oldest first. See lib/solveSessions.ts. */
  sessions?: import("./solveSessions").SolveSession[];
  /** Mistake notebook, one record per challenge (categories and counts only). See lib/mistakes.ts. */
  mistakes?: Record<string, import("./mistakes").Mistake>;
  /** Daily Learning: chosen path and one record per day id. See lib/dailyProgress.ts. */
  daily?: import("./dailyProgress").DailyState;
  /**
   * The learner's UTC offset in minutes east of UTC (IST = 330), captured on the first write and editable in Settings.
   * It fixes which calendar day an action belongs to (see lib/learnerDay.ts). Older records have none: the browser's offset is used.
   */
  tzOffsetMin?: number;
  /**
   * Attempt event log (Phase 5): what the learner did, one record per action, capped (1000, 120 days) and merged by id.
   * Additive: counters above keep their meaning. Written only through lib/learning/events.ts (`appendEvent`) or by the
   * writers in this file inside their own write(). See lib/learning/events.ts for the dedupe rule.
   */
  events?: AttemptEvent[];
  /**
   * Python practice counters per problem slug (lib/pyPractice.ts), so a second device sees what was solved (audit F-03). Additive:
   * `sqlp.py.stats` stays the local copy and is merged in once (PY_STATS_MIGRATION); the account keeps it in `profiles.state`.
   */
  pyStats?: import("./pyStats").PyStats;
}

/** Receives every change so a signed-in account can mirror it; null when anonymous. */
export interface ProgressSink {
  question(num: number, q: QuestionProgress, solvedNow: boolean): void;
  mock(entry: NonNullable<Progress["mocks"]>[number]): void;
  state(p: Progress): void;
  /** Everything changed at once (an import): push all rows and the state. */
  bulk?(): void;
  /** This browser's progress was reset: forget what was last synced so the reset is never pushed as deletions. */
  reset?(): void;
}
let sink: ProgressSink | null = null;
export function setProgressSink(next: ProgressSink | null) {
  sink = next;
}

const KEY = "sqlp.public.progress";
const RENUMBER = "q98-142-to-q147-191";
const EMPTY: Progress = { version: 1, questions: {}, activeDays: [], cards: {}, migrations: [RENUMBER] };

/**
 * Practice questions Q98–Q142 became Q147–Q191 (they clashed with imported Q98–Q146).
 * Move saved attempts and flashcard boxes so nobody loses progress.
 */
export function migrateProgress(p: Progress): Progress {
  if (p.migrations?.includes(RENUMBER)) return p;
  const shift = <T,>(rec: Record<string, T>) =>
    Object.fromEntries(Object.entries(rec).map(([k, v]) => {
      const n = Number(k);
      return [n >= 98 && n <= 142 ? String(n + 49) : k, v];
    }));
  return { ...p, questions: shift(p.questions), cards: shift(p.cards), migrations: [...(p.migrations ?? []), RENUMBER] };
}
const listeners = new Set<() => void>();
let current: Progress = EMPTY;
let loaded = false;

/** Raw copies of progress that could not be used are kept here (newest 3), never deleted by the app otherwise. */
const BACKUP_PREFIX = `${KEY}.bak.`;
/** True when the stored record is from a newer app version (or unknown): it is left exactly as it is on disk. */
let writeBlocked = false;

function keepBackup(raw: string): string | null {
  try {
    const key = `${BACKUP_PREFIX}${Date.now()}`;
    localStorage.setItem(key, raw);
    const all = Object.keys(localStorage).filter((k) => k.startsWith(BACKUP_PREFIX)).sort();
    for (const old of all.slice(0, Math.max(0, all.length - 3))) localStorage.removeItem(old);
    return key;
  } catch {
    return null;
  }
}

/** Keys of the saved backup copies, newest last. */
export function listProgressBackups(): string[] {
  try { return Object.keys(localStorage).filter((k) => k.startsWith(BACKUP_PREFIX)).sort(); } catch { return []; }
}

/** Marks that the browser's `sqlp.py.stats` has been merged into the record (F-03). */
export const PY_STATS_MIGRATION = "py-stats-into-progress";
const PY_STATS_KEY = "sqlp.py.stats";

/** One-time: merge this browser's `sqlp.py.stats` into the record (in memory; stored and synced with the next write). */
function withLocalPyStats(p: Progress): Progress {
  if (p.migrations?.includes(PY_STATS_MIGRATION)) return p;
  let local: Progress["pyStats"];
  try { local = sanitizePyStats(JSON.parse(localStorage.getItem(PY_STATS_KEY) ?? "null")); } catch { local = undefined; }
  if (!local) return p; // nothing to merge: the record loads exactly as stored
  const pyStats = mergePyStats(p.pyStats, local);
  return { ...p, ...(pyStats ? { pyStats } : {}), migrations: [...(p.migrations ?? []), PY_STATS_MIGRATION] };
}

/**
 * Merge this browser's `sqlp.py.stats` into the record now, if it adds anything (sign-out calls this before its final push, so the
 * account has every counter before the local copy is cleared). Returns true when the record changed.
 */
export function absorbLocalPyStats(): boolean {
  const p = read();
  let local: Progress["pyStats"];
  try { local = sanitizePyStats(JSON.parse(localStorage.getItem(PY_STATS_KEY) ?? "null")); } catch { return false; }
  const merged = mergePyStats(p.pyStats, local);
  if (!merged || JSON.stringify(merged) === JSON.stringify(mergePyStats(p.pyStats, p.pyStats))) return false;
  write({ ...p, pyStats: merged });
  sink?.state(current);
  return true;
}

/** Record one Python problem's counters (called by lib/pyPractice.ts after each check) and mirror them to the account. */
export function recordPyStat(slug: string, stat: PyStat) {
  const p = read();
  write({ ...p, pyStats: mergePyStats({ [slug]: stat }, p.pyStats) });
  sink?.state(current);
}

function read(): Progress {
  if (loaded) return current;
  loaded = true;
  let raw: string | null = null;
  try {
    raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
  } catch {
    return current; // storage blocked: work in memory (the first write raises the notice)
  }
  if (!raw) return current;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Corrupt text: keep it before the next write replaces it. If it cannot be kept, do not replace it.
    const key = keepBackup(raw);
    if (!key) writeBlocked = true;
    noteUnreadable(key);
    return current;
  }
  const version = (parsed as { version?: unknown } | null)?.version;
  if (version === 1) {
    // Only the event log damaged: drop the bad events and load the rest (H-08). The raw text is kept first.
    const lenient = dropBadEvents(parsed);
    const usable = validateProgress(lenient.value) === null;
    if (usable && lenient.dropped) keepBackup(raw);
    if (usable) {
      const p = lenient.value as Progress;
      current = withLocalPyStats(migrateProgress({ ...EMPTY, ...p, migrations: p.migrations ?? [] }));
      setDayOffset(current.tzOffsetMin ?? null);
    } else {
      const key = keepBackup(raw);
      if (!key) writeBlocked = true;
      noteUnreadable(key);
    }
    return current;
  }
  // A newer (or unknown) schema: never overwrite it. Work in memory, keep a copy, tell the learner.
  writeBlocked = true;
  noteNewerVersion(keepBackup(raw));
  return current;
}

function write(next: Progress, opts?: { fresh?: boolean }) {
  // The first write of a record fixes the learner's offset (an old record gets it now; stored dates are not touched).
  // A fresh (reset) record is not a learner write, so it stays without an offset, exactly like EMPTY.
  if (next.tzOffsetMin === undefined && next !== EMPTY && !opts?.fresh) next = { ...next, tzOffsetMin: browserOffsetMin() };
  setDayOffset(next.tzOffsetMin ?? null);
  current = next;
  if (!writeBlocked) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      noteStorageRecovered();
    } catch (err) {
      noteStorageFailure(err);
    }
  }
  listeners.forEach((l) => l());
}

/** Today's date key: the learner's local calendar day (see dayKey). */
export const today = () => dayKey(new Date());

/** Change the learner's day boundary (minutes east of UTC). Stored historical dates are not rewritten. */
export function setTimezoneOffset(min: number) {
  const m = Math.max(-14 * 60, Math.min(14 * 60, Math.round(min)));
  write({ ...read(), tzOffsetMin: m });
  sink?.state(current);
}

/** Add a day key to the active days (sorted, last 400 kept). */
function addDay(days: string[], day: string): string[] {
  return days.includes(day) ? days : [...days, day].sort().slice(-400);
}

/** True when the stored record is protected (newer version, or unreadable and not backed up): events are not written, stats still update in memory. */
export function isWriteBlocked(): boolean {
  read();
  return writeBlocked;
}

/**
 * Append an event to the log (the only path that writes `events` outside a writer in this file). Returns the stored event, or
 * null when it is a duplicate inside the dedupe window or the record is protected. See lib/learning/events.ts.
 */
export function appendEventToProgress(e: NewEvent): AttemptEvent | null {
  const p = read();
  if (writeBlocked) return null; // a newer or unreadable record is never touched
  const { events, event } = nextEvents(p.events, e);
  if (!event) return null;
  write({ ...p, events });
  sink?.state(current);
  return event;
}

/**
 * Session facts for an event: the open session id, and active seconds spent since the previous event of the same session
 * (so the `sec` values of one session add up to its active time; null when no session is open or the time is not known).
 */
function sessionFacts(p: Progress, ref: string): { sid?: string; sec?: number } {
  const t = activeTiming(ref);
  const s = getActive(ref);
  if (!t || !s) return {};
  let before = 0;
  for (let i = (p.events?.length ?? 0) - 1; i >= 0; i--) {
    const x = p.events![i];
    if (x.ref === ref && x.sid === s.id && x.sec !== undefined) { before += x.sec; }
  }
  return { sid: s.id, sec: Math.max(0, t.sec - before) };
}

/** `sid` and per-event `sec` for the open session of `ref` (used by the Python hook in pyPractice.ts). */
export const sessionFactsFor = (ref: string): { sid?: string; sec?: number } => sessionFacts(read(), ref);

/** Returns false when the submission was dropped as a duplicate (same query, same result, inside the dedupe window). */
export function recordAttempt(num: number, sql: string, correct: boolean, errorKind?: string): boolean {
  const p = read();
  const prev = p.questions[num] ?? { attempts: 0 };
  const now = new Date();
  // A double click or double fire is one attempt: the counters and the revision schedule below are skipped too.
  const { events, event } = nextEvents(p.events, {
    ref: `sql:${num}`, t: "attempt", ok: correct,
    ...(!correct && errorKind ? { kind: errorKind } : {}),
    ...(prev.hintLevel ? { lvl: prev.hintLevel } : {}),
    ...sessionFacts(p, `sql:${num}`),
    payload: sql,
  }, now);
  if (!event) return false;
  const firstSolve = correct && !prev.solvedAt;
  const startedAt = prev.startedAt ?? now.toISOString();
  const q: QuestionProgress = {
    ...prev,
    attempts: prev.attempts + 1,
    lastSql: sql,
    practiced: true,
    startedAt,
    solvedAt: prev.solvedAt ?? (correct ? now.toISOString() : undefined),
    ...(firstSolve
      ? {
          assisted: (prev.hintLevel ?? 0) >= 2 || Boolean(prev.revealed),
          solveSec: Math.max(1, Math.round((now.getTime() - Date.parse(startedAt)) / 1000)),
        }
      : {}),
    ...(!correct && errorKind ? { errorKinds: { ...prev.errorKinds, [errorKind]: (prev.errorKinds?.[errorKind] ?? 0) + 1 } } : {}),
  };
  write({
    ...p,
    questions: { ...p.questions, [num]: q },
    // The first solve is the piece of work; re-submitting a solved question keeps the day active but is not counted again.
    ...(correct ? bump(p, firstSolve) : { activeDays: p.activeDays }),
    // A wrong submit schedules a revision tomorrow; the first solve is scheduled by speed.
    // Later correct submits outside the review queue don't move an existing schedule.
    ...((!correct || firstSolve) && !inReviewScope(`sql:${num}`) ? { revision: { ...p.revision, [`sql:${num}`]: nextRevision(p.revision?.[`sql:${num}`], sqlOutcome(num, correct, firstSolve, prev.hintLevel, prev.attempts + 1)) } } : {}),
    events,
  });
  if (correct) markMistakeSolved(`sql:${num}`);
  sink?.question(num, q, correct && !prev.solvedAt);
  // Every submit, not only correct ones: the account keeps the latest query text (qmeta.lastSql).
  sink?.state(current);
  return true;
}

/**
 * What the revision schedule needs to know about a SQL answer: help used, attempts, and time. "Slow" uses ACTIVE time only (the open
 * solve session); the wall-clock `solveSec` (time since the question was first opened, idle days included) is never read here, so
 * an answer with no timed session is never called slow (review M-13).
 */
function sqlOutcome(num: number, correct: boolean, firstSolve: boolean, hintLevel: number | undefined, attempts: number): Outcome {
  const t = activeTiming(`sql:${num}`);
  const sec = t?.sec ?? 0;
  return {
    correct, hints: Math.max(hintLevel ?? 0, t?.hints ?? 0), attempts,
    slow: correct && firstSolve && sec > RULES.slowMinutes * 60,
    fast: correct && t ? t.sec <= t.targetSec * RULES.fastShare : false,
  };
}

export function saveDraft(num: number, sql: string) {
  const p = read();
  const prev = p.questions[num] ?? { attempts: 0 };
  write({ ...p, questions: { ...p.questions, [num]: { ...prev, lastSql: sql, startedAt: prev.startedAt ?? new Date().toISOString() } } });
}

/** Record that assistance level `level` (1–5) was opened for a question. */
export function recordHint(num: number, level: number, stage?: number) {
  const p = read();
  const prev = p.questions[num] ?? { attempts: 0 };
  // Help opened after the question is solved changes nothing that was earned (same rule as the workspace, useExerciseSession.openHint).
  if (prev.solvedAt) return;
  noteHint(`sql:${num}`, level); // the open solve session, if any, remembers the highest level used
  if ((prev.hintLevel ?? 0) >= level) return;
  const q = { ...prev, hintLevel: level, startedAt: prev.startedAt ?? new Date().toISOString(), revealed: prev.revealed || level >= 5 || undefined };
  // Events: the hint (lvl = the hint stage, 1..4; derived from the level when the caller gives none), and the reveal when level 5 opens the solution.
  const ref = `sql:${num}`;
  const facts = sessionFacts(p, ref);
  // One hint event per stage per item (HINT.event-once): level 4 after level 3 is the same stage, so it adds no event.
  const lvl = stage ?? stageOfLevel(level);
  const a = hintStageLogged(p.events, ref, lvl) ? { events: p.events ?? [], event: null } : nextEvents(p.events, { ref, t: "hint", lvl, ...(facts.sid ? { sid: facts.sid } : {}) });
  const b = level >= 5 && !prev.revealed ? nextEvents(a.events, { ref, t: "reveal", ...(facts.sid ? { sid: facts.sid } : {}) }) : a;
  write({ ...p, questions: { ...p.questions, [num]: q }, events: b.events });
  sink?.question(num, q, false);
  sink?.state(current);
}

/** Record a failed attempt or an error run in the mistake notebook. Counts and a category only. */
export function recordMistake(input: MistakeInput) {
  const p = read();
  const now = new Date().toISOString();
  write({ ...p, mistakes: { ...p.mistakes, [input.ref]: applyMistake(p.mistakes?.[input.ref], input, now) } });
  if (input.graded) sink?.state(current);
}

/** A challenge with notebook entries was solved. */
export function markMistakeSolved(ref: string) {
  const p = read();
  const m = applySolved(p.mistakes?.[ref], new Date().toISOString());
  if (!m || m === p.mistakes?.[ref] || p.mistakes?.[ref]?.solved) return;
  write({ ...p, mistakes: { ...p.mistakes, [ref]: m } });
  sink?.state(current);
}

/**
 * Mark a mistake understood (or not). Besides the flag on the mistake this changes the schedule (rule R11, lib/revision.ts): the
 * next gap is one step longer, never past 14 days, and it never makes the problem mastered. `seed` is the notebook row's record
 * for older progress that has no stored entry yet (built from errorKinds or Python check counts).
 */
export function setMistakeUnderstood(ref: string, on: boolean, seed?: import("./mistakes").Mistake) {
  const p = read();
  const now = new Date();
  const m = applyUnderstood(p.mistakes?.[ref] ?? seed, on, now.toISOString());
  if (!m) return;
  const prevRev = p.revision?.[ref];
  // Lab refs (Phase 6) have no revision schedule (lib/revision.ts has no lab ref type), so "understood" only flags the mistake.
  const revision = !isLabRef(ref) && (on || prevRev) ? { ...p.revision, [ref]: understoodRevision(prevRev, on, now) } : p.revision;
  write({ ...p, mistakes: { ...p.mistakes, [ref]: m }, ...(revision ? { revision } : {}) });
  sink?.state(current);
}

/** Append a finished solve session. Idempotent by id, so a retry or a sync replay cannot duplicate it. */
export function recordSession(session: SolveSession) {
  const p = read();
  if (p.sessions?.some((x) => x.id === session.id)) return;
  write({ ...p, sessions: mergeSessions(p.sessions, [session]), activeDays: addDay(p.activeDays, dayKey(session.endedAt)) });
  sink?.state(current);
}

export function markRevealed(num: number) {
  const p = read();
  const prev = p.questions[num] ?? { attempts: 0 };
  if (prev.solvedAt) return; // viewing the solution after a solve changes nothing that was earned
  const q = { ...prev, revealed: true };
  // One reveal event, the first time the solution is revealed for this question.
  const ev = prev.revealed ? null : nextEvents(p.events, { ref: `sql:${num}`, t: "reveal", ...(getActive(`sql:${num}`)?.id ? { sid: getActive(`sql:${num}`)!.id } : {}) });
  write({ ...p, questions: { ...p.questions, [num]: q }, ...(ev?.event ? { events: ev.events } : {}) });
  sink?.question(num, q, false);
  if (ev?.event) sink?.state(current);
}

const BOX_DAYS = [0, 1, 2, 4, 8, 16];

/** `num` is a question number, or a string key such as "n:left-join#0" for note-based cards. */
export function reviewCard(num: number | string, knewIt: boolean) {
  const p = read();
  const prevBox = p.cards[num]?.box ?? 1;
  const box = knewIt ? Math.min(5, prevBox + 1) : 1;
  const due = dayKey(new Date(Date.now() + BOX_DAYS[box] * 86_400_000));
  const d = today();
  const dayKeys = p.reviews?.[d] ?? [];
  const reviews = Object.fromEntries(
    Object.entries({ ...(p.reviews ?? {}), [d]: dayKeys.includes(String(num)) ? dayKeys : [...dayKeys, String(num)] }).sort().slice(-30),
  );
  write({
    ...p,
    cards: { ...p.cards, [num]: { box, due } },
    reviews,
    // A card counts once per day toward the goal; reviewing it again the same day does not add.
    ...bump(p, !dayKeys.includes(String(num))),
  });
  sink?.state(current);
}

/** What a review outcome may carry besides right or wrong: the schedule inputs of lib/revision.ts. */
export interface ReviewOpts {
  /** Said by the learner, no grader checked it (Daily items). */
  self?: boolean;
  hints?: number;
  failedAttempts?: number;
  difficulty?: string;
  kind?: "sql" | "python";
  slow?: boolean;
  fast?: boolean;
  now?: Date;
}

/** The `review` event the mastery signals read. A self-reported outcome is not evidence, so it is not logged as one. */
const reviewEvents = (events: AttemptEvent[] | undefined, ref: string, ok: boolean, self: boolean | undefined, now: Date) =>
  self ? events : nextEvents(events, { ref, t: "review", ok }, now).events;

/** An outcome written by the submit that triggered this review (recordAttempt) is upgraded to a review, not scheduled twice. */
const SAME_SUBMIT_MS = 5000;

/** What a review call did. `scheduled` is false when nothing was written (R12: a second pass on the same day does not climb). */
export interface ReviewResult { item: RevItem | null; scheduled: boolean; reason?: "same-day" }

/**
 * A scheduled review of one item ("sql:25", "py:<slug>", "daily:<dayId>#<exId>"): the ONE writer of review outcomes from the
 * review page. It schedules through `scheduleRevision` with `review: true` (so it counts in the review statistics), adds the
 * `review` event the mastery signals read, and pushes the revision map to the account (`sink.state`).
 * Returns what it did: the new schedule, or the unchanged one with `scheduled: false, reason: "same-day"` when a correct outcome
 * repeats a pass already recorded today (R12). The session uses that to say the schedule did not change.
 */
export function reviewRefResult(ref: string, correct: boolean, opts: ReviewOpts = {}): ReviewResult {
  const p = read();
  const now = opts.now ?? new Date();
  const prev = p.revision?.[ref];
  const last = prev?.history[prev.history.length - 1];
  const age = last ? now.getTime() - Date.parse(last.at) : Infinity;
  if (prev && last && !last.rev && last.ok === correct && age >= 0 && age < SAME_SUBMIT_MS) {
    // recordAttempt already scheduled this very submit: mark it as the review instead of scheduling a second time.
    const item = { ...prev, history: [...prev.history.slice(0, -1), { ...last, rev: true, ...(opts.self ? { self: true } : {}) }] };
    write({ ...p, revision: { ...p.revision, [ref]: item }, activeDays: addDay(p.activeDays, today()), events: reviewEvents(p.events, ref, correct, opts.self, now) });
    sink?.state(current);
    return { item, scheduled: true };
  }
  if (correct && advancedToday(prev, now)) return { item: prev ?? null, scheduled: false, reason: "same-day" }; // R12: one step up per day
  const mistakes = p.mistakes?.[ref]?.count ?? 0;
  const outcome: Outcome = {
    correct, review: true, mistakes, self: opts.self, hints: opts.hints, failedAttempts: opts.failedAttempts, attempts: (opts.failedAttempts ?? 0) + 1,
    difficulty: opts.difficulty, kind: opts.kind, slow: opts.slow, fast: opts.fast,
  };
  const { item } = scheduleRevision(prev, outcome, now);
  write({ ...p, revision: { ...p.revision, [ref]: item }, activeDays: addDay(p.activeDays, today()), events: reviewEvents(p.events, ref, correct, opts.self, now) });
  sink?.state(current);
  return { item, scheduled: true };
}

/** `reviewRefResult` for callers that only want the schedule: the new one, or the unchanged one on a repeat. */
export const reviewRef = (ref: string, correct: boolean, opts: ReviewOpts = {}): RevItem | null => reviewRefResult(ref, correct, opts).item;

/**
 * Re-solving a SQL question from the review queue. A thin wrapper over `reviewRefResult`. It no longer writes the old Leitner
 * `reviewBox` / `reviewDue` (still read as a fallback for solves from before the ladder, still synced as they were); the one
 * schedule is `Progress.revision`. It now reaches the account: it pushes the state (the revision map), not only the question row.
 */
export function reviewQuestion(num: number, correct: boolean, opts?: ReviewOpts): ReviewResult {
  return reviewRefResult(`sql:${num}`, correct, { kind: "sql", ...opts });
}

export function recordMock(entry: { solved: number; total: number; usedSec: number; durationMin: number; topics?: { topic: string; label: string; solved: number; total: number }[] }) {
  track("assessment_completed", "mock", { solved: entry.solved, total: entry.total, usedSec: entry.usedSec });
  const p = read();
  const mock = { date: new Date().toISOString(), ...entry };
  write({
    ...p,
    mocks: [...(p.mocks ?? []), mock].slice(-50),
    activeDays: addDay(p.activeDays, today()),
  });
  sink?.mock(mock);
  sink?.state(current);
}

/**
 * Mark today active and, when `counted`, add one learning action to today's goal count. A piece of work counts once
 * (first pass of an exercise, first solve, first check of a day...), so callers pass `counted: false` for a repeat: the
 * day still counts as active for the streak, the goal meter does not move.
 */
function bump(p: Progress, counted = true): Pick<Progress, "dayCounts" | "activeDays"> {
  const d = today();
  const counts = Object.fromEntries(Object.entries(p.dayCounts ?? {}).sort().slice(-60));
  if (counted) counts[d] = (counts[d] ?? 0) + 1;
  return { dayCounts: counts, activeDays: addDay(p.activeDays, d) };
}

export function toggleBookmark(key: string) {
  const p = read();
  const has = p.bookmarks?.includes(key);
  write({ ...p, bookmarks: has ? p.bookmarks!.filter((k) => k !== key) : [key, ...(p.bookmarks ?? [])].slice(0, 200) });
  sink?.state(current);
}

export function recordVisit(key: string, title: string, path: string) {
  const p = read();
  if (p.recent?.[0]?.key === key) return;
  const recent = [{ key, title, path, at: new Date().toISOString() }, ...(p.recent ?? []).filter((r) => r.key !== key)].slice(0, 12);
  write({ ...p, recent });
}

export function markNoteRead(slug: string, isRead = true) {
  const p = read();
  const next = { ...(p.read ?? {}) };
  if (isRead) {
    if (next[slug]) return;
    next[slug] = new Date().toISOString();
    write({ ...p, read: next, ...bump(p) });
  } else {
    delete next[slug];
    write({ ...p, read: next });
  }
  sink?.state(current);
}

export function setTutorSettings(t: NonNullable<Progress["tutor"]>) {
  const p = read();
  write({ ...p, tutor: { maxLevel: Math.max(1, Math.min(5, t.maxLevel)), confirmSolution: t.confirmSolution } });
}

export function setDailyGoal(n: number) {
  const p = read();
  write({ ...p, dailyGoal: Math.max(1, Math.min(20, Math.round(n))) });
  sink?.state(current);
}

export function setPlan(plan: Progress["plan"]) {
  write({ ...read(), plan });
  sink?.state(current);
}

export function recordAnswer(key: string, state: import("./career").AnswerState) {
  const p = read();
  write({ ...p, answers: { ...(p.answers ?? {}), [key]: state }, ...bump(p) });
  sink?.state(current);
}

export function setPortfolioInfo(info: NonNullable<Progress["portfolio"]>) {
  write({ ...read(), portfolio: { name: info.name.slice(0, 80), headline: info.headline.slice(0, 200) } });
  sink?.state(current);
}

export function completeExercise(key: string) {
  const p = read();
  if (p.lessons?.[key]) return;
  // A Daily exercise pass is already counted by updateDay (the same pass writes both); everything else is counted here, once.
  write({ ...p, lessons: { ...p.lessons, [key]: new Date().toISOString() }, ...bump(p, !key.startsWith("daily:")) });
  markMistakeSolved(key);
  sink?.state(current);
}

/** Consecutive active days ending today under the one streak rule (see learnerDay.ts). Pages call this or `streakOf`. */
export function streak(days: string[]): number {
  return streakOf(days, today(), STREAK_RULE);
}

/** The browser's link to an account is not part of the learner's data: it is never exported or imported. */
const withoutOwner = (p: Progress): Progress => {
  const { owner: _owner, ...rest } = p;
  return rest;
};

export function exportProgress(): string {
  return JSON.stringify(withoutOwner(read()), null, 2);
}

export type ImportMode = "merge" | "replace";
export type ImportInspection = { ok: true; progress: Progress; summary: ProgressSummary } | { ok: false; error: string };
export type ImportResult = { ok: true; mode: ImportMode; summary: ProgressSummary } | { ok: false; error: string };

const MAX_IMPORT_BYTES = 8 * 1024 * 1024;

/** Parse and validate a progress file without applying it. */
export function inspectImport(json: string): ImportInspection {
  if (json.length > MAX_IMPORT_BYTES) return { ok: false, error: "That file is too large to be a progress export." };
  let parsed: unknown;
  try { parsed = JSON.parse(json); } catch { return { ok: false, error: "That file is not valid JSON, so it is not a progress export." }; }
  const problem = validateProgress(parsed);
  if (problem) return { ok: false, error: `${problem} Nothing was imported.` };
  const progress = withoutOwner(migrateProgress({ ...EMPTY, migrations: [], ...(parsed as Progress) }));
  return { ok: true, progress, summary: summarizeProgress(progress) };
}

/**
 * Import a progress file. "merge" (the default) combines it with what is in this browser using the same rules as signing
 * in (more attempts, earliest solve, union of days and lessons), so an old backup cannot remove newer work. "replace"
 * swaps everything. A file that fails validation is rejected whole.
 */
export function importProgress(json: string, mode: ImportMode = "merge"): ImportResult {
  const file = inspectImport(json);
  if (!file.ok) return file;
  if (writeBlocked) return { ok: false, error: "Your saved progress was made by a newer version of DataForge and is protected, so nothing can be imported here." };
  const f = file.progress;
  if (mode === "replace") {
    const owner = read().owner;
    write(owner ? { ...f, owner } : f);
  } else {
    write(mergeProgress(read(), progressToRows(f), progressToState(f), (f.mocks ?? []).map(mockToRow)));
  }
  sink?.bulk?.();
  return { ok: true, mode, summary: summarizeProgress(current) };
}

/**
 * Clear this browser's progress. A signed-in account keeps its own copy: nothing is deleted there.
 * `keepOwner`: the learner reset while signed in, so this browser still belongs to the same account (and has seen its
 * reset marker). Sign-out leaves it off: the browser then belongs to no account.
 */
export function resetProgress(opts?: { keepOwner?: boolean }) {
  resetEventDedupe();
  const owner = opts?.keepOwner ? read().owner : undefined;
  // A reset record must not pull this browser's old Python counters back in (they stay readable locally, as before).
  write({ ...EMPTY, migrations: [...(EMPTY.migrations ?? []), PY_STATS_MIGRATION], ...(owner ? { owner } : {}) }, { fresh: true });
  sink?.reset?.();
}

/** Keep a copy of a progress record in the browser's backup slots (newest 3) before it is discarded. */
export function backupProgress(p: Progress): void {
  keepBackup(JSON.stringify(p));
}

export function getProgress(): Progress {
  return read();
}

/** Swap in merged account progress (used after sign-in). */
export function replaceProgress(next: Progress) {
  resetEventDedupe(); // a swapped-in record starts with no memory of recent submissions
  write(next);
}

/** Run `cb` after every change to the record (local writes, account merges, other tabs). Returns the unsubscribe function. */
export const subscribeProgress = (cb: () => void) => subscribe(cb);

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      loaded = false;
      read();
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Server render and first client render both see EMPTY, so hydration matches; real data follows. */
export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/**
 * Python check outcome to the revision schedule (correct after many failed checks counts as slow). Ordinary checks keep the one
 * rule they always had; two guards fix the climb: a pass on a day that already has a pass does not climb again (R12), and a check
 * made inside a review scope is a review that changes the schedule once per item per session.
 */
export function schedulePython(slug: string, ok: boolean, failedBefore: number) {
  const p = read();
  const key = `py:${slug}`;
  const review = inReviewScope(key);
  if (review && !claimReviewSchedule(key)) return; // a retry in the same review: the schedule changed already
  const prev = p.revision?.[key];
  const now = new Date();
  if (ok && advancedToday(prev, now)) return;
  const t = activeTiming(key);
  const outcome: Outcome = {
    correct: ok, hints: t?.hints, attempts: failedBefore + 1, failedAttempts: failedBefore, kind: "python", difficulty: t?.difficulty,
    mistakes: p.mistakes?.[key]?.count ?? 0, review,
    slow: ok && (failedBefore >= RULES.slowFailedChecks || (t ? t.sec > RULES.slowMinutes * 60 : false)),
    fast: ok && t ? t.sec <= t.targetSec * RULES.fastShare : false,
  };
  write({ ...p, revision: { ...p.revision, [key]: nextRevision(prev, outcome, now) }, ...(review ? { events: nextEvents(p.events, { ref: key, t: "review", ok }, now).events } : {}) });
  sink?.state(current);
}

// ── Daily Learning ───────────────────────────────────────────────────────
/**
 * Change one day's record. Sets startedAt, lastVisit and the programme start date. `counts` is true for real work
 * (a passed exercise, a check, a completion), which makes the day active for the streak; it adds to the daily goal only
 * the first time (see `fresh` below).
 */
export function updateDay(id: string, fn: (r: import("./dailyProgress").DayRecord) => import("./dailyProgress").DayRecord, counts = false) {
  const p = read();
  const now = new Date().toISOString();
  const daily = p.daily ?? { days: {} };
  const prev = daily.days[id] ?? {};
  const next = { ...fn(prev), startedAt: prev.startedAt ?? now, lastVisit: now };
  // Real work counts toward the goal once: a newly passed exercise, the first knowledge check, the first completion, the
  // first revision tick. A retake or a repeat write keeps the day active (streak) without adding to the goal.
  const fresh = (next.passed ?? []).some((e) => !prev.passed?.includes(e)) || (!prev.check && !!next.check) || (!prev.completedAt && !!next.completedAt) || (!prev.revised && !!next.revised);
  // Reading a lesson's theory to the end is a learning day for the streak, but not a goal action.
  const readTheory = !prev.theory && !!next.theory;
  write({
    ...p,
    daily: { ...daily, startedOn: daily.startedOn ?? today(), days: { ...daily.days, [id]: next } },
    ...(counts ? bump(p, fresh) : readTheory ? { activeDays: addDay(p.activeDays, today()) } : {}),
  });
  sink?.state(current);
}

/**
 * Append a finished study session to a lesson. Idempotent by session id (a retry or sync replay cannot double-count).
 * Unlike updateDay it leaves startedAt, lastVisit, the daily goal and the streak alone: time on page is not work done.
 */
export function recordStudy(id: string, session: import("./dailyStudy").StudySession) {
  const p = read();
  const daily = p.daily ?? { days: {} };
  const prev = daily.days[id] ?? {};
  if (prev.study?.some((x) => x.id === session.id && x.endedAt >= session.endedAt)) return;
  const next = { ...prev, study: mergeStudy(prev.study, [session]) };
  write({ ...p, daily: { ...daily, startedOn: daily.startedOn ?? today(), days: { ...daily.days, [id]: next } } });
  sink?.state(current);
}

export function setDailyPath(path: import("./daily").BranchId | undefined) {
  const p = read();
  const daily = p.daily ?? { days: {} };
  write({ ...p, daily: { ...daily, path, startedOn: daily.startedOn ?? today() } });
  sink?.state(current);
}

/**
 * Schedule the next review of a day (key "day:<id>" in the shared revision map). Called after a knowledge check or on completion:
 * a check after the day already has a schedule is a scheduled review (counted); the first schedule is not. A second pass on the
 * same day does not climb (R12).
 */
export function scheduleDayReview(id: string, score: number) {
  const p = read();
  const key = `day:${id}`;
  const now = new Date();
  const prev = p.revision?.[key];
  const correct = score >= 0.8;
  if (correct && advancedToday(prev, now)) return;
  write({ ...p, revision: { ...p.revision, [key]: nextRevision(prev, { correct, review: Boolean(prev) }, now) } });
  sink?.state(current);
}

/** Mark or unmark a concept/topic for revision (its problems join today's queue). */
export function toggleRevisionMark(concept: string) {
  const p = read();
  const c = concept.trim();
  if (!c) return;
  const has = (p.revisionMarks ?? []).some((m) => m.toLowerCase() === c.toLowerCase());
  write({ ...p, revisionMarks: has ? (p.revisionMarks ?? []).filter((m) => m.toLowerCase() !== c.toLowerCase()) : [...(p.revisionMarks ?? []), c].slice(0, 50) });
  sink?.state(current);
}
