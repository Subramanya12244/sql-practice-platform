/**
 * Visual Notes (lib/vnotes registry metas) → `vn:<kind>:<key>` at /visual-notes/<kind>/<key>.
 * Library kinds: dataset notes → "dataset", subject maps → "visual", SQL/Python problem notes → "problem" (exercise-specific,
 * never mixed with theory). Only notes whose validation status is `complete` are listed.
 */
import type { NoteMeta } from "../../vnotes/types";
import type { LibraryEntry, LibraryKind } from "../types";
import { VNOTE_SUBJECT_TO_KLIB, normalizeDifficulty } from "../subjects";
import { clip, entry, src } from "./common";

// D guest edit (klib): NoteKind gained "concept" (concept notes, never listed by the vnotes registry); entries keep tsc green.
const KIND: Partial<Record<string, LibraryKind>> = { dataset: "dataset", subject: "visual", sql: "problem", python: "problem", concept: "concept" };
const CATEGORY: Partial<Record<string, string>> = { dataset: "Datasets", subject: "Subject maps", sql: "SQL problems", python: "Python problems", concept: "Concept notes" };

export function adaptVisualNotes(metas: readonly NoteMeta[]): LibraryEntry[] {
  const datasetIds = new Set(metas.filter((m) => m.kind === "dataset").map((m) => m.id));
  // Only the four listed kinds (a library concept note rendered as a Visual Note is already a `klib:` entry).
  return metas.filter((m) => m.status === "complete" && KIND[m.kind] && (VNOTE_SUBJECT_TO_KLIB as Record<string, string>)[m.subject]).map((m) => {
    const datasetNote = m.kind !== "dataset" && m.datasetId && datasetIds.has(`dataset:${m.datasetId}`) ? [`vn:dataset:${m.datasetId}`] : [];
    return entry({
      id: `vn:${m.id}`,
      kind: KIND[m.kind]!,
      title: m.title,
      subject: (VNOTE_SUBJECT_TO_KLIB as Record<string, LibraryEntry["subject"]>)[m.subject],
      category: m.kind === "sql" || m.kind === "python" ? (m.topic ? `${CATEGORY[m.kind]}: ${m.topic}` : CATEGORY[m.kind]!) : CATEGORY[m.kind]!,
      difficulty: normalizeDifficulty(m.difficulty),
      summary: clip(m.summary),
      keywords: m.datasetId ? [m.datasetId] : [],
      tags: [...m.tags.slice(0, 12), "visual note"],
      related: datasetNote,
      source: src("vnote", m.id, m.href),
    });
  });
}
