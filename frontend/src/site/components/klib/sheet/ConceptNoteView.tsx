/**
 * Knowledge Library concept note as a technical notebook sheet (Agent D, stage 2). B's concept page renders
 * `<ConceptNoteView note related? />`; nothing here fetches.
 *
 * - Paper: the Visual Notes sheet (.vn-paper, ruled), hand-written headings with hand underlines and number badges,
 *   colour-coded inks with grayscale cues (glyph + label), margin annotations, highlighter key terms.
 * - Theme: prose/code use Theme Studio fonts (--font-body / --font-code); chrome (section nav, focus) uses site tokens;
 *   semantic inks never follow the theme primary. Under the site's dark theme the sheet becomes the "slate sheet"
 *   (palette.ts SLATE, chalk inks ≥ 4.5:1) unless the learner pins "Paper"; print is always light paper.
 * - Motion: nothing autoplays. Only teaching steps animate (diagram step control), and reduced motion removes even that fade.
 * - A11y: h1 → h2 (sections) → h3, a section nav, sr-only diagram descriptions, 44 px targets, focus rings, no page-level
 *   horizontal overflow at 390 px (code, tables and wide diagrams scroll inside their own boxes).
 * - CSS: sheet.css arrives as an ?inline string in a <style> element (SSR-safe, outside the entry stylesheet).
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import sheetCss from "./sheet.css?inline";
import type { ConceptNote } from "../../../lib/klib/types";
import type { NoteId } from "../../../lib/vnotes/types";
import { SLATE, paletteDecls, toneInkCss } from "../../../lib/vnotes/diagrams/palette";
import { SECTION_TITLE, SUBJECT_LABEL, type ConceptSectionId } from "../../../lib/klib/toVisualNote";
import { Md } from "../../vnotes/blocks/Md";
import { Badge, BulletMark, HandUnderline, ToneGlyph } from "../../vnotes/blocks/marks";
import { NoteBlockView } from "../../vnotes/blocks/NoteBlockView";
import { WidgetMount } from "../widgets/WidgetMount";
import { WIDGET_LOADERS } from "../widgets/registry";
import { ComparisonGrid, ExampleView, KlibBlockView, MistakeCard, RecallCard, SyntaxCallout } from "./parts";

export interface ConceptNoteViewProps {
  note: ConceptNote;
  /** Resolved related entries (B's registry); shown in "Related and deeper reading". */
  related?: { id: string; title: string; href: string; kind: string }[];
}

/** Slate-sheet variables (single source: palette.ts), screen only, applied under html.dark unless pinned to paper. */
const SLATE_CSS = `@media screen{html.dark .kl-sheet:not([data-kl-sheet="paper"]){${paletteDecls(SLATE)};--vn-yellow:${SLATE.highlight};--vn-blue:${SLATE["ink-definition"]};--vn-green:${SLATE["ink-result"]};--vn-orange:${SLATE["ink-warning"]};--vn-purple:${SLATE["ink-advanced"]}}}`;
export const SHEET_CSS = sheetCss + SLATE_CSS;
const SHEET_KEY = "sqlp.klib.sheet.v1";

const KIND_LABEL: Record<string, string> = {
  "sql-question": "SQL question", "python-exercise": "Python exercise", daily: "Daily lesson", project: "Project", lab: "Lab", "visual-tool": "Interactive tool",
  concept: "Concept note", visual: "Visual note", problem: "Problem note", dataset: "Dataset note", mindmap: "Mind map", revision: "Revision",
};

function SectionHead({ id, n, tone, seed }: { id: ConceptSectionId; n: number; tone?: "definition" | "result" | "warning" | "advanced"; seed: string }) {
  const ink = toneInkCss(tone);
  return (
    <header className="vn-sec-head">
      <Badge n={n} seed={`${seed}#k`} size="lg" color={ink} />
      <h2 id={`klh-${id}`} className="vn-h2" style={{ color: ink }}>
        <span>{SECTION_TITLE[id]}</span>
        {tone && <ToneGlyph tone={tone} seed={`${seed}#g`} />}
        <HandUnderline seed={`${seed}#u`} color={ink} />
      </h2>
    </header>
  );
}

function List({ items, kind, seed, tone }: { items: string[]; kind: "check" | "cross" | "arrow" | "dot"; seed: string; tone?: "result" | "warning" }) {
  const color = tone ? toneInkCss(tone) : kind === "check" ? toneInkCss("result") : kind === "cross" ? toneInkCss("warning") : undefined;
  return (
    <ul className="kl-list">
      {items.map((it, i) => (
        <li key={i}><BulletMark kind={kind} seed={`${seed}${i}`} color={color} /><span><Md md={it} /></span></li>
      ))}
    </ul>
  );
}

