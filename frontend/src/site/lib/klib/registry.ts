/**
 * Knowledge Library registry (Agent B). The ONLY reader of the generated index and of concept-note modules.
 * Everything loads through `import()` / lazy `import.meta.glob`, so nothing here joins the entry chunk; import this module
 * itself only with `await import()` from routes.tsx (never statically).
 *
 *   listSummary()                  hub summary (counts, coverage, published concept notes)
 *   listSubject(subject)           every entry of one subject + its topic coverage
 *   listSearchEntries()            every published entry, all subjects (E's LibrarySearch `loadEntries`)
 *   getEntry(id) / getEntries(ids) one entry by id (searches the subject files)
 *   loadConceptNote(subject, id)   one published concept note module (one chunk per note), or null
 */
import type { ConceptNote, KlibSubject, LibraryEntry } from "./types";
import type { EntryLite, EntryRef, KlibSubjectFile, KlibSubjectPage, KlibSummary } from "./indexTypes";
import { SUBJECT_IDS, isKlibSubject, subjectMeta } from "./subjects";
import { unpackSearch, type PackedSearch } from "./searchPack";

type Json<T> = () => Promise<T>;
const generated = import.meta.glob("../../content/klib/generated/*.json", { import: "default" }) as Record<string, Json<unknown>>;
/** Concept notes: one lazy chunk per file. Exported for the index script and the registry tests. */
export const conceptModules = import.meta.glob("../../content/klib/*/*.ts", { import: "default" }) as Record<string, Json<ConceptNote>>;

const file = async <T,>(name: string): Promise<T | null> => {
  const load = generated[`../../content/klib/generated/${name}.json`];
  return load ? ((await load()) as T) : null;
};

export async function listSummary(): Promise<KlibSummary | null> {
  return file<KlibSummary>("summary");
}

export async function listSubject(subject: string): Promise<KlibSubjectFile | null> {
  return isKlibSubject(subject) ? file<KlibSubjectFile>(subject) : null;
}

export async function listSearchEntries(): Promise<LibraryEntry[]> {
  const f = await file<PackedSearch>("search");
  return (f ? unpackSearch(f) : []).map((e) => ({ ...e, prerequisites: [], related: [] }));
}

const subjectOfId = new Map<string, KlibSubject>();
export async function getEntries(ids: readonly string[]): Promise<LibraryEntry[]> {
  const want = new Set(ids);
  if (!want.size) return [];
  const found = new Map<string, LibraryEntry>();
  // Search the subject files lazily; a known subject for an id (cached) is tried first.
  const order = [...new Set([...ids.map((i) => subjectOfId.get(i)).filter((s): s is KlibSubject => !!s), ...SUBJECT_IDS])];
  for (const s of order) {
    const f = await listSubject(s);
    for (const e of f?.entries ?? []) {
      subjectOfId.set(e.id, s);
      if (want.has(e.id)) found.set(e.id, e);
    }
    if (found.size === want.size) break;
  }
  return ids.map((i) => found.get(i)).filter((e): e is LibraryEntry => !!e);
}
export const getEntry = async (id: string): Promise<LibraryEntry | null> => (await getEntries([id]))[0] ?? null;

/** Path of a concept-note module; the file name is the id, the folder is the subject folder (`sql`, `apis`, ...). */
export const conceptPath = (subject: string, id: string) => `../../content/klib/${subject}/${id}.ts`;

/** A published concept note whose subject and id match the URL; null otherwise (drafts are never served). */
export async function loadConceptNote(subject: string, id: string): Promise<ConceptNote | null> {
  if (!isKlibSubject(subject) || !/^[a-z0-9-]+$/.test(id)) return null;
  const load = conceptModules[conceptPath(subject, id)];
  if (!load) return null;
  const note = await load();
  return note && note.status === "published" && note.id === id && note.subject === subject ? note : null;
}

/** Every concept note module (drafts included), for the index script and tests. */
export async function loadAllConceptNotes(): Promise<{ path: string; note: ConceptNote }[]> {
  const out = await Promise.all(Object.entries(conceptModules).map(async ([path, load]) => ({ path, note: await load() })));
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

// ── Page data (route loaders) ───────────────────────────────────────────

export const toLite = (e: LibraryEntry): EntryLite => ({
  id: e.id, kind: e.kind, title: e.title, subject: e.subject, category: e.category, difficulty: e.difficulty,
  summary: e.summary, href: e.source.href, topics: e.topics, estMinutes: e.estMinutes, progressKey: e.progressKey,
});
export const toRef = (e: LibraryEntry): EntryRef => ({ id: e.id, title: e.title, href: e.source.href, kind: e.kind, subject: e.subject });

let refsCache: Promise<Record<string, [string, string, string, string]>> | null = null;
/** Title, page, kind and subject of each id that exists (unknown ids are left out). Reads the small refs.json only. */
export async function refsFor(ids: readonly string[]): Promise<Record<string, EntryRef>> {
  refsCache ??= file<Record<string, [string, string, string, string]>>("refs").then((r) => r ?? {});
  const all = await refsCache;
  const out: Record<string, EntryRef> = {};
  for (const id of new Set(ids)) {
    const r = all[id];
    if (r) out[id] = { id, title: r[0], href: r[1], kind: r[2] as EntryRef["kind"], subject: r[3] as EntryRef["subject"] };
  }
  return out;
}

/** /knowledge-library/:subject — every entry of the subject (lite) and the topic map; null for an unknown subject. */
export async function subjectPageData(subject: string): Promise<KlibSubjectPage | null> {
  const f = await listSubject(subject);
  if (!f) return null;
  const m = subjectMeta(f.subject);
  const own = new Set(f.entries.map((e) => e.id));
  const foreign = f.topics.flatMap((t) => [...t.klib, ...t.existing]).filter((id) => !own.has(id));
  return { subject: f.subject, label: m.label, blurb: m.blurb, entries: f.entries.map(toLite), topics: f.topics, refs: await refsFor(foreign) };
}

/** /knowledge-library/:subject/:id — the note and the titles of every entry it links to; null when not published. */
export async function notePageData(subject: string, id: string): Promise<{ note: ConceptNote; refs: Record<string, EntryRef> } | null> {
  const note = await loadConceptNote(subject, id);
  if (!note) return null;
  const ids = [...note.prerequisites, ...note.related, ...note.deeperReading.map((d) => d.entryId)];
  return { note, refs: await refsFor(ids) };
}

/** Prerender paths: the hub, every subject, every published concept note. */
export async function libraryPaths(): Promise<string[]> {
  const notes = (await loadAllConceptNotes()).map((n) => n.note).filter((n) => n.status === "published");
  return ["/knowledge-library", ...SUBJECT_IDS.map((s) => `/knowledge-library/${s}`), ...notes.map((n) => `/knowledge-library/${n.subject}/${n.id}`)];
}
