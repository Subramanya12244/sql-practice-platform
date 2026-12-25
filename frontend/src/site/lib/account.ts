import { mergeRevision } from "./revision";
import { mergeSessions } from "./solveSessions";
import { mergeMistakes } from "./mistakes";
import { mergeDaily } from "./dailyProgress";
import { mergeEvents, sanitizeEvents } from "./learning/events";
import { mergePyStats, sanitizePyStats } from "./pyStats";
import type { Progress, QuestionProgress } from "./progress";

/** Supabase needs an email per account; plain usernames map to this synthetic domain. */
export const USERNAME_EMAIL_DOMAIN = "users.sqlpractice.local";

export const USERNAME_RE = /^[A-Za-z0-9._-]{3,32}$/;

export function usernameToEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${USERNAME_EMAIL_DOMAIN}`;
}

export const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export interface ProgressRow {
  question_number: number;
  attempts: number;
  solved_at: string | null;
  revealed: boolean;
  review_box?: number | null;
  review_due?: string | null;
}

export interface MockRow {
  created_at: string;
  solved: number;
  total: number;
  used_sec: number;
  duration_min: number;
}

export interface RemoteState {
  /**
   * Reset marker (ISO time): everything the account had before it was removed on purpose (an admin cleanup, or "delete my
   * account progress"). A browser copy that has not seen this value is stale and is not merged in (lib/progressSync.ts).
   * The server only lets it move forward (supabase/migrations/015_progress_reset_guard.sql).
   */
  resetAt?: string;
  activeDays?: string[];
  cards?: Progress["cards"];
  lessons?: Progress["lessons"];
  bookmarks?: Progress["bookmarks"];
  read?: Progress["read"];
  dailyGoal?: Progress["dailyGoal"];
  dayCounts?: Progress["dayCounts"];
  plan?: Progress["plan"];
  answers?: Progress["answers"];
  portfolio?: Progress["portfolio"];
  reviews?: Progress["reviews"];
  revision?: Progress["revision"];
  revisionMarks?: Progress["revisionMarks"];
  sessions?: Progress["sessions"];
  mistakes?: Progress["mistakes"];
  daily?: Progress["daily"];
  /** Attempt event log (Phase 5). Union-merged by id; see lib/learning/events.ts. */
  events?: Progress["events"];
  /** Python practice counters per problem (F-03); merged with mergePyStats. */
  pyStats?: Progress["pyStats"];
  /**
   * Per-topic results of mock interviews, keyed by the mock's date to the minute. The mock_sessions table has no column
   * for them, so without this a second device would see the mock total but not its topic breakdown. Last 20 mocks.
   */
  mockTopics?: Record<string, NonNullable<NonNullable<Progress["mocks"]>[number]["topics"]>>;
  /** Per-question evidence that has no column on the progress table. */
  qmeta?: Record<string, Pick<QuestionProgress, "practiced" | "imported" | "hintLevel" | "assisted" | "startedAt" | "solveSec" | "errorKinds" | "lastSql">>;
}

const earliest = (a?: string, b?: string) => (!a ? b : !b ? a : a < b ? a : b);

/** Account data is untrusted: a list field that is not a list of strings counts as empty (a string would spread into characters). */
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function mergeQuestion(local: QuestionProgress | undefined, row: ProgressRow): QuestionProgress {
  return {
    // Rows only on the server (e.g. imported from the repo) are not practice evidence.
    ...(local ? {} : { imported: true }),
    ...local,
    attempts: Math.max(local?.attempts ?? 0, row.attempts),
    solvedAt: earliest(local?.solvedAt, row.solved_at ?? undefined),
    revealed: Boolean(local?.revealed || row.revealed) || undefined,
    // Keep whichever schedule has progressed further.
    ...((row.review_box ?? 0) > (local?.reviewBox ?? 0)
      ? { reviewBox: row.review_box ?? undefined, reviewDue: row.review_due ?? undefined }
      : {}),
  };
}

/**
 * Combine account data with what is in this browser. Nothing is lost: attempts take
 * the max, the earliest solve wins, days and mocks are unioned, and cards keep the higher box.
 */
export function mergeProgress(local: Progress, rows: ProgressRow[], state: RemoteState, mocks: MockRow[]): Progress {
  const questions = { ...local.questions };
  for (const row of rows) questions[row.question_number] = mergeQuestion(questions[row.question_number], row);
  for (const [k, meta] of Object.entries(state.qmeta ?? {})) {
    // A saved query restores even on a device that has no other progress for the question.
    if (!questions[k] && meta.lastSql) questions[k] = { attempts: 0 };
    const q = questions[k];
    if (!q) continue;
    questions[k] = {
      ...meta,
      ...q,
      practiced: Boolean(q.practiced || meta.practiced) || undefined,
      imported: q.practiced || meta.practiced ? undefined : q.imported ?? meta.imported,
      hintLevel: Math.max(q.hintLevel ?? 0, meta.hintLevel ?? 0) || undefined,
      assisted: q.solvedAt === undefined ? meta.assisted : q.assisted ?? meta.assisted,
      // This browser's draft wins; otherwise use the account's copy.
      lastSql: q.lastSql || meta.lastSql || undefined,
    };
  }

  const cards = { ...(state.cards ?? {}) };
  for (const [k, v] of Object.entries(local.cards)) {
    if (!cards[k] || v.box > cards[k].box) cards[k] = v;
  }

  const seen = new Set<string>();
  const allMocks = ([
    ...(local.mocks ?? []),
    ...mocks.map((m) => ({ date: m.created_at, solved: m.solved, total: m.total, usedSec: m.used_sec, durationMin: m.duration_min })),
  ] as NonNullable<Progress["mocks"]>)
    .filter((m) => {
      const key = `${m.date.slice(0, 16)}|${m.solved}|${m.total}|${m.usedSec}`;
      return seen.has(key) ? false : (seen.add(key), true);
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-50)
    // Rows from the account carry no topic breakdown; restore it from the state blob when this device has none.
    .map((m) => (m.topics || !state.mockTopics?.[m.date.slice(0, 16)] ? m : { ...m, topics: state.mockTopics[m.date.slice(0, 16)] }));

  return {
    ...local,
    questions,
    cards,
    activeDays: [...new Set([...local.activeDays, ...strings(state.activeDays)])].sort().slice(-400),
    mocks: allMocks,
    lessons: { ...(state.lessons ?? {}), ...(local.lessons ?? {}) },
    bookmarks: [...new Set([...(local.bookmarks ?? []), ...strings(state.bookmarks)])],
    read: { ...(state.read ?? {}), ...(local.read ?? {}) },
    dailyGoal: local.dailyGoal ?? state.dailyGoal,
    dayCounts: mergeCounts(local.dayCounts, state.dayCounts),
    plan: local.plan ?? state.plan,
    answers: mergeAnswers(local.answers, state.answers),
    portfolio: local.portfolio ?? state.portfolio,
    reviews: mergeReviews(local.reviews, state.reviews),
    revision: mergeRevision(local.revision, state.revision),
    revisionMarks: [...new Set([...(local.revisionMarks ?? []), ...strings(state.revisionMarks)])],
    sessions: mergeSessions(local.sessions, state.sessions),
    mistakes: mergeMistakes(local.mistakes, state.mistakes),
    daily: mergeDaily(local.daily, state.daily),
    // Union by id, never overwritten. Absent on both sides stays absent (old records are untouched).
    // Account data is untrusted: a malformed remote event is dropped, it must never make the local record unreadable.
    ...(local.events?.length || state.events?.length ? { events: mergeEvents(local.events, sanitizeEvents(state.events)) } : {}),
    // Python practice counters (F-03): the higher counts and the earliest solve win. Absent on both sides stays absent.
    ...(local.pyStats || state.pyStats ? { pyStats: mergePyStats(local.pyStats, sanitizePyStats(state.pyStats)) } : {}),
  };
}

/** Per card, keep the record with more attempts (the later one on a tie). */
function mergeAnswers(a: Progress["answers"] = {}, b: Progress["answers"] = {}) {
  const out = { ...b };
  for (const [k, v] of Object.entries(a)) {
    const o = out[k];
    if (!o || v.attempts > o.attempts || (v.attempts === o.attempts && v.at > o.at)) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Union of reviewed card keys per day, last 30 days. */
function mergeReviews(a: Progress["reviews"] = {}, b: Progress["reviews"] = {}) {
  const out: Record<string, string[]> = {};
  for (const d of new Set([...Object.keys(a), ...Object.keys(b)])) out[d] = [...new Set([...(a[d] ?? []), ...(b[d] ?? [])])];
  const days = Object.keys(out).sort().slice(-30);
  return days.length ? Object.fromEntries(days.map((d) => [d, out[d]])) : undefined;
}

function mergeCounts(a: Record<string, number> = {}, b: Record<string, number> = {}) {
  const out: Record<string, number> = { ...b };
  for (const [k, v] of Object.entries(a)) out[k] = Math.max(v, out[k] ?? 0);
  return out;
}

/** Rows to upload so the account holds everything this browser knows. */
export function progressToRows(p: Progress): ProgressRow[] {
  return Object.entries(p.questions)
    .filter(([, q]) => q.attempts > 0 || q.solvedAt || q.revealed)
    .map(([num, q]) => ({
      question_number: Number(num),
      attempts: q.attempts,
      solved_at: q.solvedAt ?? null,
      revealed: Boolean(q.revealed),
      review_box: q.reviewBox ?? null,
      review_due: q.reviewDue ?? null,
    }));
}

/** The part of progress the account keeps in `profiles.state` (the per-question rows travel separately). */
export const progressToState = (p: Progress): RemoteState => ({
  activeDays: p.activeDays, cards: p.cards, lessons: p.lessons,
  bookmarks: p.bookmarks, read: p.read, dailyGoal: p.dailyGoal, dayCounts: p.dayCounts,
  plan: p.plan, answers: p.answers, portfolio: p.portfolio, reviews: p.reviews, revision: p.revision, revisionMarks: p.revisionMarks, sessions: p.sessions, mistakes: p.mistakes, daily: p.daily, events: p.events, pyStats: p.pyStats,
  mockTopics: mockTopicsOf(p),
  qmeta: Object.fromEntries(
    Object.entries(p.questions)
      .filter(([, q]) => q.practiced || q.imported || q.hintLevel || q.errorKinds || q.lastSql)
      .map(([k, q]) => [k, { practiced: q.practiced, imported: q.imported, hintLevel: q.hintLevel, assisted: q.assisted, startedAt: q.startedAt, solveSec: q.solveSec, errorKinds: q.errorKinds,
        // The saved query, so it survives sign-out and appears on other devices (capped for the profile row size).
        lastSql: q.lastSql ? q.lastSql.slice(0, 8000) : undefined }]),
  ),
});

function mockTopicsOf(p: Progress): RemoteState["mockTopics"] {
  const withTopics = (p.mocks ?? []).filter((m) => m.topics?.length).slice(-20);
  return withTopics.length ? Object.fromEntries(withTopics.map((m) => [m.date.slice(0, 16), m.topics!])) : undefined;
}

export const mockToRow = (m: NonNullable<Progress["mocks"]>[number]): MockRow => ({
  created_at: m.date, solved: m.solved, total: m.total, used_sec: m.usedSec, duration_min: m.durationMin,
});
