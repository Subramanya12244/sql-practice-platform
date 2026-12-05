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
/** Render notes to a PDF in the worker. */
export function renderNotePdf(notes: VisualNote[], opts: PdfOptions): Promise<RenderResult> {
  worker ??= new Worker(new URL("./pdf.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  const id = ++seq;
  const req: VnPdfRequest = { id, notes, options: opts };
  return new Promise((resolve, reject) => {
    const onMsg = (e: MessageEvent<VnPdfResponse>) => {
      if (e.data.id !== id) return;
      w.removeEventListener("message", onMsg);
      w.removeEventListener("error", onErr);
      if (e.data.ok) resolve({ blob: new Blob([e.data.pdf], { type: "application/pdf" }), pages: e.data.pages, fonts: e.data.fonts });
      else reject(new Error(`The PDF could not be built: ${e.data.error}`));
    };
    const onErr = (e: ErrorEvent) => {
      w.removeEventListener("message", onMsg);
      worker = null; // start a fresh worker next time
      reject(new Error(e.message || "The PDF worker failed to start."));
    };
    w.addEventListener("message", onMsg);
    w.addEventListener("error", onErr, { once: true });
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
}
const registry = async (): Promise<RegistryDeps> => {
  const r = await import("../registry");
  return { listNotes: r.listNotes, loadNoteById: r.loadNoteById };
};

export interface Collection { notes: VisualNote[]; total: number; truncated: boolean; message?: string; redacted: NoteId[] }

async function loadAll(ids: NoteId[], deps: RegistryDeps, onProgress?: Progress, already = 0, total = ids.length): Promise<VisualNote[]> {
  const out: VisualNote[] = [];
  for (const [i, id] of ids.entries()) {
    onProgress?.({ done: already + i, total, label: `Loading note ${already + i + 1} of ${total}` });
    const n = await deps.loadNoteById(id);
    if (n) out.push(n);
  }
  return out;
}
const capMessage = (kept: number, total: number, what: string) =>
  `This PDF includes the first ${kept} of ${total} ${what} (limit ${MAX_NOTES_PER_PDF} notes per PDF). Download single notes or another collection for the rest.`;

/** Dataset note plus (optionally) its related problem notes: links from the note, else problems tagged with the dataset. */
export async function collectDataset(datasetId: string, o: { withProblems?: boolean } = {}, onProgress?: Progress, deps?: RegistryDeps): Promise<Collection> {
  const d = deps ?? await registry();
  const main = await d.loadNoteById(`dataset:${datasetId}`);
  if (!main) throw new Error(`No dataset note for "${datasetId}".`);
  if (!o.withProblems) return { notes: [main], total: 1, truncated: false, redacted: [] };
  let ids = main.related.map((r) => r.id).filter((id): id is NoteId => !!id && /^(sql|python):/.test(id));
  if (!ids.length) ids = (await d.listNotes(["sql", "python"])).filter((m) => m.datasetId === datasetId).map((m) => m.id);
  ids = [...new Set(ids)];
  const room = MAX_NOTES_PER_PDF - 1;
  const kept = ids.slice(0, room);
  const notes = [main, ...await loadAll(kept, d, onProgress, 1, kept.length + 1)];
  const truncated = ids.length > room;
  return {
    notes, total: ids.length + 1, truncated,
    message: truncated ? capMessage(room, ids.length, "related problem notes") : undefined,
    redacted: notes.filter((n) => n.kind === "python").map((n) => n.id),
  };
}

/** Every problem note of one topic (same kind and subject as `like`), capped at MAX_NOTES_PER_PDF. */
export async function collectTopic(like: Pick<VisualNote, "kind" | "subject" | "topic">, onProgress?: Progress, deps?: RegistryDeps): Promise<Collection> {
  if (!like.topic) throw new Error("This note has no topic.");
  const d = deps ?? await registry();
  const metas = (await d.listNotes([like.kind])).filter((m) => m.topic === like.topic && m.subject === like.subject);
  const kept = metas.slice(0, MAX_NOTES_PER_PDF);
  const notes = await loadAll(kept.map((m) => m.id), d, onProgress);
  const truncated = metas.length > kept.length;
  return {
    notes, total: metas.length, truncated,
    message: truncated ? capMessage(kept.length, metas.length, `notes in "${like.topic}"`) : undefined,
    redacted: notes.filter((n) => n.kind === "python").map((n) => n.id),
  };
}

export interface DownloadOptions { includeSpoilers: boolean; paper?: "plain" | "ruled"; roughness?: 0 | 1; siteUrl?: string }
export interface DownloadResult { pages: number; notes: number; filename: string; message?: string; fonts: FontReport }

async function finish(c: Collection, title: string, subtitle: string | undefined, filename: string, o: DownloadOptions, onProgress?: Progress): Promise<DownloadResult> {
  if (!c.notes.length) throw new Error("No notes found for this collection yet.");
  onProgress?.({ done: c.notes.length, total: c.notes.length + 1, label: "Building the PDF" });
  const r = await renderNotePdf(c.notes, { title, subtitle, notice: c.message, redacted: c.redacted, includeSpoilers: o.includeSpoilers, paper: o.paper, roughness: o.roughness, siteUrl: o.siteUrl });
  saveBlob(r.blob, filename);
  recordDownloads(c.notes.map((n) => n.id));
  return { pages: r.pages, notes: c.notes.length, filename, message: c.message, fonts: r.fonts };
}

/** One note. Python: pass the client-built full note when the learner revealed/solved; otherwise it says so. */
export async function downloadNote(note: VisualNote, o: DownloadOptions & { redacted?: boolean }, onProgress?: Progress): Promise<DownloadResult> {
  return finish({ notes: [note], total: 1, truncated: false, redacted: o.redacted ? [note.id] : [] }, note.title, undefined, `dataforge-${fileSlug(note.title)}.pdf`, o, onProgress);
}
export async function downloadDatasetCollection(datasetId: string, o: DownloadOptions & { withProblems?: boolean }, onProgress?: Progress, deps?: RegistryDeps): Promise<DownloadResult> {
  const c = await collectDataset(datasetId, o, onProgress, deps);
  return finish(c, `${c.notes[0].title}${o.withProblems ? " + problems" : ""}`, "Dataset collection", `dataforge-${fileSlug(datasetId)}-collection.pdf`, o, onProgress);
}
export async function downloadTopicCollection(like: Pick<VisualNote, "kind" | "subject" | "topic">, o: DownloadOptions, onProgress?: Progress, deps?: RegistryDeps): Promise<DownloadResult> {
  const c = await collectTopic(like, onProgress, deps);
  return finish(c, `Topic: ${like.topic}`, "Topic collection", `dataforge-topic-${fileSlug(like.topic ?? "notes")}.pdf`, o, onProgress);
}
