/**
 * Topic signals (Phase 5, owner: agent A): the evidence the learner model reads, per topic. Pure and deterministic: it reads what
 * the app already records (question counters, Python check stats, finished solve sessions, the Mistake Notebook, the revision
 * schedule, and `Progress.events` when the field exists) and writes nothing. It never reads storage or the clock; `now` is an
 * argument. Mastery (agent D) and recommendations (recommend.ts) both consume `TopicSignals`; neither re-reads progress.
 *
 * One `TopicSignals` is returned for every topic in the taxonomy (`TOPICS`, same order), including topics with no evidence.
 *
 * How each field is computed (rule ids are referenced by the tests and docs/roadmap/PHASE5_A_NOTES.md):
 *
 *  S1 items, itemsByDifficulty   Catalogue only: the SQL questions and Python exercises that map to the topic (topics.ts). Daily
 *                                exercises are NOT part of the catalogue (their ids, difficulty and kind live in lazily loaded
 *                                day files), so Daily work never changes items, attempted, solved or the difficulty buckets.
 *  S2 solved, solvedByDifficulty The existing completion record: SQL `questions[n].solvedAt` (imported solves included),
 *                                Python `lessons["py:<slug>"]`. Events never make an item "solved"; a lesson view never counts.
 *  S3 attempted                  Items with a graded attempt (counter or event) or a solve. A solve imported from the repo counts
 *                                as solved and attempted but is never independent or assisted (how it was solved is unknown).
 *  S4 attempts, incorrect        Per item the larger of the counter and the events (counters merge by max, events cover the recent
 *                                window, so the larger is the better lower bound and nothing is counted twice). Counters: SQL
 *                                `practiced ? attempts : 0`; Python `pyStats.attempts`. Incorrect counters: the Mistake Notebook
 *                                count, SQL `errorKinds`, Python `attempts - passes`; for older SQL records with none of them,
 *                                an unsolved item has `attempts` failures and a solved item `attempts - 1`. Graded events are
 *                                `attempt` and `check`. `assess` events are counted in `assessed` only (the assessment flow also
 *                                records its graded answer as a normal attempt, so counting both would double count).
 *                                Daily refs (`daily:<day>#<ex>`, `day:<id>`) add to attempts and incorrect from events and from
 *                                their Mistake Notebook count, filed under `topicOfDaily` of the lesson.
 *  S5 independentSolves,         For a solved, non-imported item: assisted when it was helped before its first solve. "Helped" is
 *     independentByDifficulty,   `isHelpedLevel` (hintStages.ts, the one definition: the highest hint level opened is the approach
 *     assistedSolves             or later; the concept hint is free) for SQL and Python alike. SQL: the `assisted` flag, which
 *                                `recordAttempt` fixes at the first solve (only records from before that flag existed fall back to
 *                                the `revealed` flag and the sessions); Python: a solving session that started at or before the
 *                                solve with a helped level; events: a `hint` event with a helped level or a `reveal` event at or
 *                                before the solve time. Help opened AFTER the solve never changes a solve already earned.
 *                                Independent when not helped and solved within `independentMaxAttempts` attempts: counted from
 *                                the events when they still cover the first solve, else from the failures the counters recorded
 *                                (so a pruned first-pass event never turns an independent solve into a plain one).
 *                                `independentByDifficulty` splits the independent solves by item difficulty. Solved items that
 *                                are neither (a stage 1 hint, or too many attempts) count in `solved` only.
 *  S6 hintsUsed                  Per item the larger of the counter (SQL `hintLevel - 1` capped to 0..3 hint levels, Python the
 *                                largest session hint count) and the number of `hint` events.
 *  S7 repeatedMistakes           `mistakes.recurring` rule (count >= 3 across >= 2 items) over the topic's Notebook rows.
 *                                `kind` is the category slug ("join", "dicts", ...).
 *  S8 timePressure               Median of (active seconds of the first timed solve / the difficulty target in
 *                                `DEFAULT_TARGET_SEC`) over solved items, when at least 3 items have a timed solve. A timed
 *                                solve is a finished `solved` session with activeSec > 0, else the `sec` of the events of the
 *                                solving session. Wall-clock fields (`solveSec`) are never used: not reliably measurable.
 *  S9 revision                   From `Progress.revision` (the one scheduler): reviews and remembered count graded history entries
 *                                (`rev` and not `self`: a self-reported Daily review is not evidence of mastery); mastered is
 *                                `isMastered`; dueNow is the number of `dueItems` (lib/revision.ts, the one due selector) filed
 *                                under the topic. `review` events are not read: the history already holds them.
 *  S10 recentSuccess, trend      Series of graded outcomes of the topic, oldest first: graded events when there are at least 3
 *                                for the topic, else tried solve sessions (solved = pass). recentSuccess = pass share of the last
 *                                10, null below 3 outcomes. trend = pass share of the recent half (at most the last 5) minus the
 *                                pass share of the up to 5 outcomes before it; 6 outcomes compare 3 with 3. Null below 6 outcomes.
 *  S11 assessed                  Events with t = "assess": attempts and ok.
 *  S12 lastAt                    Latest of: event time, session end, Python check time, solve time, Notebook last failure.
 *  S13 lab items (Phase 6)       Case tasks, debugging challenges, pipeline stages and capstone tasks (`case:`, `debug:`, `pipe:`,
 *                                `cap:` refs; lib/lab/items.ts, generated from the lab content) join the catalogue here. They have
 *                                no counters: their graded `attempt` events (written by lib/lab/record.ts; a runtime failure is
 *                                never written) are the attempts, and the event log is their completion record, so solved = a
 *                                passing attempt event and the solve time is the first one. Incorrect is the larger of the failed
 *                                events and the Notebook count. Help (S5) is read from the events as for every item: a `hint`
 *                                event at a helped stage (the lab's stage 2 to 4) or a `reveal` before the first pass makes the
 *                                solve assisted. S1 for lab items: in a lab topic (`LAB_TOPIC_IDS`) every lab item counts in
 *                                `items`; in a Phase 5 topic a lab item counts only once the learner attempted or solved it, so a
 *                                learner with no lab evidence gets exactly the Phase 5 signals and a topic's mastery bar does not
 *                                rise because the lab was added.
 */
