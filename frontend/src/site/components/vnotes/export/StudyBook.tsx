/**
 * Study book dialog (master audit D-03, D-09, D-10). Default export, lazy-loaded by the hub selection bar and by the note
 * download menu (dataset and topic collections):
 *   <StudyBookDialog ids={[...]} title="Topic: Joins" onClose={...} />
 * Builds either one illustrated PDF (cover, contents, every note in the sketch design; numbered parts of at most 40 notes) or a
 * ZIP of one PDF per note. Progress per note, Cancel at any time (stops the worker), a preview of the real PDF bytes before
 * saving, and a plain list of notes that could not be loaded: those are never counted or marked as downloaded.
 */
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { Download, Eye, Loader2, X } from "lucide-react";
import { Button, ProgressBar, Skeleton } from "../../ui";
import { VN_KEYS, type NoteId } from "../../../lib/vnotes/types";
import type { BookResult, MissingNote, ZipResult } from "../../../lib/vnotes/pdf";

const PdfViewer = lazy(() => import("../../PdfViewer"));

export interface StudyBookProps {
  ids: NoteId[];
  title: string;
  subtitle?: string;
  initialFormat?: "book" | "zip";
  onClose: () => void;
}

type Phase = "idle" | "running" | "done" | "error" | "cancelled";
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function paperPref(): boolean {
  try { return JSON.parse(localStorage.getItem(VN_KEYS.prefs) ?? "{}")?.paper === "ruled"; } catch { return false; }
}

function MissingList({ missing }: { missing: MissingNote[] }) {
  if (!missing.length) return null;
  return (
    <div className="mt-3 border-l-2 border-danger pl-3 text-sm" role="alert" data-testid="vn-book-missing">
      <p className="font-medium text-ink">{missing.length} note{missing.length === 1 ? "" : "s"} could not be included and {missing.length === 1 ? "is" : "are"} not in the file:</p>
      <ul className="mt-1 list-disc pl-5 text-ink-muted">{missing.map((m) => <li key={m.id}><code>{m.id}</code>: {m.reason}</li>)}</ul>
    </div>
  );
}

