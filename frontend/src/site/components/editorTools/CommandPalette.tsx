/**
 * Command palette for one editor (owner brief §6.5). Opened by Ctrl/⌘+K or F1 inside the editor host, or from the tool strip.
 * A modal dialog with a combobox input and a grouped listbox: type to filter (fuzzy), arrows to move, Enter to run, Escape to close.
 * The commands it lists come from the workbench (built-ins + registered + navigation); recently used ones come first.
 *
 * Lazy chunk: loaded on the first open.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Search, X } from "lucide-react";
import { GROUP_ORDER } from "../../lib/editorTools/builtinCommands";
import type { EditorCommand } from "../../lib/editorTools/types";

/* ───────────────────────────── ranking (pure) ───────────────────────────── */

/**
 * How well `query` matches `text`: a substring scores highest (earlier and at a word start is better), otherwise every query character
 * must appear in order (a subsequence), with a bonus for consecutive runs. -1 = no match. Case-insensitive.
 */
export function fuzzyScore(query: string, text: string): number {
  const q = query.trim().toLowerCase();
  const t = text.toLowerCase();
  if (!q) return 0;
  const at = t.indexOf(q);
  if (at >= 0) return 1000 - at + (at === 0 || /\W/.test(t[at - 1]) ? 200 : 0);
  let score = 0;
  let run = 0;
  let ti = 0;
  for (const ch of q.replace(/\s+/g, "")) {
    const found = t.indexOf(ch, ti);
    if (found < 0) return -1;
    run = found === ti ? run + 1 : 0;
    score += 10 + run * 5 - Math.min(found - ti, 10);
    ti = found + 1;
  }
  return score;
}

function commandScore(query: string, c: EditorCommand): number {
  let best = fuzzyScore(query, c.title);
  for (const k of c.keywords ?? []) best = Math.max(best, fuzzyScore(query, k) - 300);
  best = Math.max(best, fuzzyScore(query, `${c.group} ${c.title}`) - 100);
  return best;
}

export interface CommandGroup { group: string; items: EditorCommand[] }

/**
 * The palette's sections. Empty query: "Recently used" first, then every group in GROUP_ORDER (unknown groups after, in order of
 * appearance). With a query: matches only, groups ordered by their best match, items by score.
 */
export function rankCommands(commands: EditorCommand[], query: string, recent: readonly string[] = []): CommandGroup[] {
  const groupIndex = (g: string) => { const i = (GROUP_ORDER as readonly string[]).indexOf(g); return i < 0 ? GROUP_ORDER.length : i; };
  if (!query.trim()) {
    const byId = new Map(commands.map((c) => [c.id, c]));
    const recentItems = recent.map((id) => byId.get(id)).filter((c): c is EditorCommand => !!c);
    const taken = new Set(recentItems.map((c) => c.id));
    const groups = new Map<string, EditorCommand[]>();
    for (const c of commands) {
      if (taken.has(c.id)) continue;
      (groups.get(c.group) ?? groups.set(c.group, []).get(c.group)!).push(c);
    }
    const ordered = [...groups.entries()].sort((a, b) => groupIndex(a[0]) - groupIndex(b[0])).map(([group, items]) => ({ group, items }));
    return recentItems.length ? [{ group: "Recently used", items: recentItems }, ...ordered] : ordered;
  }
  const recentRank = (id: string) => { const i = recent.indexOf(id); return i < 0 ? 0 : 50 - i; };
  const scored = commands
    .map((c) => ({ c, s: commandScore(query, c) }))
    .filter((x) => x.s >= 0)
    .map((x) => ({ ...x, s: x.s + recentRank(x.c.id) }))
    .sort((a, b) => b.s - a.s);
  const groups = new Map<string, { best: number; items: EditorCommand[] }>();
  for (const { c, s } of scored) {
    const g = groups.get(c.group);
    if (g) g.items.push(c);
    else groups.set(c.group, { best: s, items: [c] });
  }
  return [...groups.entries()].sort((a, b) => b[1].best - a[1].best).map(([group, v]) => ({ group, items: v.items }));
}

/* ───────────────────────────── recently used (this visit) ───────────────────────────── */

// Kept in memory only: a palette history is not worth a storage key (COMMON.md: avoid new keys).
let recentIds: string[] = [];
export function noteRecent(id: string) { recentIds = [id, ...recentIds.filter((x) => x !== id)].slice(0, 5); }
export function getRecent(): readonly string[] { return recentIds; }
export function __clearRecent() { recentIds = []; }

/* ───────────────────────────── component ───────────────────────────── */

