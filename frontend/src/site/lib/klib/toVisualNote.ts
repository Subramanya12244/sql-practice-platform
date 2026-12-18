/**
 * ConceptNote → VisualNote (Knowledge Library stage 2, Agent D). Pure (no DOM, no fetch): runs in SSR, the browser and the
 * PDF worker, so the EXISTING Visual Notes PDF builder, study book and ZIP export concept notes unchanged.
 *
 * Sections follow the owner's 20-section order: learn, definition, why, analogy, how it works, visual (+ interactive),
 * syntax, examples (sample data, code with the line walkthrough, output), mistakes, when to use, when not to use,
 * interview, related and deeper reading, practice, revision, key terms. Optional sections are left out when empty.
 * Output provenance is labelled exactly per `run` (OUTPUT_LABEL): never present illustrative output as executed.
 */
import type { CodeBlock, NoteBlock, NoteSection, NoteSubject, RelatedLink, VisualNote } from "../vnotes/types";
import type { ConceptLang, ConceptMistake, ConceptNote, KlibSubject } from "./types";

export const OUTPUT_LABEL = {
  pglite: "Verified output · PGlite (PostgreSQL 18)",
  cpython: "Verified output · CPython",
  none: "Illustrative output",
} as const;

export const SUBJECT_LABEL: Record<KlibSubject, string> = {
  sql: "SQL", python: "Python", apis: "APIs and HTTP", "data-engineering": "Data Engineering", "pandas-numpy": "Pandas and NumPy", devtools: "Developer Tools and Backend", analytics: "Data Analytics",
};

/** Section ids, in order. The sheet (components/klib/sheet) uses the same ids for its #anchors and section nav. */
export const SECTION_IDS = [
  "learn", "definition", "why", "analogy", "how-it-works", "visual", "syntax", "examples", "mistakes", "when-to-use",
  "when-not-to-use", "interview", "related", "practice", "revision", "key-terms",
] as const;
export type ConceptSectionId = (typeof SECTION_IDS)[number];
export const SECTION_TITLE: Record<ConceptSectionId, string> = {
  learn: "What you'll learn", definition: "Definition", why: "Why it exists", analogy: "Analogy", "how-it-works": "How it works",
  visual: "The picture", syntax: "Syntax", examples: "Worked example", mistakes: "Common mistakes", "when-to-use": "When to use it",
  "when-not-to-use": "When not to use it", interview: "Interview questions", related: "Related and deeper reading",
  practice: "Practice", revision: "Revision card", "key-terms": "Key terms",
};

/** Nearest Visual Notes subject (renderer vocabulary); the real library subject goes to `subjectLabel`. */
function vnSubject(n: ConceptNote): NoteSubject {
  switch (n.subject) {
    case "sql": return "sql";
    case "data-engineering": return "data-engineering";
    case "pandas-numpy": return n.id.startsWith("numpy-") ? "numpy" : "pandas";
    default: return "python"; // python, apis, devtools: general programming vocabulary
  }
}
const DIFF = { Beginner: "Easy", Intermediate: "Medium", Advanced: "Hard" } as const;

/** Code languages the Visual Notes code block highlights; everything else is shown as plain text. */
export const codeLang = (l: ConceptLang): CodeBlock["lang"] => (l === "sql" ? "sql" : l === "python" ? "python" : "text");
export const LANG_LABEL: Record<ConceptLang, string> = { sql: "SQL", python: "Python", bash: "Shell", http: "HTTP", json: "JSON", yaml: "YAML", dockerfile: "Dockerfile", text: "Text" };

const lineRange = ([a, b]: [number, number]) => (a === b ? `Line ${a}` : `Lines ${a}–${b}`);

function mistakeSide(side: ConceptMistake["wrong"]): NoteBlock {
  return "code" in side ? { type: "code", lang: codeLang(side.lang), code: side.code } : { type: "prose", md: side.md };
}

export interface ToVisualNoteOptions {
  /** Resolved `related` entries (title + href), e.g. from B's registry. Unresolved ids are left out. */
  related?: { id: string; title: string; href: string; kind?: string }[];
}

