/**
 * Knowledge Library export (Agent F, stage 2): study packs of concept notes and existing Visual Notes.
 *
 * - Pack tray: a local-only selection (`sqlp.klib.pack.v1`) of library entry ids, shared by the hub, subject and note pages.
 * - Plan: every selected id is classified BEFORE the export. Concept notes (`klib:`) and Visual Notes (`vn:`) have a PDF path;
 *   every other entry (theory-note pages, guides, Daily lessons, mind maps, tools...) is listed as excluded with its reason and
 *   that exclusion is written on the PDF cover / into CONTENTS.txt. Nothing is skipped silently.
 * - Build: the EXISTING Visual Notes pipeline (worker + pdfmake, `buildStudyBook`, `buildNotesZip`, `renderNotePdf`) with a
 *   loader that turns `concept:<id>` into a VisualNote through D's `toVisualNote`. No third PDF stack.
 *
 * This module is imported statically by the lazy library page chunk only. Everything heavy (registry, PDF code, fflate,
 * pdfmake, the worker) is behind `await import()`.
 */
import { createLocalStore, useLocalStore } from "../vnotes/prefs";
import type { NoteId, VisualNote } from "../vnotes/types";
import type { BookProgress, BookResult, MissingNote, RegistryDeps, ZipResult } from "../vnotes/pdf";
import type { KlibSubject, LibraryKind } from "./types";
import { SUBJECT_IDS } from "./subjects";

// ── Pack tray (local only) ───────────────────────────────────────────────
export const KLIB_PACK_KEY = "sqlp.klib.pack.v1";
/** Upper bound for the tray. Books above 40 notes are split into numbered parts by buildStudyBook. */
export const KLIB_PACK_LIMIT = 200;

export interface PackItem { id: string; title: string; href: string; subject?: KlibSubject; kind?: LibraryKind }

const ENTRY_ID = /^(note|guide|lesson|day|pattern|map|vn|shortcut|cheatsheet|dataset|tool|klib):[A-Za-z0-9:_.-]+$/;
const SUBJECTS: readonly string[] = SUBJECT_IDS; // every library subject, analytics included (lib/klib/subjects.ts)

export function parsePack(raw: unknown): PackItem[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: PackItem[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const x = r as Record<string, unknown>;
    if (typeof x.id !== "string" || !ENTRY_ID.test(x.id) || seen.has(x.id)) continue;
    if (typeof x.title !== "string" || typeof x.href !== "string" || !x.href.startsWith("/") || x.href.startsWith("//")) continue;
    seen.add(x.id);
    out.push({
      id: x.id, title: x.title.slice(0, 200), href: x.href,
      ...(typeof x.subject === "string" && SUBJECTS.includes(x.subject) ? { subject: x.subject as KlibSubject } : {}),
      ...(typeof x.kind === "string" ? { kind: x.kind as LibraryKind } : {}),
    });
    if (out.length >= KLIB_PACK_LIMIT) break;
  }
  return out;
}

const EMPTY: PackItem[] = [];
export const packStore = createLocalStore<PackItem[]>(KLIB_PACK_KEY, parsePack, EMPTY);
export const usePack = (): PackItem[] => useLocalStore(packStore, EMPTY);
export const readPack = (): PackItem[] => packStore.get();

/** Pure: append items not already in the list (order kept), capped at KLIB_PACK_LIMIT. */
export function mergePack(list: PackItem[], add: PackItem[]): PackItem[] {
  const have = new Set(list.map((i) => i.id));
  const out = [...list];
  for (const i of add) if (!have.has(i.id)) { have.add(i.id); out.push(i); }
  return out.slice(0, KLIB_PACK_LIMIT);
}
export const addToPack = (items: PackItem[]) => packStore.set(mergePack(packStore.get(), items));
export const removeFromPack = (ids: string[]) => { const drop = new Set(ids); packStore.set(packStore.get().filter((i) => !drop.has(i.id))); };
export const clearPack = () => packStore.set([]);
export function togglePack(item: PackItem, on?: boolean): void {
  const has = packStore.get().some((i) => i.id === item.id);
  if (on ?? !has) addToPack([item]); else removeFromPack([item.id]);
}

