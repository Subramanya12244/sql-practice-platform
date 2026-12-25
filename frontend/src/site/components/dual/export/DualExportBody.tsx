/**
 * Dual-format mode of the Knowledge Library export dialog (Agent G). Opened through components/klib/export/ExportDialog with
 * `dual`, so it shares the dialog shell, styles, item lists and progress bar with the study-pack export.
 *
 * 1. Options and preview: format (printed / handwritten / both), order for both (per topic or grouped by format), output
 *    (one merged PDF, a ZIP of separate PDFs, or both). The plan (lib/dual/exportPlan.ts) is shown before anything is built:
 *    courses, modules, topics, printed and handwritten counts, total PDFs, ZIP entries and the exact file names, and every
 *    topic that is unavailable in a chosen format, by name and reason.
 * 2. Build: overall progress, the topic and format being built, successes and failures; Cancel stops at once.
 * 3. Done: each merged PDF part (pages, size, Save) and the ZIP (Save: streamed from the built PDFs with INDEX.md); failures
 *    listed with reasons and a "Retry failed" button.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2, RotateCcw } from "lucide-react";
import { Button } from "../../ui";
import { Bar, DialogShell, ItemList } from "../../klib/export/parts";
import { saveFile, isAbortError } from "../../../lib/klib/export";
import { subjectMeta } from "../../../lib/klib/subjects";
import { DUAL_PREVIEW, hasPublished, statusOf } from "../../../lib/dual/registry";
import type { SelItem } from "../../../lib/dual/selection";
import { FORMAT_NAME, planDualExport, type Availability, type DualMode, type DualOrder, type FormatChoice } from "../../../lib/dual/exportPlan";
import type { NoteId } from "../../../lib/vnotes/types";
import type { DualRunState, RunProgress } from "./runDual";
import css from "../../klib/export/export.css?inline";

type Phase = "setup" | "running" | "done" | "cancelled" | "error";
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Printed: every selected topic is a printed source. Handwritten: only when a note is servable in this build. */
export function availabilityOf(id: string): Availability {
  const st = statusOf(id);
  return {
    printed: true,
    handwritten: hasPublished(id),
    reason: { handwritten: st === null ? "No handwritten note for this topic yet." : `The handwritten note is ${st === "review" ? "under review" : "a draft"}, not published yet.` },
  };
}

