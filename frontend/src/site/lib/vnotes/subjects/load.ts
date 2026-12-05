/**
 * Subject catalogue (Agent B), imported lazily by providers/subjects.ts on load() only.
 * Reads the catalogue with the loaders the app already uses (SSR and browser alike): questions/topics via lib/data,
 * Python exercise front matter via lib/pyExercises (no solutions), concept guides via lib/content, theory notes via
 * lib/learning, learning paths via lib/learnPaths. Exercise subjects come from Agent C's `pySubjectOf`.
 */
import { loadIndex, loadTopics } from "../../data";
import { getExerciseStage, loadExerciseIndex, PY_STAGES } from "../../pyExercises";
import { PY_CATEGORIES, PY_SKILLS } from "../../pyPractice";
import { loadAllGuides } from "../../content";
import { loadNoteIndex, NOTE_CATEGORIES } from "../../learning";
import { LEARN_PATHS } from "../../learnPaths";
import { PHASE_BY_ID } from "../../daily";
import { pySubjectOf } from "../providers/python";
import type { SubjectCatalog } from "./build";

export async function loadSubjectCatalog(): Promise<SubjectCatalog> {
  const [questions, topics, exercises, guides, notes] = await Promise.all([loadIndex(), loadTopics(), loadExerciseIndex(), loadAllGuides(), loadNoteIndex()]);
  return {
    questions: questions.map((q) => ({ number: q.number, slug: q.slug, title: q.title, topic: q.topic, topicLabel: q.topicLabel, difficulty: q.difficulty, concepts: q.concepts })),
    topics,
    exercises: exercises.map((e) => ({
      slug: e.slug, title: e.title, difficulty: e.difficulty, category: e.category, topic: e.topic, skill: e.skill, concepts: e.concepts, code: e.code,
      stage: getExerciseStage(e), subject: pySubjectOf(e),
    })),
    guides: guides.map((g) => ({ slug: g.slug, title: g.title, questions: g.questions })),
    notes: notes.map((n) => ({ slug: n.slug, title: n.title, category: n.category, questions: n.questions })),
    paths: LEARN_PATHS.map((p) => ({
      id: p.id, title: p.title, subject: p.subject, noteCategories: p.noteCategories, practice: p.practice,
      phases: p.phases.map((id) => PHASE_BY_ID.get(id)).filter((x): x is NonNullable<typeof x> => !!x).map((ph) => ({ id: ph.id, title: ph.title, firstDay: ph.firstDay, lastDay: ph.lastDay, summary: ph.summary })),
    })),
    stages: Object.fromEntries(PY_STAGES.map((s) => [s.stage, s.name])),
    categories: PY_CATEGORIES.map((c) => ({ slug: c.slug, label: c.label, short: c.short })),
    skills: PY_SKILLS,
    noteCategoryLabels: Object.fromEntries(NOTE_CATEGORIES.map((c) => [c.slug, c.label])),
  };
}
