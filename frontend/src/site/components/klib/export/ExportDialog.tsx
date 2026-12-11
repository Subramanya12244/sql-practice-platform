/**
 * Knowledge Library export dialog (Agent F, stage 2). Default export, loaded on demand by LibraryExportSlot.
 *
 * 1. Preview: every item classified before anything is built: title, kind, page estimate; items without a PDF version are
 *    listed as excluded with the reason (and written on the PDF cover / into CONTENTS.txt). Any note can be rendered alone and
 *    shown with pdf.js (the real PDF bytes) before the whole pack is built.
 * 2. Build: one combined PDF (numbered parts of ≤ 40 notes) or a ZIP of one PDF per note; progress "n of N", Cancel at any
 *    time (stops the worker), per-note load errors listed.
 * 3. Done: summary (notes, pages, size, time, exclusions, failures), preview of the built PDF, Save.
 */
import { useEffect, useId, useRef, useState, type ComponentType } from "react";
import { Download, Eye, Loader2, X } from "lucide-react";
import { Button } from "../../ui";
import type { NoteId } from "../../../lib/vnotes/types";
import type { BookResult, MissingNote, ZipResult } from "../../../lib/vnotes/pdf";
import { buildPackBook, buildPackZip, isAbortError, planPack, renderPreview, saveFile, type PackItem, type PackPlan } from "../../../lib/klib/export";

export interface ExportDialogProps {
  items: PackItem[];
  title: string;
  subtitle?: string;
  /** The items are the learner's pack (shows that the pack is kept after download). */
  fromPack?: boolean;
  initialFormat?: "book" | "zip";
  onClose: () => void;
}

type Phase = "planning" | "ready" | "running" | "done" | "error" | "cancelled";
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function ItemList({ items, heading, tone, testId }: { items: MissingNote[]; heading: string; tone?: "error"; testId: string }) {
  if (!items.length) return null;
  return (
    <div className="klx-excluded" data-tone={tone} data-testid={testId}>
      <p className="font-medium text-ink">{heading}</p>
      <ul>{items.map((m) => <li key={m.id}><strong className="font-medium text-ink">{m.title ?? m.id}</strong> <code className="text-xs">{m.id}</code>: {m.reason}</li>)}</ul>
    </div>
  );
}

function Bar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={label} className="klx-bar"><span style={{ width: `${pct}%` }} /></div>
  );
}

