/**
 * Concept-sheet building blocks (Agent D): syntax callout, code walkthrough, output table, mistake card, recall card,
 * comparison grid and the KlibBlock dispatcher. Pure render from props (SSR-safe); the only state is what the learner
 * chooses (highlighted walkthrough step, opened answer). Colours: semantic inks via --vn-* role variables (palette.ts).
 */
import { useState, type CSSProperties } from "react";
import { comparisonProblems, type ComparisonBlock, type ConceptExample, type ConceptLang, type ConceptMistake, type KlibBlock, type SyntaxSpec } from "../../../lib/klib/types";
import type { NoteId, Tone } from "../../../lib/vnotes/types";
import { toneInkCss } from "../../../lib/vnotes/diagrams/palette";
import { LANG_LABEL, OUTPUT_LABEL, codeLang } from "../../../lib/klib/toVisualNote";
import { Md } from "../../vnotes/blocks/Md";
import { inlinePlain } from "../../../lib/vnotes/inline";
import { Badge, BulletMark, ToneGlyph } from "../../vnotes/blocks/marks";
import { NoteBlockView } from "../../vnotes/blocks/NoteBlockView";
import { tokenize } from "../../vnotes/blocks/code";
import { SpecFigure } from "./SpecFigure";

const iv = (tone?: Tone | "tip") => ({ "--kl-i": toneInkCss(tone === "tip" ? "definition" : tone) }) as CSSProperties;

function CodeLine({ text, lang }: { text: string; lang: ConceptLang }) {
  return <code>{tokenize(text, codeLang(lang)).map((t, k) => (t.k ? <span key={k} className={`vn-t-${t.k}`}>{t.s}</span> : t.s))}</code>;
}

/** A read-only code box (horizontal scroll inside the box, never the page). */
export function CodeBox({ code, lang, label, marks, active }: { code: string; lang: ConceptLang; label?: string; marks?: Set<number>; active?: [number, number] | null }) {
  const lines = code.replace(/\t/g, "    ").replace(/\n+$/, "").split("\n");
  return (
    <figure className="kl-code" data-lang={lang}>
      <span className="kl-code-lang" aria-hidden="true">{LANG_LABEL[lang]}</span>
      <div className="kl-code-scroll" tabIndex={0} role="group" aria-label={`${label ?? LANG_LABEL[lang] + " code"}, ${lines.length} line${lines.length === 1 ? "" : "s"}`}>
        <ol>
          {lines.map((l, i) => {
            const no = i + 1;
            const on = !!active && no >= active[0] && no <= active[1];
            return (
              <li key={i} className="kl-ln" data-in={marks?.has(no) ? "" : undefined} data-on={on ? "" : undefined}>
                <span aria-hidden="true">{no}</span><CodeLine text={l} lang={lang} />
              </li>
            );
          })}
        </ol>
      </div>
    </figure>
  );
}