export function ConceptNoteView({ note, related = [] }: ConceptNoteViewProps) {
  const noteId = `concept:${note.id}` as NoteId;
  const seed = noteId;
  const [sheet, setSheet] = useState<"auto" | "paper">("auto");
  const [current, setCurrent] = useState<string>("");
  const [tocOpen, setTocOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // Learner's sheet choice (local only) and the desktop default of an open section nav. Effects: SSR output is stable.
  useEffect(() => {
    try { if (localStorage.getItem(SHEET_KEY) === "paper") setSheet("paper"); } catch { /* storage blocked */ }
    if (typeof matchMedia === "function" && matchMedia("(min-width: 1100px)").matches) setTocOpen(true);
  }, []);
  const toggleSheet = () => {
    const next = sheet === "paper" ? "auto" : "paper";
    setSheet(next);
    try { localStorage.setItem(SHEET_KEY, next); } catch { /* storage blocked */ }
  };
  // Section nav: mark the section in view (aria-current), no scroll hijacking.
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setCurrent(vis[0].target.id.replace(/^kl-/, ""));
    }, { rootMargin: "-20% 0px -70% 0px" });
    el.querySelectorAll("section.kl-sec").forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  const prereqEntries = related.filter((r) => note.prerequisites.includes(r.id));
  const relatedEntries = related.filter((r) => note.related.includes(r.id) && !note.prerequisites.includes(r.id));
  const present: ConceptSectionId[] = [
    "learn", "definition", "why", ...(note.analogy ? ["analogy" as const] : []), "how-it-works", "visual",
    ...(note.syntax ? ["syntax" as const] : []), ...(note.examples.length ? ["examples" as const] : []), "mistakes", "when-to-use", "when-not-to-use",
    "interview", ...(note.deeperReading.length || prereqEntries.length || relatedEntries.length || note.references?.length ? ["related" as const] : []),
    ...(note.practice.length ? ["practice" as const] : []), "revision", ...(note.keyTerms?.length ? ["key-terms" as const] : []),
  ];
  const num = (id: ConceptSectionId) => present.indexOf(id) + 1;
  const sec = (id: ConceptSectionId, body: ReactNode, tone?: "definition" | "result" | "warning" | "advanced") => (
    <section key={id} id={`kl-${id}`} className="kl-sec" aria-labelledby={`klh-${id}`} data-kl-section={id}>
      <SectionHead id={id} n={num(id)} tone={tone} seed={`${seed}#${id}`} />
      <div className="kl-body">{body}</div>
    </section>
  );

  return (
    <div className="kl-wrap" ref={root}>
      <style dangerouslySetInnerHTML={{ __html: SHEET_CSS }} />
      <nav className="kl-toc-nav" aria-label="On this page">
        <details className="kl-toc" open={tocOpen} onToggle={(e) => setTocOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>On this page</summary>
          <ol>
            {present.map((id, i) => (
              <li key={id}>
                <a href={`#kl-${id}`} aria-current={current === id ? "true" : undefined}><span className="kl-toc-n" aria-hidden="true">{i + 1}</span>{SECTION_TITLE[id]}</a>
              </li>
            ))}
          </ol>
        </details>
      </nav>

      <article className="vn-paper kl-sheet" data-vn-paper="ruled" data-kl-sheet={sheet} data-kl-note={note.id} aria-labelledby="kl-title">
        <div className="vn-sheet">
          <header className="kl-head">
            <p className="kl-kicker">
              <span className="kl-pill">{SUBJECT_LABEL[note.subject]}</span>
              <span>{note.category}</span><span aria-hidden="true">·</span>
              <span>{note.difficulty}</span><span aria-hidden="true">·</span>
              <span>{note.estMinutes} min read</span>
            </p>
            <h1 id="kl-title" className="kl-h1">{note.title}<HandUnderline seed={`${seed}#title`} color={toneInkCss("definition")} width={2.6} /></h1>
            <p className="kl-summary">{note.summary}</p>
            <div className="kl-tools">
              <button type="button" className="kl-btn kl-sheet-toggle" aria-pressed={sheet === "paper"} onClick={toggleSheet}
                title="In dark mode the note uses a dark slate sheet; pin the light paper sheet instead">
                Light paper sheet
              </button>
            </div>
          </header>

          {sec("learn", <List items={note.learn} kind="check" seed={`${seed}#learn`} />)}
          {sec("definition", (
            <aside className="vn-callout kl-def" data-tone="definition" style={{ "--vn-i": "var(--vn-ink-definition,#1d5fa6)", "--vn-w": "var(--vn-wash-definition,#e6f0fb)" } as CSSProperties} aria-label={`definition: ${note.title}`}>
              <span className="vn-callout-tag"><ToneGlyph tone="definition" seed={`${seed}#defg`} />DEFINITION</span>
              <p className="vn-callout-body"><Md md={note.definition} /></p>
            </aside>
          ), "definition")}
          {sec("why", <p className="kl-prose"><Md md={note.why} /></p>)}
          {note.analogy && sec("analogy", (
            <div className="kl-row kl-row-m">
              <aside className="vn-callout" data-tone="tip" data-shape="2" style={{ "--vn-i": "var(--vn-ink-tip,#1d5fa6)", "--vn-w": "var(--vn-wash-tip,#eef5fc)" } as CSSProperties} aria-label="analogy">
                <span className="vn-callout-tag"><ToneGlyph tone="tip" seed={`${seed}#ang`} />THINK OF IT LIKE THIS</span>
                <p className="vn-callout-body"><Md md={note.analogy} /></p>
              </aside>
              <NoteBlockView block={{ type: "doodle", name: "lightbulb", tone: "highlight" }} noteId={noteId} sectionId="analogy" index={0} />
            </div>
          ))}
          {sec("how-it-works", note.howItWorks.map((h, i) => (
            <div key={i} className="kl-body">
              <h3 className="kl-h3"><Md md={h.heading} /></h3>
              {h.blocks.map((b, k) => <KlibBlockView key={k} block={b} noteId={noteId} sectionId={`how${i}`} index={k} width={640} />)}
            </div>
          )))}
          {sec("visual", (
            <>
              {note.visual.map((b, k) => <KlibBlockView key={k} block={b} noteId={noteId} sectionId="visual" index={k} width={760} />)}
              {(note.interactive ?? []).map((w, k) => (
                <div key={k} className="kl-widget">
                  {WIDGET_LOADERS[w.widget] ? <WidgetMount id={w.widget} caption={w.caption} /> : (
                    <p className="kl-widget-soon"><Md md={w.caption} /> Interactive explanation coming.</p>
                  )}
                </div>
              ))}
            </>
          ))}
          {note.syntax && sec("syntax", <SyntaxCallout syntax={note.syntax} />)}
          {note.examples.length > 0 && sec("examples", note.examples.map((ex, i) => (
            <div key={i} className="kl-body">
              <h3 className="kl-h3">{note.examples.length > 1 ? `Example ${i + 1}: ` : ""}<Md md={ex.title} /></h3>
              <ExampleView ex={ex} index={i} />
            </div>
          )))}
          {sec("mistakes", <div className="kl-mistakes">{note.mistakes.map((m, i) => <MistakeCard key={i} m={m} />)}</div>, "warning")}
          <div className="kl-pair">
            {sec("when-to-use", <List items={note.whenToUse} kind="check" seed={`${seed}#use`} />, "result")}
            {sec("when-not-to-use", <List items={note.whenNotToUse} kind="cross" seed={`${seed}#nouse`} />, "warning")}
          </div>
          {sec("interview", <div className="kl-recall">{note.interview.map((q, i) => <RecallCard key={i} n={i + 1} q={q.q} a={q.a} level={q.level} />)}</div>)}
          {present.includes("related") && sec("related", (
            <>
              {note.deeperReading.length > 0 && (
                <ul className="kl-links" aria-label="Go deeper">
                  {note.deeperReading.map((d) => (
                    <li key={d.entryId}><Link to={d.href}><BulletMark kind="arrow" seed={`${seed}#dr${d.entryId}`} /><span className="kl-link-t">{d.label}</span></Link></li>
                  ))}
                </ul>
              )}
              {prereqEntries.length > 0 && (
                <>
                  <h3 className="kl-h3">Read first</h3>
                  <ul className="kl-links" aria-label="Read first">
                    {prereqEntries.map((r) => (
                      <li key={r.id}><Link to={r.href}><BulletMark kind="dot" seed={`${seed}#pre${r.id}`} /><span className="kl-link-t">{r.title}</span><span className="kl-link-k">{KIND_LABEL[r.kind] ?? r.kind}</span></Link></li>
                    ))}
                  </ul>
                </>
              )}
              {note.deeperReading.length > 0 && relatedEntries.length > 0 && <h3 className="kl-h3">Related</h3>}
              {relatedEntries.length > 0 && (
                <ul className="kl-links" aria-label="Related">
                  {relatedEntries.map((r) => (
                    <li key={r.id}><Link to={r.href}><BulletMark kind="dot" seed={`${seed}#rel${r.id}`} /><span className="kl-link-t">{r.title}</span><span className="kl-link-k">{KIND_LABEL[r.kind] ?? r.kind}</span></Link></li>
                  ))}
                </ul>
              )}
              {note.references?.length ? <p className="kl-refs"><b>References: </b>{note.references.join("; ")}.</p> : null}
            </>
          ))}
          {note.practice.length > 0 && sec("practice", (
            <ul className="kl-links">
              {note.practice.map((p) => (
                <li key={p.href}><Link to={p.href}><BulletMark kind="arrow" seed={`${seed}#pr${p.ref}`} /><span className="kl-link-t">{p.label}</span><span className="kl-link-k">{KIND_LABEL[p.kind]}</span></Link></li>
              ))}
            </ul>
          ))}
          {sec("revision", (
            <div className="kl-index" role="group" aria-label="Revision card">
              <ol>{note.revision.map((r, i) => <li key={i}><Md md={r} /></li>)}</ol>
            </div>
          ), "result")}
          {note.keyTerms?.length ? sec("key-terms", (
            <dl className="kl-gloss">
              {note.keyTerms.map((k) => (<div key={k.term}><dt><span className="kl-term-hl">{k.term}</span></dt><dd><Md md={k.md} /></dd></div>))}
            </dl>
          )) : null}
        </div>
      </article>
    </div>
  );
}

export { ComparisonGrid };
export default ConceptNoteView;
