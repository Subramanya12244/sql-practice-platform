/**
 * Visual Notes export, browser side (Agent E). Lazy chunk: imported by the download menu only.
 * PDFs are rendered in a module worker (pdf.worker.ts); this file gathers notes, talks to the worker,
 * saves files and records successful downloads.
 */
import { VN_KEYS, type NoteId, type NoteMeta, type VisualNote } from "../types";
import { MAX_NOTES_PER_PDF, type PdfOptions } from "./doc";
import type { FontReport } from "./render";
import type { VnPdfRequest, VnPdfResponse } from "./pdf.worker";

export { MAX_NOTES_PER_PDF, HIDDEN_SOLUTION, PY_REDACTED, type PdfOptions } from "./doc";

export interface RenderResult { blob: Blob; pages: number; fonts: FontReport }
export type Progress = (p: { done: number; total: number; label: string }) => void;

let worker: Worker | null = null, seq = 0;
const abortError = () => new DOMException("The export was cancelled.", "AbortError");
export const isAbort = (e: unknown) => (e as { name?: string })?.name === "AbortError";

/**
 * Render notes to a PDF in the worker. An abort terminates the worker at once (pdfmake cannot be interrupted any other
 * way); the next call starts a fresh one.
 */
export function renderNotePdf(notes: VisualNote[], opts: PdfOptions, signal?: AbortSignal): Promise<RenderResult> {
  if (signal?.aborted) return Promise.reject(abortError());
  worker ??= new Worker(new URL("./pdf.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  const id = ++seq;
  const req: VnPdfRequest = { id, notes, options: opts };
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      w.removeEventListener("message", onMsg);
      w.removeEventListener("error", onErr);
      signal?.removeEventListener("abort", onAbort);
    };
    const onMsg = (e: MessageEvent<VnPdfResponse>) => {
      if (e.data.id !== id) return;
      cleanup();
      if (e.data.ok) resolve({ blob: new Blob([e.data.pdf], { type: "application/pdf" }), pages: e.data.pages, fonts: e.data.fonts });
      else reject(new Error(`The PDF could not be built: ${e.data.error}`));
    };
    const onErr = (e: ErrorEvent) => {
      cleanup();
      worker = null; // start a fresh worker next time
      reject(new Error(e.message || "The PDF worker failed to start."));
    };
    const onAbort = () => {
      cleanup();
      w.terminate();
      if (worker === w) worker = null;
      reject(abortError());
    };
    w.addEventListener("message", onMsg);
    w.addEventListener("error", onErr, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
    w.postMessage(req);
  });
}

// ── Downloads record (local only) ────────────────────────────────────────
export function readDownloads(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(VN_KEYS.downloads) ?? "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([, d]) => typeof d === "string")) as Record<string, string>;
  } catch { return {}; }
}
/** Record `{ [noteId]: isoDate }` for every note in a successful download. Never throws. */
export function recordDownloads(ids: NoteId[], at = new Date()): void {
  try {
    const all = readDownloads();
    for (const id of ids) all[id] = at.toISOString();
    localStorage.setItem(VN_KEYS.downloads, JSON.stringify(all));
  } catch { /* storage full or disabled: the download itself still worked */ }
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export const fileSlug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60) || "note";

// ── Collections ──────────────────────────────────────────────────────────
export interface RegistryDeps {
  listNotes: (kinds?: NoteMeta["kind"][]) => Promise<NoteMeta[]>;
  loadNoteById: (id: string) => Promise<VisualNote | null>;
  /** Tests swap the worker renderer. */
  render?: typeof renderNotePdf;
}
const registry = async (): Promise<RegistryDeps> => {
  const r = await import("../registry");
  return { listNotes: r.listNotes, loadNoteById: r.loadNoteById };
};

export interface Collection { notes: VisualNote[]; total: number; truncated: boolean; message?: string; redacted: NoteId[]; missing: MissingNote[] }
/** A note that was asked for but could not be loaded: never counted, recorded or reported as exported (D-10). */
export interface MissingNote { id: NoteId; reason: string; /** F (klib): display title, when the caller knows it. */ title?: string }