/** Section 10: the template with each {part} as a numbered, labelled slot, and the legend below. */
export function SyntaxCallout({ syntax }: { syntax: SyntaxSpec }) {
  const idx = new Map(syntax.parts.map((p, i) => [p.key, i]));
  const pieces = syntax.template.split(/(\{[\w-]+\})/g);
  return (
    <div className="kl-syn">
      <pre aria-label={`${LANG_LABEL[syntax.lang]} syntax template`}>
        {pieces.map((s, i) => {
          const m = /^\{([\w-]+)\}$/.exec(s);
          const k = m ? idx.get(m[1]) : undefined;
          if (k === undefined) return <span key={i}>{s}</span>;
          const p = syntax.parts[k];
          return <span key={i} className="kl-slot" style={iv(p.tone ?? "definition")} data-optional={p.optional ? "" : undefined}>{p.label}<sup aria-hidden="true">{k + 1}</sup></span>;
        })}
      </pre>
      <ol className="kl-parts" aria-label="Parts of the syntax">
        {syntax.parts.map((p, i) => (
          <li key={p.key} style={iv(p.tone ?? "definition")}>
            <Badge n={i + 1} seed={`syn#${p.key}`} size="sm" color={toneInkCss(p.tone === "highlight" ? undefined : p.tone ?? "definition")} />
            <span><span className="kl-part-name">{p.label}</span>{p.optional && <span className="kl-opt">(optional)</span>}<br /><Md md={p.md} /></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Sections 11–13: sample data, the code with its line walkthrough (pressing a step highlights its lines), the output. */
export function ExampleView({ ex, index }: { ex: ConceptExample; index: number }) {
  const [active, setActive] = useState<number | null>(null);
  const marks = new Set<number>();
  ex.walkthrough.forEach((w) => { for (let l = w.lines[0]; l <= w.lines[1]; l++) marks.add(l); });
  const range = active !== null ? ex.walkthrough[active].lines : null;
  return (
    <div className="kl-body">
      {ex.setup && (
        <details className="kl-sample">
          <summary>Sample data (runs first, in a fresh database)</summary>
          <CodeBox code={ex.setup} lang={ex.lang} label="Sample data" />
        </details>
      )}
      <div className="kl-walk">
        <CodeBox code={ex.code} lang={ex.lang} label={`Example ${index + 1} code`} marks={marks} active={range} />
        <div>
          <p className="kl-h3" style={{ marginTop: 0, fontSize: "1.1rem" }} id={`kl-walk-${index}`}>Step by step</p>
          <ol className="kl-notes" aria-labelledby={`kl-walk-${index}`}>
            {ex.walkthrough.map((w, i) => (
              <li key={i}>
                <button type="button" aria-pressed={active === i} onClick={() => setActive(active === i ? null : i)}>
                  <span className="kl-range">{w.lines[0] === w.lines[1] ? `line ${w.lines[0]}` : `lines ${w.lines[0]}–${w.lines[1]}`}</span>
                  <span><Md md={w.md} /></span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
      {ex.output && <OutputView ex={ex} />}
      {!ex.output && ex.outputNote && <p className="kl-out-note"><Md md={ex.outputNote} /></p>}
    </div>
  );
}

const isNum = (c: unknown) => typeof c === "number" || (typeof c === "string" && /^-?\d+(\.\d+)?$/.test(c));
export function OutputView({ ex }: { ex: ConceptExample }) {
  const out = ex.output!;
  return (
    <figure className="kl-out">
      <figcaption className="kl-out-tag" data-run={ex.run}>
        <ToneGlyph tone={ex.run === "none" ? "warning" : "result"} seed={`out#${ex.title}`} />{OUTPUT_LABEL[ex.run]}
      </figcaption>
      {out.kind === "table" ? (
        <div className="kl-table-scroll" tabIndex={0} role="group" aria-label={`${OUTPUT_LABEL[ex.run]}: ${out.rows.length} row${out.rows.length === 1 ? "" : "s"}`}>
          <table className="kl-table">
            <thead><tr>{out.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {out.rows.map((r, ri) => (
                <tr key={ri}>{r.map((c, ci) => <td key={ci} data-num={isNum(c) ? "" : undefined} data-null={c === null ? "" : undefined}>{c === null ? "NULL" : String(c)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <pre tabIndex={0}>{out.text}</pre>
      )}
      {ex.outputNote && <p className="kl-out-note"><Md md={ex.outputNote} /></p>}
    </figure>
  );
}

function Side({ side, which }: { side: ConceptMistake["wrong"]; which: "wrong" | "right" }) {
  return (
    <div className="kl-side" data-side={which === "wrong" ? "left" : "right"}>
      <p className="kl-side-t"><BulletMark kind={which === "wrong" ? "cross" : "check"} seed={`ms#${which}`} />{which === "wrong" ? "Wrong" : "Right"}</p>
      {"code" in side ? <pre tabIndex={0} aria-label={`${which === "wrong" ? "Wrong" : "Right"} ${LANG_LABEL[side.lang]}`}>{side.code}</pre> : <p className="kl-prose"><Md md={side.md} /></p>}
    </div>
  );
}
/** Section 14: wrong / right side by side, then why. */
export function MistakeCard({ m }: { m: ConceptMistake }) {
  return (
    <article className="kl-mist">
      <h3 className="kl-h3"><Md md={m.title} /></h3>
      <div className="kl-mist-grid"><Side side={m.wrong} which="wrong" /><Side side={m.right} which="right" /></div>
      <p className="kl-why"><BulletMark kind="arrow" seed={`why#${m.title}`} /><span><b>Why: </b><Md md={m.why} /></span></p>
    </article>
  );
}

/** Recall card: the answer stays hidden until opened (printed as question then answer). */
export function RecallCard({ q, a, level, n }: { q: string; a: string; level?: string; n: number }) {
  const [open, setOpen] = useState(false);
  const id = `kl-ans-${n}`;
  return (
    <div className="kl-card">
      <h3 style={{ margin: 0 }}>
        <button type="button" className="kl-card-q" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <span className="kl-q" aria-hidden="true">Q{n}</span>
          <span><Md md={q} /></span>
          <span className="kl-act">{open ? "hide answer" : "show answer"}</span>
        </button>
      </h3>
      <div id={id} className="kl-card-a" hidden={!open}>
        {level && <span className="kl-lvl">{level}</span>}<Md md={a} />
      </div>
    </div>
  );
}

const VERDICT = { good: { kind: "check", label: "Good fit" }, bad: { kind: "cross", label: "Poor fit" }, neutral: { kind: "dot", label: "Depends" } } as const;

/**
 * PARKED B2s item 5 (R1): a grid with no rowHeader whose every row has exactly one cell fewer than there are columns was
 * written with the label column's header as the first column title (klib sql-logical-order: "Clause"). Rendered as is, each
 * cell sits one column to the left of its header and the last column is empty. Read the first column title as the row
 * header instead. Any other mismatch is left alone (cells stay in their columns; missing cells are empty, extra ones
 * are dropped) and reported by comparisonProblems().
 */
export function normalizeComparison(block: ComparisonBlock): ComparisonBlock {
  const n = block.columns.length;
  if (block.rowHeader || n < 2 || !block.rows.length || !block.rows.every((r) => r.cells.length === n - 1)) return block;
  return { ...block, rowHeader: block.columns[0].title, columns: block.columns.slice(1) };
}

/** ComparisonBlock as an accessible table (stacked cards on narrow sheets). */
export function ComparisonGrid({ block: raw, seed }: { block: ComparisonBlock; seed: string }) {
  if (import.meta.env.DEV) { const p = comparisonProblems(raw); if (p.length) console.warn(`[klib] comparison "${raw.title ?? ""}": ${p.join("; ")}`); }
  const block = normalizeComparison(raw);
  return (
    <figure className="kl-cmp">
      {block.title && <figcaption className="kl-cmp-t"><Md md={block.title} /></figcaption>}
      <table>
        <thead>
          <tr>
            {/* The row-label column has a header too (QA H5r): the author's rowHeader, else a visually hidden one. */}
            <th scope="col">{block.rowHeader ? <Md md={block.rowHeader} /> : <span className="kl-sr">Compared</span>}</th>
            {block.columns.map((c, i) => <th key={i} scope="col" style={iv(c.tone)}><Md md={c.title} /></th>)}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((r, ri) => (
            <tr key={ri}>
              <th scope="row">
                {r.verdict ? (
                  <span className="kl-verdict"><BulletMark kind={VERDICT[r.verdict].kind} seed={`${seed}v${ri}`} color={r.verdict === "good" ? toneInkCss("result") : r.verdict === "bad" ? toneInkCss("warning") : undefined} /><span className="kl-sr">{VERDICT[r.verdict].label}: </span><Md md={r.label} /></span>
                ) : <Md md={r.label} />}
              </th>
              {block.columns.map((c, ci) => <td key={ci} data-col={inlinePlain(c.title)} style={iv(c.tone)}><Md md={r.cells[ci] ?? ""} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {block.note && <p className="kl-cmp-note"><Md md={block.note} /></p>}
    </figure>
  );
}

/** Any KlibBlock: library diagrams and comparisons here, every Visual Notes block through NoteBlockView. */
export function KlibBlockView({ block, noteId, sectionId, index, width }: { block: KlibBlock; noteId: NoteId; sectionId: string; index: number; width: number }) {
  const seed = `${noteId}#${sectionId}#${index}`;
  if (block.type === "diagram") return <SpecFigure spec={block.spec} seed={seed} width={width} />;
  if (block.type === "comparison") return <ComparisonGrid block={block} seed={seed} />;
  return <NoteBlockView block={block} noteId={noteId} sectionId={sectionId} index={index} width={width} />;
}
