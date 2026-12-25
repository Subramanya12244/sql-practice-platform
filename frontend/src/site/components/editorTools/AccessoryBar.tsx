/**
 * Coding accessory bar for touch devices (docs/editor-debug/briefs/E9_MOBILE_QA.md): one scrollable row of keys a phone keyboard
 * hides (brackets, quotes, operators, Tab, cursor moves, undo/redo, the language's common words). The workbench (E4) decides when it
 * shows (coarse pointer + the `sqlp.editor.accessory` preference) and where (sticky above the software keyboard).
 *
 * Every key keeps the editor focused: `pointerdown`/`mousedown` are prevented, so the soft keyboard stays open, and the text goes in
 * through `EditorApi.applyEdits` at the selection (one undo step per key) followed by `setSelection` (pairs leave the caret between).
 * Keyboard users get a `role="toolbar"` with arrow-key roving focus (one tab stop for the keys, one for Customize); activating a key
 * from the keyboard keeps focus on the key.
 * The learner can reorder, add and remove keys (customizer, loaded on first open); the order is saved per language.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type SyntheticEvent } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { EditorApi } from "../../lib/editor/api";
import { accessoryKey, DEFAULT_ACCESSORY_KEYS, keyEdit, loadAccessoryKeys, sanitizeKeyIds, saveAccessoryKeys, type AccessoryKey, type TextEdit } from "../../lib/editorTools/accessoryKeys";
import { runHistory } from "./accessory/engineCommands";
import { ACTION_ICONS } from "./accessory/icons";

const AccessoryCustomizer = lazy(() => import("./accessory/AccessoryCustomizer"));

export interface AccessoryBarProps {
  editorApi: EditorApi | null;
  language: "sql" | "python";
  /** Extra classes for the outer element (the host positions it). */
  className?: string;
}

const KEY_CLASS =
  "inline-flex min-h-[44px] min-w-[44px] shrink-0 select-none items-center justify-center rounded-control border border-surface-border bg-surface px-2.5 text-ink transition-[background-color,border-color] duration-fast ease-out hover:bg-hover/5 active:bg-hover/15 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none";

/** Apply offset edits without `applyEdits` (older adapters): rebuild the text and replace it as one undoable change. */
function applyBySetValue(api: EditorApi, text: string, edits: TextEdit[]): boolean {
  let out = text;
  for (const e of [...edits].sort((a, b) => b.from - a.from)) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  api.setValue(out);
  return true;
}

/** Keep the editor (and the soft keyboard) focused when a key is touched or clicked. */
const keepFocus = (e: SyntheticEvent) => e.preventDefault();

