/**
 * HandwrittenNote → VisualNote (dual-format library, Agent B). Pure (no DOM, no fetch): runs in SSR, the browser and the PDF
 * worker, so the EXISTING Visual Notes PDF builder (pdf/doc.ts), study book and ZIP export handwritten notes unchanged.
 *
 * - Sections map 1:1 (id, heading, kicker, tone, layout). Blocks pass through, except `example` blocks, which expand exactly
 *   as lib/klib/toVisualNote.ts expands concept-note examples: title, sample data (setup), the code with its walkthrough as
 *   line annotations, the output under its OUTPUT_LABEL provenance, the illustrative note.
 * - Then a "Quick revision" section (takeaways) and a "Printed version" section linking the printed source.
 * NoteId: `handwritten:<type>:<ref>` (noteHref → /handwritten/<type>/<ref>).
 */
import type { NoteBlock, NoteSection, NoteSubject, VisualNote } from "../vnotes/types";
import type { ConceptExample, KlibSubject } from "../klib/types";
import { LANG_LABEL, OUTPUT_LABEL, SUBJECT_LABEL, codeLang } from "../klib/toVisualNote";
import { DAY_BY_ID } from "../daily";
import { NOTE_SLUG_SUBJECT, subjectOfDay, subjectOfMap } from "../klib/subjects";
import type { HandwrittenNote, HwBlock } from "./types";
import { parseSourceId, printedHref as printedHrefOf } from "./hrefs";

export const HW_REVISION_ID = "quick-revision";
export const HW_PRINTED_ID = "printed-version";

/** Display names of the printed source families (banner, PDF link section). */
export const SOURCE_TYPE_LABEL = {
  note: "Theory note", guide: "Concept guide", lesson: "SQL course lesson", pattern: "SQL pattern", day: "Daily lesson",
  map: "Mind map", shortcut: "Shortcut sheet", cheatsheet: "Cheat sheet",
} as const;

export interface HwToVisualNoteOptions {
  /** Library subject of the printed entry (refs.json). Derived from the source id when omitted (theory notes: best effort). */
  subject?: KlibSubject;
  /** Printed page; defaults to hrefs.printedHref(sourceId). */
  printedHref?: string;
  /** Printed page title, for the link text. Without it the link reads "The printed <source type>" (never the handwritten title: QA H3). */
  printedTitle?: string;
}

/** Library subject of a source id without loading anything (theory notes outside NOTE_SLUG_SUBJECT fall back to SQL). */
export function subjectOfSource(sourceId: string): KlibSubject {
  const p = parseSourceId(sourceId);
  if (!p) return "sql";
  if (p.type === "map") return subjectOfMap(p.ref);
  if (p.type === "day") { const d = DAY_BY_ID.get(p.ref); return (d && subjectOfDay(d.id, d.phase)) || "sql"; }
  if (p.type === "note") return NOTE_SLUG_SUBJECT[p.ref] ?? "sql";
  return "sql";
}

const VN_SUBJECT: Record<KlibSubject, NoteSubject> = {
  sql: "sql", python: "python", apis: "python", "data-engineering": "data-engineering", "pandas-numpy": "pandas", devtools: "python",
  analytics: "python", // general vocabulary (statistics, Excel, BI): no SQL schema or NumPy array drawings implied
};
const lineRange = ([a, b]: [number, number]) => (a === b ? `Line ${a}` : `Lines ${a}–${b}`);

/** One example, as concept notes render it (lib/klib/toVisualNote.ts, "examples" section). */
export function exampleBlocks(ex: ConceptExample): NoteBlock[] {
  const out: NoteBlock[] = [{ type: "prose", md: `**${ex.title}**` }];
  if (ex.setup) out.push({ type: "code", lang: codeLang(ex.lang), code: ex.setup, caption: "Sample data (runs first, in a fresh database)" });
  out.push({
    type: "code", lang: codeLang(ex.lang), code: ex.code,
    caption: ex.lang === codeLang(ex.lang) ? undefined : `${LANG_LABEL[ex.lang]}`,
    annotations: ex.walkthrough.map((w) => ({ line: w.lines[0], note: `${lineRange(w.lines)}: ${w.md}` })),
  });
  if (ex.output) {
    out.push({ type: "prose", md: `**${OUTPUT_LABEL[ex.run]}**`, tone: ex.run === "none" ? "warning" : "result" });
    if (ex.output.kind === "table") out.push({ type: "table", columns: ex.output.columns, rows: ex.output.rows });
    else out.push({ type: "code", lang: "text", code: ex.output.text });
  }
  if (ex.outputNote) out.push({ type: "margin", md: ex.outputNote, tone: "warning" });
  return out;
}