// ── Classification (what has a PDF path) ─────────────────────────────────
export type Classified =
  | { ok: true; noteId: NoteId; label: string }
  | { ok: false; label: string; reason: string };

const VN_LABEL: Record<string, string> = { dataset: "Visual Note · dataset", sql: "Visual Note · SQL problem", python: "Visual Note · Python problem", subject: "Visual Note · overview" };
const NO_PDF: Record<string, string> = {
  note: "Theory note", guide: "Concept guide", lesson: "Learn lesson", day: "Daily lesson", pattern: "SQL pattern", map: "Mind map",
  shortcut: "Shortcut sheet", cheatsheet: "Cheat sheet", dataset: "Dataset page", tool: "Interactive tool",
};

/** Library entry id → its PDF note id, or why it cannot be exported. Pure. */
export function classifyEntry(id: string, href?: string): Classified {
  const m = /^([a-z]+):(.+)$/.exec(id);
  if (!m) return { ok: false, label: "Unknown", reason: "Not a library entry id." };
  const [, prefix, rest] = m;
  if (prefix === "klib") {
    return /^[a-z0-9-]+$/.test(rest) ? { ok: true, noteId: `concept:${rest}`, label: "Concept note" } : { ok: false, label: "Concept note", reason: "Not a valid concept-note id." };
  }
  if (prefix === "vn") {
    const v = /^(dataset|sql|python|subject):(.+)$/.exec(rest);
    return v ? { ok: true, noteId: `${v[1]}:${v[2]}` as NoteId, label: VN_LABEL[v[1]] } : { ok: false, label: "Visual Note", reason: "Not a Visual Notes id." };
  }
  const label = NO_PDF[prefix];
  if (!label) return { ok: false, label: "Unknown", reason: "Unknown kind of library entry." };
  const where = href ? ` Read it on its page: ${href}.` : "";
  const why = prefix === "map" || prefix === "tool" ? "it is interactive and has no PDF version." : "this page has no PDF version yet.";
  return { ok: false, label, reason: `${label}: ${why}${where}` };
}

/** Typical page counts of existing Visual Notes, measured on real exports (F_BASELINE §2.4/§3): used for the preview only. */
const VN_PAGES: Record<string, number> = { sql: 8, python: 6, dataset: 25, subject: 10 };

/**
 * Page estimate of a concept note from its content (preview only, shown as "≈"). Least-squares fit against real renders of all
 * 52 published notes (2026-12-11: 6–15 pages each, mean absolute error 0.44 page, every estimate within −10%/+17%); re-checked
 * on a sample in src/test/klibExport.test.ts.
 */
export function estimateConceptPages(vn: Pick<VisualNote, "sections">): number {
  const len = (x: unknown) => JSON.stringify(x).length;
  let p = 2.27;
  for (const s of vn.sections) {
    for (const b of s.blocks) {
      switch (b.type) {
        case "code": p += b.code.split("\n").length * 0.0161 + (b.annotations?.length ?? 0) * 0.0987; break;
        case "table": p += b.rows.length * 0.0869; break;
        case "steps": p += len(b.items) * 0.00075; break;
        case "bullets": p += len(b.items) * 0.00105; break;
        case "glossary": p += b.items.length * 0.0834; break;
        case "diagram": case "compare": break; // absorbed by the other terms in the fit
        default: p += len(b) * 0.00022;
      }
    }
  }
  return Math.max(1, Math.round(p));
}

// ── Loading notes for the PDF pipeline ───────────────────────────────────
async function relatedRefs(ids: string[]): Promise<{ id: string; title: string; href: string; kind?: string }[]> {
  const { refsFor } = await import("./registry");
  const refs = await refsFor(ids);
  return ids.filter((i) => refs[i]).map((i) => ({ id: i, title: refs[i].title, href: refs[i].href, kind: refs[i].kind }));
}

