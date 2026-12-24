/**
 * One DiagramSpec figure on the concept sheet: inline SVG from renderDiagramSpec (palette "css": follows the sheet's
 * light/slate variables), provenance tag, caption, an sr-only description, and — when the spec has teaching steps — a
 * step control. Nothing animates by itself: the full picture shows until the learner chooses "Step through"; then
 * items of later steps are dimmed (not removed) and the current step's label is announced. Reduced motion only removes
 * the fade between steps. Server render = the complete diagram at the width hint; after mount it re-renders at the
 * measured width (20 px buckets), like the Visual Notes DiagramView.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { DiagramSpec } from "../../../lib/klib/types";
import { renderDiagramSpec } from "../../../lib/vnotes/diagrams/spec";
import { Md } from "../../vnotes/blocks/Md";
import { Badge } from "../../vnotes/blocks/marks";
import { inlinePlain } from "../../../lib/vnotes/inline";

const PROV: Record<NonNullable<DiagramSpec["provenance"]>, string> = { conceptual: "Conceptual diagram", simulated: "Simulated", real: "From a real run" };
const bucket = (w: number) => Math.max(280, Math.min(1080, Math.floor(w / 20) * 20));

export function SpecFigure({ spec, seed, width = 680 }: { spec: DiagramSpec; seed: string; width?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(() => bucket(width));
  const [measured, setMeasured] = useState(false);
  /** null = everything shown; k = 1..n = stepping, items of steps > k dimmed. */
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const update = () => { const cw = el.clientWidth; if (cw > 0) { setW(bucket(cw)); setMeasured(true); } };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const r = useMemo(() => renderDiagramSpec(spec, { width: w, seed, target: "web" }), [spec, w, seed]);
  // A measured figure can still be wider than its box (min-width keeps it readable): then it scrolls and stays focusable.
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = wrap.current;
    if (el) setOverflows(el.scrollWidth > el.clientWidth + 1);
  }, [r.svg, measured]);
  const n = r.stepList.length;
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    el.querySelectorAll("[data-kl-step]").forEach((g) => {
      const k = Number(g.getAttribute("data-kl-step"));
      if (at !== null && k > at) g.setAttribute("data-kl-off", ""); else g.removeAttribute("data-kl-off");
      if (at !== null && k === at) g.setAttribute("data-kl-now", ""); else g.removeAttribute("data-kl-now");
    });
  }, [at, r.svg]);
  const descId = `${seed.replace(/[^\w-]/g, "-")}-d`;
  const status = at === null ? `Showing all ${n} steps` : `Step ${at} of ${n}: ${inlinePlain(r.stepList[at - 1].label)}`;
  return (
    <figure className="kl-fig" data-kl-diagram={spec.kind} aria-describedby={descId}>
      <div className="kl-fig-top">
        {spec.provenance && <span className="kl-prov">{PROV[spec.provenance]}</span>}
        {n > 0 && (
          <div className="kl-player" role="group" aria-label={`Steps of: ${inlinePlain(spec.title)}`}>
            {at === null ? (
              <button type="button" className="kl-btn" onClick={() => setAt(1)}>Step through ({n})</button>
            ) : (
              <>
                <button type="button" className="kl-btn" onClick={() => setAt(Math.max(1, at - 1))} disabled={at <= 1} aria-label="Previous step">‹ Prev</button>
                <span className="kl-player-status" aria-hidden="true">{at} / {n}</span>
                <button type="button" className="kl-btn" onClick={() => setAt(Math.min(n, at + 1))} disabled={at >= n} aria-label="Next step">Next ›</button>
                <button type="button" className="kl-btn" onClick={() => setAt(null)}>Show all</button>
              </>
            )}
          </div>
        )}
      </div>
      <div ref={wrap} className="vn-svg-wrap" tabIndex={measured && !overflows ? undefined : 0} aria-label={measured && !overflows ? undefined : `${inlinePlain(spec.title)} (scrollable)`}>
        <div className="vn-svg" style={{ maxWidth: `${r.width}px`, minWidth: `${Math.min(r.width, 520)}px` }} dangerouslySetInnerHTML={{ __html: r.svg }} />
      </div>
      <p id={descId} className="kl-sr">{r.desc}</p>
      {n > 0 && (
        <>
          <p className="kl-sr" aria-live="polite">{status}</p>
          <ol className="kl-steps" aria-label="Steps">
            {r.stepList.map((s) => (
              <li key={s.n}>
                <button type="button" onClick={() => setAt(s.n)} aria-current={at === s.n ? "step" : undefined}>
                  <Badge n={s.n} seed={`${seed}#st${s.n}`} size="sm" />
                  <span><Md md={s.label} />{s.md && <span className="kl-step-md"><Md md={s.md} /></span>}</span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      {spec.caption && <figcaption className="vn-cap"><Md md={spec.caption} /></figcaption>}
    </figure>
  );
}
