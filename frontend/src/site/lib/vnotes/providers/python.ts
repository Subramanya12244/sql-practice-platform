/**
 * Python problem notes provider (Agent C). One note per exercise (170; subject python / pandas / numpy / data-engineering).
 * list(): precomputed metadata (content/vnotes/problems/py-meta.json), kept equal to metaOf(build) by
 *   src/test/vnotesProblemsPython.test.ts, so the hub does not load 170 exercise files.
 * load(slug): that one exercise file, REDACTED (redactExercise, PY-015) → buildPythonNote(exercise, null): no reference
 *   solution, hidden tests or explanation can reach the prerendered HTML.
 * loadPythonNoteWithSolution(slug): browser only, for the viewer/PDF after the learner reveals or solves: the full task from
 *   loadExerciseTask (the exercise's own lazy chunk) + the precomputed CPython trace → buildPythonNote(exercise, task, { trace }).
 */
import type { NoteMeta, NoteProvider, VisualNote } from "../types";
import { loadExerciseTask, parseExercise, redactExercise, type PyExercise } from "../../pyExercises";
import { buildPythonNote, type PyTrace } from "../problems/pyNote";
import meta from "../../../content/vnotes/problems/py-meta.json";

export { buildPythonNote, pySubjectOf } from "../problems/pyNote";
export type { PyNoteExtras, PyTrace } from "../problems/pyNote";

const files = import.meta.glob("../../../content/python/*.md", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;
const fileOf = (slug: string) => files[`../../../content/python/${slug}.md`];

/** The exercise without its solution, hidden tests and explanation; null when the slug is unknown. */
export async function loadRedactedExercise(slug: string): Promise<PyExercise | null> {
  const load = /^[a-z0-9-]+$/.test(slug) ? fileOf(slug) : undefined;
  return load ? redactExercise(parseExercise(await load(), slug)) : null;
}

/** CPython execution trace of the reference solution (solution material: only for the with-solution note). */
export async function loadPythonTrace(slug: string): Promise<PyTrace | null> {
  const mod = (await import("../../../content/vnotes/problems/py-traces.json")) as unknown as { default?: { traces: Record<string, PyTrace> }; traces?: Record<string, PyTrace> };
  return (mod.default ?? mod).traces?.[slug] ?? null;
}

export async function loadPythonNote(slug: string): Promise<VisualNote | null> {
  const ex = await loadRedactedExercise(slug);
  return ex ? buildPythonNote(ex, null) : null;
}

/** Browser only (the full task must never be part of prerendered HTML). */
export async function loadPythonNoteWithSolution(slug: string): Promise<VisualNote | null> {
  const ex = await loadRedactedExercise(slug);
  if (!ex) return null;
  const [task, trace] = await Promise.all([loadExerciseTask(slug), loadPythonTrace(slug)]);
  return buildPythonNote(ex, task, { trace });
}

export const pythonProvider: NoteProvider = {
  kind: "python",
  list: async () => meta as NoteMeta[],
  load: loadPythonNote,
};