/** `concept:<id>` → VisualNote via the published ConceptNote module; any other NoteId → the Visual Notes registry. */
export async function loadExportNote(noteId: string): Promise<VisualNote | null> {
  const { conceptSubjectOf, parseNoteId } = await import("../vnotes/types");
  const p = parseNoteId(noteId);
  if (!p) return null;
  if (p.kind === "concept") {
    const [{ loadConceptNote }, { toVisualNote }] = await Promise.all([import("./registry"), import("./toVisualNote")]);
    const note = await loadConceptNote(conceptSubjectOf(p.key), p.key);
    if (!note) throw new Error("This concept note is not published (or no longer exists).");
    return toVisualNote(note, { related: await relatedRefs([...note.prerequisites, ...note.related]) });
  }
  const { loadNoteById } = await import("../vnotes/registry");
  return loadNoteById(noteId);
}

export async function exportDeps(): Promise<RegistryDeps> {
  const { listNotes } = await import("../vnotes/registry");
  return { listNotes, loadNoteById: loadExportNote };
}

// ── Plan ─────────────────────────────────────────────────────────────────
export interface PlanRow { item: PackItem; label: string; noteId: NoteId; pages: number; exact: boolean }
export interface PackPlan { rows: PlanRow[]; excluded: MissingNote[]; pages: number }

/**
 * Classify every item and estimate pages. Concept notes are loaded (one small chunk each) for a content-based estimate; a
 * concept note that fails to load is excluded with the reason here, before anything is built.
 */
export async function planPack(items: PackItem[], o: { load?: (id: string) => Promise<VisualNote | null>; signal?: AbortSignal } = {}): Promise<PackPlan> {
  const load = o.load ?? loadExportNote;
  const rows: PlanRow[] = [];
  const excluded: MissingNote[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (o.signal?.aborted) break;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const c = classifyEntry(item.id, item.href);
    if (!c.ok) { excluded.push({ id: item.id as NoteId, title: item.title, reason: c.reason }); continue; }
    if (c.noteId.startsWith("concept:")) {
      try {
        const vn = await load(c.noteId);
        if (!vn) { excluded.push({ id: c.noteId, title: item.title, reason: "Not found in the library." }); continue; }
        rows.push({ item, label: c.label, noteId: c.noteId, pages: estimateConceptPages(vn), exact: false });
      } catch (e) {
        excluded.push({ id: c.noteId, title: item.title, reason: (e as Error)?.message || "Could not be loaded." });
      }
    } else {
      rows.push({ item, label: c.label, noteId: c.noteId, pages: VN_PAGES[c.noteId.split(":")[0]] ?? 8, exact: false });
    }
  }
  return { rows, excluded, pages: rows.reduce((a, r) => a + r.pages, 0) };
}

// ── Build ────────────────────────────────────────────────────────────────
export interface PackOptions { title: string; subtitle?: string; includeSpoilers?: boolean; paper?: "plain" | "ruled"; siteUrl?: string }
export const PACK_SOURCE = "DataForge Knowledge Library";

const siteUrl = async () => import("../seo").then((m) => m.SITE_URL).catch(() => undefined);

/** One combined PDF (numbered parts of ≤ 40 notes) of the plan's notes; exclusions are written on every part's cover. */
export async function buildPackBook(plan: PackPlan, o: PackOptions, onProgress?: BookProgress, signal?: AbortSignal, deps?: RegistryDeps): Promise<BookResult> {
  const lib = await import("../vnotes/pdf");
  return lib.buildStudyBook(plan.rows.map((r) => r.noteId), {
    title: o.title, subtitle: o.subtitle ?? "Knowledge Library study pack", includeSpoilers: !!o.includeSpoilers, paper: o.paper,
    siteUrl: o.siteUrl ?? await siteUrl(), excluded: plan.excluded, source: PACK_SOURCE,
  }, onProgress, signal, deps ?? await exportDeps());
}