/**
 * Load notes one after another (bounded memory). A note that fails to load or does not exist is listed in `missing` with the
 * reason, and the rest carry on.
 */
export async function loadNotes(ids: NoteId[], deps: RegistryDeps, onProgress?: Progress, signal?: AbortSignal, already = 0, total = ids.length): Promise<{ notes: VisualNote[]; missing: MissingNote[] }> {
  const notes: VisualNote[] = [];
  const missing: MissingNote[] = [];
  for (const [i, id] of ids.entries()) {
    if (signal?.aborted) throw abortError();
    onProgress?.({ done: already + i, total, label: `Loading note ${already + i + 1} of ${total}` });
    try {
      const n = await deps.loadNoteById(id);
      if (n) notes.push(n);
      else missing.push({ id, reason: "no such note" });
    } catch (e) {
      missing.push({ id, reason: (e as Error)?.message || "could not be loaded" });
    }
  }
  return { notes, missing };
}
const missingMessage = (m: MissingNote[]) => (m.length ? `${m.length} note${m.length === 1 ? "" : "s"} could not be included: ${m.map((x) => x.id).join(", ")}.` : "");
// F (klib export): items the caller excluded before the export (no PDF version), named with their reason on the cover / in CONTENTS.txt.
const excludedLine = (m: MissingNote) => `${m.title ? `${m.title} (${m.id})` : m.id}: ${m.reason}`;
const excludedMessage = (m: MissingNote[]) => (m.length ? `Not in this PDF (${m.length} selected item${m.length === 1 ? "" : "s"} without a PDF version): ${m.map(excludedLine).join("; ")}.` : "");
const capMessage = (kept: number, total: number, what: string) =>
  `This PDF includes the first ${kept} of ${total} ${what} (limit ${MAX_NOTES_PER_PDF} notes per PDF). Download single notes or another collection for the rest.`;

/** Dataset note plus (optionally) its related problem notes: links from the note, else problems tagged with the dataset. */
export async function collectDataset(datasetId: string, o: { withProblems?: boolean } = {}, onProgress?: Progress, deps?: RegistryDeps): Promise<Collection> {
  const d = deps ?? await registry();
  const main = await d.loadNoteById(`dataset:${datasetId}`);
  if (!main) throw new Error(`No dataset note for "${datasetId}".`);
  if (!o.withProblems) return { notes: [main], total: 1, truncated: false, redacted: [], missing: [] };
  const ids = await relatedProblemIds(main, d);
  const room = MAX_NOTES_PER_PDF - 1;
  const kept = ids.slice(0, room);
  const loaded = await loadNotes(kept, d, onProgress, undefined, 1, kept.length + 1);
  const notes = [main, ...loaded.notes];
  const truncated = ids.length > room;
  const message = [truncated ? capMessage(room, ids.length, "related problem notes") : "", missingMessage(loaded.missing)].filter(Boolean).join(" ");
  return { notes, total: ids.length + 1, truncated, message: message || undefined, redacted: notes.filter((n) => n.kind === "python").map((n) => n.id), missing: loaded.missing };
}

/** Problem notes related to a dataset note: its own links, else problems tagged with the dataset. */
export async function relatedProblemIds(main: Pick<VisualNote, "related" | "source" | "id">, d: RegistryDeps): Promise<NoteId[]> {
  let ids = main.related.map((r) => r.id).filter((id): id is NoteId => !!id && /^(sql|python):/.test(id));
  const datasetId = main.source.datasetId ?? main.id.slice("dataset:".length);
  if (!ids.length) ids = (await d.listNotes(["sql", "python"])).filter((m) => m.datasetId === datasetId).map((m) => m.id);
  return [...new Set(ids)];
}