const mapBlock = (b: HwBlock): NoteBlock[] => (b.type === "example" ? exampleBlocks(b.example) : [b as NoteBlock]);

export function hwToVisualNote(n: HandwrittenNote, o: HwToVisualNoteOptions = {}): VisualNote {
  const p = parseSourceId(n.sourceId);
  if (!p) throw new Error(`Not a dual-format source id: ${n.sourceId}`);
  const subject = o.subject ?? subjectOfSource(n.sourceId);
  const printed = o.printedHref ?? printedHrefOf(n.sourceId);
  const ids = new Set(n.sections.map((s) => s.id));
  const freeId = (id: string) => { let x = id, i = 2; while (ids.has(x)) x = `${id}-${i++}`; ids.add(x); return x; };

  const sections: NoteSection[] = n.sections.map((s, i) => ({
    id: s.id,
    heading: s.heading,
    kicker: s.kicker ?? String(i + 1),
    ...(s.tone ? { tone: s.tone } : {}),
    ...(s.layout ? { layout: s.layout } : {}),
    blocks: s.blocks.flatMap(mapBlock),
  }));
  sections.push({
    id: freeId(HW_REVISION_ID), heading: "Quick revision", kicker: String(sections.length + 1), tone: "result",
    blocks: [{ type: "bullets", style: "check", items: n.takeaways, tone: "result" }],
  });
  if (printed) {
    sections.push({
      id: freeId(HW_PRINTED_ID), heading: "Printed version", kicker: String(sections.length + 1),
      blocks: [
        { type: "prose", md: `This sheet re-teaches the ${SOURCE_TYPE_LABEL[p.type].toLowerCase()} below. The printed page stays the long-form reference.` },
        { type: "bullets", style: "arrow", items: [`[${(o.printedTitle ?? `The printed ${SOURCE_TYPE_LABEL[p.type].toLowerCase()}`).replace(/[[\]]/g, "")}](${printed})`] },
      ],
    });
  }

  const examples = n.sections.flatMap((s) => s.blocks).filter((b): b is Extract<HwBlock, { type: "example" }> => b.type === "example").map((b) => b.example);
  const executed = examples.filter((e) => e.run !== "none");
  const checks = [
    "Typed HandwrittenNote (tsc); coverage, visuals and verbatim code checked by src/test/handwrittenNotes.test.ts",
    ...(executed.length ? [`${executed.length} example${executed.length === 1 ? "" : "s"} executed (${[...new Set(executed.map((e) => (e.run === "pglite" ? "PGlite" : "CPython")))].join(", ")}) and compared`] : []),
    ...(examples.length > executed.length ? [`${examples.length - executed.length} illustrative example(s), labelled as such`] : []),
    ...(n.status === "published" ? [`QA: content ${n.review.content}, visual ${n.review.visual}${n.review.reviewer ? ` (${n.review.reviewer})` : ""}`] : []),
  ];
  return {
    version: 1,
    id: `handwritten:${p.type}:${p.ref}`,
    kind: "handwritten",
    subject: VN_SUBJECT[subject],
    subjectLabel: SUBJECT_LABEL[subject],
    title: n.title,
    summary: n.summary,
    topic: SOURCE_TYPE_LABEL[p.type],
    source: {},
    tags: [p.type, p.ref, "handwritten notes"],
    // The printed link is the last section already; a `related` entry would repeat it as the PDF's "See also" list.
    related: [],
    sections,
    validation: { status: n.status === "published" ? "complete" : "needs-review", checks, missing: [] },
  };
}