export function toVisualNote(n: ConceptNote, o: ToVisualNoteOptions = {}): VisualNote {
  const S: NoteSection[] = [];
  const add = (id: ConceptSectionId, blocks: NoteBlock[], extra: Partial<NoteSection> = {}) => {
    if (blocks.length) S.push({ id, heading: SECTION_TITLE[id], kicker: String(S.length + 1), blocks, ...extra });
  };

  add("learn", [{ type: "bullets", style: "check", items: n.learn }]);
  add("definition", [{ type: "callout", tone: "definition", title: n.title, md: n.definition }], { tone: "definition" });
  add("why", [{ type: "prose", md: n.why }]);
  if (n.analogy) add("analogy", [{ type: "callout", tone: "tip", title: "Think of it like this", md: n.analogy }]);
  add("how-it-works", n.howItWorks.flatMap((h, i): NoteBlock[] => [{ type: "prose", md: `**${i + 1}. ${h.heading}**` }, ...(h.blocks as NoteBlock[])]));
  add("visual", [
    ...(n.visual as NoteBlock[]),
    ...(n.interactive ?? []).map((w): NoteBlock => ({ type: "margin", tone: "definition", md: `Interactive in DataForge: ${w.caption}` })),
  ], { layout: "wide" });
  if (n.syntax) {
    add("syntax", [
      { type: "code", lang: codeLang(n.syntax.lang), code: n.syntax.template, caption: "Template: words in braces are the parts explained below; square brackets mark optional parts." },
      { type: "glossary", items: n.syntax.parts.map((p) => ({ term: p.label, md: p.md, tone: p.tone, tag: p.optional ? "optional" : undefined })) },
    ]);
  }
  add("examples", n.examples.flatMap((ex, i): NoteBlock[] => {
    const out: NoteBlock[] = [{ type: "prose", md: `**${n.examples.length > 1 ? `Example ${i + 1}: ` : ""}${ex.title}**` }];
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
  }));
  add("mistakes", n.mistakes.flatMap((m): NoteBlock[] => [
    { type: "prose", md: `**${m.title}**` },
    { type: "compare", left: { title: "Wrong", tone: "warning", blocks: [mistakeSide(m.wrong)] }, right: { title: "Right", tone: "result", blocks: [mistakeSide(m.right)] }, verdict: m.why },
  ]), { tone: "warning" });
  add("when-to-use", [{ type: "bullets", style: "check", items: n.whenToUse }]);
  add("when-not-to-use", [{ type: "bullets", style: "cross", items: n.whenNotToUse }]);
  add("interview", [{ type: "steps", items: n.interview.map((q) => ({ title: q.q, md: `${q.level ? `*${q.level}.* ` : ""}${q.a}` })) }]);
  const related = (o.related ?? []).filter((r) => n.related.includes(r.id));
  add("related", [
    ...(n.deeperReading.length ? [{ type: "bullets", style: "arrow", items: n.deeperReading.map((d) => `[${d.label}](${d.href})`) } as NoteBlock] : []),
    ...(related.length ? [{ type: "bullets", style: "dot", items: related.map((r) => `[${r.title}](${r.href})`) } as NoteBlock] : []),
    ...(n.references?.length ? [{ type: "prose", md: `**References:** ${n.references.join("; ")}.` } as NoteBlock] : []),
  ]);
  add("practice", n.practice.length ? [{ type: "bullets", style: "arrow", items: n.practice.map((p) => `[${p.label}](${p.href})`) }] : []);
  add("revision", [{ type: "bullets", style: "check", items: n.revision, tone: "result" }], { tone: "result" });
  if (n.keyTerms?.length) add("key-terms", [{ type: "glossary", items: n.keyTerms.map((k) => ({ term: k.term, md: k.md, tone: "definition" as const })) }]);

  const executed = n.examples.filter((e) => e.run !== "none");
  const checks = [
    "Typed ConceptNote (tsc)",
    ...(executed.length ? [`${executed.length} example${executed.length === 1 ? "" : "s"} executed (${[...new Set(executed.map((e) => (e.run === "pglite" ? "PGlite" : "CPython")))].join(", ")}) and compared by src/test/klibExamples.test.ts`] : []),
    ...(n.examples.length > executed.length ? [`${n.examples.length - executed.length} illustrative example(s), labelled as such`] : []),
  ];
  return {
    version: 1,
    id: `concept:${n.id}`,
    kind: "concept",
    subject: vnSubject(n),
    subjectLabel: SUBJECT_LABEL[n.subject],
    title: n.title,
    summary: n.summary,
    difficulty: DIFF[n.difficulty],
    topic: n.category,
    source: { topicId: n.topics[0] },
    tags: [...n.tags, ...n.keywords].slice(0, 20),
    related: [
      ...n.deeperReading.map((d): RelatedLink => ({ href: d.href, label: d.label, kind: "note" })),
      ...n.practice.map((p): RelatedLink => ({ href: p.href, label: p.label, kind: p.kind === "sql-question" || p.kind === "python-exercise" ? "problem" : "lesson" })),
    ],
    sections: S,
    validation: { status: n.status === "published" ? "complete" : "needs-review", checks, missing: [] },
  };
}