/** Ids of every problem note in one topic (same kind and subject as `like`), in catalogue order. */
export async function topicIds(like: Pick<VisualNote, "kind" | "subject" | "topic">, deps?: RegistryDeps): Promise<NoteId[]> {
  if (!like.topic) throw new Error("This note has no topic.");
  const d = deps ?? await registry();
  return (await d.listNotes([like.kind])).filter((m) => m.topic === like.topic && m.subject === like.subject).map((m) => m.id);
}

/** Every problem note of one topic (same kind and subject as `like`), capped at MAX_NOTES_PER_PDF. */
export async function collectTopic(like: Pick<VisualNote, "kind" | "subject" | "topic">, onProgress?: Progress, deps?: RegistryDeps): Promise<Collection> {
  if (!like.topic) throw new Error("This note has no topic.");
  const d = deps ?? await registry();
  const metas = (await d.listNotes([like.kind])).filter((m) => m.topic === like.topic && m.subject === like.subject);
  const kept = metas.slice(0, MAX_NOTES_PER_PDF);
  const { notes, missing } = await loadNotes(kept.map((m) => m.id), d, onProgress);
  const truncated = metas.length > kept.length;
  const message = [truncated ? capMessage(kept.length, metas.length, `notes in "${like.topic}"`) : "", missingMessage(missing)].filter(Boolean).join(" ");
  return { notes, total: metas.length, truncated, message: message || undefined, redacted: notes.filter((n) => n.kind === "python").map((n) => n.id), missing };
}

export interface DownloadOptions { includeSpoilers: boolean; paper?: "plain" | "ruled"; roughness?: 0 | 1; siteUrl?: string }
export interface DownloadResult { pages: number; notes: number; filename: string; message?: string; fonts: FontReport; missing?: MissingNote[] }

async function finish(c: Collection, title: string, subtitle: string | undefined, filename: string, o: DownloadOptions, onProgress?: Progress): Promise<DownloadResult> {
  if (!c.notes.length) throw new Error("No notes found for this collection yet.");
  onProgress?.({ done: c.notes.length, total: c.notes.length + 1, label: "Building the PDF" });
  const r = await renderNotePdf(c.notes, { title, subtitle, notice: c.message, redacted: c.redacted, includeSpoilers: o.includeSpoilers, paper: o.paper, roughness: o.roughness, siteUrl: o.siteUrl });
  saveBlob(r.blob, filename);
  recordDownloads(c.notes.map((n) => n.id));
  return { pages: r.pages, notes: c.notes.length, filename, message: c.message, fonts: r.fonts, missing: c.missing };
}

/** One note. Python: pass the client-built full note when the learner revealed/solved; otherwise it says so. */
export async function downloadNote(note: VisualNote, o: DownloadOptions & { redacted?: boolean }, onProgress?: Progress): Promise<DownloadResult> {
  return finish({ notes: [note], total: 1, truncated: false, redacted: o.redacted ? [note.id] : [], missing: [] }, note.title, undefined, `dataforge-${fileSlug(note.title)}.pdf`, o, onProgress);
}
export async function downloadDatasetCollection(datasetId: string, o: DownloadOptions & { withProblems?: boolean }, onProgress?: Progress, deps?: RegistryDeps): Promise<DownloadResult> {
  const c = await collectDataset(datasetId, o, onProgress, deps);
  return finish(c, `${c.notes[0].title}${o.withProblems ? " + problems" : ""}`, "Dataset collection", `dataforge-${fileSlug(datasetId)}-collection.pdf`, o, onProgress);
}
export async function downloadTopicCollection(like: Pick<VisualNote, "kind" | "subject" | "topic">, o: DownloadOptions, onProgress?: Progress, deps?: RegistryDeps): Promise<DownloadResult> {
  const c = await collectTopic(like, onProgress, deps);
  return finish(c, `Topic: ${like.topic}`, "Topic collection", `dataforge-topic-${fileSlug(like.topic ?? "notes")}.pdf`, o, onProgress);
}

