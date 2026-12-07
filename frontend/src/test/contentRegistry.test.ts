// @vitest-environment node
// The content registry (src/site/content/registry.json, read by lib/contentRegistry.ts) must equal a fresh count of the
// records, so no displayed count can drift. Regenerate with `npx vite-node scripts/build-content-registry.ts`.
// The second block recounts every field again through the app's own loaders (the ones the pages use), independently of
// the generator's file rules, so a wrong rule in scripts/contentCounts.ts fails here too.
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { buildRegistry, registryText } from "../../scripts/contentRegistryBuild";
import { REGISTRY_FILE } from "../../scripts/contentCounts";
import { CONTENT_COUNTS, DAILY_PLAN_LINE, DAILY_PLAN_SHORT, numberWord } from "../site/lib/contentRegistry";
import { setJsonFetcher, loadIndex, loadTopics } from "../site/lib/data";
import { AUTHORED_IDS, BRANCH_DAYS, COMMON_DAYS, CURRICULUM, PATHS, sequenceFor } from "../site/lib/daily";
import { guideSlugs, loadAllSets, loadLessonSummaries } from "../site/lib/content";
import { loadAllExercises } from "../site/lib/pyExercises";
import { NOTE_CATEGORIES, loadAllMaps, loadAllNotes, loadAllPatterns } from "../site/lib/learning";
import { TRACKS } from "../site/lib/tracks";
import { loadAllScenarios } from "../site/lib/scenarios";
import { datasetSlugs } from "../site/lib/lab/datasets/loader";
import { caseIds, debugIds, loadCase } from "../site/lib/lab/content";
import { SCENARIOS } from "../site/lib/lab/pipeline/scenarios";
import { labDatasetSlug, loadAllProjects } from "../site/lib/projects";
import { listNotes } from "../site/lib/vnotes/registry";

const FRONTEND = path.resolve(__dirname, "../..");

beforeAll(() => {
  setJsonFetcher(async (p) => JSON.parse(await readFile(path.join(FRONTEND, "public", p), "utf8")));
});

describe("content registry", () => {
  it("registry.json equals a fresh build (run `npx vite-node scripts/build-content-registry.ts` when this fails)", async () => {
    expect(readFileSync(REGISTRY_FILE, "utf8")).toBe(registryText(await buildRegistry()));
  });

  it("CONTENT_COUNTS is the committed file and stays small enough for the entry bundle", () => {
    const raw = readFileSync(REGISTRY_FILE, "utf8");
    expect(CONTENT_COUNTS).toEqual(JSON.parse(raw));
    expect(raw.length).toBeLessThan(1500);
    for (const [k, v] of Object.entries(CONTENT_COUNTS)) expect(Number.isInteger(v) && v >= 0, k).toBe(true);
  });

  it("the Daily plan line explains 180 and 270 with the real numbers", () => {
    expect(DAILY_PLAN_LINE).toBe("180-day plan: a 90-day common curriculum, then one 90-day path (Analyst or Engineer). 270 lessons in all.");
    expect(DAILY_PLAN_SHORT).toBe("180-day plan · 90-day core, then Analyst or Engineer");
    expect(numberWord(6, true)).toBe("Six");
    expect(numberWord(7)).toBe("seven");
    expect(numberWord(150)).toBe("150");
  });
});

describe("independent recount through the app's loaders", () => {
  const c = CONTENT_COUNTS;

  it("Daily Learning", () => {
    expect(c.dailyLessons).toBe(CURRICULUM.days.filter((d) => AUTHORED_IDS.has(d.id)).length);
    expect(c.dailyRecords).toBe(CURRICULUM.days.length);
    expect(c.dailyCoreDays).toBe(COMMON_DAYS.length);
    expect(c.dailyPaths).toBe(PATHS.length);
    for (const p of PATHS) {
      expect(BRANCH_DAYS[p.id].length).toBe(c.dailyPathDays);
      expect(sequenceFor(p.id).length).toBe(c.dailyPlanDays);
    }
    expect(c.dailyCoreDays + c.dailyPaths * c.dailyPathDays).toBe(c.dailyRecords);
  });

  it("SQL questions, topics, course and flashcards", async () => {
    const index = await loadIndex();
    expect(c.sqlQuestions).toBe(index.length);
    expect(c.flashcards).toBe(index.length);
    expect(c.sqlTopics).toBe((await loadTopics()).length);
    const lessons = await loadLessonSummaries();
    expect(c.sqlLessons).toBe(lessons.length);
    expect(c.sqlLessonExercises).toBe(lessons.reduce((s, l) => s + l.exercises, 0));
  });

  it("Python, pandas and NumPy", async () => {
    const ex = await loadAllExercises();
    expect(c.pythonExercises).toBe(ex.length);
    expect(c.pandasExercises).toBe(ex.filter((e) => e.topic === "python-pandas").length);
    expect(c.numpyExercises).toBe(ex.filter((e) => e.topic === "python-numpy").length);
  });

  it("theory notes, tracks, patterns, concepts and mind maps", async () => {
    const notes = await loadAllNotes();
    const group = new Map(NOTE_CATEGORIES.map((k) => [k.slug, k.group]));
    expect(c.theoryNotes).toBe(notes.length);
    expect(c.sqlNotes).toBe(notes.filter((n) => group.get(n.category) === "sql").length);
    expect(c.trackNotes).toBe(notes.filter((n) => group.get(n.category) === "de").length);
    expect(c.tracks).toBe(TRACKS.length);
    expect(c.patterns).toBe((await loadAllPatterns()).length);
    expect(c.concepts).toBe(guideSlugs().length);
    const maps = await loadAllMaps();
    const trackMaps = new Set(TRACKS.map((t) => t.mindmap));
    expect(c.mindmaps).toBe(maps.length);
    expect(c.trackMindmaps).toBe(maps.filter((m) => trackMaps.has(m.slug)).length);
    expect(c.sqlMindmaps).toBe(maps.filter((m) => !trackMaps.has(m.slug)).length);
  });

  it("interview sets and scenarios", async () => {
    expect(c.interviewSets).toBe((await loadAllSets()).length);
    expect(c.scenarios).toBe((await loadAllScenarios()).length);
  });

  it("practice databases and lab datasets are two different families", () => {
    const builtin = JSON.parse(readFileSync(path.join(FRONTEND, "public/data/datasets/index.json"), "utf8")) as unknown[];
    expect(c.practiceDatabases).toBe(builtin.length + 1); // + Northwind
    expect(c.labDatasets).toBe(datasetSlugs().length);
  });

  it("Phase 6 lab: cases, debugging challenges, pipeline", async () => {
    const ids = caseIds();
    expect(c.caseStudies).toBe(ids.length);
    const cases = await Promise.all(ids.map((id) => loadCase(id)));
    expect(c.caseTasks).toBe(cases.reduce((s, k) => s + k.tasks.length, 0));
    const debug = debugIds();
    expect(c.debugChallenges).toBe(debug.length);
    expect(c.debugSql + c.debugPython).toBe(c.debugChallenges);
    expect(c.pipelineScenarios).toBe(SCENARIOS.length);
  });

  it("Projects Lab", async () => {
    const projects = await loadAllProjects();
    expect(c.projects).toBe(projects.length);
    expect(c.projectTasks).toBe(projects.reduce((s, p) => s + p.tasks.length, 0));
    expect(c.capstones).toBe(projects.filter((p) => labDatasetSlug(p.dataset)).length);
  });

  it("Visual Notes", async () => {
    expect(c.visualNotes).toBe((await listNotes()).length);
  });
});
