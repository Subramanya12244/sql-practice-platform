/**
 * Visual Notes registry (stage 0 contract). Composes the providers; nothing else may list or load notes.
 * Providers are imported lazily so the hub and note pages pull only what they need.
 */
import type { NoteKind, NoteMeta, NoteProvider, VisualNote } from "./types";
import { parseNoteId } from "./types";

const PROVIDERS: Record<NoteKind, () => Promise<NoteProvider>> = {
  dataset: () => import("./providers/datasets").then((m) => m.datasetProvider),
  subject: () => import("./providers/subjects").then((m) => m.subjectProvider),
  sql: () => import("./providers/sql").then((m) => m.sqlProvider),
  python: () => import("./providers/python").then((m) => m.pythonProvider),
};
export const NOTE_KINDS = Object.keys(PROVIDERS) as NoteKind[];

export async function listNotes(kinds: NoteKind[] = NOTE_KINDS): Promise<NoteMeta[]> {
  const lists = await Promise.all(kinds.map(async (k) => (await PROVIDERS[k]()).list()));
  return lists.flat();
}

export async function loadNote(kind: string, key: string): Promise<VisualNote | null> {
  if (!(kind in PROVIDERS)) return null;
  return (await PROVIDERS[kind as NoteKind]()).load(key);
}
export async function loadNoteById(id: string): Promise<VisualNote | null> {
  const p = parseNoteId(id);
  return p ? loadNote(p.kind, p.key) : null;
}