export interface CommandPaletteProps {
  commands: EditorCommand[];
  onClose: () => void;
  /** Run the chosen command (the workbench closes the palette first, then runs it). */
  onPick: (cmd: EditorCommand) => void;
  /** Shown under the input while extra commands (navigation) are still loading. */
  loadingMore?: boolean;
}

export default function CommandPalette({ commands, onClose, onPick, loadingMore = false }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const uid = useId().replace(/:/g, "");
  const groups = useMemo(() => rankCommands(commands, query, getRecent()), [commands, query]);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => { inputRef.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { setSel(0); }, [query]);
  useEffect(() => { if (sel >= flat.length) setSel(Math.max(0, flat.length - 1)); }, [flat.length, sel]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`#${uid}-opt-${sel}`)?.scrollIntoView?.({ block: "nearest" });
  }, [sel, uid]);

  const pick = (c: EditorCommand | undefined) => { if (c) { noteRecent(c.id); onPick(c); } };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    // Keys handled here never reach the editor host's shortcut listener (the palette is portalled out of it anyway).
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => (flat.length ? (s + 1) % flat.length : 0)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => (flat.length ? (s - 1 + flat.length) % flat.length : 0)); }
    else if (e.key === "Home" && e.ctrlKey) { e.preventDefault(); setSel(0); }
    else if (e.key === "End" && e.ctrlKey) { e.preventDefault(); setSel(Math.max(0, flat.length - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(flat[sel]); }
    else if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || e.key === "F1") { e.preventDefault(); e.stopPropagation(); onClose(); }
    else if (e.key === "Tab") { e.preventDefault(); inputRef.current?.focus(); } // focus stays in the dialog
  };

  let index = -1;
  const body = (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 p-2 pt-[8vh] sm:p-4 sm:pt-[12vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} data-testid="command-palette-backdrop">
      <div role="dialog" aria-modal="true" aria-label="Command palette" data-testid="command-palette" onKeyDown={onKeyDown}
        className="flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-card border border-surface-border bg-surface-raised shadow-overlay motion-safe:animate-fade-in">
        <div className="flex items-center gap-2 border-b border-surface-border px-3">
          <Search className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
          <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)}
            role="combobox" aria-expanded="true" aria-controls={`${uid}-list`} aria-autocomplete="list" aria-label="Type a command"
            aria-activedescendant={flat[sel] ? `${uid}-opt-${sel}` : undefined}
            placeholder="Type a command…" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
            className="min-h-[44px] min-w-0 flex-1 bg-transparent py-2 text-base text-ink outline-none placeholder:text-ink-faint sm:text-sm" />
          <button type="button" onClick={onClose} aria-label="Close command palette"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control text-ink-faint hover:bg-hover/5 hover:text-ink focus-visible:outline-2 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <ul ref={listRef} id={`${uid}-list`} role="listbox" aria-label="Commands" className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
          {groups.map((g, gi) => (
            <li key={g.group} role="presentation">
              <div id={`${uid}-g-${gi}`} className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint" aria-hidden>{g.group}</div>
              <ul role="group" aria-labelledby={`${uid}-g-${gi}`}>
                {g.items.map((c) => {
                  index += 1;
                  const i = index;
                  const on = i === sel;
                  return (
                    <li key={c.id} id={`${uid}-opt-${i}`} role="option" aria-selected={on} data-command-id={c.id}
                      onMouseMove={() => { if (!on) setSel(i); }} onClick={() => pick(c)}
                      className={`mx-1 flex min-h-[36px] cursor-pointer items-center justify-between gap-3 rounded-control border-l-2 px-2.5 text-sm [@media(pointer:coarse)]:min-h-[44px] ${on ? "border-accent bg-surface-soft text-ink" : "border-transparent text-ink-muted"}`}>
                      <span className="min-w-0 truncate" title={c.title}>{c.title}</span>
                      {c.shortcut && <kbd className="shrink-0 rounded border border-surface-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink-muted">{c.shortcut}</kbd>}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
          {!flat.length && (
            <li role="presentation" className="px-3 py-4 text-sm text-ink-muted">{query ? <>No command matches “{query}”.</> : "No commands are available here."}</li>
          )}
        </ul>
        <div className="flex items-center justify-between gap-2 border-t border-surface-border px-3 py-1.5 text-[11px] text-ink-faint">
          <span aria-live="polite" className="tabular-nums">{flat.length} {flat.length === 1 ? "command" : "commands"}{loadingMore ? " · loading navigation commands…" : ""}</span>
          <span className="hidden sm:inline">↑↓ move · Enter run · Esc close</span>
        </div>
      </div>
    </div>
  );
  return typeof document === "undefined" ? body : createPortal(body, document.body);
}
