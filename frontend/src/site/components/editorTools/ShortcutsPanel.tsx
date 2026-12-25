/**
 * Every keyboard shortcut in one place (owner brief §6.5): the palette-level bindings (rebindable, saved in `sqlp.editor.shortcuts`),
 * the editor's own keys (lib/sqlEditor/shortcuts.ts) and the Debug Studio's keys. Rebinding records the next key press, refuses
 * browser keys, editor keys and keys another command has (the reason is said in words), and can be reset per command or all at once.
 *
 * Lazy chunk: shown inside the tool drawer.
 */
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { RotateCcw } from "lucide-react";
import { SQL_SHORTCUTS, type ShortcutInfo } from "../../lib/sqlEditor/shortcuts";
import {
  PALETTE_BINDINGS, comboFromEvent, displayCombo, resetAllBindings, resetBinding, setBinding, useBindings, type PaletteBindingId,
} from "../../lib/editorTools/shortcuts";

/** Editor keys for Python: the SQL list without Run selection and Format (the Python editor has neither). */
const PY_SHORTCUTS: ShortcutInfo[] = SQL_SHORTCUTS.filter((s) => s.action !== "Run selection" && s.action !== "Format")
  .map((s) => (s.action === "Run all" ? { ...s, action: "Run" } : s));

/** Debug Studio keys (components/debug/DebugStudio.tsx `debugKeyAction`), active while the studio or the editor has focus. */
export const DEBUG_SHORTCUTS: ShortcutInfo[] = [
  { keys: "F5 or Alt+Shift+C", action: "Continue to the next breakpoint" },
  { keys: "F10 or Alt+Shift+N", action: "Step over" },
  { keys: "F11 or Alt+Shift+I", action: "Step into" },
  { keys: "Shift+F11 or Alt+Shift+O", action: "Step out" },
  { keys: "Alt+Shift+P", action: "Step back (replay)" },
  { keys: "F9 or Alt+Shift+B", action: "Toggle a breakpoint at the caret" },
];

const kbd = "rounded border border-surface-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-ink-muted";
const eyebrow = "mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint";
const quietBtn = "inline-flex min-h-[32px] items-center gap-1 rounded-control px-2 text-xs font-medium text-ink-muted hover:bg-hover/5 hover:text-ink focus-visible:outline-2 disabled:opacity-50 [@media(pointer:coarse)]:min-h-[44px]";

function StaticList({ title, items, note }: { title: string; items: ShortcutInfo[]; note?: string }) {
  return (
    <section aria-label={title} className="mt-5">
      <h3 className={eyebrow}>{title}</h3>
      {note && <p className="mb-1.5 text-xs text-ink-muted">{note}</p>}
      <ul className="divide-y divide-surface-border rounded border border-surface-border">
        {items.map((s) => (
          <li key={s.action} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span className="min-w-0 text-ink">{s.action}</span>
            <kbd className={`${kbd} shrink-0`}>{s.keys}</kbd>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ShortcutsPanel({ language }: { language: "sql" | "python" }) {
  const bindings = useBindings();
  const [recording, setRecording] = useState<PaletteBindingId | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const captureRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { if (recording) captureRef.current?.focus(); }, [recording]);

  const record = (id: PaletteBindingId) => (e: ReactKeyboardEvent) => {
    // Every key goes to the recorder (never to the editor host's shortcuts or the page) until one is accepted or Escape cancels.
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") { setRecording(null); setMessage({ text: "Cancelled. The shortcut did not change.", tone: "ok" }); return; }
    const combo = comboFromEvent(e.nativeEvent);
    if (!combo) return; // a modifier on its own: keep listening
    const title = PALETTE_BINDINGS.find((b) => b.id === id)?.title ?? id;
    const res = setBinding(id, combo);
    if (res.ok) {
      setRecording(null);
      setMessage({ text: `“${title}” is now ${displayCombo(combo)}.`, tone: "ok" });
    } else {
      setMessage({ text: `${res.message} Try another key, or press Escape to cancel.`, tone: "error" });
    }
  };

  const changed = PALETTE_BINDINGS.some((b) => bindings[b.id] !== b.defaultKeys);

  return (
    <div className="text-sm" data-testid="shortcuts-panel">
      <p className="text-xs text-ink-muted">Shortcuts act only while the editor or its tool strip has focus, so they never take keys from the rest of the page.</p>
      <p aria-live="polite" role="status" className={`mt-2 min-h-[1.25rem] text-xs ${message?.tone === "error" ? "text-danger" : "text-ink-muted"}`}>{message?.text ?? ""}</p>

      <section aria-label="Command palette shortcuts" className="mt-2">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <h3 className={eyebrow.replace("mb-1.5 ", "")}>Command palette (you can change these)</h3>
          <button type="button" className={quietBtn} disabled={!changed} onClick={() => { resetAllBindings(); setRecording(null); setMessage({ text: "All palette shortcuts are back to their defaults.", tone: "ok" }); }}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset all
          </button>
        </div>
        <ul className="divide-y divide-surface-border rounded border border-surface-border">
          <li className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="min-w-0 text-ink">Open the command palette (fixed)</span>
            <kbd className={`${kbd} shrink-0`}>F1</kbd>
          </li>
          {PALETTE_BINDINGS.map((b) => {
            const now = bindings[b.id];
            const isRec = recording === b.id;
            return (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2" data-binding-id={b.id}>
                <span className="min-w-0 flex-1 text-ink">{b.title}</span>
                <span className="flex shrink-0 items-center gap-1">
                  {isRec ? (
                    <button ref={captureRef} type="button" onKeyDown={record(b.id)} onBlur={() => setRecording((r) => (r === b.id ? null : r))}
                      aria-label={`Press the new keys for ${b.title}. Escape cancels.`}
                      className="inline-flex min-h-[32px] items-center rounded-control border border-accent px-2 text-xs font-medium text-ink focus-visible:outline-2 [@media(pointer:coarse)]:min-h-[44px]">
                      Press keys…
                    </button>
                  ) : now ? <kbd className={kbd}>{displayCombo(now)}</kbd> : <span className="text-xs italic text-ink-faint">Not set</span>}
                  {!isRec && (
                    <button type="button" className={quietBtn} onClick={() => { setMessage(null); setRecording(b.id); }} aria-label={`Change the shortcut for ${b.title}`}>Change</button>
                  )}
                  {!isRec && now !== b.defaultKeys && (
                    <button type="button" className={quietBtn} onClick={() => { resetBinding(b.id); setMessage({ text: `“${b.title}” is back to ${displayCombo(b.defaultKeys) || "no key"}.`, tone: "ok" }); }}
                      aria-label={`Reset the shortcut for ${b.title}`}>Reset</button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <StaticList title={language === "sql" ? "SQL editor" : "Python editor"} items={language === "sql" ? SQL_SHORTCUTS : PY_SHORTCUTS}
        note="These belong to the editor and work only while it has focus." />
      <StaticList title="Debug Studio" items={DEBUG_SHORTCUTS} note="Active while the Debug Studio or the editor has focus." />
      <p className="mt-4 text-xs text-ink-muted">Tip: on a touch screen the command palette is in the tool strip; the accessory bar holds the common keys.</p>
    </div>
  );
}
