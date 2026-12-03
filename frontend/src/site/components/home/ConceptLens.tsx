import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { SchemaEyebrow } from "../ledger";
import { CONCEPT_GROUPS, type Concept, type LensSpec } from "./homeData";
import { placeLens, type LensPlacement, type Rect } from "./lensPlacement";
import { DrawRule, HomeHead } from "./HomeParts";
import "./home.css";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

type Open = { id: string; via: "hover" | "focus" | "tap" };
type Seat = { left: number; top: number; placement: LensPlacement };

const rectOf = (el: Element): Rect => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };

/** The row diagram inside a lens: rows in, the operation, rows out. Text only, no interactive content. */
function LensDiagram({ spec }: { spec: LensSpec }) {
  return (
    <span className="hm-ld" aria-hidden>
      <span className="hm-ld__rows">{spec.in.map((t, i) => <span key={`${i}-${t}`} className="hm-ld__row" style={{ "--i": i } as React.CSSProperties}>{t}</span>)}</span>
      <span className="hm-ld__op"><span>{spec.op}</span></span>
      <span className="hm-ld__rows">{spec.out.map((t, i) => <span key={`${i}-${t}`} className="hm-ld__row hm-ld__row--out" style={{ "--i": i + spec.in.length } as React.CSSProperties}>{t}</span>)}</span>
    </span>
  );
}

/**
 * The concept Lens. Each term is a button; hovering it (mouse), focusing it or tapping it opens a circular lens that shows the idea as a
 * small row diagram plus its one-line explanation. Written for WCAG 1.4.13: Escape closes it without moving focus or the pointer, the
 * pointer can travel onto the lens without it closing, and it stays until the pointer or focus leaves, a tap outside, or Escape. The
 * lens is a sibling of the button (never inside it), holds no interactive content, and its text is in the DOM from the first render
 * (`aria-describedby`), so a screen reader reads it with or without the lens showing. The lens never covers another term of its group.
 * A real link to the topic sits beside each term, so the keyboard path is Tab to the term, Tab to its arrow.
 */
export function ConceptLens() {
  const root = useRef<HTMLElement>(null);
  const baseId = useId().replace(/:/g, "");
  const [open, setOpen] = useState<Open | null>(null);
  const [seat, setSeat] = useState<Seat | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const idOf = (g: number, c: number) => `${baseId}-lens-${g}-${c}`;

  const cancelClose = () => window.clearTimeout(closeTimer.current);
  const closeSoon = () => { cancelClose(); closeTimer.current = window.setTimeout(() => setOpen((o) => (o && o.via === "hover" ? null : o)), 160); };
  useEffect(() => cancelClose, []);

  // Escape closes from anywhere while a lens is showing (1.4.13 dismissable); a press outside closes a pinned or focused one.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t?.closest(`[data-lens-id="${open.id}"], #${CSS.escape(open.id)}`)) return;
      setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);

  const place = useCallback(() => {
    const el = root.current;
    if (!open || !el) return setSeat(null);
    const trigger = el.querySelector<HTMLElement>(`[data-lens-id="${open.id}"]`);
    const lens = el.querySelector<HTMLElement>(`#${CSS.escape(open.id)}`);
    const group = trigger?.closest<HTMLElement>(".hm-lens-group");
    if (!trigger || !lens || !group) return setSeat(null);
    const siblings = [...group.querySelectorAll<HTMLElement>(".hm-term")].filter((li) => !li.contains(trigger)).map(rectOf);
    const g = group.getBoundingClientRect();
    const triggerRect = rectOf(trigger.closest(".hm-term") ?? trigger);
    const p = placeLens({ trigger: triggerRect, siblings, lens: { width: lens.offsetWidth, height: lens.offsetHeight }, viewportWidth: document.documentElement.clientWidth });
    setSeat({ left: p.left - g.left, top: p.top - g.top, placement: p.placement });
  }, [open]);
  useIsoLayoutEffect(place, [place]);
  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, place]);

  return (
    <section ref={root} aria-labelledby="home-concepts" className="hm-section hm-concepts">
      <div className="hm-wrap">
        <DrawRule />
        <HomeHead id="home-concepts" eyebrow={<SchemaEyebrow table="concepts" column="lens" type="hover · focus · tap" />} title="Ideas you can look through" intro="Pick a term and a lens shows the idea as rows going in and rows coming out." />
        <div className="hm-lens-groups">
          {CONCEPT_GROUPS.map((g, gi) => (
            <div key={g.kind} className="hm-lens-group hm-grid" data-kind={g.kind}>
              <div className="hm-margin">
                <h3 className="hm-margin__title"><Link to={g.to}>{g.title}</Link></h3>
                <p className="hm-margin__note">{g.blurb}</p>
              </div>
              <ul className="hm-terms" aria-label={g.title}>
                {g.concepts.map((c: Concept, ci) => {
                  const id = idOf(gi, ci);
                  const isOpen = open?.id === id;
                  return (
                    <li key={c.label} className="hm-term">
                      <button
                        type="button"
                        className="hm-term__word"
                        data-lens-id={id}
                        aria-describedby={id}
                        aria-expanded={isOpen}
                        onPointerEnter={(e) => { if (e.pointerType === "mouse") { cancelClose(); setOpen((o) => (o?.id === id ? o : { id, via: "hover" })); } }}
                        onPointerLeave={(e) => { if (e.pointerType === "mouse") closeSoon(); }}
                        onFocus={() => setOpen((o) => (o?.id === id ? o : { id, via: "focus" }))}
                        onBlur={() => setOpen((o) => (o?.id === id ? null : o))}
                        onClick={() => setOpen((o) => (o?.id === id && o.via === "tap" ? null : { id, via: "tap" }))}
                      >
                        {c.label}
                      </button>
                      <Link to={c.to} className="hm-term__go" aria-label={c.action}><ArrowUpRight className="h-4 w-4" aria-hidden /></Link>
                      <span
                        id={id}
                        role="tooltip"
                        className="hm-lens"
                        data-open={isOpen ? "true" : "false"}
                        data-placement={isOpen && seat ? seat.placement : undefined}
                        style={isOpen && seat ? { left: seat.left, top: seat.top } : undefined}
                        onPointerEnter={(e) => { if (e.pointerType === "mouse") cancelClose(); }}
                        onPointerLeave={(e) => { if (e.pointerType === "mouse") closeSoon(); }}
                        onMouseDown={(e) => e.preventDefault()}
                      >
                        <LensDiagram spec={c.lens} />
                        <span className="hm-lens__text">{c.detail}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <p className="hm-hint">Escape closes a lens. Tab reaches every term and every link.</p>
      </div>
    </section>
  );
}
