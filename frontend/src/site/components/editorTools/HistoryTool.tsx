/**
 * History tool panel (docs/editor-debug/briefs/E7_SCHEMA_HISTORY.md): the local snapshots of this document (lib/snapshots/store.ts),
 * named checkpoints pinned first, the rest grouped by day. Selecting a snapshot previews a line diff against the text now; Restore
 * first saves the current text as a safety snapshot, then replaces the editor text as one undoable edit (`editorApi.setValue`).
 * Recording itself happens in `useSnapshots` (lib/snapshots/useSnapshots.ts), called by the workbench. Lazy chunk, default export.
 *
 * Keyboard: the list is one listbox (arrow keys, Home/End move and preview; Delete asks to delete the selected snapshot).
 */
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { Bookmark, Clock, History as HistoryIcon, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import type { ToolPanelProps } from "../../lib/editorTools/types";
import { snapshots, type DocRef, type Snapshot } from "../../lib/snapshots/store";
import { diffLines, diffSummary } from "../../lib/snapshots/diff";
import { buttonClass } from "../ui";
import { DiffView } from "./history/DiffView";
import { buildTimeline, kindLabel, sizeLabel, timeLabel } from "./history/timeline";

const quietBtn = "inline-flex min-h-[36px] items-center gap-1.5 rounded-control px-2.5 text-xs font-medium text-ink-muted hover:bg-hover/10 hover:text-ink focus-visible:outline-2 disabled:pointer-events-none disabled:opacity-50 [@media(pointer:coarse)]:min-h-[44px]";

type Pending = { kind: "restore" | "delete"; id: string } | null;

export default function HistoryTool({ docKey, language, source, editorApi }: ToolPanelProps) {
  const doc = useMemo<DocRef>(() => ({ docKey, language }), [docKey, language]);
  const version = useSyncExternalStore(snapshots.subscribe, snapshots.getVersion, snapshots.getVersion);
  // `version` is the store's change signal: a new snapshot or a deletion re-reads the list.
  const list = useMemo(() => { void version; return snapshots.list(doc); }, [doc, version]);
  const groups = useMemo(() => buildTimeline(list), [list]);
  const ordered = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [pending, setPending] = useState<Pending>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const baseId = useId();

  const selected = ordered.find((s) => s.id === selectedId) ?? null;
  useEffect(() => {
    if (selectedId && !ordered.some((s) => s.id === selectedId)) setSelectedId(ordered[0]?.id ?? null);
  }, [ordered, selectedId]);
  useEffect(() => { setSelectedId(null); setPending(null); setNaming(false); }, [docKey, language]);
  useEffect(() => { if (naming) nameRef.current?.focus(); }, [naming]);

  const current = () => editorApi?.getValue() ?? source;
  const diff = useMemo(() => (selected ? diffLines(selected.text, source) : null), [selected, source]);
  const optionId = (id: string) => `${baseId}-snap-${id}`;
  const available = snapshots.available();

  const say = (msg: string) => { setError(""); setStatus(msg); };

  const saveCheckpoint = () => {
    const r = snapshots.add(doc, current(), "named", { name });
    if (!r.ok) {
      setError(r.reason === "limit" ? `This document already has ${snapshots.limits.named} named checkpoints. Delete one to add another.` : "This browser could not save the checkpoint (storage is full or blocked).");
      return;
    }
    setNaming(false);
    setName("");
    setSelectedId(r.snapshot.id);
    say(`Checkpoint "${r.snapshot.name}" saved.`);
  };

  const restore = (s: Snapshot) => {
    if (!editorApi) return;
    const now = current();
    const saved = now === s.text ? null : snapshots.add(doc, now, "safety", { reason: "Before restore" });
    editorApi.setValue(s.text);
    setPending(null);
    if (saved && !saved.ok && saved.reason === "storage") {
      setStatus("");
      setError("Restored, but your previous text could not be saved to history first. Press Ctrl/⌘+Z in the editor to undo the restore.");
    } else say(`Restored the snapshot from ${timeLabel(s.at)}. Your previous text is in history; Ctrl/⌘+Z in the editor also undoes it.`);
  };

  const remove = (s: Snapshot) => {
    const idx = ordered.findIndex((x) => x.id === s.id);
    snapshots.remove(doc, s.id);
    setPending(null);
    setSelectedId(ordered[idx + 1]?.id ?? ordered[idx - 1]?.id ?? null);
    say(`${s.kind === "named" ? `Checkpoint "${s.name}"` : "Snapshot"} deleted.`);
    listRef.current?.focus();
  };

  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!ordered.length) return;
    const i = selected ? ordered.indexOf(selected) : -1;
    let next = i;
    if (e.key === "ArrowDown") next = Math.min(ordered.length - 1, i + 1);
    else if (e.key === "ArrowUp") next = Math.max(0, i - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = ordered.length - 1;
    else if ((e.key === "Delete" || e.key === "Backspace") && selected) { e.preventDefault(); setPending({ kind: "delete", id: selected.id }); return; }
    else return;
    e.preventDefault();
    const s = ordered[Math.max(0, next)];
    setSelectedId(s.id);
    setPending(null);
    document.getElementById(optionId(s.id))?.scrollIntoView?.({ block: "nearest" });
  };

  const restoreBlock = !selected ? "" : !editorApi ? "The editor is still loading." : selected.text === source ? "Same as your text now." : "";

  return (
    <section className="flex h-full min-h-0 flex-col gap-2 p-3" aria-label="Editor history" data-testid="history-tool">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">History</h2>
          <p className="text-xs text-ink-muted">Saved in this browser only. Never uploaded.</p>
        </div>
        {available && !naming && (
          <button type="button" className={buttonClass("primary", "sm", "[@media(pointer:coarse)]:min-h-[44px]")} onClick={() => { setNaming(true); setError(""); }}>
            <Bookmark className="h-4 w-4" aria-hidden /> Name a checkpoint
          </button>
        )}
      </header>

      {naming && (
        <form className="flex flex-wrap items-end gap-2 rounded border border-surface-border bg-surface-raised p-2" onSubmit={(e) => { e.preventDefault(); saveCheckpoint(); }}>
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-ink-muted">
            Checkpoint name
            <input ref={nameRef} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="e.g. Join works, before window functions"
              onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setNaming(false); } }}
              className="min-h-[36px] w-full min-w-[10rem] rounded border border-surface-border bg-surface px-2 text-sm text-ink outline-none focus:border-ink [@media(pointer:coarse)]:min-h-[44px]" />
          </label>
          <button type="submit" className={buttonClass("primary", "sm", "[@media(pointer:coarse)]:min-h-[44px]")}>Save</button>
          <button type="button" className={quietBtn} onClick={() => setNaming(false)}>Cancel</button>
        </form>
      )}

      <p aria-live="polite" role="status" className="text-xs text-ink-muted">{status}</p>
      {error && <p role="alert" className="rounded border border-danger/30 bg-danger-dim px-2 py-1.5 text-xs text-danger">{error}</p>}

      {!available ? (
        <p className="rounded border border-dashed border-surface-border px-3 py-4 text-sm text-ink-muted">This browser blocks local storage, so history cannot be kept here.</p>
      ) : !ordered.length ? (
        <div className="flex flex-col items-center gap-2 rounded border border-dashed border-surface-border px-4 py-6 text-center">
          <HistoryIcon className="h-5 w-5 text-ink-faint" aria-hidden />
          <p className="text-sm font-semibold text-ink">No snapshots yet</p>
          <p className="max-w-xs text-xs text-ink-muted">The editor saves a snapshot after 4 seconds without typing, and before any change that removes more than half of your code. Name a checkpoint to keep a version on purpose.</p>
        </div>
      ) : (
        <>
          <div ref={listRef} role="listbox" tabIndex={0} aria-label="Snapshots, newest first" aria-activedescendant={selected ? optionId(selected.id) : undefined}
            onKeyDown={onListKey} onFocus={() => { if (!selected && ordered[0]) setSelectedId(ordered[0].id); }}
            className="max-h-[40%] min-h-[6rem] shrink-0 overflow-y-auto rounded border border-surface-border bg-surface-raised p-1 outline-none focus-visible:outline-2 focus-visible:outline-offset-1" data-testid="history-list">
            {groups.map((g) => (
              <div role="group" key={g.id} aria-labelledby={`${baseId}-${g.id}`} className="mb-1 last:mb-0">
                <p id={`${baseId}-${g.id}`} role="presentation" className="px-2 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{g.label}</p>
                {g.items.map((s) => {
                  const on = s.id === selected?.id;
                  const Icon = s.kind === "named" ? Bookmark : s.kind === "safety" ? ShieldCheck : Clock;
                  return (
                    <div key={s.id} id={optionId(s.id)} role="option" aria-selected={on} onClick={() => { setSelectedId(s.id); setPending(null); }}
                      className={`flex min-h-[36px] cursor-pointer items-center gap-2 rounded-control px-2 py-1 text-xs [@media(pointer:coarse)]:min-h-[44px] ${on ? "bg-accent-dim text-ink ring-1 ring-accent" : "text-ink-muted hover:bg-hover/5"}`}>
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${s.kind === "named" ? "text-accent" : "text-ink-faint"}`} aria-hidden />
                      <span className={`min-w-0 flex-1 truncate ${s.kind === "named" ? "font-semibold text-ink" : ""}`} title={kindLabel(s)}>{kindLabel(s)}</span>
                      <span className="shrink-0 tabular-nums text-ink-faint">{g.id === "named" ? `${new Date(s.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })} ${timeLabel(s.at)}` : timeLabel(s.at)}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto" data-testid="history-preview">
            {!selected || !diff ? (
              <p className="px-1 text-xs text-ink-muted">Select a snapshot to compare it with your text now.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink" title={kindLabel(selected)}>{kindLabel(selected)} · {timeLabel(selected.at)}</p>
                    <p className="text-xs text-ink-muted"><span className="tabular-nums">{sizeLabel(selected.text)}</span> · Since this snapshot: <span className="font-mono tabular-nums text-ink" data-testid="history-summary">{diffSummary(diff)}</span></p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" className={buttonClass("secondary", "sm", "[@media(pointer:coarse)]:min-h-[44px]")} disabled={!!restoreBlock} title={restoreBlock || undefined}
                      onClick={() => setPending({ kind: "restore", id: selected.id })}>
                      <RotateCcw className="h-4 w-4" aria-hidden /> Restore
                    </button>
                    <button type="button" className={quietBtn} aria-label={`Delete ${kindLabel(selected)} from ${timeLabel(selected.at)}`} onClick={() => setPending({ kind: "delete", id: selected.id })}>
                      <Trash2 className="h-4 w-4" aria-hidden /> Delete
                    </button>
                  </div>
                </div>
                {restoreBlock && <p className="text-xs text-ink-muted">Restore is unavailable: {restoreBlock}</p>}
                {pending?.id === selected.id && (
                  <div role="alertdialog" aria-label={pending.kind === "restore" ? "Confirm restore" : "Confirm delete"} className="flex flex-wrap items-center gap-2 rounded border border-surface-border bg-surface-overlay p-2 text-xs text-ink">
                    <p className="min-w-0 flex-1">
                      {pending.kind === "restore"
                        ? "Replace the editor text with this snapshot? Your current text is saved to history first, and Ctrl/⌘+Z in the editor undoes the restore."
                        : selected.kind === "named" ? `Delete the checkpoint "${selected.name}"? This cannot be undone.` : "Delete this snapshot? This cannot be undone."}
                    </p>
                    <button type="button" autoFocus className={buttonClass(pending.kind === "restore" ? "primary" : "danger", "sm", "[@media(pointer:coarse)]:min-h-[44px]")}
                      onClick={() => (pending.kind === "restore" ? restore(selected) : remove(selected))}>
                      {pending.kind === "restore" ? "Restore" : "Delete"}
                    </button>
                    <button type="button" className={quietBtn} onClick={() => setPending(null)}>Cancel</button>
                  </div>
                )}
                <p className="text-[11px] text-ink-faint"><span className="text-danger">{"−"}</span> only in the snapshot · <span className="text-success">+</span> only in your text now</p>
                <DiffView diff={diff} label={`Differences between the snapshot from ${timeLabel(selected.at)} and your text now`} />
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
