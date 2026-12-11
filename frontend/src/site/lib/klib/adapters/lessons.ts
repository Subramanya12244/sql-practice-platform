/** SQL course lessons (content/lessons/NN-<slug>.md) → `lesson:<slug>` at /learn/<slug>. The previous lesson is the prerequisite. */
import type { LessonSummary } from "../../../types";
import type { LibraryEntry } from "../types";
import { normalizeDifficulty } from "../subjects";
import { clip, entry, slugWords, src } from "./common";

export function adaptLessons(lessons: readonly LessonSummary[]): LibraryEntry[] {
  const sorted = [...lessons].sort((a, b) => a.order - b.order);
  return sorted.map((l, i) => entry({
    id: `lesson:${l.slug}`,
    kind: "concept",
    title: l.title,
    subject: "sql",
    category: "SQL course",
    difficulty: normalizeDifficulty(l.level),
    summary: clip(l.description),
    keywords: [slugWords(l.slug)],
    tags: ["sql course", "interactive lesson"],
    prerequisites: i > 0 ? [`lesson:${sorted[i - 1].slug}`] : [],
    source: src("lesson", l.slug, `/learn/${l.slug}`),
  }));
}
