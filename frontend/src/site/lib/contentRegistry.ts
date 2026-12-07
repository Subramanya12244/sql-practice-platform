/**
 * Content registry: every content count the site displays, read from one generated file (content/registry.json, under 1 kB).
 * Never type a count by hand in a page, the nav, help, SEO or README: read it here.
 *
 * Regenerate after adding or removing content:   npx vite-node scripts/build-content-registry.ts   (from frontend/)
 * src/test/contentRegistry.test.ts recounts the records and fails when this file is stale.
 *
 * What each count means (it must keep this meaning wherever it is shown):
 * - dailyLessons      Daily Learning lessons that exist (all three routes together: 90 common + 90 Analyst + 90 Engineer).
 * - dailyRecords      curriculum entries, written or not (equals dailyLessons while every day is written).
 * - dailyPlanDays     the days ONE learner follows: the common core, then one path (the "180-day plan").
 * - dailyCoreDays     the common curriculum (days 1 to 90). dailyPathDays: days of each optional path. dailyPaths: how many paths.
 * - sqlQuestions, sqlTopics   graded SQL questions on Northwind and their topics. flashcards: one card per SQL question.
 * - sqlLessons, sqlLessonExercises   the free SQL course (/learn/<slug>) and its graded exercises.
 * - pythonExercises   every Python practice problem; pandasExercises and numpyExercises are subsets of it, not additions.
 * - theoryNotes = sqlNotes + trackNotes; tracks = the data engineering tracks (SQL is not one of them).
 * - mindmaps = sqlMindmaps + trackMindmaps.
 * - practiceDatabases the playground databases (Northwind + 5). labDatasets: the Phase 6 lab datasets on /datasets.
 * - caseStudies/caseTasks, debugChallenges (= debugSql + debugPython), pipelineScenarios: the Phase 6 lab.
 * - projects (Projects Lab, capstones included), projectTasks, capstones.
 * - visualNotes       every note the Visual Notes registry lists.
 */
import registry from "../content/registry.json";

export interface ContentCounts {
  v: number;
  dailyLessons: number;
  dailyRecords: number;
  dailyPlanDays: number;
  dailyCoreDays: number;
  dailyPathDays: number;
  dailyPaths: number;
  sqlQuestions: number;
  sqlTopics: number;
  sqlLessons: number;
  sqlLessonExercises: number;
  pythonExercises: number;
  pandasExercises: number;
  numpyExercises: number;
  theoryNotes: number;
  sqlNotes: number;
  trackNotes: number;
  tracks: number;
  patterns: number;
  concepts: number;
  mindmaps: number;
  sqlMindmaps: number;
  trackMindmaps: number;
  flashcards: number;
  interviewSets: number;
  scenarios: number;
  practiceDatabases: number;
  labDatasets: number;
  caseStudies: number;
  caseTasks: number;
  debugChallenges: number;
  debugSql: number;
  debugPython: number;
  pipelineScenarios: number;
  projects: number;
  projectTasks: number;
  capstones: number;
  visualNotes: number;
}

export const CONTENT_COUNTS: Readonly<ContentCounts> = registry satisfies ContentCounts;

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** "six" for 6 (up to twelve), digits above. Capitalise with `numberWord(n, true)`. */
export function numberWord(n: number, capital = false): string {
  const w = WORDS[n] ?? String(n);
  return capital ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}

const c = CONTENT_COUNTS;
/**
 * The Daily Learning plan in one line (owner decision D1): both figures, explained. Use it wherever 180 and 270 could meet.
 * "180-day plan: a 90-day common curriculum, then one 90-day path (Analyst or Engineer). 270 lessons in all."
 */
export const DAILY_PLAN_LINE = `${c.dailyPlanDays}-day plan: a ${c.dailyCoreDays}-day common curriculum, then one ${c.dailyPathDays}-day path (Analyst or Engineer). ${c.dailyLessons} lessons in all.`;
/** Short form for tight spaces such as a nav description: "180-day plan · 90-day core, then Analyst or Engineer". */
export const DAILY_PLAN_SHORT = `${c.dailyPlanDays}-day plan · ${c.dailyCoreDays}-day core, then Analyst or Engineer`;
