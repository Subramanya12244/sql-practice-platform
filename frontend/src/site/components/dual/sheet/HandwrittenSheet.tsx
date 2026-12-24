/**
 * A HandwrittenNote as a notebook sheet (Agent B, dual-format library). Reuses the Knowledge Library concept sheet: its CSS
 * (SHEET_CSS: Visual Notes paper, Theme Studio fonts, the dark "slate sheet", print as light paper), its block dispatcher
 * (KlibBlockView: library diagrams, comparison grids, every Visual Notes block) and its ExampleView (sample data, code
 * walkthrough, OUTPUT_LABEL provenance), so an `example` renders exactly like a concept-note example.
 * New here: the source banner, the section loop over authored sections (margin gutter + layouts) and the revision card.
 * Pure render from props (SSR-safe). Nothing autoplays; diagram steps follow reduced motion (SpecFigure).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { HandwrittenNote, HwBlock, HwSection } from "../../../lib/dual/types";
import type { NoteId } from "../../../lib/vnotes/types";
import { toneInkCss } from "../../../lib/vnotes/diagrams/palette";
import { parseSourceId } from "../../../lib/dual/hrefs";
import { SOURCE_TYPE_LABEL } from "../../../lib/dual/toVisualNote";
import { SHEET_CSS } from "../../klib/sheet/ConceptNoteView";
import { ExampleView, KlibBlockView } from "../../klib/sheet/parts";
import { Md } from "../../vnotes/blocks/Md";
import { inlinePlain } from "../../../lib/vnotes/inline";
import { Badge, HandUnderline, ToneGlyph } from "../../vnotes/blocks/marks";
import hwCss from "./hw.css?inline";

const SHEET_KEY = "sqlp.klib.sheet.v1"; // same learner choice as the concept sheet ("Light paper sheet")
const WIDTH = { single: 640, wide: 820, "two-col": 400 } as const;

export interface HandwrittenSheetProps {
  note: HandwrittenNote;
  /** Printed source: title and page. */
  printed: { title: string; href: string };
  /** Library subject label for the kicker. */
  subjectLabel?: string;
  /** Extra controls in the title block (download button). */
  tools?: ReactNode;
}

type Tone = "definition" | "result" | "warning" | "advanced";
const strongTone = (t?: string): Tone | undefined => (t === "definition" || t === "result" || t === "warning" || t === "advanced" ? t : undefined);

function Head({ id, n, heading, tone, seed }: { id: string; n: string; heading: string; tone?: Tone; seed: string }) {
  const ink = toneInkCss(tone);
  return (
    <header className="vn-sec-head">
      <Badge n={n} seed={`${seed}#k`} size="lg" color={ink} />
      <h2 id={`hwh-${id}`} className="vn-h2" style={{ color: ink }}>
        <span><Md md={heading} /></span>
        {tone && <ToneGlyph tone={tone} seed={`${seed}#g`} />}
        <HandUnderline seed={`${seed}#u`} color={ink} />
      </h2>
    </header>
  );
}

/** Margin notes attach to the block before them (gutter on wide sheets, inline on narrow ones), as in NoteSectionView. */
function rowsOf(blocks: HwBlock[]) {
  const rows: { main: { b: HwBlock; i: number } | null; margins: { b: HwBlock; i: number }[] }[] = [];
  let pending: { b: HwBlock; i: number }[] = [];
  blocks.forEach((b, i) => {
    if (b.type === "margin") { if (rows.length) rows[rows.length - 1].margins.push({ b, i }); else pending.push({ b, i }); return; }
    rows.push({ main: { b, i }, margins: pending });
    pending = [];
  });
  if (pending.length) rows.push({ main: null, margins: pending });
  return rows;
}

function Block({ b, i, noteId, section, width, exampleNo }: { b: HwBlock; i: number; noteId: NoteId; section: string; width: number; exampleNo: number }) {
  if (b.type === "example") {
    return (
      <div className="kl-body hw-example" data-hw-example={b.example.run}>
        <h3 className="kl-h3"><Md md={b.example.title} /></h3>
        <ExampleView ex={b.example} index={exampleNo} />
      </div>
    );
  }
  return <KlibBlockView block={b} noteId={noteId} sectionId={section} index={i} width={width} />;
}