/** A ZIP of one PDF per note plus CONTENTS.txt, which lists every exclusion and load failure with its reason. */
export async function buildPackZip(plan: PackPlan, o: PackOptions, onProgress?: BookProgress, signal?: AbortSignal, deps?: RegistryDeps): Promise<ZipResult> {
  const lib = await import("../vnotes/pdf");
  return lib.buildNotesZip(plan.rows.map((r) => r.noteId), {
    title: o.title, includeSpoilers: !!o.includeSpoilers, paper: o.paper, siteUrl: o.siteUrl ?? await siteUrl(), excluded: plan.excluded, source: PACK_SOURCE,
  }, onProgress, signal, deps ?? await exportDeps());
}

export interface SingleResult { blob: Blob; filename: string; pages: number; ms: number }

/** Render one concept note (no save). Phases: load, then render in the worker. */
export async function renderConceptPdf(conceptId: string, onPhase?: (label: string) => void, signal?: AbortSignal): Promise<SingleResult> {
  const t0 = Date.now();
  onPhase?.("Loading the note");
  const vn = await loadExportNote(`concept:${conceptId}`);
  if (!vn) throw new Error("This concept note could not be found.");
  if (signal?.aborted) throw new DOMException("The export was cancelled.", "AbortError");
  onPhase?.("Drawing the PDF");
  const lib = await import("../vnotes/pdf");
  const r = await lib.renderNotePdf([vn], { title: vn.title, includeSpoilers: true, siteUrl: await siteUrl() }, signal);
  return { blob: r.blob, filename: `dataforge-${lib.fileSlug(vn.title)}.pdf`, pages: r.pages, ms: Date.now() - t0 };
}

/** Render a single note of a plan (preview of the real PDF before building the whole pack). */
export async function renderPreview(noteId: NoteId, signal?: AbortSignal): Promise<SingleResult> {
  const t0 = Date.now();
  const vn = await loadExportNote(noteId);
  if (!vn) throw new Error("This note could not be found.");
  const lib = await import("../vnotes/pdf");
  const r = await lib.renderNotePdf([vn], { title: vn.title, includeSpoilers: false, redacted: vn.kind === "python" ? [vn.id] : [], siteUrl: await siteUrl() }, signal);
  return { blob: r.blob, filename: `dataforge-${lib.fileSlug(vn.title)}.pdf`, pages: r.pages, ms: Date.now() - t0 };
}

export async function saveFile(blob: Blob, filename: string): Promise<void> {
  (await import("../vnotes/pdf")).saveBlob(blob, filename);
}
export const isAbortError = (e: unknown): boolean => (e as { name?: string })?.name === "AbortError";

// ── Subject packs ────────────────────────────────────────────────────────
export interface SubjectEntryLike { id: string; kind: LibraryKind; title: string; href: string; subject: KlibSubject }
export type VnGroup = "overview" | "dataset" | "problem";
export const VN_GROUP_LABEL: Record<VnGroup, string> = { overview: "Visual Notes overviews", dataset: "Dataset notes", problem: "Problem notes" };

export const isConceptEntry = (e: { id: string }) => e.id.startsWith("klib:");
export function vnGroupOf(e: { id: string }): VnGroup | null {
  if (e.id.startsWith("vn:subject:")) return "overview";
  if (e.id.startsWith("vn:dataset:")) return "dataset";
  if (e.id.startsWith("vn:sql:") || e.id.startsWith("vn:python:")) return "problem";
  return null;
}
export const toPackItem = (e: SubjectEntryLike): PackItem => ({ id: e.id, title: e.title, href: e.href, subject: e.subject, kind: e.kind });

/** Items of a subject pack: every published concept note, then the chosen groups of existing Visual Notes. */
export function subjectPackItems(entries: SubjectEntryLike[], groups: VnGroup[] = []): PackItem[] {
  const want = new Set(groups);
  return [
    ...entries.filter(isConceptEntry).map(toPackItem),
    ...entries.filter((e) => { const g = vnGroupOf(e); return !!g && want.has(g); }).map(toPackItem),
  ];
}
