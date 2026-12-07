/**
 * B-08: the learner's goal, chosen in one step (no questionnaire). It only changes the recommended first step; every page stays open.
 * Each goal maps to an existing learning path (`/learn/path/<id>`) and an existing first lesson. Nothing new is invented.
 *
 * Storage: one additive key in this browser, `df.goal.v1` = the goal id. It is a preference like the theme, not progress, so it is not
 * synced. Every access is guarded (storage may be unavailable); an unknown value reads as "no goal".
 */
import { useEffect, useState } from "react";
import { COMMON_DAYS, dayHref } from "./daily";

export type GoalId = "analyst" | "engineer" | "sql" | "python";
export const GOAL_KEY = "df.goal.v1";
const EVENT = "df-goal-change";

export interface Goal {
  id: GoalId;
  /** Short label for the chooser. */
  label: string;
  /** Who picks it, one line. */
  who: string;
  /** The existing learning path that matches it. */
  path: string;
  /** The recommended first step: an existing lesson. */
  start: { href: string; title: string };
}

const DAY1 = COMMON_DAYS[0];
const DAY1_START = { href: dayHref(DAY1), title: `Daily Learning, Day 1: ${DAY1.title}` };

export const GOALS: Goal[] = [
  { id: "analyst", label: "Data analyst", who: "SQL, Python, statistics and dashboards for business questions", path: "/learn/path/data-analyst", start: DAY1_START },
  { id: "engineer", label: "Data engineer", who: "Pipelines, warehousing, data quality, Airflow and Spark", path: "/learn/path/data-engineer", start: DAY1_START },
  { id: "sql", label: "SQL and interview prep", who: "Query skills graded on real PostgreSQL, then interview sets", path: "/learn/path/sql-developer", start: { href: "/learn/select-basics", title: "SQL course, lesson 1: SELECT basics" } },
  { id: "python", label: "Python for data", who: "Python from scratch, then NumPy and pandas", path: "/learn/path/python-for-data", start: DAY1_START },
];

export const goalById = (id: string | null | undefined): Goal | undefined => GOALS.find((g) => g.id === id);

/** The first step for a learner with this goal (or none): the same answer on Home, the dashboard and the welcome card. */
export const firstStep = (goal: GoalId | null | undefined): { href: string; title: string } => goalById(goal)?.start ?? DAY1_START;

export function readGoal(): GoalId | null {
  try {
    return goalById(localStorage.getItem(GOAL_KEY))?.id ?? null;
  } catch {
    return null;
  }
}

export function saveGoal(id: GoalId | null) {
  try {
    if (id) localStorage.setItem(GOAL_KEY, id);
    else localStorage.removeItem(GOAL_KEY);
  } catch { /* storage unavailable: the choice lasts for this page only */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** The saved goal, read after mount (the prerendered page has none), kept in step across tabs and components. */
export function useLearnerGoal(): [GoalId | null, (id: GoalId | null) => void] {
  const [goal, setGoal] = useState<GoalId | null>(null);
  useEffect(() => {
    const sync = () => setGoal(readGoal());
    sync();
    const onStorage = (e: StorageEvent) => { if (e.key === GOAL_KEY) sync(); };
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", onStorage); };
  }, []);
  return [goal, saveGoal];
}