export default function ExportDialog({ items, title, subtitle, fromPack, initialFormat = "book", onClose }: ExportDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const abort = useRef<AbortController | null>(null);
  const previewAbort = useRef<AbortController | null>(null);
  const headId = useId();
  const [format, setFormat] = useState<"book" | "zip">(initialFormat);
  const [spoilers, setSpoilers] = useState(false);
  const [ruled, setRuled] = useState(false);
  const [phase, setPhase] = useState<Phase>("planning");
  const [plan, setPlan] = useState<PackPlan | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0, label: "" });
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [book, setBook] = useState<BookResult | null>(null);
  const [zip, setZip] = useState<ZipResult | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [Viewer, setViewer] = useState<ComponentType<{ blob: Blob }> | null>(null);
  const [preview, setPreview] = useState<{ key: string; label: string; blob?: Blob; pages?: number; busy?: boolean; error?: string } | null>(null);
  const running = phase === "running";
  const hasSql = !!plan?.rows.some((r) => r.noteId.startsWith("sql:"));

  useEffect(() => {
    const d = dialog.current;
    if (d && typeof d.showModal === "function" && !d.open) d.showModal();
    else if (d) d.setAttribute("open", "");
    const ac = new AbortController();
    void planPack(items, { signal: ac.signal }).then((p) => { if (!ac.signal.aborted) { setPlan(p); setPhase("ready"); } })
      .catch((e: Error) => { if (!ac.signal.aborted) { setError(e.message || "The selection could not be prepared."); setPhase("error"); } });
    return () => { ac.abort(); abort.current?.abort(); previewAbort.current?.abort(); };
    // The dialog is opened for one selection; a new selection mounts a new dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!running) return;
    const t0 = Date.now();
    const iv = setInterval(() => setElapsed(Date.now() - t0), 500);
    return () => clearInterval(iv);
  }, [running]);

  const loadViewer = async () => {
    if (Viewer) return;
    const m = await import("../../PdfViewer");
    setViewer(() => m.default);
  };

  const close = () => {
    abort.current?.abort();
    previewAbort.current?.abort();
    setBook(null); setZip(null); setPreview(null);
    onClose();
  };

  async function previewNote(noteId: NoteId, label: string) {
    previewAbort.current?.abort();
    const ac = new AbortController();
    previewAbort.current = ac;
    setPreview({ key: noteId, label, busy: true });
    try {
      const [r] = await Promise.all([renderPreview(noteId, ac.signal), loadViewer()]);
      if (!ac.signal.aborted) setPreview({ key: noteId, label, blob: r.blob, pages: r.pages });
    } catch (e) {
      if (!isAbortError(e)) setPreview({ key: noteId, label, error: (e as Error)?.message || "The preview could not be built." });
    }
  }

  async function start() {
    if (!plan) return;
    previewAbort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setPhase("running"); setError(null); setBook(null); setZip(null); setSaved([]); setElapsed(0); setPreview(null);
    setProgress({ done: 0, total: plan.rows.length, label: "Starting" });
    const o = { title, subtitle, includeSpoilers: spoilers, paper: ruled ? "ruled" as const : "plain" as const };
    const onProgress = (p: { done: number; total: number; label: string }) => setProgress(p);
    try {
      if (format === "book") {
        const r = await buildPackBook(plan, o, onProgress, ac.signal);
        setBook(r);
        await loadViewer();
        const first = r.parts[0];
        if (first) setPreview({ key: `part:${first.index}`, label: r.parts.length > 1 ? `Part ${first.index} of ${first.count}` : "The study pack", blob: first.blob, pages: first.pages });
      } else {
        setZip(await buildPackZip(plan, o, onProgress, ac.signal));
      }
      setPhase("done");
    } catch (e) {
      if (isAbortError(e)) setPhase("cancelled");
      else { setError((e as Error)?.message || "The export failed."); setPhase("error"); }
    } finally {
      abort.current = null;
    }
  }

  async function savePart(i: number) {
    const p = book?.parts.find((x) => x.index === i);
    if (!p) return;
    await saveFile(p.blob, p.filename);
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
    await saveFile(zip.blob, zip.filename);
    setSaved([zip.filename]);
  }

  const titleOf = (id: string) => plan?.rows.find((r) => r.noteId === id)?.item.title;
  const failed = (book?.missing ?? zip?.missing ?? []).map((m) => ({ ...m, title: m.title ?? titleOf(m.id) }));
  const nRows = plan?.rows.length ?? 0;
  const nExcluded = plan?.excluded.length ?? 0;

  return (
    <dialog ref={dialog} aria-labelledby={headId} data-testid="klx-dialog" className="klx-dialog"
      onCancel={(e) => { e.preventDefault(); if (!running) close(); }}>
      <div className="klx-dialog__head">
        <div className="min-w-0 flex-1">
          <h2 id={headId}>Download: {title}</h2>
          <p className="mt-1 text-sm text-ink-muted">{plural(items.length, "item")} selected. PDFs are built in your browser from the notes' own content: real text, vector diagrams, code and output tables, page numbers.</p>
        </div>
        <button type="button" onClick={close} disabled={running} aria-label="Close" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-muted hover:text-ink disabled:opacity-40"><X className="h-5 w-5" aria-hidden /></button>
      </div>

      <div className="klx-dialog__body">
        {phase === "planning" && <p className="inline-flex items-center gap-2 text-sm text-ink-muted" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />Checking the selection…</p>}

        {plan && (
          <section aria-label="What will be exported" data-testid="klx-plan">
            <p className="text-sm text-ink" role="status">
              <span className="klx-n">{nRows}</span> {nRows === 1 ? "note" : "notes"} will be exported, about <span className="klx-n">{plan.pages}</span> pages
              {format === "book" && nRows > 40 ? ` in ${Math.ceil(nRows / 40)} parts of up to 40 notes` : ""}.
              {nExcluded ? ` ${plural(nExcluded, "item")} cannot be exported and ${nExcluded === 1 ? "is" : "are"} listed below.` : ""}
            </p>
            {nRows > 0 && (
              <div className="klx-scroll mt-2">
                <table className="klx-table" data-testid="klx-plan-table">
                  <caption className="klx-sr">Notes in this export, with their kind and page estimate</caption>
                  <thead><tr><th scope="col">Title</th><th scope="col">Kind</th><th scope="col" className="klx-num">Pages</th><th scope="col"><span className="klx-sr">Preview</span></th></tr></thead>
                  <tbody>
                    {plan.rows.map((r) => (
                      <tr key={r.noteId} data-row={r.noteId}>
                        <td>{r.item.title}</td>
                        <td className="text-ink-muted">{r.label}</td>
                        <td className="klx-num" title="Estimate">≈ {r.pages}</td>
                        <td><Button size="sm" variant="ghost" disabled={running} aria-pressed={preview?.key === r.noteId} aria-label={`Preview the PDF of ${r.item.title}`} onClick={() => previewNote(r.noteId, r.item.title)}><Eye className="h-4 w-4" aria-hidden />Preview</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <ItemList items={plan.excluded} testId="klx-excluded" heading={`Excluded before download (${nExcluded}): these have no PDF version. The PDF cover and CONTENTS.txt list them too.`} />
          </section>
        )}

        {plan && nRows > 0 && phase !== "done" && (
          <fieldset className="klx-opts mt-4" disabled={running}>
            <legend className="klx-sr">Format and options</legend>
            <label><input type="radio" name="klx-format" checked={format === "book"} onChange={() => setFormat("book")} data-testid="klx-format-book" /> One combined PDF</label>
            <label><input type="radio" name="klx-format" checked={format === "zip"} onChange={() => setFormat("zip")} data-testid="klx-format-zip" /> ZIP of separate PDFs</label>
            {hasSql && <label><input type="checkbox" checked={spoilers} onChange={(e) => setSpoilers(e.target.checked)} /> Include SQL reference solutions</label>}
            <label><input type="checkbox" checked={ruled} onChange={(e) => setRuled(e.target.checked)} /> Ruled paper</label>
          </fieldset>
        )}

        <div className="klx-actions">
          {plan && nRows > 0 && !running && <Button onClick={start} data-testid="klx-build">{phase === "done" ? "Build again" : format === "book" ? "Build the PDF" : "Build the ZIP"}</Button>}
          {running && <Button variant="secondary" onClick={() => abort.current?.abort()} data-testid="klx-cancel">Cancel</Button>}
          {running && <span className="inline-flex items-center gap-2 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /><span className="klx-n">{secs(elapsed)}</span></span>}
          {plan && nRows === 0 && <p className="text-sm text-ink" role="alert">Nothing in this selection has a PDF version, so there is nothing to build.</p>}
        </div>

        {running && (
          <div className="mt-3" role="status" aria-live="polite" data-testid="klx-progress">
            <Bar done={progress.done} total={Math.max(1, progress.total)} label={`${progress.done} of ${progress.total} notes`} />
            <p className="mt-1 text-sm text-ink-muted"><span className="klx-n">{progress.done} of {progress.total}</span> · {progress.label}…</p>
          </div>
        )}
        {phase === "cancelled" && <p className="mt-3 text-sm text-ink-muted" role="status" data-testid="klx-cancelled">Cancelled. Nothing was saved.</p>}
        {phase === "error" && <p className="mt-3 text-sm text-danger" role="alert" data-testid="klx-error">{error} {plan && <button type="button" className="underline" onClick={start}>Try again</button>}</p>}

        {book && phase === "done" && (
          <div className="mt-4" data-testid="klx-book-result">
            <p className="text-sm text-ink" role="status">
              Ready: {book.parts.reduce((a, p) => a + p.noteIds.length, 0)} of {book.requested} items, {book.parts.reduce((a, p) => a + p.pages, 0)} pages
              {book.parts.length > 1 ? ` in ${book.parts.length} parts` : ""}, {kb(book.parts.reduce((a, p) => a + p.blob.size, 0))}, built in {secs(book.ms)}.
              {nExcluded ? ` ${plural(nExcluded, "item")} excluded (no PDF version).` : ""}{failed.length ? ` ${plural(failed.length, "note")} failed.` : ""} Preview, then save.
            </p>
            <ItemList items={failed} tone="error" testId="klx-failed" heading={`Could not be built (${failed.length}): not in the file.`} />
            <ul className="klx-rows mt-3">
              {book.parts.map((p) => (
                <li key={p.index} className="klx-row">
                  <span className="klx-row__title">{book.parts.length > 1 ? `Part ${p.index} of ${p.count}: ` : ""}{plural(p.noteIds.length, "note")}, {p.pages} pages, {kb(p.blob.size)}<span className="klx-row__sub">{p.filename}{saved.includes(p.filename) ? " · saved" : ""}</span></span>
                  <span className="klx-row__end">
                    <Button variant="ghost" size="sm" aria-pressed={preview?.key === `part:${p.index}`} onClick={() => setPreview({ key: `part:${p.index}`, label: `Part ${p.index}`, blob: p.blob, pages: p.pages })}><Eye className="h-4 w-4" aria-hidden />Preview</Button>
                    <Button size="sm" onClick={() => savePart(p.index)} data-testid="klx-save-pdf"><Download className="h-4 w-4" aria-hidden />Save PDF</Button>
                  </span>
                </li>
              ))}
            </ul>
            {book.parts.length > 1 && <Button className="mt-2" variant="secondary" size="sm" onClick={saveAll}>Save all {book.parts.length} parts</Button>}
          </div>
        )}

        {zip && phase === "done" && (
          <div className="mt-4" data-testid="klx-zip-result">
            <p className="text-sm text-ink" role="status">Ready: {zip.files.length} of {zip.requested} items as PDFs, {zip.files.reduce((a, f) => a + f.pages, 0)} pages, ZIP {kb(zip.blob.size)}, built in {secs(zip.ms)}.{nExcluded ? ` ${plural(nExcluded, "item")} excluded (listed in CONTENTS.txt).` : ""}{saved.length ? " Saved." : ""}</p>
            <ItemList items={failed} tone="error" testId="klx-failed" heading={`Could not be built (${failed.length}): not in the ZIP, listed in CONTENTS.txt.`} />
            <details className="mt-2 text-sm"><summary className="cursor-pointer text-ink-muted">Files in the ZIP ({zip.files.length + 1})</summary>
              <ul className="mt-1 max-h-48 overflow-auto font-mono text-xs text-ink-muted">{zip.files.map((f) => <li key={f.name}>{f.name} · {f.pages} p · {kb(f.bytes)}</li>)}<li>CONTENTS.txt</li></ul>
            </details>
            <Button className="mt-3" onClick={saveZip} data-testid="klx-save-zip"><Download className="h-4 w-4" aria-hidden />Save ZIP</Button>
          </div>
        )}
        {phase === "done" && fromPack && <p className="mt-3 text-xs text-ink-muted">Your pack is kept on this device; clear it from the Study packs section when you no longer need it.</p>}

        {preview && (
          <div className="klx-preview" data-testid="klx-preview">
            <p className="text-sm text-ink-muted" role="status">
              Preview: {preview.label}{preview.pages ? ` · ${preview.pages} pages` : ""}{preview.busy ? " · drawing…" : ""}
            </p>
            {preview.error && <p className="text-sm text-danger" role="alert">{preview.error}</p>}
            {preview.blob && Viewer && <div className="mt-2"><Viewer key={preview.key} blob={preview.blob} /></div>}
          </div>
        )}
      </div>
    </dialog>
  );
}
