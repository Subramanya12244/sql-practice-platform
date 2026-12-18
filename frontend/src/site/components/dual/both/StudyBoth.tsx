/**
 * Study both (Agent G): /handwritten/:type/:ref/both, mounted by B's HandwrittenPages (slot: named export `StudyBoth`).
 *
 * - Printed side: the SAME source rendered with the site's existing renderers, from B's `data.dualPrinted` (lib/dual/
 *   printedSource.ts reads it through the existing content loaders; nothing is copied into new files): markdown through
 *   components/Markdown, a mind map as its outline plus the interactive MindMapCanvas on request, a shortcut category as its
 *   items with the site's SQL highlighter.
 * - Handwritten side: B's HandwrittenSheet (the published notebook sheet).
 * - Desktop (>= 1024 px): split view, independent scroll, a divider resizable with the pointer or the arrow keys
 *   (role="separator", aria-valuenow = left width %). Smaller screens: a tab switcher (role="tablist"); both panes stay in the
 *   DOM so the server render and hydration match, and the tab only hides one with CSS.
 * - No React.lazy/Suspense (prerendered page): the mind map canvas loads with import() after a click.
 */
import { useCallback, useId, useRef, useState, type ComponentType, type KeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import { Link } from "react-router-dom";
import { Markdown, highlightSql } from "../../Markdown";
import { HandwrittenSheet } from "../sheet/HandwrittenSheet";
import type { HandwrittenNote } from "../../../lib/dual/types";
import type { DualPrinted } from "../../../lib/dual/formats";
import type { MapNode, MindMap, ShortcutCategory } from "../../../lib/learning";
import { handwrittenHref, printedHref } from "../../../lib/dual/hrefs";
import css from "./both.css?inline";

export interface StudyBothProps { sourceId: string; note: HandwrittenNote; printed: DualPrinted | null }
type Tab = "printed" | "handwritten";
const MIN = 25, MAX = 75;
const clamp = (v: number) => Math.round(Math.min(MAX, Math.max(MIN, v)));

function MapOutline({ map }: { map: MindMap }) {
  const tree = (nodes: MapNode[]) => (
    <ul>{nodes.map((n) => <li key={n.id}><strong>{n.label}</strong>{n.detail ? ` — ${n.detail}` : ""}{n.children?.length ? tree(n.children) : null}</li>)}</ul>
  );
  return (
    <div className="dfb__map" data-testid="dual-both-map">
      {map.description && <p className="dfb__muted">{map.description}</p>}
      {(map.root.children ?? []).map((b) => (
        <section key={b.id} aria-label={b.label}>
          <h3>{b.label}</h3>
          {b.detail && <p>{b.detail}</p>}
          {b.children?.length ? tree(b.children) : null}
        </section>
      ))}
    </div>
  );
}

type CanvasProps = { map: MindMap; statusOf: (n: MapNode) => "done" | "weak" | "none"; onSelect: (n: MapNode | null) => void; selectedId: string | null };
function MapCanvasOnDemand({ map }: { map: MindMap }) {
  const [Canvas, setCanvas] = useState<ComponentType<CanvasProps> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const load = () => {
    setBusy(true);
    import("../../MindMapCanvas").then((m) => setCanvas(() => m.default as unknown as ComponentType<CanvasProps>))
      .catch((e: Error) => setErr(`The interactive map could not be loaded: ${e.message}`)).finally(() => setBusy(false));
  };
  if (Canvas) return <div className="dfb__canvas"><Canvas map={map} statusOf={() => "none"} onSelect={(n) => setSel(n?.id ?? null)} selectedId={sel} /></div>;
  return (
    <p>
      <button type="button" className="dfb__btn" onClick={load} disabled={busy} data-testid="dual-both-map-canvas">{busy ? "Loading the map…" : "Show the interactive map"}</button>
      {err && <span role="alert" className="dfb__muted"> {err}</span>}
    </p>
  );
}

function ShortcutItems({ cat }: { cat: ShortcutCategory }) {
  return (
    <ul className="dfb__sc" data-testid="dual-both-shortcuts">
      {cat.items.map((it) => (
        <li key={it.id}>
          <p><strong>{it.operation}</strong></p>
          <code className="dfb__syn" dangerouslySetInnerHTML={{ __html: highlightSql(it.syntax) }} />
          <p className="dfb__muted">{it.explanation}</p>
          <pre><code dangerouslySetInnerHTML={{ __html: highlightSql(it.example) }} /></pre>
          <p className="dfb__muted"><strong>Result:</strong> {it.expected}</p>
        </li>
      ))}
    </ul>
  );
}

function PrintedView({ printed, href }: { printed: DualPrinted | null; href: string | null }) {
  if (!printed) {
    return <p className="dfb__muted" role="status">The printed text could not be loaded here. {href && <Link to={href} className="dfb__open">Open the printed page</Link>}</p>;
  }
  return (
    <article data-testid="dual-both-printed-body" data-format={printed.format}>
      <h2 className="dfb__title">{printed.title}</h2>
      {printed.format === "md" && <Markdown source={printed.md ?? ""} />}
      {printed.format === "mindmap" && printed.map && <><MapCanvasOnDemand map={printed.map} /><MapOutline map={printed.map} /></>}
      {printed.format === "shortcut-json" && printed.shortcut && <ShortcutItems cat={printed.shortcut} />}
    </article>
  );
}

export function StudyBoth({ sourceId, note, printed }: StudyBothProps) {
  const uid = useId();
  const [tab, setTab] = useState<Tab>("printed");
  const [left, setLeft] = useState(50);
  const grid = useRef<HTMLDivElement>(null);
  const href = printed?.href ?? printedHref(sourceId);
  const title = printed?.title ?? note.title;

  const onSepKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    const next = e.key === "ArrowLeft" ? left - step : e.key === "ArrowRight" ? left + step : e.key === "Home" ? MIN : e.key === "End" ? MAX : e.key === "Enter" ? 50 : null;
    if (next === null) return;
    e.preventDefault();
    setLeft(clamp(next));
  };
  const onPointerDown = useCallback((e: RPointerEvent<HTMLDivElement>) => {
    const el = grid.current;
    if (!el) return;
    e.preventDefault();
    const box = el.getBoundingClientRect();
    const move = (ev: PointerEvent) => setLeft(clamp(((ev.clientX - box.left) / box.width) * 100));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }, []);
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next: Tab = e.key === "Home" ? "printed" : e.key === "End" ? "handwritten" : tab === "printed" ? "handwritten" : "printed";
    setTab(next);
    document.getElementById(`${uid}-tab-${next}`)?.focus();
  };

  return (
    <div className="dfb" data-tab={tab} data-testid="dual-both" style={{ ["--dfb-left" as string]: `${left}%` }}>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div className="dfb__tabs" role="tablist" aria-label={`Study both: ${title}`} onKeyDown={onTabKey}>
        {(["printed", "handwritten"] as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" id={`${uid}-tab-${t}`} aria-selected={tab === t} aria-controls={`${uid}-pane-${t}`} tabIndex={tab === t ? 0 : -1}
            className="dfb__tab" onClick={() => setTab(t)} data-testid={`dual-both-tab-${t}`}>
            {t === "printed" ? "Printed theory" : "Handwritten notes"}
          </button>
        ))}
      </div>
      <div className="dfb__grid" ref={grid}>
        <section id={`${uid}-pane-printed`} className="dfb__pane dfb__pane--printed" aria-labelledby={`${uid}-h-printed`} tabIndex={0} data-testid="dual-both-printed">
          <div className="dfb__head">
            <span className="dfb__kicker" id={`${uid}-h-printed`}>Printed theory</span>
            {href && <Link to={href} className="dfb__open">Open the printed page</Link>}
          </div>
          <PrintedView printed={printed} href={href} />
        </section>
        <div className="dfb__sep" role="separator" aria-orientation="vertical" aria-label="Resize the two panes" aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={left}
          aria-valuetext={`Printed pane ${left}% of the width`} tabIndex={0} onKeyDown={onSepKey} onPointerDown={onPointerDown} onDoubleClick={() => setLeft(50)} data-testid="dual-both-sep" />
        <section id={`${uid}-pane-handwritten`} className="dfb__pane dfb__pane--hw" aria-labelledby={`${uid}-h-hw`} tabIndex={0} data-testid="dual-both-handwritten">
          <div className="dfb__head">
            <span className="dfb__kicker" id={`${uid}-h-hw`}>Handwritten notes</span>
            <Link to={handwrittenHref(sourceId)} className="dfb__open">Open the full sheet</Link>
          </div>
          <HandwrittenSheet note={note} printed={{ title, href: href ?? "/" }} />
        </section>
      </div>
    </div>
  );
}

export default StudyBoth;