import type { AttemptEvent, Difficulty, TopicId, TopicSignals } from "./contract";
import { LAB_TOPIC_IDS, TOPICS, catalogue, topicOfDaily } from "./topics";
import { LAB_ITEMS, isLabRef } from "../lab/items";
import { isHelpedLevel } from "./hintStages";
import type { QuestionSummary } from "../../types";
import type { Progress } from "../progress";
import type { PyExerciseMeta } from "../pyExercises";
import type { PyStat } from "../pyPractice";
import type { SolveSession } from "../solveSessions";
import { DEFAULT_TARGET_SEC } from "../solveSessions";
import { buildNotebook, recurring, type NotebookRow } from "../mistakes";
import { dueItems, isMastered, type RevItem } from "../revision";
import { DAY_BY_ID } from "../daily";

export interface SignalInputs {
  index: QuestionSummary[];
  exercises: PyExerciseMeta[];
  progress: Progress;
  pyStats: Record<string, PyStat>;
  sessions: SolveSession[];
  now?: Date;
}

/** Documented constants (the numbers in the rule list above). */
export const SIGNAL_RULES = {
  /** An item solved within this many attempts and without help is an independent solve. */
  independentMaxAttempts: 2,
  /** Mistake categories that count as a repeated mistake: this many failures across this many items (the `recurring` rule of the Mistake Notebook). */
  repeatedMinCount: 3,
  repeatedMinItems: 2,
  /** A graded pass logged within this many seconds after the recorded solve time still is the solving event (the two clocks are read apart). */
  solveToleranceSec: 60,
  /** Graded outcomes in the recent window. */
  recentWindow: 10,
  /** Fewest graded outcomes for `recentSuccess`. */
  recentMin: 3,
  /** Window for each half of the trend and fewest outcomes for it. */
  trendWindow: 5,
  trendMin: 6,
  /** Fewest items with a timed solve for `timePressure`. */
  timedMin: 3,
  /** A graded events series is used instead of sessions from this many events. */
  eventsSeriesMin: 3,
} as const;