// ── Study book and ZIP (D-03, D-09, D-10) ────────────────────────────────
/** Split ids into PDF parts of at most MAX_NOTES_PER_PDF notes. */
export function partsOf<T>(items: T[], size = MAX_NOTES_PER_PDF): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export interface BookPart { index: number; count: number; blob: Blob; pages: number; noteIds: NoteId[]; filename: string; ms: number }
export interface BookResult { parts: BookPart[]; missing: MissingNote[]; requested: number; ms: number; /** F (klib): echo of `BookOptions.excluded`. */ excluded?: MissingNote[] }
export interface ZipResult { blob: Blob; filename: string; files: { name: string; noteId: NoteId; pages: number; bytes: number }[]; missing: MissingNote[]; requested: number; ms: number; excluded?: MissingNote[] }
export interface BookOptions extends DownloadOptions {
  title: string;
  subtitle?: string;
  /**
   * F (klib export): items the caller decided cannot be exported (e.g. a theory-note page with no PDF version). They are never
   * loaded, are counted in `requested`, and are named with their reason on every part's cover and in CONTENTS.txt.
   */
  excluded?: MissingNote[];
  /** F (klib export): product name in CONTENTS.txt (default "DataForge Visual Notes"). */
  source?: string;
}
export type BookProgress = (p: { done: number; total: number; label: string; phase: "load" | "render" | "zip" }) => void;

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/**
 * A study book: the chosen notes as one PDF with a cover and contents, or several numbered parts of at most
 * MAX_NOTES_PER_PDF notes each. Notes load one at a time and each part renders before the next part loads, so only one
 * part's notes are in memory. Missing notes are listed, never counted. Nothing is saved here: the caller previews, then saves.
 */
export async function buildStudyBook(ids: NoteId[], o: BookOptions, onProgress?: BookProgress, signal?: AbortSignal, deps?: RegistryDeps): Promise<BookResult> {
  const d = deps ?? await registry();
  const t0 = now();
  const unique = [...new Set(ids)];
  const groups = partsOf(unique);
  const excluded = o.excluded ?? [];
  const parts: BookPart[] = [];
  const missing: MissingNote[] = [];
  let done = 0;
  for (const [i, group] of groups.entries()) {
    const loaded = await loadNotes(group, d, (p) => onProgress?.({ done: p.done, total: unique.length, label: `Part ${i + 1} of ${groups.length}: ${p.label.toLowerCase()}`, phase: "load" }), signal, done, unique.length);
    done += group.length;
    missing.push(...loaded.missing);
    if (!loaded.notes.length) continue;
    onProgress?.({ done, total: unique.length, label: `Drawing part ${i + 1} of ${groups.length} (${loaded.notes.length} notes)`, phase: "render" });
    const tp = now();
    const multi = groups.length > 1;
    const notice = [multi ? `Part ${i + 1} of ${groups.length} (at most ${MAX_NOTES_PER_PDF} notes per PDF part).` : "", missingMessage(loaded.missing), excludedMessage(excluded)].filter(Boolean).join(" ");
    const r = await (d.render ?? renderNotePdf)(loaded.notes, {
      title: o.title, subtitle: multi ? `${o.subtitle ?? "Study book"} · part ${i + 1} of ${groups.length}` : o.subtitle ?? "Study book",
      notice: notice || undefined, redacted: loaded.notes.filter((n) => n.kind === "python").map((n) => n.id),
      includeSpoilers: o.includeSpoilers, paper: o.paper, roughness: o.roughness, siteUrl: o.siteUrl,
    }, signal);
    const base = `dataforge-${fileSlug(o.title)}`;
    parts.push({ index: i + 1, count: groups.length, blob: r.blob, pages: r.pages, noteIds: loaded.notes.map((n) => n.id), filename: multi ? `${base}-part-${i + 1}-of-${groups.length}.pdf` : `${base}.pdf`, ms: Math.round(now() - tp) });
  }
  if (!parts.length) throw new Error(missing.length ? `None of the notes could be loaded. ${missingMessage(missing)}` : excluded.length ? `Nothing to export. ${excludedMessage(excluded)}` : "No notes were selected.");
  return { parts, missing, requested: unique.length + excluded.length, ms: Math.round(now() - t0), ...(o.excluded ? { excluded } : {}) };
}

