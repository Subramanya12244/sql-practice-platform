/**
 * Teaching content layered over converted exercises by id. Files live in content/workspace/enrichment/*.json:
 *   { "version": 1, "items": { "<exercise id>": ExerciseEnrichment } }
 * They are loaded lazily (one chunk per file) and merged by `enrichExercise`. Enrichment never touches grading data
 * (validation, starterCode, solution.code), so an exercise grades the same with or without it.
 */
import type { DebugNote, ExerciseDef, ExerciseEnrichment, Hint } from "../types";
import { leaksSolution } from "./hintMap";

const files = import.meta.glob("../../content/workspace/enrichment/*.json") as Record<string, () => Promise<{ default: EnrichmentFile }>>;

export interface EnrichmentFile { version: 1; items: Record<string, ExerciseEnrichment> }

/**
 * Exercise ids carry their domain before the colon ("sql:q01-…", "py:…", "daily:d065#i1"), and every enrichment file holds
 * items of one domain, named by its prefix (sql-*.json, py-*.json / python-*.json, daily-*.json). So an exercise only needs
 * the files of its own domain: a SQL question page no longer downloads the Python, pandas and NumPy chunks (sqlviz audit F-05).
 * A file whose name has no known prefix belongs to every domain, so a new file is never silently skipped.
 * src/test/siteWorkspaceEnrichmentLazy.test.ts checks that every item sits in a file of its own domain.
 */
export function enrichmentFileDomain(path: string): string | null {
  const name = path.slice(path.lastIndexOf("/") + 1);
  if (name.startsWith("sql-")) return "sql";
  if (name.startsWith("py-") || name.startsWith("python-")) return "py";
  if (name.startsWith("daily-")) return "daily";
  return null;
}
export const exerciseDomain = (id: string): string | null => (id.includes(":") ? id.slice(0, id.indexOf(":")) : null);

const ALL = "*";
const cache = new Map<string, Promise<Map<string, ExerciseEnrichment>>>();

/**
 * Enrichment items by exercise id. With a domain, only that domain's files (and files of no known domain) are loaded; without
 * one, every file is. Cached per domain. A malformed file is skipped, never fatal.
 */
export function loadEnrichment(domain?: string | null): Promise<Map<string, ExerciseEnrichment>> {
  const key = domain ?? ALL;
  let hit = cache.get(key);
  if (!hit) {
    hit = (async () => {
      const map = new Map<string, ExerciseEnrichment>();
      const wanted = Object.entries(files).filter(([path]) => {
        const d = enrichmentFileDomain(path);
        return key === ALL || d === null || d === key;
      });
      await Promise.all(wanted.map(async ([, load]) => {
        try {
          const f = (await load()).default;
          if (f?.version === 1 && f.items) for (const [id, e] of Object.entries(f.items)) map.set(id, e);
        } catch { /* skip */ }
      }));
      return map;
    })();
    cache.set(key, hit);
  }
  return hit;
}

export function resetEnrichmentCache() { cache.clear(); }

const DEBUG_CATEGORIES = new Set([
  "syntax", "join", "filter", "grouping", "aggregation", "null", "window", "performance", "types", "variables", "control-flow",
  "functions", "runtime", "indexing", "filtering", "missing-data", "shape", "broadcasting", "axis", "matmul", "transformation",
]);

/** Problems with one enrichment item. Empty when it is fit to merge. Used by the merge and by the content tests. */
export function enrichmentProblems(id: string, e: ExerciseEnrichment, base?: ExerciseDef): string[] {
  const out: string[] = [];
  const seen = new Set<number>();
  for (const h of e.hints ?? []) {
    if (![1, 2, 3, 4].includes(h.level)) out.push(`${id}: hint level ${h.level} is not 1 to 4`);
    if (seen.has(h.level)) out.push(`${id}: duplicate hint level ${h.level}`);
    seen.add(h.level);
    if (!h.body?.trim()) out.push(`${id}: empty hint ${h.level}`);
    if (base?.solution?.code && leaksSolution(h.body ?? "", base.solution.code)) out.push(`${id}: hint ${h.level} contains the full solution`);
  }
  for (const d of e.debugging ?? []) {
    if (!DEBUG_CATEGORIES.has(d.category)) out.push(`${id}: unknown debugging category "${d.category}"`);
    if (!d.symptom?.trim() || !d.cause?.trim() || !d.fix?.trim()) out.push(`${id}: debugging note "${d.category}" is incomplete`);
    if (base?.solution?.code && leaksSolution(d.fix ?? "", base.solution.code)) out.push(`${id}: debugging fix contains the full solution`);
  }
  for (const a of e.alternatives ?? []) {
    if (!a.title?.trim() || !a.code?.trim()) out.push(`${id}: alternative is incomplete`);
    if (a.note !== undefined && !a.note.trim()) out.push(`${id}: alternative "${a.title}" has an empty note`);
  }
  return out;
}

const nonEmpty = <T>(a: T[] | undefined): a is T[] => !!a && a.length > 0;

/** Merge enrichment into an exercise. Items with problems are ignored whole. Grading fields are never changed. */
export function mergeEnrichment(ex: ExerciseDef, e: ExerciseEnrichment | undefined): ExerciseDef {
  if (!e || enrichmentProblems(ex.id, e, ex).length > 0) return ex;
  const hints: Hint[] = nonEmpty(e.hints)
    ? [...ex.hints.filter((h) => !e.hints!.some((n) => n.level === h.level)), ...e.hints].sort((a, b) => a.level - b.level)
    : ex.hints;
  const alternatives = nonEmpty(e.alternatives) ? [...(ex.solution?.alternatives ?? []), ...e.alternatives] : ex.solution?.alternatives;
  const solution = ex.solution
    ? { ...ex.solution, explanation: ex.solution.explanation?.trim() ? ex.solution.explanation : e.explanation ?? ex.solution.explanation, ...(alternatives ? { alternatives } : {}) }
    : ex.solution;
  return {
    ...ex,
    hints,
    solution,
    ...(nonEmpty<DebugNote>(e.debugging) ? { debugging: e.debugging } : {}),
    ...(nonEmpty(e.constraints) ? { constraints: e.constraints } : {}),
    ...(e.realWorld?.trim() ? { realWorld: e.realWorld } : {}),
    ...(nonEmpty(e.prerequisites) ? { prerequisites: e.prerequisites } : {}),
    ...(nonEmpty(e.commonMistakes) ? { commonMistakes: e.commonMistakes } : {}),
    ...(e.complexity ? { complexity: e.complexity } : {}),
    ...(e.interviewRelevance?.trim() ? { interviewRelevance: e.interviewRelevance } : {}),
  };
}

export async function enrichExercise(ex: ExerciseDef): Promise<ExerciseDef> {
  return mergeEnrichment(ex, (await loadEnrichment(exerciseDomain(ex.id))).get(ex.id));
}
