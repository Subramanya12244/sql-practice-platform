/**
 * Visual Notes: the shared content schema (stage 0 contract, docs/roadmap/VISUAL_NOTES_CONTRACT.md).
 *
 * A note is structured data, never a screenshot. The same `VisualNote` value feeds
 *   - the web viewer (React blocks + SVG diagrams, animated by the Player),
 *   - the PDF export (pdfmake, vectors), and
 *   - search / coverage (NoteMeta).
 * Change rules: add fields only as optional; never rename a block `type`; every builder stays pure
 * (no DOM, no fetch) so it runs in SSR, in the browser and inside the PDF worker.
 */

// ── Identity ─────────────────────────────────────────────────────────────
/** URL segment and id prefix. Route: /visual-notes/:kind/:key ; id: `${kind}:${key}`. */
/**
 * `handwritten` (additive, dual-format library, Agent B): the handwritten counterpart of a printed source. Key =
 * `<sourceType>:<ref>` (e.g. `handwritten:guide:cte`), page /handwritten/<sourceType>/<ref>. Not listed by the Visual Notes
 * registry; built by lib/dual/toVisualNote.ts.
 */
export type NoteKind = "dataset" | "sql" | "python" | "subject" | "concept" | "handwritten";
export type NoteId = `${NoteKind}:${string}`;
/** Subject decides the visual vocabulary: no SQL diagrams in a NumPy note, and so on. */
export type NoteSubject = "sql" | "python" | "pandas" | "numpy" | "data-engineering";

export const noteId = (kind: NoteKind, key: string): NoteId => `${kind}:${key}`;
export function parseNoteId(id: string): { kind: NoteKind; key: string } | null {
  const m = /^(dataset|sql|python|subject|concept|handwritten):(.+)$/.exec(id);
  return m ? { kind: m[1] as NoteKind, key: m[2] } : null;
}
/**
 * Knowledge Library concept notes (kind "concept", key = the ConceptNote id) live at /knowledge-library/<subject>/<id>,
 * not under /visual-notes, and are not listed by the Visual Notes registry. The subject follows from the id prefix
 * (contract §3: sql-, python-, api-, de-, pandas-/numpy-, dev-).
 */
export function conceptSubjectOf(key: string): string {
  const pre = key.split("-")[0];
  return ({ sql: "sql", python: "python", api: "apis", de: "data-engineering", pandas: "pandas-numpy", numpy: "pandas-numpy", dev: "devtools" } as Record<string, string>)[pre] ?? pre;
}
export const noteHref = (id: NoteId) => {
  const p = parseNoteId(id)!;
  if (p.kind === "concept") return `/knowledge-library/${conceptSubjectOf(p.key)}/${p.key}`;
  if (p.kind === "handwritten") return `/handwritten/${p.key.replace(":", "/")}`;
  return `/visual-notes/${p.kind}/${p.key}`;
};

// ── Colour meaning (fixed across every note; see ink.ts for values) ───────
/**
 * graphite: main writing · definition: blue, terms and technical concepts · result: green, correct results and takeaways ·
 * warning: orange, common mistakes and gotchas · advanced: purple, advanced concepts · highlight: yellow marker (fill only).
 * Every tone also has a non-colour cue (label, glyph or line style) so grayscale prints keep the meaning.
 */
export type Tone = "graphite" | "definition" | "result" | "warning" | "advanced" | "highlight";

/** Small hand-drawn sketches from the design system (components own the drawings). */
export type DoodleName =
  | "database" | "table" | "key" | "link" | "magnifier" | "lightbulb" | "warning" | "check" | "cross"
  | "funnel" | "gear" | "clock" | "arrow-loop" | "stack" | "array" | "dataframe" | "pipeline" | "chart" | "pencil" | "star";

/** Markdown subset allowed in every `md` / `label` string: **bold**, *italic*, `code`, [link](/path). No HTML, no headings. */
export type Md = string;
export type Cell = string | number | boolean | null;