/**
 * A ZIP of one PDF per note, rendered one after another in the worker (progress per note). PDFs are stored without
 * re-compression (their streams are already compressed). Missing notes are listed, never added.
 */
export async function buildNotesZip(ids: NoteId[], o: BookOptions, onProgress?: BookProgress, signal?: AbortSignal, deps?: RegistryDeps): Promise<ZipResult> {
  const d = deps ?? await registry();
  const t0 = now();
  const { Zip, ZipPassThrough, strToU8 } = await import("fflate");
  // Streaming ZIP, stored entries (PDF streams are already compressed): output chunks go straight into the Blob parts, so the
  // archive is never concatenated in memory.
  const chunks: Uint8Array[] = [];
  let zipError: Error | null = null;
  const zip = new Zip((err, data) => { if (err) zipError = err; else chunks.push(data); });
  const addFile = (name: string, data: Uint8Array) => { const f = new ZipPassThrough(name); zip.add(f); f.push(data, true); };
  const unique = [...new Set(ids)];
  const excluded = o.excluded ?? [];
  const files: ZipResult["files"] = [];
  const missing: MissingNote[] = [];
  const used = new Set<string>();
  for (const [i, id] of unique.entries()) {
    if (signal?.aborted) throw abortError();
    onProgress?.({ done: i, total: unique.length, label: `Note ${i + 1} of ${unique.length}`, phase: "render" });
    let note: VisualNote | null = null;
    try {
      note = await d.loadNoteById(id);
      if (!note) missing.push({ id, reason: "no such note" });
    } catch (e) {
      missing.push({ id, reason: (e as Error)?.message || "could not be loaded" });
    }
    if (!note) continue;
    const r = await (d.render ?? renderNotePdf)([note], { title: note.title, redacted: note.kind === "python" ? [note.id] : [], includeSpoilers: o.includeSpoilers, paper: o.paper, roughness: o.roughness, siteUrl: o.siteUrl }, signal);
    const bytes = new Uint8Array(await r.blob.arrayBuffer());
    let name = `${String(i + 1).padStart(3, "0")}-${fileSlug(note.title)}.pdf`;
    while (used.has(name)) name = name.replace(/\.pdf$/, "-1.pdf");
    used.add(name);
    addFile(name, bytes);
    files.push({ name, noteId: note.id, pages: r.pages, bytes: bytes.length });
  }
  if (!files.length) throw new Error(missing.length ? `None of the notes could be loaded. ${missingMessage(missing)}` : excluded.length ? `Nothing to export. ${excludedMessage(excluded)}` : "No notes were selected.");
  onProgress?.({ done: unique.length, total: unique.length, label: "Packing the ZIP", phase: "zip" });
  const index = [
    `${o.title}: ${files.length} PDF${files.length === 1 ? "" : "s"} from ${o.source ?? "DataForge Visual Notes"}, generated ${new Date().toISOString().slice(0, 10)}.`,
    "",
    ...files.map((f) => `${f.name}  (${f.pages} pages)  ${f.noteId}`),
    ...(missing.length ? ["", "Not included (could not be loaded):", ...missing.map((m) => `${m.id}: ${m.reason}`)] : []),
    ...(excluded.length ? ["", "Not included (no PDF version, excluded before the export):", ...excluded.map(excludedLine)] : []),
    "",
  ].join("\n");
  addFile("CONTENTS.txt", strToU8(index));
  zip.end();
  if (zipError) throw zipError;
  const blob = new Blob(chunks as Uint8Array<ArrayBuffer>[], { type: "application/zip" });
  return { blob, filename: `dataforge-${fileSlug(o.title)}-pdfs.zip`, files, missing, requested: unique.length + excluded.length, ms: Math.round(now() - t0), ...(o.excluded ? { excluded } : {}) };
}
