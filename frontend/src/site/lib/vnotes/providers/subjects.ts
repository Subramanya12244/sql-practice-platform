/**
 * Subject notes provider (Agent B): sql, python, pandas, numpy, data-engineering.
 * list(): precomputed NoteMeta (lib/vnotes/subjects/subject-meta.json), kept equal to metaOf(build) by
 *   src/test/vnotesSubjects.test.ts (refresh with VN_UPDATE=1), so the hub loads no catalogue.
 * load(key): lazy import of ../subjects/load (the catalogue through the app's own loaders) and the pure builder.
 */
import type { NoteMeta, NoteProvider, NoteSubject, VisualNote } from "../types";
import { metaOf } from "../types";
import storedMeta from "../subjects/subject-meta.json";
import type { SubjectCatalog } from "../subjects/build";

const SUBJECTS: NoteSubject[] = ["sql", "python", "pandas", "numpy", "data-engineering"];
const STORED = storedMeta as NoteMeta[];

let customLoader: (() => Promise<SubjectCatalog>) | null = null;
let catalog: Promise<SubjectCatalog> | null = null;
const getCatalog = () =>
  (catalog ??= (customLoader ? customLoader() : import("../subjects/load").then((m) => m.loadSubjectCatalog())).catch((err) => {
    catalog = null;
    throw err;
  }));

/** Tests can inject a catalogue (list() then builds from it instead of the stored meta). Pass null to restore the default. */
export function configureSubjectNotes(loader: (() => Promise<SubjectCatalog>) | null) {
  customLoader = loader;
  catalog = null;
}

export async function loadSubjectNote(key: string): Promise<VisualNote | null> {
  if (!SUBJECTS.includes(key as NoteSubject)) return null;
  const [{ buildSubjectNote }, c] = await Promise.all([import("../subjects/build"), getCatalog()]);
  return buildSubjectNote(key as NoteSubject, c);
}

export const subjectProvider: NoteProvider = {
  kind: "subject",
  list: async (): Promise<NoteMeta[]> => {
    if (!customLoader) return STORED;
    const notes = await Promise.all(SUBJECTS.map((s) => loadSubjectNote(s)));
    return notes.filter((n): n is VisualNote => !!n).map(metaOf);
  },
  load: loadSubjectNote,
};
