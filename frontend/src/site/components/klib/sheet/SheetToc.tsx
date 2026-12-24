/**
 * The "On this page" section nav shared by the concept sheet (ConceptNoteView) and the handwritten sheet (HandwrittenSheet).
 * It owns the scroll-spy state (`current`) and its own open state, so a section change while scrolling re-renders only
 * this list, never the whole sheet. Before (2026-12-20) the sheets held `current` themselves: every section boundary
 * re-rendered about 2,000 nodes and 80+ diagram SVGs, which cost 62–155 ms of script time per full-page scroll on a 4×
 * throttled CPU (11–16 ms after) and showed up as a hitch while scrolling on slower phones.
 * Marks the section in view with aria-current; no scroll hijacking. SSR output is stable (both states start empty/closed).
 */
import { useEffect, useState, type RefObject } from "react";

export interface SheetTocItem { id: string; title: string }

export interface SheetTocProps {
  items: SheetTocItem[];
  /** The element that holds the sections. */
  root: RefObject<HTMLElement | null>;
  /** Section element id = prefix + item id ("kl-", "hw-"). */
  prefix: string;
  /** Selector of the observed sections inside root. */
  selector: string;
}

export function SheetToc({ items, root, prefix, selector }: SheetTocProps) {
  const [current, setCurrent] = useState("");
  const [open, setOpen] = useState(false);
  // Desktop default: an open section nav.
  useEffect(() => {
    if (typeof matchMedia === "function" && matchMedia("(min-width: 1100px)").matches) setOpen(true);
  }, []);
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setCurrent(vis[0].target.id.slice(prefix.length));
    }, { rootMargin: "-20% 0px -70% 0px" });
    el.querySelectorAll(selector).forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [root, prefix, selector]);
  return (
    <nav className="kl-toc-nav" aria-label="On this page">
      <details className="kl-toc" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>On this page</summary>
        <ol>
          {items.map((t, i) => (
            <li key={t.id}>
              <a href={`#${prefix}${t.id}`} aria-current={current === t.id ? "true" : undefined}><span className="kl-toc-n" aria-hidden="true">{i + 1}</span>{t.title}</a>
            </li>
          ))}
        </ol>
      </details>
    </nav>
  );
}
