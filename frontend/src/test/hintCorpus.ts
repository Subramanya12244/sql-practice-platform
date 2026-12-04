/**
 * The real hint corpus, as the learner sees it: SQL questions and Python exercises converted by the shared sources with their
 * authored enrichment merged, and the guided Daily exercises. Used by siteHintQuality.test.ts and scripts/qa/hint-quality-report.ts.
 * Loads from the repository files only (no network). Works under vitest and vite-node (both support import.meta.glob).
 */
import type { Question, SchemaTable } from "../site/types";
import type { DayExtras } from "../site/lib/daily";
import { DAY_BY_ID } from "../site/lib/daily";
import { loadAllExercises } from "../site/lib/pyExercises";
import { loadAllProjects } from "../site/lib/projects";
import { dailyExerciseToExercise, mergeEnrichment, pythonExerciseToExercise, sqlQuestionToExercise } from "../site/workspace/sources";
import type { EnrichmentFile } from "../site/workspace/sources";
import type { ExerciseDef, ExerciseEnrichment } from "../site/workspace/types";

const questions = Object.values(import.meta.glob<Question>("../../public/data/q/*.json", { eager: true, import: "default" }));
const dailyDays = Object.values(import.meta.glob<DayExtras>("../site/content/daily/days/*.json", { eager: true, import: "default" }));
const enrichFiles = Object.values(import.meta.glob<EnrichmentFile>("../site/content/workspace/enrichment/*.json", { eager: true, import: "default" }));

export interface HintCorpus {
  sql: ExerciseDef[];
  python: ExerciseDef[];
  /** Guided Daily exercises (independent ones have no hints by policy and are counted separately). */
  daily: ExerciseDef[];
  /** Independent exercises that run in a browser engine (no hints by policy), and written ones (self-assessed) per section. */
  dailyIndependent: number;
  dailyWrittenGuided: number;
  dailyWrittenIndependent: number;
  enrichedIds: Set<string>;
  all: ExerciseDef[];
}

let cache: Promise<HintCorpus> | null = null;

export function loadHintCorpus(): Promise<HintCorpus> {
  cache ??= (async () => {
    const enrich = new Map<string, ExerciseEnrichment>();
    for (const f of enrichFiles) for (const [id, e] of Object.entries(f.items ?? {})) enrich.set(id, e);
    const m = (ex: ExerciseDef) => mergeEnrichment(ex, enrich.get(ex.id));
    const sql = questions.sort((a, b) => a.number - b.number).map((q) => m(sqlQuestionToExercise(q, { schema: [] as SchemaTable[] })));
    const python = (await loadAllExercises()).map((e) => m(pythonExerciseToExercise(e)));
    const daily: ExerciseDef[] = [];
    let independent = 0, writtenG = 0, writtenI = 0;
    for (const d of dailyDays.sort((a, b) => a.id.localeCompare(b.id))) {
      const meta = DAY_BY_ID.get(d.id);
      const info = { title: meta?.title, topics: meta?.topics, phase: meta?.phase };
      for (const e of d.guided ?? []) { const x = dailyExerciseToExercise(d.id, e, info, "guided"); if (x) daily.push(m(x)); else writtenG++; }
      for (const e of d.independent ?? []) { if (e.kind === "written") writtenI++; else independent++; }
    }
    const all = [...sql, ...python, ...daily];
    return { sql, python, daily, dailyIndependent: independent, dailyWrittenGuided: writtenG, dailyWrittenIndependent: writtenI, enrichedIds: new Set(enrich.keys()), all };
  })();
  return cache;
}

export interface ProjectsSummary { projects: number; tasks: number; byType: Record<string, number>; withSolution: number; withHints: number; withExplanation: number; decisionWithWhy: number }

/** What the Projects Lab tasks carry. Tasks have no hint field at all (the model has none), so `withHints` is structurally 0. */
export async function projectsSummary(): Promise<ProjectsSummary> {
  const projects = await loadAllProjects();
  const byType: Record<string, number> = {};
  let withSolution = 0, withExplanation = 0, decisionWithWhy = 0, tasks = 0;
  for (const p of projects) {
    for (const t of p.tasks) {
      tasks++;
      byType[t.type] = (byType[t.type] ?? 0) + 1;
      if ((t.type === "sql" || t.type === "python") && t.solution?.trim()) withSolution++;
      if (t.type === "python" && t.explanation?.trim()) withExplanation++;
      if (t.type === "decision" && t.why.length > 0 && t.why.every((w) => w?.trim())) decisionWithWhy++;
    }
  }
  return { projects: projects.length, tasks, byType, withSolution, withHints: 0, withExplanation, decisionWithWhy };
}
