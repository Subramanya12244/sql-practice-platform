/** Theory notes (content/notes/<category>/<slug>.md) → `note:<slug>` concept entries at /notes/<slug>. */
import type { NoteMeta } from "../../learning";
import type { LibraryEntry } from "../types";
import { normalizeDifficulty, subjectOfNote } from "../subjects";
import { clip, entry, slugWords, src } from "./common";

export function adaptTheoryNotes(notes: readonly NoteMeta[], categoryLabel: Readonly<Record<string, string>>): LibraryEntry[] {
  const out: LibraryEntry[] = [];
  for (const n of notes) {
    const subject = subjectOfNote(n.slug, n.category);
    if (!subject) continue;
    const label = categoryLabel[n.category] ?? n.category;
    out.push(entry({
      id: `note:${n.slug}`,
      kind: "concept",
      title: n.title,
      subject,
      category: label,
      difficulty: normalizeDifficulty(n.difficulty),
      summary: clip(n.description),
      keywords: [slugWords(n.slug)],
      tags: [label, "theory note"],
      prerequisites: n.prerequisites.map((s) => `note:${s}`),
      related: [...n.related.map((s) => `note:${s}`), ...n.guides.map((g) => `guide:${g}`), ...n.patterns.map((p) => `pattern:${p}`)],
      estMinutes: n.minutes,
      source: src("theory-note", n.slug, `/notes/${n.slug}`),
      // Read state lives in progress.read[slug] (written only by the note page). The library reads it, never writes it.
      progressKey: `note:${n.slug}`,
    }));
  }
  return out;
}
