/**
 * The accessory bar's key editor (loaded on first open): reorder the keys on the bar with up/down buttons, remove them, add keys from
 * the language's palette, or go back to the default set. Buttons instead of drag and drop, so it works the same with touch, a mouse,
 * a keyboard and a screen reader. A non-modal bottom sheet, portalled to <body> so it sits above the site header and the workbench
 * strip (the bar's sticky host is its own stacking context); Escape or Done closes it and focus returns to the bar's Customize button
 * (the bar does that).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { buttonClass } from "../../ui";
import { accessoryKey, moveKey, paletteFor, type AccessoryKey, type AccessoryLanguage } from "../../../lib/editorTools/accessoryKeys";
import { ACTION_ICONS } from "./icons";

export interface AccessoryCustomizerProps {
  language: AccessoryLanguage;
  ids: string[];
  /** New order (saved by the bar); `null` = restore the default set. */
  onChange: (ids: string[] | null) => void;
  onClose: () => void;
}

const GROUPS: { id: AccessoryKey["group"]; title: string }[] = [
  { id: "action", title: "Editing" },
  { id: "symbol", title: "Symbols" },
  { id: "keyword", title: "Words" },
];

const SMALL_BTN =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-hover/5 hover:text-ink disabled:pointer-events-none disabled:opacity-40";

function KeyFace({ k }: { k: AccessoryKey }) {
  const Icon = ACTION_ICONS[k.action];
  return (
    <span aria-hidden className="inline-flex min-w-[36px] items-center justify-center rounded-control border border-surface-border bg-surface px-1.5 py-1 font-mono text-sm text-ink">
      {Icon ? <Icon className="h-4 w-4" /> : k.label}
    </span>
  );
}

export default function AccessoryCustomizer({ language, ids, onChange, onClose }: AccessoryCustomizerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [announce, setAnnounce] = useState("");
  const onBar = ids.map(accessoryKey).filter((k): k is AccessoryKey => !!k);
  const available = paletteFor(language).filter((k) => !ids.includes(k.id));

  useEffect(() => {
    rootRef.current?.querySelector<HTMLElement>("h2")?.focus();
  }, []);

  const move = (i: number, delta: number) => {
    const k = onBar[i];
    onChange(moveKey(ids, i, delta));
    setAnnounce(`${k.name} moved ${delta < 0 ? "earlier" : "later"}, position ${i + delta + 1} of ${ids.length}.`);
    // Keep focus on the same control as the row moves, unless it is now disabled at the edge.
    requestAnimationFrame(() => {
      const row = rootRef.current?.querySelector<HTMLElement>(`[data-row="${k.id}"]`);
      const sel = delta < 0 ? "[data-move=up]" : "[data-move=down]";
      const btn = row?.querySelector<HTMLButtonElement>(sel);
      (btn && !btn.disabled ? btn : row?.querySelector<HTMLButtonElement>("button:not([disabled])"))?.focus();
    });
  };
  const remove = (i: number) => {
    const k = onBar[i];
    onChange(ids.filter((id) => id !== k.id));
    setAnnounce(`${k.name} removed from the bar.`);
  };
  const add = (k: AccessoryKey) => {
    onChange([...ids, k.id]);
    setAnnounce(`${k.name} added at the end of the bar.`);
  };

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby="accessory-customizer-title"
      data-testid="accessory-customizer"
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}
      className="fixed inset-x-0 bottom-0 z-[65] flex max-h-[min(70vh,480px)] flex-col rounded-t-card border-t border-surface-border bg-surface-raised pb-[env(safe-area-inset-bottom)] shadow-lg sm:mx-auto sm:max-w-lg sm:border-x"
    >
      <div className="flex items-center gap-2 border-b border-surface-border px-3 py-1.5">
        <h2 id="accessory-customizer-title" tabIndex={-1} className="flex-1 text-sm font-semibold text-ink outline-none">Customize coding keys</h2>
        <button type="button" onClick={() => { onChange(null); setAnnounce("Default keys restored."); }} className={buttonClass("ghost", "sm", "min-h-[44px]")}>Reset to default</button>
        <button type="button" onClick={onClose} className={buttonClass("primary", "sm", "min-h-[44px]")}>Done</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">On the bar <span className="tabular-nums">({onBar.length})</span></h3>
        {onBar.length === 0 ? (
          <p className="py-2 text-sm text-ink-muted">The bar is empty. Add keys below.</p>
        ) : (
          <ol className="mt-1 divide-y divide-surface-border" aria-label="Keys on the bar, in order">
            {onBar.map((k, i) => (
              <li key={k.id} data-row={k.id} className="flex items-center gap-2 py-0.5">
                <KeyFace k={k} />
                <span className="min-w-0 flex-1 truncate text-sm text-ink" title={k.name}>{k.name}</span>
                <button type="button" data-move="up" aria-label={`Move ${k.name} earlier`} disabled={i === 0} onClick={() => move(i, -1)} className={SMALL_BTN}><ArrowUp aria-hidden className="h-4 w-4" /></button>
                <button type="button" data-move="down" aria-label={`Move ${k.name} later`} disabled={i === onBar.length - 1} onClick={() => move(i, 1)} className={SMALL_BTN}><ArrowDown aria-hidden className="h-4 w-4" /></button>
                <button type="button" aria-label={`Remove ${k.name}`} onClick={() => remove(i)} className={SMALL_BTN}><X aria-hidden className="h-4 w-4" /></button>
              </li>
            ))}
          </ol>
        )}
        <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">Add keys</h3>
        {available.length === 0 ? (
          <p className="py-2 text-sm text-ink-muted">Every key is already on the bar.</p>
        ) : (
          GROUPS.map((g) => {
            const list = available.filter((k) => k.group === g.id);
            if (list.length === 0) return null;
            return (
              <div key={g.id} className="mt-1.5">
                <p className="text-xs text-ink-muted">{g.title}</p>
                <ul className="mt-1 flex flex-wrap gap-1.5" aria-label={`${g.title} you can add`}>
                  {list.map((k) => (
                    <li key={k.id}>
                      <button type="button" aria-label={`Add ${k.name}`} onClick={() => add(k)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-dashed border-surface-border px-2 text-sm text-ink hover:bg-hover/5">
                        <Plus aria-hidden className="h-3.5 w-3.5 text-ink-muted" />
                        <KeyFace k={k} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>
    </div>,
    document.body,
  );
}
