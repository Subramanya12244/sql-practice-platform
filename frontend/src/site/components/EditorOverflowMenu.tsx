import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { buttonClass } from "./ui";

export interface OverflowItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  /** A radio choice (role menuitemradio) when set. */
  checked?: boolean;
  disabled?: boolean;
  /** A separator is drawn before an item that starts a new group. */
  group?: string;
}

/**
 * The editor toolbar's "More" menu on narrow screens (audit A-27): the secondary actions move here so the toolbar stays one row.
 * A menu button (WAI-ARIA APG): Enter, Space or ArrowDown opens it on the first item, ArrowUp on the last; arrows, Home and End move;
 * Escape closes it and returns focus to the button; Tab closes it. Rendered in a portal with fixed position, so a resizable panel
 * (overflow hidden) never clips it. Every target is at least 44 x 44 px.
 */
export function EditorOverflowMenu({ items, label = "More editor actions", className = "" }: { items: OverflowItem[]; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef<"first" | "last">("first");
  const menuId = useId();

  const menuItems = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? [])];
  const openMenu = (focus: "first" | "last" = "first") => { focusOnOpen.current = focus; setOpen(true); };
  const close = useCallback((refocus = true) => { setOpen(false); if (refocus) button.current?.focus(); }, []);

  // Place the menu under the button (or above it when there is no room below), right edges aligned.
  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const r = button.current.getBoundingClientRect();
    const right = Math.max(8, window.innerWidth - r.right);
    const below = window.innerHeight - r.bottom;
    setPos(below >= Math.min(320, r.top) ? { top: r.bottom + 4, right } : { bottom: window.innerHeight - r.top + 4, right });
  }, [open]);

  useEffect(() => {
    if (!open || !pos) return;
    const all = menuItems();
    (focusOnOpen.current === "first" ? all[0] : all[all.length - 1])?.focus();
  }, [open, pos]);

  // Outside press, page scroll and resize close it (a fixed menu would otherwise drift from its button).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !button.current?.contains(t)) close(false);
    };
    const onMove = () => close(false);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove);
    };
  }, [open, close]);

  const onMenuKey = (e: KeyboardEvent) => {
    const all = menuItems();
    const i = all.indexOf(document.activeElement as HTMLElement);
    const go = (j: number) => { e.preventDefault(); all[(j + all.length) % all.length]?.focus(); };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(all.length - 1);
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") close(false);
  };

  const choose = (item: OverflowItem) => { close(); item.onSelect(); };
  const itemClass = "flex min-h-[44px] w-full items-center gap-2.5 rounded-control px-3 text-left text-sm text-ink hover:bg-hover/10 focus:bg-hover/10 focus:outline-none disabled:opacity-50";

  return (
    <>
      <button
        ref={button}
        type="button"
        className={buttonClass("secondary", "sm", `!min-h-[44px] !min-w-[44px] !px-2.5 text-xs ${className}`)}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        data-testid="editor-overflow-button"
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); openMenu("first"); }
          else if (e.key === "ArrowUp") { e.preventDefault(); openMenu("last"); }
        }}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {open && pos && createPortal(
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          style={{ position: "fixed", top: pos.top, bottom: pos.bottom, right: pos.right }}
          className="z-50 max-h-[70vh] w-64 max-w-[calc(100vw-1rem)] overflow-auto rounded-card border border-surface-border bg-surface-raised p-1.5 shadow-soft"
        >
          {items.map((item, i) => (
            <div key={item.id} role="none">
              {i > 0 && item.group !== items[i - 1].group && <div className="my-1 h-px bg-surface-border" role="separator" />}
              <button
                type="button"
                role={item.checked === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={item.checked === undefined ? undefined : item.checked}
                tabIndex={-1}
                disabled={item.disabled}
                className={itemClass}
                onClick={() => choose(item)}
              >
                <span aria-hidden className="inline-flex w-4 shrink-0 justify-center text-ink-muted">{item.checked === undefined ? item.icon : item.checked ? "✓" : ""}</span>
                {item.label}
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