export default function StudyBookDialog({ ids, title, subtitle, initialFormat = "book", onClose }: StudyBookProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const abort = useRef<AbortController | null>(null);
  const headId = useId();
  const [format, setFormat] = useState<"book" | "zip">(initialFormat);
  const [spoilers, setSpoilers] = useState(false);
  const [ruled, setRuled] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<{ done: number; total: number; label: string }>({ done: 0, total: ids.length, label: "" });
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [book, setBook] = useState<BookResult | null>(null);
  const [zip, setZip] = useState<ZipResult | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const running = phase === "running";

  useEffect(() => { setRuled(paperPref()); }, []);
  useEffect(() => {
    const d = dialog.current;
    if (d && typeof d.showModal === "function" && !d.open) d.showModal();
    else if (d) d.setAttribute("open", "");
    return () => abort.current?.abort();
  }, []);
  useEffect(() => {
    if (!running) return;
    const t0 = Date.now();
    const iv = setInterval(() => setElapsed(Date.now() - t0), 500);
    return () => clearInterval(iv);
  }, [running]);

  const close = () => {
    abort.current?.abort();
    setBook(null); setZip(null); // drop the blobs
    onClose();
  };

  async function start() {
    const ac = new AbortController();
    abort.current = ac;
    setPhase("running"); setError(null); setBook(null); setZip(null); setPreview(null); setSaved([]); setElapsed(0);
    setProgress({ done: 0, total: ids.length, label: "Starting" });
    try {
      const lib = await import("../../../lib/vnotes/pdf");
      const o = { title, subtitle, includeSpoilers: spoilers, paper: ruled ? "ruled" as const : "plain" as const, siteUrl: await import("../../../lib/seo").then((m) => m.SITE_URL).catch(() => undefined) };
      const onProgress = (p: { done: number; total: number; label: string }) => setProgress(p);
      if (format === "book") {
        const r = await lib.buildStudyBook(ids, o, onProgress, ac.signal);
        setBook(r);
        setPreview(1);
      } else {
        setZip(await lib.buildNotesZip(ids, o, onProgress, ac.signal));
      }
      setPhase("done");
    } catch (e) {
      const lib = await import("../../../lib/vnotes/pdf");
      if (lib.isAbort(e)) setPhase("cancelled");
      else { setError((e as Error)?.message || "The export failed."); setPhase("error"); }
    } finally {
      abort.current = null;
    }
  }

  async function savePart(i: number) {
    const lib = await import("../../../lib/vnotes/pdf");
    const p = book?.parts.find((x) => x.index === i);
    if (!p) return;
    lib.saveBlob(p.blob, p.filename);
    lib.recordDownloads(p.noteIds);
    setSaved((s) => [...new Set([...s, p.filename])]);
  }
  async function saveAll() {
    for (const p of book?.parts ?? []) {
      await savePart(p.index);
      await new Promise((r) => setTimeout(r, 400)); // browsers drop back-to-back downloads
    }
  }
  async function saveZip() {
    if (!zip) return;
    const lib = await import("../../../lib/vnotes/pdf");
    lib.saveBlob(zip.blob, zip.filename);
    lib.recordDownloads(zip.files.map((f) => f.noteId));
    setSaved([zip.filename]);
  }

  const shown = book?.parts.find((p) => p.index === preview) ?? null;
  return (
    <dialog ref={dialog} aria-labelledby={headId} data-testid="vn-study-book"
      onCancel={(e) => { e.preventDefault(); if (!running) close(); }}
      className="m-auto max-h-[92vh] w-[min(56rem,calc(100vw-1.5rem))] overflow-auto rounded-card border border-surface-border bg-surface p-0 text-ink shadow-soft backdrop:bg-black/50">
      <div className="flex items-start gap-3 border-b border-surface-border p-4">
        <div className="min-w-0 flex-1">
          <h2 id={headId} className="font-display text-xl font-bold text-ink">Study book: {title}</h2>
          <p className="mt-1 text-sm text-ink-muted">{ids.length} note{ids.length === 1 ? "" : "s"} selected. Built from the notes' own content (real text, vector diagrams), in the hand-drawn design.</p>
        </div>
        <button type="button" onClick={close} disabled={running} aria-label="Close" className="rounded p-1 text-ink-muted hover:bg-hover/10 disabled:opacity-40"><X className="h-5 w-5" aria-hidden /></button>
      </div>

      <div className="p-4">
        <fieldset className="flex flex-wrap gap-4 text-sm" disabled={running}>
          <legend className="sr-only">Format and options</legend>
          <label className="flex items-center gap-2"><input type="radio" name="vn-book-format" checked={format === "book"} onChange={() => setFormat("book")} /> One PDF book{ids.length > 40 ? ` (${Math.ceil(ids.length / 40)} parts of up to 40 notes)` : ""}</label>
          <label className="flex items-center gap-2"><input type="radio" name="vn-book-format" checked={format === "zip"} onChange={() => setFormat("zip")} /> ZIP of separate PDFs</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={spoilers} onChange={(e) => setSpoilers(e.target.checked)} /> Include SQL reference solutions</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={ruled} onChange={(e) => setRuled(e.target.checked)} /> Ruled paper</label>
        </fieldset>
        <p className="mt-2 text-xs text-ink-faint">Python reference solutions are never included here; download a Python note from its own page after you reveal or solve it.</p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!running && <Button onClick={start} data-testid="vn-book-start">{phase === "idle" ? "Build" : "Build again"}</Button>}
          {running && <Button variant="secondary" onClick={() => abort.current?.abort()} data-testid="vn-book-cancel">Cancel</Button>}
          {running && <span className="inline-flex items-center gap-2 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{secs(elapsed)}</span>}
        </div>

        {running && (
          <div className="mt-3" role="status" aria-live="polite" data-testid="vn-book-progress">
            <ProgressBar value={progress.done} max={Math.max(1, progress.total)} label={`${progress.done} of ${progress.total} notes`} />
            <p className="mt-1 text-sm text-ink-muted">{progress.label}…</p>
          </div>
        )}
        {phase === "cancelled" && <p className="mt-3 text-sm text-ink-muted" role="status">Cancelled. Nothing was saved.</p>}
        {phase === "error" && <p className="mt-3 text-sm text-danger" role="alert">{error} <button type="button" className="underline" onClick={start}>Try again</button></p>}

        {book && phase === "done" && (
          <div className="mt-4" data-testid="vn-book-result">
            <p className="text-sm text-ink" role="status">
              Ready: {book.parts.reduce((a, p) => a + p.noteIds.length, 0)} of {book.requested} notes, {book.parts.reduce((a, p) => a + p.pages, 0)} pages
              {book.parts.length > 1 ? ` in ${book.parts.length} parts` : ""}, {kb(book.parts.reduce((a, p) => a + p.blob.size, 0))}, built in {secs(book.ms)}. Preview, then save.
            </p>
            <MissingList missing={book.missing} />
            <ul className="mt-3 divide-y divide-surface-border border-y border-surface-border">
              {book.parts.map((p) => (
                <li key={p.index} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="min-w-0 flex-1">{book.parts.length > 1 ? `Part ${p.index} of ${p.count}: ` : ""}{p.noteIds.length} notes, {p.pages} pages, {kb(p.blob.size)}{saved.includes(p.filename) ? " · saved" : ""}</span>
                  <Button variant="secondary" size="sm" aria-pressed={preview === p.index} onClick={() => setPreview(p.index)}><Eye className="h-4 w-4" aria-hidden />Preview</Button>
                  <Button size="sm" onClick={() => savePart(p.index)}><Download className="h-4 w-4" aria-hidden />Save PDF</Button>
                </li>
              ))}
            </ul>
            {book.parts.length > 1 && <Button className="mt-2" variant="secondary" size="sm" onClick={saveAll}>Save all {book.parts.length} parts</Button>}
            {shown && (
              <div className="mt-4" data-testid="vn-book-preview">
                <Suspense fallback={<Skeleton className="h-[480px]" />}><PdfViewer key={shown.index} blob={shown.blob} /></Suspense>
              </div>
            )}
          </div>
        )}

        {zip && phase === "done" && (
          <div className="mt-4" data-testid="vn-zip-result">
            <p className="text-sm text-ink" role="status">Ready: {zip.files.length} of {zip.requested} PDFs, {zip.files.reduce((a, f) => a + f.pages, 0)} pages, ZIP {kb(zip.blob.size)}, built in {secs(zip.ms)}.{saved.length ? " Saved." : ""}</p>
            <MissingList missing={zip.missing} />
            <details className="mt-2 text-sm"><summary className="cursor-pointer text-ink-muted">Files in the ZIP ({zip.files.length + 1})</summary>
              <ul className="mt-1 max-h-48 overflow-auto font-mono text-xs text-ink-muted">{zip.files.map((f) => <li key={f.name}>{f.name} · {f.pages} p · {kb(f.bytes)}</li>)}<li>CONTENTS.txt</li></ul>
            </details>
            <Button className="mt-3" onClick={saveZip}><Download className="h-4 w-4" aria-hidden />Save ZIP</Button>
          </div>
        )}
      </div>
    </dialog>
  );
}
