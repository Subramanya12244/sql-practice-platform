/**
 * Shared parts of the Knowledge Library export dialog (Agent F, extracted by G for the dual-format mode): the dialog shell,
 * the excluded/failed item list and the progress bar. Same markup and classes (export.css) in both modes.
 */
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import type { MissingNote } from "../../../lib/vnotes/pdf";

export function ItemList({ items, heading, tone, testId }: { items: MissingNote[]; heading: string; tone?: "error"; testId: string }) {
  if (!items.length) return null;
  return (
    <div className="klx-excluded" data-tone={tone} data-testid={testId}>
      <p className="font-medium text-ink">{heading}</p>
      <ul>{items.map((m, i) => <li key={`${m.id}-${i}`}><strong className="font-medium text-ink">{m.title ?? m.id}</strong> <code className="text-xs">{m.id}</code>: {m.reason}</li>)}</ul>
    </div>
  );
}

export function Bar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={label} className="klx-bar"><span style={{ width: `${pct}%` }} /></div>
  );
}

/** The modal <dialog> with the export heading and Close (disabled while a build runs; Escape closes only when idle). */
export function DialogShell({ title, intro, running, onClose, children }: { title: string; intro: ReactNode; running: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headId = useId();
  useEffect(() => {
    const d = dialog.current;
    if (d && typeof d.showModal === "function" && !d.open) d.showModal();
    else if (d) d.setAttribute("open", "");
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby={headId} data-testid="klx-dialog" className="klx-dialog" onCancel={(e) => { e.preventDefault(); if (!running) onClose(); }}>
      <div className="klx-dialog__head">
        <div className="min-w-0 flex-1">
          <h2 id={headId}>Download: {title}</h2>
          <p className="mt-1 text-sm text-ink-muted">{intro}</p>
        </div>
        <button type="button" onClick={onClose} disabled={running} aria-label="Close" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-muted hover:text-ink disabled:opacity-40"><X className="h-5 w-5" aria-hidden /></button>
      </div>
      <div className="klx-dialog__body">{children}</div>
    </dialog>
  );
}