function Section({ s, n, noteId, exampleStart }: { s: HwSection; n: number; noteId: NoteId; exampleStart: number }) {
  const layout = s.layout ?? "single";
  const seed = `${noteId}#${s.id}`;
  let ex = exampleStart;
  return (
    <section id={`hw-${s.id}`} className="kl-sec hw-sec" aria-labelledby={`hwh-${s.id}`} data-hw-section={s.id} data-layout={layout}>
      <Head id={s.id} n={s.kicker ?? String(n)} heading={s.heading} tone={strongTone(s.tone)} seed={seed} />
      <div className="hw-body" data-layout={layout}>
        {rowsOf(s.blocks).map((r, ri) => (
          <div key={ri} className={`hw-row${r.margins.length ? " hw-row-m" : ""}`}>
            {r.main && <div className="hw-main"><Block b={r.main.b} i={r.main.i} noteId={noteId} section={s.id} width={WIDTH[layout]} exampleNo={r.main.b.type === "example" ? ex++ : 0} /></div>}
            {r.margins.length > 0 && (
              <div className="hw-gutter">
                {r.margins.map((m) => <KlibBlockView key={m.i} block={m.b as never} noteId={noteId} sectionId={s.id} index={m.i} width={260} />)}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function HandwrittenSheet({ note, printed, subjectLabel, tools }: HandwrittenSheetProps) {
  const p = parseSourceId(note.sourceId);
  const noteId = `handwritten:${p?.type}:${p?.ref}` as NoteId;
  const [sheet, setSheet] = useState<"auto" | "paper">("auto");
  const [current, setCurrent] = useState("");
  const [tocOpen, setTocOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try { if (localStorage.getItem(SHEET_KEY) === "paper") setSheet("paper"); } catch { /* storage blocked */ }
    if (typeof matchMedia === "function" && matchMedia("(min-width: 1100px)").matches) setTocOpen(true);
  }, []);
  const toggleSheet = () => {
    const next = sheet === "paper" ? "auto" : "paper";
    setSheet(next);
    try { localStorage.setItem(SHEET_KEY, next); } catch { /* storage blocked */ }
  };
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setCurrent(vis[0].target.id.replace(/^hw-/, ""));
    }, { rootMargin: "-20% 0px -70% 0px" });
    el.querySelectorAll("section.hw-sec").forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  const toc = [...note.sections.map((s) => ({ id: s.id, title: inlinePlain(s.heading) })), { id: "quick-revision", title: "Quick revision" }, { id: "printed-version", title: "Printed version" }];
  let examples = 0;
  const starts = note.sections.map((s) => { const at = examples; examples += s.blocks.filter((b) => b.type === "example").length; return at; });
  const typeLabel = p ? SOURCE_TYPE_LABEL[p.type] : "Printed page";

  return (
    <div className="kl-wrap hw-wrap" ref={root}>
      <style dangerouslySetInnerHTML={{ __html: SHEET_CSS + hwCss }} />
      <nav className="kl-toc-nav" aria-label="On this page">
        <details className="kl-toc" open={tocOpen} onToggle={(e) => setTocOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>On this page</summary>
          <ol>
            {toc.map((t, i) => (
              <li key={t.id}><a href={`#hw-${t.id}`} aria-current={current === t.id ? "true" : undefined}><span className="kl-toc-n" aria-hidden="true">{i + 1}</span>{t.title}</a></li>
            ))}
          </ol>
        </details>
      </nav>

      <article className="vn-paper kl-sheet hw-sheet" data-vn-paper="ruled" data-kl-sheet={sheet} data-hw-note={note.sourceId} aria-labelledby="hw-title">
        <div className="vn-sheet">
          <header className="kl-head">
            <p className="kl-kicker">
              <span className="kl-pill">Handwritten notes</span>
              {subjectLabel && <span>{subjectLabel}</span>}
              <span aria-hidden="true">·</span><span>{typeLabel}</span>
            </p>
            <h1 id="hw-title" className="kl-h1">{note.title}<HandUnderline seed={`${noteId}#title`} color={toneInkCss("definition")} width={2.6} /></h1>
            <p className="kl-summary">{note.summary}</p>
            <p className="hw-source" data-testid="hw-source-banner">
              <span className="hw-source-k">Visual re-teaching of the printed {typeLabel.toLowerCase()}:</span>{" "}
              <Link to={printed.href}>{printed.title}</Link>
            </p>
            <div className="kl-tools">
              {tools}
              <button type="button" className="kl-btn kl-sheet-toggle" aria-pressed={sheet === "paper"} onClick={toggleSheet}
                title="In dark mode the sheet uses a dark slate sheet; pin the light paper sheet instead">
                Light paper sheet
              </button>
            </div>
          </header>

          {note.sections.map((s, i) => <Section key={s.id} s={s} n={i + 1} noteId={noteId} exampleStart={starts[i]} />)}

          <section id="hw-quick-revision" className="kl-sec hw-sec" aria-labelledby="hwh-quick-revision" data-hw-section="quick-revision">
            <Head id="quick-revision" n={String(note.sections.length + 1)} heading="Quick revision" tone="result" seed={`${noteId}#rev`} />
            <div className="kl-index" role="group" aria-label="Revision card">
              <ol>{note.takeaways.map((t, i) => <li key={i}><Md md={t} /></li>)}</ol>
            </div>
          </section>
          <section id="hw-printed-version" className="kl-sec hw-sec" aria-labelledby="hwh-printed-version" data-hw-section="printed-version">
            <Head id="printed-version" n={String(note.sections.length + 2)} heading="Printed version" seed={`${noteId}#printed`} />
            <p className="kl-prose">This sheet re-teaches the {typeLabel.toLowerCase()} below. The printed page stays the long-form reference.</p>
            <p className="hw-printed-link"><Link to={printed.href}>{printed.title} →</Link></p>
          </section>
        </div>
      </article>
    </div>
  );
}
