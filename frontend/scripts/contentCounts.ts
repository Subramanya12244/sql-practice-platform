// Counts every content category from the records themselves (files under src/site/content and public/data), for
// src/site/content/registry.json. Used by scripts/build-content-registry.ts (write / --check) and by
// src/test/contentRegistry.test.ts (drift check plus an independent recount through the app's own loaders).
//
// Rules (each count means exactly what the page that shows it means; see docs/DATAFORGE_CONTENT_COVERAGE_REPORT.md):
//   dailyLessons      curriculum days that have both a lesson file (days/<id>.md) and an exercise file (days/<id>.json)
//   dailyPlanDays     programme.totalDays: the days ONE learner follows (common core + one path)
//   dailyPathDays     days of each optional path (every path must have the same number)
//   sqlNotes          notes outside the track folders named in tracks.json; trackNotes are the notes inside them
//   sqlMindmaps       mind maps that are not a track's `mindmap` in tracks.json
//   pandas/numpy      Python exercises whose note topic is python-pandas / python-numpy (they stay in pythonExercises too)
//   capstones         projects whose dataset is a lab dataset (`dataset: ds-<slug>`)
//   visualNotes       is NOT counted here: it comes from the Visual Notes registry (see build-content-registry.ts)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SCENARIOS } from "../src/site/lib/lab/pipeline/scenarios";

export const FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = path.join(FRONTEND, "src/site");
const content = (...p: string[]) => path.join(SITE, "content", ...p);
const pub = (...p: string[]) => path.join(FRONTEND, "public", ...p);
const json = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const list = (dir: string, re: RegExp) => readdirSync(dir).filter((f) => re.test(f)).sort();
const dirs = (dir: string) => readdirSync(dir).filter((f) => statSync(path.join(dir, f)).isDirectory()).sort();
const front = (raw: string) => raw.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
const field = (raw: string, key: string) => front(raw).match(new RegExp(`^${key}:\\s*(.+)$`, "m"))?.[1].trim();

export const REGISTRY_FILE = content("registry.json");
export const REGISTRY_VERSION = 1;

/** Every field of registry.json except `v` and `visualNotes`, in the order written. */
export function countContent(): Record<string, number> {
  // Daily Learning
  const cur = json<{ programme: { totalDays: number; commonDays: number }; paths: { id: string }[]; days: { id: string; path: string }[] }>(content("daily/curriculum.json"));
  const dayFiles = readdirSync(content("daily/days"));
  const authored = cur.days.filter((d) => dayFiles.includes(`${d.id}.md`) && dayFiles.includes(`${d.id}.json`));
  const perPath = cur.paths.map((p) => cur.days.filter((d) => d.path === p.id).length);
  if (new Set(perPath).size !== 1) throw new Error(`Daily paths differ in length: ${perPath.join(", ")}`);
  const common = cur.days.filter((d) => d.path === "common").length;
  if (common !== cur.programme.commonDays) throw new Error(`commonDays ${cur.programme.commonDays} but ${common} common days`);
  if (common + perPath[0] !== cur.programme.totalDays) throw new Error("common + one path != programme.totalDays");

  // SQL
  const index = json<unknown[]>(pub("data/index.json"));
  const topics = json<unknown[]>(pub("data/topics.json"));
  const lessons = list(content("lessons"), /\.md$/);
  const lessonExercises = lessons.reduce((s, f) => s + (readFileSync(content("lessons", f), "utf8").match(/^```exercise\s*$/gm)?.length ?? 0), 0);

  // Python
  const py = list(content("python"), /\.md$/).map((f) => readFileSync(content("python", f), "utf8"));
  const pyTopic = (t: string) => py.filter((raw) => field(raw, "topic") === t).length;

  // Theory notes and tracks
  const tracks = json<{ tracks: { id: string; mindmap?: string }[] }>(content("tracks.json")).tracks;
  const trackIds = new Set(tracks.map((t) => t.id));
  let sqlNotes = 0;
  let trackNotes = 0;
  for (const d of dirs(content("notes"))) {
    const n = list(content("notes", d), /\.md$/).length;
    if (trackIds.has(d)) trackNotes += n;
    else sqlNotes += n;
  }

  // Mind maps
  const maps = list(content("mindmaps"), /\.json$/).map((f) => f.replace(/\.json$/, ""));
  const trackMaps = new Set(tracks.map((t) => t.mindmap).filter((m): m is string => !!m));
  const missingMap = [...trackMaps].filter((m) => !maps.includes(m));
  if (missingMap.length) throw new Error(`tracks.json names missing mind maps: ${missingMap.join(", ")}`);

  // Practice databases (playground): Northwind + public/data/datasets/index.json
  const practiceDbs = json<unknown[]>(pub("data/datasets/index.json")).length + (existsSync(pub("data/northwind.sql")) ? 1 : 0);

  // Phase 6 lab
  const cases = list(content("cases"), /\.json$/).map((f) => json<{ tasks: unknown[] }>(content("cases", f)));
  const debug = list(content("debug"), /^(py|sql)-.*\.json$/);

  // Projects
  const projects = list(content("projects"), /\.md$/).map((f) => readFileSync(content("projects", f), "utf8"));
  const projectTasks = projects.reduce((s, raw) => s + (raw.match(/^```task\s*$/gm)?.length ?? 0), 0);

  return {
    dailyLessons: authored.length,
    dailyRecords: cur.days.length,
    dailyPlanDays: cur.programme.totalDays,
    dailyCoreDays: cur.programme.commonDays,
    dailyPathDays: perPath[0],
    dailyPaths: cur.paths.length,
    sqlQuestions: index.length,
    sqlTopics: topics.length,
    sqlLessons: lessons.length,
    sqlLessonExercises: lessonExercises,
    pythonExercises: py.length,
    pandasExercises: pyTopic("python-pandas"),
    numpyExercises: pyTopic("python-numpy"),
    theoryNotes: sqlNotes + trackNotes,
    sqlNotes,
    trackNotes,
    tracks: tracks.length,
    patterns: list(content("patterns"), /\.md$/).length,
    concepts: list(content("concepts"), /\.md$/).length,
    mindmaps: maps.length,
    sqlMindmaps: maps.filter((m) => !trackMaps.has(m)).length,
    trackMindmaps: maps.filter((m) => trackMaps.has(m)).length,
    flashcards: index.length,
    interviewSets: list(content("sets"), /\.md$/).length,
    scenarios: list(content("scenarios"), /\.md$/).length,
    practiceDatabases: practiceDbs,
    labDatasets: dirs(content("datasets")).filter((d) => existsSync(content("datasets", d, "dataset.json"))).length,
    caseStudies: cases.length,
    caseTasks: cases.reduce((s, c) => s + c.tasks.length, 0),
    debugChallenges: debug.length,
    debugSql: debug.filter((f) => f.startsWith("sql-")).length,
    debugPython: debug.filter((f) => f.startsWith("py-")).length,
    pipelineScenarios: SCENARIOS.length,
    projects: projects.length,
    projectTasks,
    capstones: projects.filter((raw) => /^ds-/.test(field(raw, "dataset") ?? "")).length,
  };
}
