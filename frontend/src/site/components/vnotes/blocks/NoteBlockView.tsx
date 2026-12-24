/**
 * One Visual Notes block as HTML (text-like blocks) or inline SVG (diagrams via renderDiagram). Every element that should
 * appear progressively carries data-vn-anim (contract §5); without the Player everything is fully visible.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { CodeBlock, NoteBlock, NoteId, Tone } from "../../../lib/vnotes/types";
import { INK, TIP } from "../../../lib/vnotes/ink";
import { toneInkCss, toneWashCss } from "../../../lib/vnotes/diagrams/palette";
import { isDiagram, renderDiagram, MIN_DIAGRAM_WIDTH } from "../../../lib/vnotes/diagrams";
import type { DiagramBlock } from "../../../lib/vnotes/types";
import { Md } from "./Md";
import { inlinePlain } from "../../../lib/vnotes/inline";
import { Badge, BulletMark, MarginArrow, ToneGlyph } from "./marks";
import { tokenize } from "./code";

export interface NoteBlockViewProps {
  block: NoteBlock;
  noteId: NoteId;
  sectionId: string;
  index: number;
  /** Show spoiler content (solution revealed or solved). */
  revealSpoilers?: boolean;
  onRevealSpoilers?: () => void;
  /** Width hint for diagrams before the container is measured (server render and first client render). */
  width?: number;
}

// Tone colours as var(--vn-<role>, <light hex>) (palette.ts): unchanged on the light sheet, recoloured by a sheet that
// defines the role variables (Knowledge Library slate sheet).
const toneVars = (tone?: Tone | "tip"): CSSProperties => ({ "--vn-i": toneInkCss(tone), "--vn-w": toneWashCss(tone) }) as CSSProperties;
const isTone = (t?: Tone) => !!t && t !== "graphite" && t !== "highlight";

