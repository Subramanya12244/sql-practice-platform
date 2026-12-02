// @vitest-environment node
/** DL-017: the Learn hub shows practice evidence next to lesson progress and its button follows its own reason text. */
import { beforeAll, describe, expect, it } from "vitest";
import { loadLessonSummaries } from "../site/lib/content";
import { loadAllMaps, loadNoteIndex, loadPatternIndex } from "../site/lib/learning";
import { loadExerciseIndex } from "../site/lib/pyExercises";
import { loadAllProjects, loadProjectIndex, type ProjectMeta } from "../site/lib/projects";
import type { Task } from "../site/lib/tasks";
import type { LessonSummary } from "../site/types";
import type { DailyState } from "../site/lib/dailyProgress";
import { buildTopics, mapIndex, toLite, type TopicLite } from "../site/lib/learnTopics";
import { pathById, pathModel, type PathContext } from "../site/lib/learnPaths";
import { pathProgressLabel } from "../site/components/learn/PathCards";

let topics: TopicLite[];
let lessons: LessonSummary[];
let projects: ProjectMeta[];
let projectTasks: { slug: string; tasks: Task[] }[];

beforeAll(async () => {
  const notes = await loadNoteIndex();
  topics = buildTopics({ notes, patterns: await loadPatternIndex(), mapsByNote: mapIndex(await loadAllMaps()), exercises: await loadExerciseIndex() }).map(toLite);
  lessons = await loadLessonSummaries();
  projects = await loadProjectIndex();
  projectTasks = (await loadAllProjects()).map((p) => ({ slug: p.slug, tasks: p.tasks }));
});

const solved = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, { attempts: 1, solvedAt: "2026-11-10T10:00:00Z", practiced: true }]));
const ctx = (daily: DailyState = { days: {} }, progress: PathContext["progress"] = { read: {}, questions: {}, lessons: {} }): PathContext => ({
  daily, progress, masteredIds: new Set(), topics, lessons, projects, projectTasks, projectProgress: () => ({ tasks: {}, checklist: {} }),
  practiceTotals: { sql: 150, python: 120 },
});

describe("a path counts practice as evidence", () => {
  it("is started, with the evidence, when the learner solved questions of its subject", () => {
    const m = pathModel(pathById("sql-developer")!, ctx({ days: {} }, { read: {}, questions: solved(10), lessons: {} }));
    expect(m.done).toBe(0);
    expect(m.started).toBe(true);
    expect(m.practice).toEqual({ label: "questions solved", value: 10, max: 150 });
  });
  it("says lessons are not started and practice is 10 solved", () => {
    const m = pathModel(pathById("sql-developer")!, ctx({ days: {} }, { read: {}, questions: solved(10), lessons: {} }));
    expect(pathProgressLabel(m)).toBe("Lessons: not started. Practice: 10 solved.");
  });
  it("shows Python practice on the Python path", () => {
    const m = pathModel(pathById("python-for-data")!, ctx({ days: {} }, { read: {}, questions: {}, lessons: { "py:a": "2026-11-10T10:00:00Z", "py:b": "2026-11-10T10:00:00Z", "daily:d001#g1": "x", "lesson#0": "x" } }));
    expect(m.practice).toEqual({ label: "exercises passed", value: 2, max: 120 });
    expect(m.started).toBe(true);
  });
  it("a learner with no practice and no lessons is still not started", () => {
    const m = pathModel(pathById("sql-developer")!, ctx());
    expect(m.started).toBe(false);
    expect(m.practice?.value ?? 0).toBe(0);
    expect(pathProgressLabel(m)).toBe("Not started");
  });
  it("keeps the lesson sentence and appends the practice when lessons are done", () => {
    const first = pathModel(pathById("sql-developer")!, ctx()).stages[0].days[0].id;
    const m = pathModel(pathById("sql-developer")!, ctx({ days: { [first]: { completedAt: "2026-11-10T10:00:00Z" } } }, { read: {}, questions: solved(3), lessons: {} }));
    expect(pathProgressLabel(m)).toMatch(/^1 of \d+ lessons completed · Practice: 3 solved$/);
  });
});

describe("the next-lesson button follows the reason text", () => {
  it("says Continue (resume) when the reason says the lesson was started, even for a core lesson of a branch path", () => {
    const m = pathModel(pathById("data-analyst")!, ctx({ days: { d003: { theory: "2026-11-10T10:00:00Z", lastVisit: "2026-11-10T10:00:00Z" }, d001: { completedAt: "x" }, d002: { completedAt: "x" } } }));
    expect(m.next?.reason).toMatch(/started this lesson/);
    expect(m.next?.resume).toBe(true);
  });
  it("is not a resume for a lesson with no activity", () => {
    const m = pathModel(pathById("data-analyst")!, ctx());
    expect(m.next?.resume).toBe(false);
  });
});
