/**
 * Performance analytics from solve sessions plus the progress records DataForge already keeps.
 * Pure functions: nothing here reads storage or the clock except through its arguments.
 *
 * Honesty rules:
 *  - Time and attempt numbers come only from sessions (the timer shipped with this feature), so
 *    older solves have completion data but no duration; the UI says so.
 *  - Topics are the curriculum's own: the 16 SQL topics and the 6 Python categories. Nothing is
 *    invented or merged.
 *  - This module holds no mastery or weakness verdict: how well a topic is known is lib/learning/masteryModel.ts and what is
 *    weak is lib/learning/weak.ts (Phase 5).
 */
import type { PyExerciseMeta } from "./pyExercises";
import { PY_CATEGORIES, type PyStat } from "./pyPractice";
import type { Progress } from "./progress";
import { STREAK_RULE, dayKey, longestStreakOf, streakOf } from "./learnerDay";
import type { SolveSession } from "./solveSessions";
import type { QuestionSummary } from "../types";

const DAY = 86_400_000;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** A session in which the learner actually tried something (not an open-and-leave). */
export const wasTried = (s: SolveSession) => s.executions > 0 || s.attempts > 0;

// ── Overall ───────────────────────────────────────────────────────────────
export interface Overall {
  totalActiveSec: number;
  sessions: number;
  attempted: number;
  completed: number;
  avgSolveSec: number | null;
  fastest: { ref: string; sec: number } | null;
  /** Distinct challenges solved over distinct challenges tried. */
  successRate: number | null;
  avgAttemptsPerSolve: number | null;
}

export function overall(sessions: SolveSession[]): Overall {
  const tried = sessions.filter(wasTried);
  const solved = sessions.filter((s) => s.status === "solved");
  const attempted = new Set(tried.map((s) => s.ref));
  const completed = new Set(solved.map((s) => s.ref));
  const secs = solved.map((s) => s.activeSec).filter((n) => n > 0);
  const fastest = solved.filter((s) => s.activeSec > 0).sort((a, b) => a.activeSec - b.activeSec)[0];
  return {
    totalActiveSec: sessions.reduce((t, s) => t + s.activeSec, 0),
    sessions: sessions.length,
    attempted: attempted.size,
    completed: completed.size,
    avgSolveSec: secs.length ? Math.round(secs.reduce((a, b) => a + b, 0) / secs.length) : null,
    fastest: fastest ? { ref: fastest.ref, sec: fastest.activeSec } : null,
    successRate: attempted.size ? Math.round((completed.size / attempted.size) * 100) : null,
    avgAttemptsPerSolve: solved.length ? round1(solved.reduce((t, s) => t + s.attempts, 0) / solved.length) : null,
  };
}

// ── Topics: solved counts and practice time (no verdict) ────────────────────────────────────────────────
// Phase 5 removed the old Strong / Developing / Needs practice score from here. How well a topic is known is the topic model
// (lib/learning/masteryModel.ts) and what is weak is `isWeak` (lib/learning/weak.ts); this module only counts and times.
export interface TopicRow {
  kind: "sql" | "python";
  topic: string;
  label: string;
  total: number;
  solved: number;
  /** Sessions spent here (tried only). */
  sessions: number;
  activeSec: number;
  avgSolveSec: number | null;
}

interface Inputs {
  index: QuestionSummary[];
  exercises: PyExerciseMeta[];
  progress: Progress;
  pyStats: Record<string, PyStat>;
  sessions: SolveSession[];
}