export function DualExportBody({ items, title, onClose }: { items: SelItem[]; title: string; onClose: () => void }) {
  const [format, setFormat] = useState<FormatChoice>("both");
  const [order, setOrder] = useState<DualOrder>("topic");
  const [mode, setMode] = useState<DualMode>("merged");
  const [phase, setPhase] = useState<Phase>("setup");
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<DualRunState | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [zipBusy, setZipBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const running = phase === "running";
  const plan = useMemo(() => planDualExport(items, {
    format, order, mode, title, availability: availabilityOf, courseLabel: (c) => subjectMeta(c).label,
  }), [items, format, order, mode, title]);
  useEffect(() => () => abort.current?.abort(), []);

  async function start(retry = false) {
    const ac = new AbortController();
    abort.current = ac;
    setPhase("running"); setError(null); setSaved([]);
    try {
      const lib = await import("./runDual");
      const state = retry && run ? run : lib.emptyRunState();
      const deps = await lib.defaultDeps();
      const only = retry && run ? lib.failedKeys(run) : undefined;
      await lib.runDualExport(plan, deps, state, (p) => setProgress(p), ac.signal, only);
      setRun({ ...state });
      setPhase("done");
    } catch (e) {
      if (isAbortError(e)) setPhase("cancelled");
      else { setError((e as Error)?.message || "The export failed."); setPhase("error"); }
    } finally {
      abort.current = null;
    }
  }
  async function savePart(i: number) {
    const p = run?.parts.get(i);
    if (!p) return;
    try {
      setError(null);
      await saveFile(p.blob, p.filename);
      setSaved((s) => [...new Set([...s, p.filename])]);
    } catch (e) {
      setError((e as Error)?.message || "The file could not be saved.");
    }
  }
  async function saveZip() {
    if (!run) return;
    setZipBusy(true);
    setError(null);
    try {
      const { buildZipBlob } = await import("./runDual");
      const z = await buildZipBlob(plan, run);
      await saveFile(z.blob, z.filename);
      setSaved((s) => [...new Set([...s, z.filename])]);
    } catch (e) {
      setError((e as Error)?.message || "The ZIP could not be built.");
    } finally {
      setZipBusy(false);
    }
  }

  const unavailable = plan.unavailable.map((u) => ({ id: u.topicId as NoteId, title: `${u.title} · ${FORMAT_NAME[u.format]}`, reason: u.reason }));
  const failures = run ? [...new Map(run.failures.map((f) => [f.entry.key, f])).values()] : [];
  const parts = run ? [...run.parts.values()].sort((a, b) => a.index - b.index) : [];
  const zipFiles = run ? plan.entries.filter((e) => run.files.has(e.key)) : [];
  const wantZip = mode !== "merged";
  const nothing = plan.entries.length === 0;

  return (
    <DialogShell title={title} running={running} onClose={() => { abort.current?.abort(); onClose(); }}
      intro={<>{plural(items.length, "topic")} selected. PDFs are built in your browser from the pages' own content: real text, code, tables, the handwritten sheets' diagrams, page numbers.</>}>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div data-testid="dual-export">
        <fieldset className="klx-opts" disabled={running}>
          <legend className="klx-key" style={{ flexBasis: "100%" }}>Format</legend>
          <label><input type="radio" name="dx-format" checked={format === "printed"} onChange={() => setFormat("printed")} data-testid="dx-format-printed" /> Printed only</label>
          <label><input type="radio" name="dx-format" checked={format === "handwritten"} onChange={() => setFormat("handwritten")} data-testid="dx-format-handwritten" /> Handwritten only</label>
          <label><input type="radio" name="dx-format" checked={format === "both"} onChange={() => setFormat("both")} data-testid="dx-format-both" /> Both</label>
        </fieldset>
        {format === "both" && (
          <fieldset className="klx-opts mt-2" disabled={running}>
            <legend className="klx-key" style={{ flexBasis: "100%" }}>Order</legend>
            <label><input type="radio" name="dx-order" checked={order === "topic"} onChange={() => setOrder("topic")} data-testid="dx-order-topic" /> Per topic: printed, then handwritten</label>
            <label><input type="radio" name="dx-order" checked={order === "format"} onChange={() => setOrder("format")} data-testid="dx-order-format" /> Grouped by format</label>
          </fieldset>
        )}
        <fieldset className="klx-opts mt-2" disabled={running}>
          <legend className="klx-key" style={{ flexBasis: "100%" }}>Output</legend>
          <label><input type="radio" name="dx-mode" checked={mode === "merged"} onChange={() => setMode("merged")} data-testid="dx-mode-merged" /> One merged PDF</label>
          <label><input type="radio" name="dx-mode" checked={mode === "zip"} onChange={() => setMode("zip")} data-testid="dx-mode-zip" /> ZIP of separate PDFs</label>
          <label><input type="radio" name="dx-mode" checked={mode === "both"} onChange={() => setMode("both")} data-testid="dx-mode-both" /> Both</label>
        </fieldset>

        <section aria-label="What will be exported" className="mt-4" data-testid="dx-plan">
          <table className="klx-table">
            <caption className="klx-sr">Export preview</caption>
            <tbody>
              <tr><th scope="row">Courses</th><td data-testid="dx-courses">{plan.courses.join(", ") || "none"}</td></tr>
              <tr><th scope="row">Modules</th><td className="klx-num" data-testid="dx-modules">{plan.modules.length}</td></tr>
              <tr><th scope="row">Topics</th><td className="klx-num" data-testid="dx-topics">{plan.topics}</td></tr>
              <tr><th scope="row">Printed sections</th><td className="klx-num" data-testid="dx-printed">{plan.printedCount}</td></tr>
              <tr><th scope="row">Handwritten sections</th><td className="klx-num" data-testid="dx-handwritten">{plan.handwrittenCount}</td></tr>
              <tr><th scope="row">Total PDFs</th><td className="klx-num" data-testid="dx-total">{plan.totalPdfs}</td></tr>
              {wantZip && <tr><th scope="row">ZIP entries</th><td className="klx-num" data-testid="dx-zip-entries">{plan.zipEntries.length}{plan.zipEntries.length ? " (PDFs + INDEX.md)" : ""}</td></tr>}
              <tr><th scope="row">Output</th><td>{mode === "merged" ? "One merged PDF" : mode === "zip" ? "ZIP of separate PDFs" : "Merged PDF and ZIP"}{plan.mergedParts.length > 1 ? ` (merged PDF in ${plan.mergedParts.length} parts of up to 40 sections)` : ""}</td></tr>
              <tr><th scope="row">Pages</th><td className="text-ink-muted">Counted when built (not estimated).</td></tr>
            </tbody>
          </table>
          <ItemList items={unavailable} testId="dx-unavailable"
            heading={`Unavailable (${unavailable.length}): listed on the cover${wantZip ? " and in INDEX.md" : ""}, never replaced by a blank page.`} />
          {DUAL_PREVIEW && <p className="mt-2 text-xs text-ink-muted" data-testid="dx-preview-note">Preview build: draft and under-review handwritten notes are included as available.</p>}
          {!nothing && (
            <details className="mt-2 text-sm"><summary className="cursor-pointer text-ink-muted">Files ({plan.mergedFiles.length + plan.zipEntries.length})</summary>
              <ul className="mt-1 max-h-48 overflow-auto font-mono text-xs text-ink-muted" data-testid="dx-files">
                {plan.mergedFiles.map((f) => <li key={f}>{f}</li>)}
                {plan.zipEntries.length > 0 && <li>{plan.zipFile}:</li>}
                {plan.zipEntries.map((f) => <li key={f} style={{ paddingLeft: "1rem" }}>{f}</li>)}
              </ul>
            </details>
          )}
        </section>

        <div className="klx-actions">
          {!running && !nothing && <Button onClick={() => start(false)} data-testid="dx-build">{phase === "done" ? "Build again" : "Build"}</Button>}
          {running && <Button variant="secondary" onClick={() => abort.current?.abort()} data-testid="dx-cancel">Cancel</Button>}
          {nothing && <p className="text-sm text-ink" role="alert" data-testid="dx-nothing">Nothing in this selection is available in the chosen format, so there is nothing to build.</p>}
        </div>

        {(running || (progress && phase !== "setup")) && progress && (
          <div className="mt-3" role="status" aria-live="polite" data-testid="dx-progress">
            <Bar done={progress.done} total={Math.max(1, progress.total)} label={`${progress.done} of ${progress.total} steps`} />
            <p className="mt-1 text-sm text-ink-muted">
              <span className="klx-n">{progress.done} of {progress.total}</span>
              {progress.current ? <> · {progress.current.label}: <strong className="font-medium text-ink">{progress.current.title}</strong></> : null}
              {" · "}<span data-testid="dx-ok">{progress.ok} built</span>, <span data-testid="dx-failed-count">{progress.failed} failed</span>
              {running && <Loader2 className="ml-2 inline h-4 w-4 animate-spin" aria-hidden />}
            </p>
          </div>
        )}
        {phase === "cancelled" && <p className="mt-3 text-sm text-ink-muted" role="status" data-testid="dx-cancelled">Cancelled. Nothing was saved.</p>}
        {/* Also after a finished export: a ZIP that cannot be built or a part that cannot be saved reports here (it used to fail silently). */}
        {error && (phase === "error" || phase === "done") && <p className="mt-3 text-sm text-danger" role="alert" data-testid="dx-error">{error}</p>}

        {phase === "done" && run && (
          <div className="mt-4" data-testid="dx-result">
            <p className="text-sm text-ink" role="status">
              Ready{parts.length ? `: ${plural(parts.length, "merged PDF")}, ${parts.reduce((a, p) => a + p.pages, 0)} pages` : ""}
              {wantZip ? `${parts.length ? "; " : ": "}${plural(zipFiles.length, "separate PDF")} for the ZIP` : ""}.
              {failures.length ? ` ${plural(failures.length, "section")} failed.` : ""}
            </p>
            {failures.length > 0 && (
              <>
                <ItemList items={failures.map((f) => ({ id: f.entry.topicId as NoteId, title: `${f.entry.title} · ${FORMAT_NAME[f.entry.format]}`, reason: f.reason }))} tone="error" testId="dx-failed"
                  heading={`Could not be built (${failures.length}): named on the cover${wantZip ? " and in INDEX.md" : ""}.`} />
                <Button className="mt-2" variant="secondary" size="sm" onClick={() => start(true)} data-testid="dx-retry"><RotateCcw className="h-4 w-4" aria-hidden />Retry failed ({failures.length})</Button>
              </>
            )}
            {parts.length > 0 && (
              <ul className="klx-rows mt-3">
                {parts.map((p) => (
                  <li key={p.index} className="klx-row" data-part={p.index}>
                    <span className="klx-row__title">{p.count > 1 ? `Part ${p.index} of ${p.count}: ` : "Merged PDF: "}{plural(p.keys.length, "section")}, {p.pages} pages, {kb(p.blob.size)}<span className="klx-row__sub">{p.filename}{saved.includes(p.filename) ? " · saved" : ""}</span></span>
                    <span className="klx-row__end"><Button size="sm" onClick={() => savePart(p.index - 1)} data-testid="dx-save-pdf"><Download className="h-4 w-4" aria-hidden />Save PDF</Button></span>
                  </li>
                ))}
              </ul>
            )}
            {wantZip && zipFiles.length > 0 && (
              <div className="klx-row mt-2">
                <span className="klx-row__title">ZIP: {plural(zipFiles.length, "PDF")} + INDEX.md<span className="klx-row__sub">{plan.zipFile}{saved.includes(plan.zipFile) ? " · saved" : ""}</span></span>
                <span className="klx-row__end"><Button size="sm" onClick={saveZip} disabled={zipBusy} data-testid="dx-save-zip">{zipBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}Save ZIP</Button></span>
              </div>
            )}
          </div>
        )}
      </div>
    </DialogShell>
  );
}