/** `Progress.events` (agent F, lib/learning/events.ts). Absent on records written before Phase 5: then there are no events and the counters stand alone. */
const eventsOf = (p: Progress): AttemptEvent[] => p.events ?? [];
type EventLike = AttemptEvent;

/** A session whose hints count as help for a solve at `solvedMs`: a helped level, in a session that began at or before the solve. */
const helpedBefore = (s: SolveSession, solvedMs: number): boolean => isHelpedLevel(s.hints) && (!Number.isFinite(solvedMs) || Date.parse(s.startedAt) <= solvedMs);

const zeroDiff = (): Record<Difficulty, number> => ({ Easy: 0, Medium: 0, Hard: 0 });
const labTopics = new Set(LAB_TOPIC_IDS);
const GRADED = new Set(["attempt", "check"]);
const maxIso = (a: string | null, b: string | undefined): string | null => (b && Number.isFinite(Date.parse(b)) && (!a || Date.parse(b) > Date.parse(a)) ? b : a);
const share = (xs: boolean[]) => (xs.length ? xs.filter(Boolean).length / xs.length : null);
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** The day a Daily ref belongs to: "daily:d049#g1" and "day:d049" both give "d049". */
export const dailyDayOf = (ref: string): string | null => {
  if (ref.startsWith("daily:")) return ref.slice(6).split("#")[0] || null;
  if (ref.startsWith("day:")) return ref.slice(4) || null;
  return null;
};

interface Acc {
  topic: TopicId;
  /** Catalogue facts; absent for Daily refs. */
  difficulty?: Difficulty;
  solved: boolean;
  solvedAt?: string;
  imported: boolean;
  counterAttempts: number;
  counterIncorrect: number;
  /** Recorded failures only (no guess from attempts), for the attempts needed by the first solve when no event covers it. */
  counterFailures: number;
  counterHelped: boolean;
  counterHints: number;
  /** First timed solve in seconds. */
  solveSec?: number;
}

interface Bucket {
  s: TopicSignals;
  attemptsRef: Map<string, number>;
  outcomesEvents: { at: string; ok: boolean }[];
  outcomesSessions: { at: string; ok: boolean }[];
  rows: NotebookRow[];
  ratios: number[];
}