// ── Blocks ───────────────────────────────────────────────────────────────
export interface ProseBlock { type: "prose"; md: Md; tone?: Tone }
export interface BulletsBlock { type: "bullets"; items: Md[]; style?: "dot" | "check" | "cross" | "arrow" | "number"; tone?: Tone }
export interface CalloutBlock { type: "callout"; tone: Exclude<Tone, "graphite" | "highlight"> | "tip"; title?: string; md: Md }
/** A short margin note, drawn in the side gutter on wide screens and inline (indented, hand font) elsewhere and in the PDF. */
export interface MarginBlock { type: "margin"; md: Md; tone?: Tone }
export interface CodeAnnotation { line: number; note: Md; tone?: Tone } // 1-based line of `code`
export interface CodeBlock {
  type: "code"; lang: "sql" | "python" | "text"; code: string; caption?: Md; annotations?: CodeAnnotation[];
  /**
   * The code is (part of) a reference solution. The viewer hides it behind "Reveal" until the learner asks or has solved the
   * problem. Python reference solutions must never be part of prerendered HTML (PY-015): builders emit them only when
   * the caller passes the full task (client side), see ProblemNoteInput in the contract.
   */
  spoiler?: boolean;
}
export interface StepsBlock { type: "steps"; items: { title: string; md?: Md; tone?: Tone }[] }
export interface GlossaryBlock { type: "glossary"; items: { term: string; md: Md; tone?: Tone; tag?: string }[] }
export interface DoodleBlock { type: "doodle"; name: DoodleName; caption?: Md; tone?: Tone }

/** Flowchart. `direction` is a hint; renderers may wrap a long "right" flow into rows. */
export interface FlowNode { id: string; label: string; sub?: string; tone?: Tone; shape?: "box" | "pill" | "diamond" | "db" | "note" }
export interface FlowEdge { from: string; to: string; label?: string; dashed?: boolean; tone?: Tone }
export interface FlowBlock { type: "flow"; direction?: "right" | "down"; nodes: FlowNode[]; edges: FlowEdge[]; caption?: Md }

export interface MindmapBlock { type: "mindmap"; center: string; branches: { label: string; tone?: Tone; children?: string[] }[]; caption?: Md }

/** Entity-relationship diagram. Only real tables/columns: builders take them from schema.json or the dataset DDL. */
export interface ErColumn { name: string; type: string; pk?: boolean; fk?: { table: string; column: string } | null; notNull?: boolean }
export interface ErTable { name: string; columns: ErColumn[]; note?: string }
export interface ErRelation { from: { table: string; column: string }; to: { table: string; column: string }; label?: string }
export interface ErBlock {
  type: "er"; tables: ErTable[]; relations: ErRelation[];
  /** Tables to emphasise (others drawn lighter). */ focus?: string[];
  /** Show only key columns plus these, to keep big schemas readable. */ columns?: "all" | "keys";
  caption?: Md;
}

/** A plain result/sample table. */
export interface TableBlock {
  type: "table"; columns: string[]; rows: Cell[][]; caption?: Md;
  highlightRows?: number[]; highlightCols?: number[]; tone?: Tone;
  /** Total rows the source had, when `rows` is a sample (shown as "showing 5 of 830"). */
  totalRows?: number;
}

/** Pandas DataFrame drawing: index column, header, optional dtypes row. */
export interface DataFrameBlock {
  type: "dataframe"; name?: string; columns: string[]; index?: Cell[]; rows: Cell[][]; dtypes?: string[];
  highlight?: { rows?: number[]; cols?: number[]; cells?: [number, number][]; tone?: Tone };
  caption?: Md;
}
/** NumPy array drawing: 1-D or 2-D values (3-D: list of 2-D slices), with shape label. */
export interface ArrayBlock {
  type: "array"; name?: string; values: number[] | number[][] | number[][][]; dtype?: string;
  highlight?: { cells?: number[][]; axis?: 0 | 1; tone?: Tone };
  caption?: Md;
}
/** Before → operation → after (pandas transforms, NumPy broadcasting, any data transformation). */
export type Operand = TableBlock | DataFrameBlock | ArrayBlock;
export interface TransformBlock { type: "transform"; inputs: Operand[]; op: string; opLang?: "python" | "sql" | "text"; output: Operand; caption?: Md }

/** Python execution trace: which line ran and the variables after it. */
export interface TraceBlock {
  type: "trace"; code: string; steps: { line: number; vars: Record<string, string>; note?: Md }[]; caption?: Md;
  spoiler?: boolean;
}

/** Side-by-side comparison: wrong vs right, or two alternative approaches. */
export interface CompareBlock {
  type: "compare";
  left: { title: string; tone?: Tone; blocks: NoteBlock[] };
  right: { title: string; tone?: Tone; blocks: NoteBlock[] };
  verdict?: Md;
}

/**
 * Knowledge Library blocks (additive, stage 2 Agent D): declarative diagrams (`type: "diagram"`, DiagramSpec) and comparison
 * grids (`type: "comparison"`). Defined in lib/klib/types.ts; rendered by diagrams/spec.ts, the klib sheet and pdf/doc.ts.
 */
export type LibraryBlock = import("../klib/types").DiagramSpecBlock | import("../klib/types").ComparisonBlock;

