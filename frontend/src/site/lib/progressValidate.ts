/**
 * Structural check of a progress record (an imported file, or text read back from storage).
 * Returns null when the record is safe for the pages to iterate, or a plain-language reason when it is not.
 * Optional fields may be missing; when present they must have the right shape. Nothing is coerced or repaired:
 * a record that fails is rejected whole, so a bad file never half-applies.
 */
import { EVENT_CAP, pruneEvents, sanitizeEvents, validateEvents } from "./learning/events";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);
const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);

/** An object whose every value passes `check`, with no prototype-polluting keys. */
function record(v: unknown, check: (x: unknown) => boolean): boolean {
  return isObj(v) && Object.entries(v).every(([k, x]) => !UNSAFE.has(k) && check(x));
}

const optional = (v: unknown, check: (x: unknown) => boolean) => v === undefined || check(v);

function questionOk(q: unknown): boolean {
  if (!isObj(q) || !isNum(q.attempts) || q.attempts < 0) return false;
  return optional(q.solvedAt, isStr) && optional(q.lastSql, isStr) && optional(q.revealed, (x) => typeof x === "boolean")
    && optional(q.reviewBox, isNum) && optional(q.reviewDue, isStr) && optional(q.practiced, (x) => typeof x === "boolean")
    && optional(q.imported, (x) => typeof x === "boolean") && optional(q.hintLevel, isNum) && optional(q.assisted, (x) => typeof x === "boolean")
    && optional(q.startedAt, isStr) && optional(q.solveSec, isNum) && optional(q.errorKinds, (x) => record(x, isNum));
}

const mockOk = (m: unknown) => isObj(m) && isStr(m.date) && isNum(m.solved) && isNum(m.total) && isNum(m.usedSec) && isNum(m.durationMin);
const idObj = (x: unknown) => isObj(x) && isStr(x.id);

/**
 * The record as `read()` should use it: when only `events` is malformed, the bad events are dropped one by one (or the whole field
 * when it is not an array) instead of rejecting the record. Nothing else is touched. Returns the same object when nothing changed;
 * `dropped` says whether anything was removed (the caller keeps a backup of the raw text first).
 */
export function dropBadEvents(x: unknown): { value: unknown; dropped: boolean } {
  if (!isObj(x) || x.events === undefined || validateEvents(x.events) !== null) return { value: x, dropped: false };
  const clean = sanitizeEvents(x.events);
  const events = clean.length > EVENT_CAP * 2 ? pruneEvents(clean) : clean;
  const { events: _bad, ...rest } = x;
  void _bad;
  return { value: events.length ? { ...rest, events } : rest, dropped: true };
}

export function validateProgress(x: unknown): string | null {
  if (!isObj(x)) return "That is not a progress record.";
  if (x.version !== 1) return typeof x.version === "number" && x.version > 1
    ? "This file was made by a newer version of DataForge than this one."
    : "This file is not a DataForge progress export (its version is missing or unknown).";
  if (!record(x.questions, questionOk)) return "The \"questions\" section is damaged.";
  if (!optional(x.activeDays, isStrArr)) return "The \"activeDays\" section is damaged.";
  if (!optional(x.cards, (c) => record(c, (v) => isObj(v) && isNum(v.box) && isStr(v.due)))) return "The \"cards\" section is damaged.";
  if (!optional(x.mocks, (m) => Array.isArray(m) && m.every(mockOk))) return "The \"mocks\" section is damaged.";
  if (!optional(x.lessons, (v) => record(v, isStr))) return "The \"lessons\" section is damaged.";
  if (!optional(x.bookmarks, isStrArr)) return "The \"bookmarks\" section is damaged.";
  if (!optional(x.recent, (v) => Array.isArray(v) && v.every((r) => isObj(r) && isStr(r.key) && isStr(r.title) && isStr(r.path) && isStr(r.at)))) return "The \"recent\" section is damaged.";
  if (!optional(x.read, (v) => record(v, isStr))) return "The \"read\" section is damaged.";
  if (!optional(x.dailyGoal, isNum)) return "The \"dailyGoal\" value is damaged.";
  if (!optional(x.dayCounts, (v) => record(v, isNum))) return "The \"dayCounts\" section is damaged.";
  if (!optional(x.tutor, (v) => isObj(v) && isNum(v.maxLevel) && typeof v.confirmSolution === "boolean")) return "The \"tutor\" section is damaged.";
  if (!optional(x.plan, isObj)) return "The \"plan\" section is damaged.";
  if (!optional(x.answers, (v) => record(v, isObj))) return "The \"answers\" section is damaged.";
  if (!optional(x.portfolio, (v) => isObj(v) && isStr(v.name) && isStr(v.headline))) return "The \"portfolio\" section is damaged.";
  if (!optional(x.reviews, (v) => record(v, isStrArr))) return "The \"reviews\" section is damaged.";
  if (!optional(x.migrations, isStrArr)) return "The \"migrations\" section is damaged.";
  if (!optional(x.revision, (v) => record(v, isObj))) return "The \"revision\" section is damaged.";
  if (!optional(x.revisionMarks, isStrArr)) return "The \"revisionMarks\" section is damaged.";
  if (!optional(x.sessions, (v) => Array.isArray(v) && v.every(idObj))) return "The \"sessions\" section is damaged.";
  if (!optional(x.mistakes, (v) => record(v, isObj))) return "The \"mistakes\" section is damaged.";
  if (!optional(x.daily, (v) => isObj(v) && record(v.days, isObj))) return "The \"daily\" section is damaged.";
  if (x.events !== undefined && validateEvents(x.events) === null) return "The \"events\" section is damaged (an attempt record is malformed or duplicated), so nothing was imported.";
  return null;
}

/** Counts shown before an import is applied. */
export interface ProgressSummary { solved: number; attempted: number; activeDays: number; lessons: number; dailyDays: number; mistakes: number }

export function summarizeProgress(p: { questions: Record<string, { attempts: number; solvedAt?: string }>; activeDays?: string[]; lessons?: Record<string, string>; daily?: { days: Record<string, unknown> }; mistakes?: Record<string, unknown> }): ProgressSummary {
  const qs = Object.values(p.questions);
  return {
    solved: qs.filter((q) => q.solvedAt).length,
    attempted: qs.filter((q) => q.attempts > 0).length,
    activeDays: p.activeDays?.length ?? 0,
    lessons: Object.keys(p.lessons ?? {}).length,
    dailyDays: Object.keys(p.daily?.days ?? {}).length,
    mistakes: Object.keys(p.mistakes ?? {}).length,
  };
}