export function topicSignals(i: SignalInputs): TopicSignals[] {
  const now = i.now ?? new Date();
  const { progress } = i;
  const events = eventsOf(progress);
  const cat = catalogue(i.index, i.exercises, LAB_ITEMS);
  const catByRef = new Map(cat.map((c) => [c.ref, c]));
  const dailyTopic = (ref: string): TopicId | null => {
    const id = dailyDayOf(ref);
    const day = id ? DAY_BY_ID.get(id) : undefined;
    return day ? topicOfDaily({ phase: day.phase, topicHint: day.title }) : null;
  };
  const topicOfRef = (ref: string): TopicId | null => catByRef.get(ref)?.topic ?? dailyTopic(ref);

  const buckets = new Map<TopicId, Bucket>();
  for (const t of TOPICS) {
    buckets.set(t.id, {
      s: {
        topic: t.id, items: 0, attempted: 0, solved: 0, solvedByDifficulty: zeroDiff(), itemsByDifficulty: zeroDiff(), attempts: 0, incorrect: 0,
        independentSolves: 0, independentByDifficulty: zeroDiff(), assistedSolves: 0, hintsUsed: 0, repeatedMistakes: [], timePressure: null,
        revision: { reviews: 0, remembered: 0, dueNow: 0, mastered: 0 }, recentSuccess: null, trend: null, assessed: { attempts: 0, correct: 0 }, lastAt: null,
      },
      attemptsRef: new Map(), outcomesEvents: [], outcomesSessions: [], rows: [], ratios: [],
    });
  }

  // Index events and sessions by ref once.
  const evByRef = new Map<string, EventLike[]>();
  const push = <T,>(m: Map<string, T[]>, k: string, v: T) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  for (const e of events) push(evByRef, e.ref, e);
  for (const list of evByRef.values()) list.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const sessByRef = new Map<string, SolveSession[]>();
  for (const s of i.sessions) push(sessByRef, s.ref, s);

  // ── Per catalogue item facts (S1 to S6, S8) ───────────────────────────
  const qNum = (ref: string) => Number(ref.slice(4));
  const accs = new Map<string, Acc>();
  for (const c of cat) {
    const mist = progress.mistakes?.[c.ref];
    const sess = sessByRef.get(c.ref) ?? [];
    let acc: Acc;
    if (isLabRef(c.ref)) {
      // S13: no counters; the attempt events are the record (the first passing one is the solve).
      const firstPass = (evByRef.get(c.ref) ?? []).find((e) => GRADED.has(e.t) && e.ok === true);
      acc = {
        topic: c.topic, difficulty: c.difficulty, solved: Boolean(firstPass), solvedAt: firstPass?.at, imported: false,
        counterAttempts: mist?.count ?? 0, counterIncorrect: mist?.count ?? 0, counterFailures: mist?.count ?? 0, counterHelped: false, counterHints: 0,
      };
    } else if (c.ref.startsWith("sql:")) {
      const q = progress.questions[qNum(c.ref)];
      const practised = Boolean(q?.practiced);
      const attempts = practised ? q?.attempts ?? 0 : 0;
      const solved = Boolean(q?.solvedAt);
      const errSum = Object.values(q?.errorKinds ?? {}).reduce((a, b) => a + b, 0);
      const fallback = errSum || mist ? 0 : solved ? Math.max(0, attempts - 1) : attempts;
      const solvedMs = q?.solvedAt ? Date.parse(q.solvedAt) : NaN;
      // `assisted` is fixed by `recordAttempt` at the first solve, so a hint or the solution opened later cannot change it. Only a
      // record from before the flag existed falls back to the flags and sessions, and then only help that began before the solve.
      const helped = q?.assisted !== undefined ? q.assisted : Boolean(q?.revealed || sess.some((s) => helpedBefore(s, solvedMs)));
      const incorrect = Math.max(mist?.count ?? 0, errSum, fallback);
      acc = {
        topic: c.topic, difficulty: c.difficulty, solved, solvedAt: q?.solvedAt, imported: solved && !practised,
        counterAttempts: attempts, counterIncorrect: incorrect, counterFailures: incorrect,
        counterHelped: Boolean(helped),
        counterHints: Math.min(3, Math.max(0, (q?.hintLevel ?? 0) - 1)),
      };
    } else {
      const slug = c.ref.slice(3);
      const st = i.pyStats[slug];
      const solvedAt = progress.lessons?.[c.ref];
      const failed = st ? Math.max(0, st.attempts - st.passes) : 0;
      const solvedMs = solvedAt ? Date.parse(solvedAt) : NaN;
      acc = {
        topic: c.topic, difficulty: c.difficulty, solved: Boolean(solvedAt), solvedAt, imported: false,
        counterAttempts: st?.attempts ?? 0, counterIncorrect: Math.max(mist?.count ?? 0, failed), counterFailures: Math.max(mist?.count ?? 0, failed),
        counterHelped: sess.some((s) => s.status === "solved" && helpedBefore(s, solvedMs)),
        counterHints: sess.reduce((m, s) => Math.max(m, s.hints), 0),
      };
    }
    // Time of the first timed solve (S8): a finished solved session, else the events of the solving session.
    const timed = sess.filter((s) => s.status === "solved" && s.activeSec > 0).sort((a, b) => a.endedAt.localeCompare(b.endedAt))[0];
    if (timed) acc.solveSec = timed.activeSec;
    accs.set(c.ref, acc);
  }

  const solveTimes = new Map<TopicId, number[]>();
  for (const [ref, a] of accs) {
    const b = buckets.get(a.topic);
    if (!b) continue;
    const s = b.s;
    const ev = evByRef.get(ref) ?? [];
    const graded = ev.filter((e) => GRADED.has(e.t));
    const evAttempts = graded.length;
    const evIncorrect = graded.filter((e) => e.ok === false).length;
    const evHints = ev.filter((e) => e.t === "hint").length;
    const firstOkIdx = graded.findIndex((e) => e.ok === true);
    const attempts = Math.max(a.counterAttempts, evAttempts);
    const incorrect = Math.max(a.counterIncorrect, evIncorrect);

    // S5: was the solve helped? Events count only when they happened at or before the solve time (a later look at a hint is not help).
    const solvedMs = a.solvedAt ? Date.parse(a.solvedAt) : NaN;
    const helpedByEvents = ev.some((e) => ((e.t === "hint" && isHelpedLevel(e.lvl)) || e.t === "reveal") && (!Number.isFinite(solvedMs) || Date.parse(e.at) <= solvedMs));
    const helped = a.counterHelped || helpedByEvents;
    // Attempts needed for the first solve. When the logged events still cover the first solve (a graded pass at or before the solve time):
    // the counter total minus the logged attempts after that pass. When they do not (the first pass was pruned, or there are no events),
    // the first logged pass is only a later re-submit, so count the failures the counters recorded instead, plus the solving attempt.
    const covers = firstOkIdx >= 0 && (!Number.isFinite(solvedMs) || Date.parse(graded[firstOkIdx].at) <= solvedMs + SIGNAL_RULES.solveToleranceSec * 1000);
    const afterFirst = covers ? evAttempts - firstOkIdx - 1 : 0;
    const toSolve = covers ? Math.max(firstOkIdx + 1, a.counterAttempts - afterFirst) : attempts > 0 ? a.counterFailures + 1 : 0;

    // S13: an untouched lab item is not an item of a Phase 5 topic.
    if (isLabRef(ref) && !labTopics.has(a.topic) && !a.solved && attempts === 0) continue;
    s.items++;
    s.itemsByDifficulty[a.difficulty!]++;
    if (a.solved || attempts > 0) s.attempted++;
    if (a.solved) {
      s.solved++;
      s.solvedByDifficulty[a.difficulty!]++;
      if (!a.imported) {
        if (helped) s.assistedSolves++;
        else if (toSolve >= 1 && toSolve <= SIGNAL_RULES.independentMaxAttempts) { s.independentSolves++; s.independentByDifficulty[a.difficulty!]++; }
      }
      let sec = a.solveSec;
      if (sec === undefined && firstOkIdx >= 0) {
        // The solving session's logged seconds up to and including the first pass.
        const sid = graded[firstOkIdx].sid;
        const t = sid ? ev.filter((e) => e.sid === sid && e.at <= graded[firstOkIdx].at).reduce((n, e) => n + (e.sec ?? 0), 0) : 0;
        if (t > 0) sec = t;
      }
      if (sec !== undefined && sec > 0) {
        const target = DEFAULT_TARGET_SEC[a.difficulty!] ?? 600;
        const l = solveTimes.get(a.topic);
        if (l) l.push(sec / target); else solveTimes.set(a.topic, [sec / target]);
      }
    }
    s.attempts += attempts;
    s.incorrect += incorrect;
    s.hintsUsed += Math.max(a.counterHints, evHints);
    if (a.solvedAt) s.lastAt = maxIso(s.lastAt, a.solvedAt);
  }

  // ── Daily refs and any event on a topic ref: attempts, outcomes, assessments, last activity ──
  for (const [ref, ev] of evByRef) {
    const topic = topicOfRef(ref);
    const b = topic ? buckets.get(topic) : undefined;
    if (!b) continue;
    const s = b.s;
    const isCat = catByRef.has(ref);
    const graded = ev.filter((e) => GRADED.has(e.t));
    if (!isCat) {
      // Daily: no catalogue entry, so attempts/incorrect/hints come from events and the Notebook count (S4, S6).
      const mist = progress.mistakes?.[ref]?.count ?? 0;
      s.attempts += Math.max(graded.length, mist);
      s.incorrect += Math.max(graded.filter((e) => e.ok === false).length, mist);
      s.hintsUsed += ev.filter((e) => e.t === "hint").length;
    }
    for (const e of graded) b.outcomesEvents.push({ at: e.at, ok: e.ok === true });
    for (const e of ev) {
      if (e.t === "assess") { s.assessed.attempts++; if (e.ok) s.assessed.correct++; }
      s.lastAt = maxIso(s.lastAt, e.at);
    }
  }
  // Daily refs with a Notebook entry but no events.
  for (const [ref, m] of Object.entries(progress.mistakes ?? {})) {
    if (catByRef.has(ref) || evByRef.has(ref) || !dailyDayOf(ref)) continue;
    const topic = dailyTopic(ref);
    const b = topic ? buckets.get(topic) : undefined;
    if (!b) continue;
    b.s.attempts += m.count; b.s.incorrect += m.count;
    b.s.lastAt = maxIso(b.s.lastAt, m.lastAt);
  }

  // ── Sessions: outcomes and last activity (S10, S12) ───────────────────
  for (const sess of i.sessions) {
    const topic = topicOfRef(sess.ref);
    const b = topic ? buckets.get(topic) : undefined;
    if (!b) continue;
    b.s.lastAt = maxIso(b.s.lastAt, sess.endedAt);
    if (sess.executions > 0 || sess.attempts > 0) b.outcomesSessions.push({ at: sess.endedAt, ok: sess.status === "solved" });
  }
  for (const [slug, st] of Object.entries(i.pyStats)) {
    const topic = catByRef.get(`py:${slug}`)?.topic;
    const b = topic ? buckets.get(topic) : undefined;
    if (b) b.s.lastAt = maxIso(b.s.lastAt, st.lastAt);
  }

  // ── Mistake Notebook rows (S7, S12) ────────────────────────────────────
  for (const row of buildNotebook({ index: i.index, exercises: i.exercises, progress, pyStats: i.pyStats, lab: LAB_ITEMS })) {
    const topic = topicOfRef(row.ref);
    const b = topic ? buckets.get(topic) : undefined;
    if (!b) continue;
    b.rows.push(row);
    b.s.lastAt = maxIso(b.s.lastAt, row.lastAt);
  }

  // ── Revision (S9) ──────────────────────────────────────────────────────
  for (const [key, r] of Object.entries(progress.revision ?? {}) as [string, RevItem][]) {
    const topic = topicOfRef(key);
    const b = topic ? buckets.get(topic) : undefined;
    if (!b) continue;
    const rev = b.s.revision;
    // Graded reviews only: a self-reported Daily review (`self`) is not evidence of mastery.
    for (const h of r.history) if (h.rev && !h.self) { rev.reviews++; if (h.ok) rev.remembered++; }
    if (isMastered(r)) rev.mastered++;
  }
  // dueNow is the one due selector (lib/revision.ts `dueItems`), so every surface shows the same "N due".
  for (const d of dueItems({ progress, index: i.index, exercises: i.exercises, now })) {
    const b = buckets.get(d.topic);
    if (b) b.s.revision.dueNow++;
  }

  // ── Finish each topic ──────────────────────────────────────────────────
  return TOPICS.map((t) => {
    const b = buckets.get(t.id)!;
    const s = b.s;
    s.repeatedMistakes = recurring(b.rows, SIGNAL_RULES.repeatedMinCount, SIGNAL_RULES.repeatedMinItems).map((r) => ({ kind: r.category, count: r.count }));
    const times = solveTimes.get(t.id) ?? [];
    s.timePressure = times.length >= SIGNAL_RULES.timedMin ? round3(median(times)) : null;
    const series = (b.outcomesEvents.length >= SIGNAL_RULES.eventsSeriesMin ? b.outcomesEvents : b.outcomesSessions)
      .sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0)).map((o) => o.ok);
    if (series.length >= SIGNAL_RULES.recentMin) s.recentSuccess = round3(share(series.slice(-SIGNAL_RULES.recentWindow))!);
    if (series.length >= SIGNAL_RULES.trendMin) {
      // Recent half (at most 5) against the up to 5 outcomes before it, so 6 outcomes compare 3 with 3 and 10 or more compare 5 with 5.
      const w = Math.min(SIGNAL_RULES.trendWindow, series.length >> 1);
      s.trend = round3(share(series.slice(-w))! - share(series.slice(Math.max(0, series.length - w - SIGNAL_RULES.trendWindow), series.length - w))!);
    }
    return s;
  });
}

/** Signals of one topic, or undefined. Convenience for callers that already hold the list. */
export const signalsOf = (all: TopicSignals[], topic: TopicId): TopicSignals | undefined => all.find((s) => s.topic === topic);