export type DiagramBlock = FlowBlock | MindmapBlock | ErBlock | TableBlock | DataFrameBlock | ArrayBlock | TransformBlock | TraceBlock | DoodleBlock;
export type NoteBlock =
  | ProseBlock | BulletsBlock | CalloutBlock | MarginBlock | CodeBlock | StepsBlock | GlossaryBlock | CompareBlock
  | DiagramBlock | LibraryBlock;
export type BlockType = NoteBlock["type"];
export const DIAGRAM_TYPES = ["flow", "mindmap", "er", "table", "dataframe", "array", "transform", "trace", "doodle"] as const satisfies readonly DiagramBlock["type"][];

// ── Sections and notes ───────────────────────────────────────────────────
/** One "page region" of the notebook: a heading plus blocks. The Player steps section by section. */
export interface NoteSection {
  id: string; // stable, kebab-case, unique within the note (used for #anchors and "Next section")
  heading: string;
  /** Hand-drawn number badge, e.g. "1". */ kicker?: string;
  tone?: Tone;
  /** "wide" lets diagrams use the full sheet; "two-col" pairs blocks side by side on desktop (stacked on mobile and in PDF). */
  layout?: "single" | "two-col" | "wide";
  blocks: NoteBlock[];
  /** Whole section is solution material (see CodeBlock.spoiler). */ spoiler?: boolean;
}

export interface NoteSource {
  datasetId?: string; // "northwind", "hr", ...
  problemId?: string; // "Q12", "PY-023"
  problemSlug?: string; // question / exercise slug
  topicId?: string; // SQL topic slug or Python topic
  pathId?: string; // learning path id, when one exists
  exerciseIds?: string[]; // related exercise slugs
}

export interface RelatedLink { id?: NoteId; href: string; label: string; kind: "problem" | "dataset" | "note" | "lesson" | "concept" }

/** Honest status. `complete` only when every required section for the kind is present and validation passed. */
export interface NoteValidation {
  status: "complete" | "partial" | "needs-review";
  /** What was actually checked, e.g. "reference SQL ran on northwind (12 rows)", "columns exist in schema.json". */
  checks: string[];
  /** Missing sections or diagrams, for the coverage report. */
  missing: string[];
}

export interface NoteMeta {
  id: NoteId;
  kind: NoteKind;
  subject: NoteSubject;
  title: string;
  summary: string; // one sentence, plain text
  href: string;
  difficulty?: "Easy" | "Medium" | "Hard";
  topic?: string; // display label for filters
  datasetId?: string;
  tags: string[]; // concepts, for search
  sectionCount: number;
  status: NoteValidation["status"];
}

export interface VisualNote {
  version: 1;
  id: NoteId;
  kind: NoteKind;
  subject: NoteSubject;
  /**
   * Display label of the subject when it differs from `subject` (optional, additive). Concept notes set it to their
   * Knowledge Library subject ("APIs and HTTP", "Developer Tools and Backend"), which the Visual Notes vocabulary lacks;
   * `subject` then holds the nearest Visual Notes vocabulary for the diagram renderers.
   */
  subjectLabel?: string;
  title: string;
  summary: string;
  difficulty?: NoteMeta["difficulty"];
  topic?: string;
  source: NoteSource;
  tags: string[];
  related: RelatedLink[];
  sections: NoteSection[];
  validation: NoteValidation;
}

export const metaOf = (n: VisualNote): NoteMeta => ({
  id: n.id, kind: n.kind, subject: n.subject, title: n.title, summary: n.summary, href: noteHref(n.id),
  difficulty: n.difficulty, topic: n.topic, datasetId: n.source.datasetId, tags: n.tags,
  sectionCount: n.sections.length, status: n.validation.status,
});

// ── Providers (B and C implement; registry.ts composes) ───────────────────
export interface NoteProvider {
  kind: NoteKind;
  /** Every note this provider can build: cheap, used for the hub, search and prerender paths. */
  list(): Promise<NoteMeta[]>;
  /** One full note, or null when the key is unknown. Must not include Python reference solutions (PY-015). */
  load(key: string): Promise<VisualNote | null>;
}

// ── Viewer preferences (local only) ──────────────────────────────────────
export type PaperStyle = "plain" | "ruled" | "dotted" | "grid";
export interface VnPrefs { version: 1; paper: PaperStyle; autoplay: boolean; speed: 0.5 | 1 | 1.5 | 2 }
export const DEFAULT_VN_PREFS: VnPrefs = { version: 1, paper: "plain", autoplay: true, speed: 1 };
/** localStorage keys (all local-only; favourites use the synced progress bookmarks as `vn:<NoteId>`). */
export const VN_KEYS = { prefs: "sqlp.vnotes.prefs.v1", recent: "sqlp.vnotes.recent.v1", downloads: "sqlp.vnotes.downloads.v1" } as const;
export const vnBookmark = (id: NoteId) => `vn:${id}`;