export function NoteBlockView(props: NoteBlockViewProps) {
  const { block, noteId, sectionId, index } = props;
  const seed = `${noteId}#${sectionId}#${index}`;
  switch (block.type) {
    case "prose": {
      if (block.tone === "highlight") return <p className="vn-prose" data-vn-block="prose"><mark className="vn-hl" data-vn-anim="mark"><Md md={block.md} /></mark></p>;
      if (isTone(block.tone)) {
        return (
          <p className="vn-prose vn-prose-tone" data-vn-block="prose" data-vn-anim="fade" style={toneVars(block.tone)}>
            <ToneGlyph tone={block.tone!} seed={`${seed}g`} /><span><Md md={block.md} /></span>
          </p>
        );
      }
      return <p className="vn-prose" data-vn-block="prose" data-vn-anim="fade"><Md md={block.md} /></p>;
    }
    case "bullets": {
      const style = block.style ?? "dot";
      const color = isTone(block.tone) ? toneInkCss(block.tone) : undefined;
      const List = style === "number" ? "ol" : "ul";
      return (
        <List className={`vn-bullets vn-bullets-${style}`} data-vn-block="bullets">
          {block.items.map((it, i) => (
            <li key={i} data-vn-anim="fade">
              <span className="vn-bmark">
                {style === "number" ? <Badge n={i + 1} seed={`${seed}b${i}`} size="sm" color={color} /> : <BulletMark kind={style} seed={`${seed}b${i}`} color={color ?? (style === "check" ? toneInkCss("result") : style === "cross" ? toneInkCss("warning") : undefined)} />}
              </span>
              <span className="vn-btext"><Md md={it} /></span>
            </li>
          ))}
        </List>
      );
    }
    case "callout": {
      const t = block.tone === "tip" ? TIP : INK[block.tone];
      const dash = t.dash === "6 4" ? "dash" : t.dash ? "dot" : undefined;
      const shape = (index % 4) as 0 | 1 | 2 | 3;
      return (
        <aside className="vn-callout" data-vn-block="callout" data-tone={block.tone} data-dash={dash} data-shape={shape} data-vn-anim="pop" style={toneVars(block.tone)} aria-label={block.title ? `${t.label.toLowerCase()}: ${inlinePlain(block.title)}` : t.label.toLowerCase()}>
          <span className="vn-callout-tag"><ToneGlyph tone={block.tone} seed={`${seed}g`} />{t.label}</span>
          {block.title && <p className="vn-callout-title" data-vn-anim="text"><Md md={block.title} /></p>}
          <p className="vn-callout-body"><Md md={block.md} /></p>
        </aside>
      );
    }
    case "margin":
      return (
        <aside className="vn-margin" data-vn-block="margin" data-vn-anim="fade" style={toneVars(block.tone)} aria-label="Margin note">
          <MarginArrow seed={`${seed}a`} />
          {isTone(block.tone) && <ToneGlyph tone={block.tone!} seed={`${seed}g`} />}
          <span><Md md={block.md} /></span>
        </aside>
      );
    case "code":
      if (block.spoiler && !props.revealSpoilers) return <SpoilerGate what="code" onReveal={props.onRevealSpoilers} />;
      return <CodeView block={block} seed={seed} />;
    case "steps":
      return (
        <ol className="vn-steps" data-vn-block="steps">
          {block.items.map((s, i) => {
            const color = isTone(s.tone) ? toneInkCss(s.tone) : undefined;
            return (
              <li key={i} data-vn-anim="pop" style={toneVars(s.tone)}>
                <Badge n={i + 1} seed={`${seed}s${i}`} color={color} />
                <div className="vn-step-body">
                  <p className="vn-step-title" data-vn-anim="text"><Md md={s.title} />{isTone(s.tone) && <ToneGlyph tone={s.tone!} seed={`${seed}sg${i}`} />}</p>
                  {s.md && <p className="vn-step-md"><Md md={s.md} /></p>}
                </div>
              </li>
            );
          })}
        </ol>
      );
    case "glossary":
      return (
        <dl className="vn-gloss" data-vn-block="glossary">
          {block.items.map((g, i) => (
            <div key={i} className="vn-gloss-row" data-vn-anim="fade" style={toneVars(g.tone)}>
              <dt><span className="vn-term"><Md md={g.term} /></span>{g.tag && <span className="vn-tag"><Md md={g.tag} /></span>}</dt>
              <dd><Md md={g.md} /></dd>
            </div>
          ))}
        </dl>
      );
    case "compare":
      return (
        <div className="vn-compare" data-vn-block="compare">
          <div className="vn-compare-grid">
            {(["left", "right"] as const).map((side) => {
              const c = block[side];
              return (
                <section key={side} className="vn-side" data-vn-anim="pop" style={toneVars(c.tone)} aria-label={inlinePlain(c.title)}>
                  <h3 className="vn-side-title">{isTone(c.tone) && <ToneGlyph tone={c.tone!} seed={`${seed}${side}`} />}<span data-vn-anim="text"><Md md={c.title} /></span></h3>
                  <div className="vn-side-body">
                    {c.blocks.map((b, i) => (
                      <NoteBlockView key={i} {...props} block={b} index={index * 100 + (side === "left" ? 0 : 50) + i} width={Math.min(props.width ?? 640, 440)} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
          {block.verdict && (
            <p className="vn-verdict" data-vn-anim="fade"><BulletMark kind="arrow" seed={`${seed}v`} /><span><Md md={block.verdict} /></span></p>
          )}
        </div>
      );
    default:
      if (isDiagram(block)) {
        if (block.type === "trace" && block.spoiler && !props.revealSpoilers) return <SpoilerGate what="trace" onReveal={props.onRevealSpoilers} />;
        return <DiagramFigure block={block} seed={seed} width={props.width ?? 640} />;
      }
      return null;
  }
}

function SpoilerGate({ what, onReveal }: { what: "code" | "trace" | "section"; onReveal?: () => void }) {
  return (
    <div className="vn-spoiler" data-vn-block="spoiler" data-vn-anim="fade">
      <p className="vn-spoiler-text">{what === "trace" ? "The trace runs the reference solution, so it stays hidden until you reveal it." : what === "section" ? "This part explains the reference solution. It stays hidden until you reveal it or solve the problem." : "Reference solution hidden. Try the problem first, then reveal it."}</p>
      <button type="button" className="vn-reveal" onClick={onReveal} disabled={!onReveal}>Reveal solution</button>
    </div>
  );
}
export { SpoilerGate };

function CodeView({ block, seed }: { block: CodeBlock; seed: string }) {
  const lines = block.code.replace(/\t/g, "    ").replace(/\n+$/, "").split("\n");
  const notes = new Map<number, { note: string; tone?: Tone; n: number }[]>();
  (block.annotations ?? []).forEach((a, i) => {
    if (a.line >= 1 && a.line <= lines.length) notes.set(a.line, [...(notes.get(a.line) ?? []), { note: a.note, tone: a.tone, n: i + 1 }]);
  });
  const label = block.lang === "sql" ? "SQL" : block.lang === "python" ? "Python" : "Text";
  return (
    <figure className="vn-codefig" data-vn-block="code">
      <div className="vn-code" data-vn-anim="fade" role="group" aria-label={`${label} code, ${lines.length} line${lines.length === 1 ? "" : "s"}${notes.size ? `, ${block.annotations!.length} annotation${block.annotations!.length === 1 ? "" : "s"}` : ""}`}>
        <span className="vn-code-lang" aria-hidden="true">{label}</span>
        {lines.map((l, i) => {
          const an = notes.get(i + 1);
          return (
            <div key={i} className="vn-line" data-annotated={an ? "" : undefined}>
              <span className="vn-ln" aria-hidden="true">{i + 1}</span>
              <code className="vn-lc">{tokenize(l, block.lang).map((t, k) => (t.k ? <span key={k} className={`vn-t-${t.k}`}>{t.s}</span> : t.s))}</code>
              {an && (
                <span className="vn-annos">
                  {an.map((a) => (
                    <span key={a.n} className="vn-anno" data-vn-anim="pop" style={toneVars(a.tone)}>
                      <BulletMark kind="arrow" seed={`${seed}an${a.n}`} />
                      <span><Md md={a.note} /></span>
                    </span>
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {block.caption && <figcaption className="vn-cap"><Md md={block.caption} /></figcaption>}
    </figure>
  );
}

/** Widest a diagram is drawn (very wide sheets keep diagrams compact and readable). */
const MAX_DIAGRAM_WIDTH = 1080;
/** Narrowest a diagram may be scaled to before it scrolls instead. */
const MIN_READABLE = 520;
const bucket = (w: number) => Math.max(MIN_DIAGRAM_WIDTH, Math.min(MAX_DIAGRAM_WIDTH, Math.floor(w / 20) * 20));

export function DiagramFigure({ block, seed, width }: { block: DiagramBlock; seed: string; width: number }) {
  const caption = "caption" in block ? block.caption : undefined;
  return (
    <figure className="vn-figure" data-vn-block="diagram" data-vn-diagram={block.type}>
      <DiagramView block={block} seed={seed} width={width} />
      {caption && <figcaption className="vn-cap"><Md md={caption} /></figcaption>}
    </figure>
  );
}

/**
 * Inline SVG at the measured container width. Server render and the first client render use the `width` hint (no hydration
 * mismatch); after mount the diagram re-renders once at the real width (20 px buckets) and again only when the bucket changes.
 * A re-render while the Player is running ([data-vn-playing] ancestor) marks the new elements as reached (data-vn-on), so a
 * resize never hides content that was already drawn, and the wrapper emits a bubbling "vn:diagram-change" event.
 */
export function DiagramView({ block, seed, width }: { block: DiagramBlock; seed: string; width: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(() => bucket(width));
  // Until measured (server HTML, no JS) the wrapper may scroll sideways, so it is a tab stop (axe scrollable-region-focusable);
  // once measured the diagram fits and the wrapper leaves the tab order.
  const [measured, setMeasured] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => { const cw = el.clientWidth; if (cw > 0) { setW(bucket(cw)); setMeasured(true); } };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const r = useMemo(() => renderDiagram(block, { width: w, seed, target: "web" }), [block, w, seed]);
  // A measured diagram can still be wider than its box (min-width keeps it readable): then it scrolls and must stay focusable.
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (el) setOverflows(el.scrollWidth > el.clientWidth + 1);
  }, [r.svg, measured]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = ref.current;
    if (!el) return;
    if (el.closest("[data-vn-playing]")) el.querySelectorAll("[data-vn-anim]").forEach((n) => n.setAttribute("data-vn-on", ""));
    el.dispatchEvent(new CustomEvent("vn:diagram-change", { bubbles: true }));
  }, [r.svg]);
  return (
    <div ref={ref} className="vn-svg-wrap" data-vn-width={w} tabIndex={measured && !overflows ? undefined : 0} aria-label={measured && !overflows ? undefined : "Diagram (scrollable)"}>
      {/* Before measurement (server HTML, no JS) a diagram drawn for a wider sheet scrolls sideways on a phone instead of
          shrinking below a readable size (min-width); once measured it is redrawn to fit and never scrolls. */}
      <div className="vn-svg" style={{ maxWidth: `${r.width}px`, minWidth: `${Math.min(r.width, MIN_READABLE)}px` }} dangerouslySetInnerHTML={{ __html: r.svg }} />
    </div>
  );
}
