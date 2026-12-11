/**
 * Knowledge Library concept notes (content/klib/<subject>/<id>.ts) → `klib:<id>` at /knowledge-library/<subject>/<id>.
 * Only `status: "published"` notes become entries; drafts are invisible everywhere (index, prerender, search).
 */
import type { ConceptNote, LibraryEntry } from "../types";
import { entry, src } from "./common";

export const conceptHref = (n: Pick<ConceptNote, "subject" | "id">) => `/knowledge-library/${n.subject}/${n.id}`;

export function adaptConceptNotes(notes: readonly ConceptNote[]): LibraryEntry[] {
  return notes.filter((n) => n.status === "published").map((n) => entry({
    id: `klib:${n.id}`,
    kind: "concept",
    title: n.title,
    subject: n.subject,
    category: n.category,
    difficulty: n.difficulty,
    summary: n.summary,
    keywords: n.keywords,
    tags: [...n.tags, "concept note"],
    topics: [...n.topics],
    prerequisites: n.prerequisites,
    related: [...n.related, ...n.deeperReading.map((d) => d.entryId)],
    estMinutes: n.estMinutes,
    source: src("klib", n.id, conceptHref(n)),
    progressKey: `klib:${n.id}`,
  }));
}