export function topicRows({ index, exercises, progress, sessions }: Inputs): TopicRow[] {
  const sqlBy = new Map<string, QuestionSummary[]>();
  for (const q of index) sqlBy.set(q.topic, [...(sqlBy.get(q.topic) ?? []), q]);
  const pyBy = new Map<string, PyExerciseMeta[]>();
  for (const e of exercises) { const key = e.category || "other"; pyBy.set(key, [...(pyBy.get(key) ?? []), e]); }
  const slice = (kind: "sql" | "python", topic: string) => sessions.filter((s) => s.kind === kind && s.topic === topic);
  const rows: TopicRow[] = [];
  const add = (kind: "sql" | "python", topic: string, label: string, total: number, solved: number) => {
    const all = slice(kind, topic);
    const tried = all.filter(wasTried);
    const solvedSessions = tried.filter((s) => s.status === "solved");
    rows.push({
      kind, topic, label, total, solved, sessions: tried.length, activeSec: all.reduce((t, s) => t + s.activeSec, 0),
      avgSolveSec: solvedSessions.length ? Math.round(solvedSessions.reduce((t, s) => t + s.activeSec, 0) / solvedSessions.length) : null,
    });
  };
  for (const [topic, qs] of sqlBy) add("sql", topic, qs[0].topicLabel, qs.length, qs.filter((q) => progress.questions[q.number]?.solvedAt).length);
  for (const c of PY_CATEGORIES) { const es = pyBy.get(c.slug); if (es) add("python", c.slug, c.short, es.length, es.filter((e) => progress.lessons?.[`py:${e.slug}`]).length); }
  return rows;
}

// ── Heatmap and streaks ───────────────────────────────────────────────────
export interface HeatDay { day: string; sec: number; level: 0 | 1 | 2 | 3 | 4 }

/** Active seconds per day (the learner's local day, see lib/learnerDay.ts), from the day each session ended. */
export function secondsPerDay(sessions: SolveSession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) if (s.activeSec > 0) { const k = dayKey(s.endedAt); m.set(k, (m.get(k) ?? 0) + s.activeSec); }
  return m;
}
const heatLevel = (sec: number): HeatDay["level"] => (sec <= 0 ? 0 : sec < 10 * 60 ? 1 : sec < 30 * 60 ? 2 : sec < 60 * 60 ? 3 : 4);

/** `weeks` columns of 7 days, Monday first, ending with the week that holds `today`. Future days are omitted. */
export function heatmap(sessions: SolveSession[], today: string, weeks = 26): { columns: (HeatDay | null)[][]; total: number } {
  const per = secondsPerDay(sessions);
  const end = Date.parse(`${today}T00:00:00Z`);
  const dow = (new Date(end).getUTCDay() + 6) % 7; // Monday = 0
  const start = end - dow * DAY - (weeks - 1) * 7 * DAY;
  const columns: (HeatDay | null)[][] = [];
  let total = 0;
  for (let c = 0; c < weeks; c++) {
    const col: (HeatDay | null)[] = [];
    for (let r = 0; r < 7; r++) {
      const t = start + (c * 7 + r) * DAY;
      if (t > end) { col.push(null); continue; }
      const day = new Date(t).toISOString().slice(0, 10);
      const sec = per.get(day) ?? 0;
      total += sec;
      col.push({ day, sec, level: heatLevel(sec) });
    }
    columns.push(col);
  }
  return { columns, total };
}

/**
 * Current and longest run of practice days, by the one streak rule (`streakOf`: one missed day does not break it). The input
 * here is timed solve sessions only, so this counts PRACTICE days. The streak cards on /analytics show the streak of every
 * learning action (Progress.activeDays), the same number as everywhere else; only `activeDays` below is practice-specific.
 */
export function streaks(sessions: SolveSession[], today: string): { current: number; longest: number; activeDays: number } {
  const days = [...secondsPerDay(sessions).keys()].sort();
  return { current: streakOf(days, today, STREAK_RULE), longest: longestStreakOf(days, STREAK_RULE), activeDays: days.length };
}

/** Practice seconds in each of the last `n` weeks (Monday start), oldest first. */
export function weeklySeconds(sessions: SolveSession[], today: string, n = 8): { week: string; sec: number }[] {
  const per = secondsPerDay(sessions);
  const end = Date.parse(`${today}T00:00:00Z`);
  const monday = end - ((new Date(end).getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: n }, (_, i) => {
    const start = monday - (n - 1 - i) * 7 * DAY;
    let sec = 0;
    for (let d = 0; d < 7; d++) sec += per.get(new Date(start + d * DAY).toISOString().slice(0, 10)) ?? 0;
    return { week: new Date(start).toISOString().slice(5, 10), sec };
  });
}

// Recommendations moved to lib/learning/recommend.ts (Phase 5): the one recommender. The old `recommend` here was removed with its callers.

/** History for one challenge, newest first. */
export const historyFor = (sessions: SolveSession[], ref: string) => sessions.filter((s) => s.ref === ref).sort((a, b) => b.endedAt.localeCompare(a.endedAt));