export default function AccessoryBar({ editorApi, language, className = "" }: AccessoryBarProps) {
  const [ids, setIds] = useState<string[]>(() => loadAccessoryKeys(language));
  const [active, setActive] = useState(0);
  const [customizing, setCustomizing] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const customizeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { setIds(loadAccessoryKeys(language)); setActive(0); }, [language]);

  const keys = ids.map(accessoryKey).filter((k): k is AccessoryKey => !!k);
  const count = keys.length;

  const press = useCallback(async (key: AccessoryKey, fromKeyboard: boolean) => {
    const api = editorApi;
    if (!api) return;
    if (key.action === "undo" || key.action === "redo") {
      const focused = document.activeElement as HTMLElement | null;
      await runHistory(api, key.action);
      if (fromKeyboard) focused?.focus();
      return;
    }
    const text = api.getValue();
    const result = keyEdit(key, text, api.getSelection(), language);
    if (!result) return;
    if (result.edits.length > 0) {
      const ok = api.applyEdits ? api.applyEdits(result.edits, api.getVersion?.()) : applyBySetValue(api, text, result.edits);
      if (!ok) return;
    }
    api.setSelection(result.selection.from, result.selection.to);
    if (!fromKeyboard) api.focus();
  }, [editorApi, language]);

  const focusAt = (i: number) => {
    const buttons = toolbarRef.current?.querySelectorAll<HTMLButtonElement>("[data-accessory-item]");
    const b = buttons?.[i];
    if (!b) return;
    setActive(i);
    b.focus();
    b.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };

  const onToolbarKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (count === 0) return;
    const i = Math.min(active, count - 1);
    let next: number | null = null;
    if (e.key === "ArrowRight") next = (i + 1) % count;
    else if (e.key === "ArrowLeft") next = (i - 1 + count) % count;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = count - 1;
    if (next === null) return;
    e.preventDefault();
    focusAt(next);
  };

  const updateIds = (next: string[] | null) => {
    saveAccessoryKeys(language, next);
    // From the list itself, not storage: the change still applies for this visit when storage is blocked.
    setIds(next === null ? [...DEFAULT_ACCESSORY_KEYS[language]] : sanitizeKeyIds(next, language));
    setActive(0);
  };

  const closeCustomizer = () => {
    setCustomizing(false);
    // Return focus to the button that opened it (the customizer had it).
    requestAnimationFrame(() => customizeRef.current?.focus());
  };

  if (!editorApi) return null;

  const langName = language === "sql" ? "SQL" : "Python";

  return (
    // The host (EditorWorkbench's WorkbenchAccessory) draws the top border and the safe-area padding and pins the bar above the keyboard.
    <div data-testid="accessory-bar" className={`relative w-full min-w-0 bg-surface-raised ${className}`}>
      {customizing && (
        <Suspense fallback={<div role="status" className="absolute bottom-full left-0 right-0 border-t border-surface-border bg-surface-raised p-3 text-sm text-ink-muted">Loading the key editor…</div>}>
          <AccessoryCustomizer language={language} ids={ids} onChange={updateIds} onClose={closeCustomizer} />
        </Suspense>
      )}
      <div className="flex w-full min-w-0 items-center gap-1 px-1.5 py-1">
        {/* The toolbar is the scrolling row itself, so it always holds its one tabbable key (roving tabindex). */}
        <div ref={toolbarRef} role="toolbar" aria-label={`${langName} coding keys`} aria-orientation="horizontal" onKeyDown={onToolbarKeyDown}
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="accessory-keys">
          {keys.map((k, i) => {
            const Icon = ACTION_ICONS[k.action];
            const groupBreak = i > 0 && keys[i - 1].group !== k.group;
            return (
              <span key={k.id} className="contents">
                {groupBreak && <span aria-hidden className="mx-0.5 h-6 w-px shrink-0 bg-surface-border" />}
                <button
                  type="button"
                  data-accessory-item
                  data-key={k.id}
                  tabIndex={i === Math.min(active, count - 1) ? 0 : -1}
                  aria-label={k.name}
                  title={k.name}
                  onPointerDown={keepFocus}
                  onMouseDown={keepFocus}
                  onFocus={() => setActive(i)}
                  onClick={(e: ReactMouseEvent) => { void press(k, e.detail === 0); }}
                  className={`${KEY_CLASS} ${k.group === "keyword" ? "font-mono text-xs font-semibold tracking-wide" : "font-mono text-base"}`}
                >
                  {Icon ? <Icon aria-hidden className="h-[18px] w-[18px]" /> : <span aria-hidden>{k.label}</span>}
                </button>
              </span>
            );
          })}
          {keys.length === 0 && <span className="px-2 text-xs text-ink-muted">No keys on the bar. Use Customize to add some.</span>}
        </div>
        {/* Pinned outside the scrolling row and its own tab stop: always reachable, never scrolled away. */}
        <button
          ref={customizeRef}
          type="button"
          aria-label="Customize coding keys"
          aria-expanded={customizing}
          aria-haspopup="dialog"
          title="Customize coding keys"
          onClick={() => (customizing ? closeCustomizer() : setCustomizing(true))}
          className={`${KEY_CLASS} border-transparent bg-transparent text-ink-muted`}
        >
          <SlidersHorizontal aria-hidden className="h-[18px] w-[18px]" />
        </button>
      </div>
    </div>
  );
}
