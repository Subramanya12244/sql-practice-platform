/**
 * Visual Knowledge Library: the shared contract (docs/roadmap/KNOWLEDGE_LIBRARY_CONTRACT.md).
 *
 * Two layers:
 *   1. `LibraryEntry`: one discoverable item. Every existing note (theory note, concept guide, Visual Note, mind map,
 *      shortcut sheet, Daily lesson, dataset page) is listed by REFERENCE: its `source.href` is the page that already
 *      exists. No text is copied.
 *   2. `ConceptNote`: the structured, typed content of a NEW theory note authored for the library
 *      (`content/klib/<subject>/<id>.ts`). It renders through the Visual Notes viewer and PDF builder.
 *
 * Change rules: add fields only as optional; never rename an id, a kind or a subject; this file holds types and tiny
 * constants only (it must stay out of the entry bundle: never import it from routes.tsx or navigation.ts at runtime).
 */
import type { Md, NoteBlock, Tone } from "../vnotes/types";

// ── Vocabulary ──────────────────────────────────────────────────────────
export type LibraryKind = "concept" | "visual" | "problem" | "dataset" | "mindmap" | "revision";
export const LIBRARY_KINDS: readonly { id: LibraryKind; label: string; blurb: string }[] = [
  { id: "concept", label: "Concept Notes", blurb: "Theory: what an idea is, why it exists and how it works." },
  { id: "visual", label: "Visual Notes", blurb: "Sketchnote study sheets and subject overview maps." },
  { id: "problem", label: "Problem Notes", blurb: "Notes for one practice exercise: approach, solution walk-through." },
  { id: "dataset", label: "Dataset Notes", blurb: "Schemas, relationships and what each practice dataset contains." },
  { id: "mindmap", label: "Mind Maps", blurb: "Subject-level knowledge structures." },
  { id: "revision", label: "Revision Notes", blurb: "Cheat sheets, shortcuts and quick revision summaries." },
];

/** Library subjects (URL segment). Existing vocabularies (learnTopics Subject, vnotes NoteSubject, note categories) map onto these in subjects.ts. */
export type KlibSubject = "sql" | "python" | "apis" | "data-engineering" | "pandas-numpy" | "devtools" | "analytics";
export const KLIB_SUBJECTS: readonly { id: KlibSubject; label: string }[] = [
  { id: "sql", label: "SQL" },
  { id: "python", label: "Python" },
  { id: "apis", label: "APIs and HTTP" },
  { id: "data-engineering", label: "Data Engineering" },
  { id: "pandas-numpy", label: "Pandas and NumPy" },
  { id: "devtools", label: "Developer Tools and Backend" },
  { id: "analytics", label: "Data Analytics" },
];

export type Difficulty = "Beginner" | "Intermediate" | "Advanced";

/** How trustworthy a shown result is. Never present `illustrative` as executed. */
export type Provenance = "pglite" | "cpython" | "illustrative";

// ── Layer 1: discovery ──────────────────────────────────────────────────
export type SourceType =
  | "klib" // new concept note (this library)
  | "theory-note" // content/notes/** -> /notes/:slug
  | "concept-guide" // content/concepts/** -> /concepts/:slug
  | "daily" // Daily lesson -> /daily/day/:n or /daily/:path/day/:n
  | "lesson" // content/lessons/** -> /learn/:slug
  | "vnote" // Visual Notes -> /visual-notes/:kind/:key
  | "mindmap" // /mindmaps/:slug
  | "pattern" // /patterns/:slug
  | "shortcut" // /shortcuts and /shortcuts/:slug
  | "cheatsheet" // /cheatsheet
  | "dataset" // /datasets/:slug (lab datasets)
  | "visual-tool"; // interactive /visual/* tools

export interface LibrarySource {
  type: SourceType;
  /** The existing key (slug, NoteId, day id...), never a copy of content. */
  ref: string;
  /** The canonical page. Must be a prerendered route (tested). */
  href: string;
}

export interface LibraryEntry {
  /**
   * Stable unique id. Uses the prefixes the site already uses for bookmarks where they exist:
   * `note:<slug>`, `guide:<slug>`, `pattern:<slug>`, `map:<slug>`, `vn:<kind>:<key>`, `day:<id>`, `lesson:<slug>`,
   * `shortcut:<id>`, `cheatsheet:main`, `dataset:<slug>`, `tool:<slug>`, and `klib:<id>` for new concept notes.
   */
  id: string;
  kind: LibraryKind;
  title: string;
  subject: KlibSubject;
  /** Topic id from subjects.ts (KLIB_TOPICS), when the entry teaches one of the target topics. */
  topics: string[];
  category: string; // display group, e.g. "Joins", "HTTP fundamentals"
  difficulty?: Difficulty;
  summary: string; // one plain-text sentence
  keywords: string[];
  tags: string[];
  prerequisites: string[]; // LibraryEntry ids
  related: string[]; // LibraryEntry ids
  estMinutes?: number;
  source: LibrarySource;
  /** `published` only when the page exists and passes its checks. */
  status: "published" | "draft";
  /** Existing progress key to read "done/read" state from, when one exists (never write foreign stores). */
  progressKey?: string;
}

// ── Layer 2: concept-note content ───────────────────────────────────────
/** Code languages a concept note can show. Only sql (PGlite) and python (CPython) can be executed and verified. */
export type ConceptLang = "sql" | "python" | "bash" | "http" | "json" | "yaml" | "dockerfile" | "text";

/** Declarative diagram (rendered as SVG by components/klib; `flow` accepts the vnotes FlowBlock node/edge shapes). */
export interface DiagramSpec {
  kind: "flow" | "sequence" | "lanes" | "architecture" | "conceptmap" | "timeline" | "state";
  title: string; // required: SVG <title> and aria-label
  desc?: string; // long description: <desc> and a screen-reader step list
  provenance?: "conceptual" | "simulated" | "real";
  direction?: "right" | "down";
  lanes?: { id: string; label: string }[]; // sequence actors or swimlanes
  groups?: { id: string; label: string; tone?: Tone; style?: "solid" | "dashed" }[];
  nodes: {
    id: string; label: string; sub?: string; tone?: Tone; lane?: string; group?: string;
    shape?: "box" | "pill" | "diamond" | "db" | "note" | "queue" | "service" | "doc" | "actor";
  }[];
  edges: {
    id?: string; from: string; to: string; label?: string; tone?: Tone;
    style?: "solid" | "dashed" | "dotted"; kind?: "flow" | "message" | "return" | "async" | "relates";
  }[];
  /** Node/edge ids revealed per step; drives the Player and the numbered legend in the PDF. */
  steps?: { label: string; md?: Md; show: string[] }[];
  notes?: { target: string; md: Md; tone?: Tone; side?: "left" | "right" | "top" | "bottom" }[];
  caption?: Md;
}
export interface DiagramSpecBlock { type: "diagram"; spec: DiagramSpec }

/** Feature/approach comparison grid with an optional verdict per row. */
export interface ComparisonBlock {
  type: "comparison";
  title?: string;
  /** Header of the row-label column, e.g. "Situation". Without it the header cell is a visually hidden "Compared". */
  rowHeader?: string;
  columns: { title: string; tone?: Tone }[];
  /** `cells` has exactly one entry per column (checked by comparisonProblems() and the handwritten gate test). */
  rows: { label: string; cells: Md[]; verdict?: "good" | "bad" | "neutral" }[];
  note?: Md;
}

/** Shape problems of a comparison grid: a row whose cell count differs from the column count (cells shift or vanish). */
export function comparisonProblems(b: ComparisonBlock): string[] {
  const out = b.columns.length ? [] : ["no columns"];
  b.rows.forEach((r, i) => { if (r.cells.length !== b.columns.length) out.push(`row ${i + 1} "${r.label}": ${r.cells.length} cells for ${b.columns.length} columns`); });
  return out;
}

/** Any block a concept note may use: every existing Visual Notes block plus the two library diagram blocks. */
export type KlibBlock = NoteBlock | DiagramSpecBlock | ComparisonBlock;

/** Annotated syntax template, e.g. "WITH {name} AS ( {query} ) SELECT ... FROM {name}". */
export interface SyntaxSpec {
  lang: ConceptLang;
  template: string;
  parts: { key: string; label: string; md: Md; optional?: boolean; tone?: Tone }[];
}

export type ExampleOutput =
  | { kind: "table"; columns: string[]; rows: (string | number | boolean | null)[][] }
  | { kind: "text"; text: string };

export interface ConceptExample {
  title: string;
  lang: ConceptLang;
  /**
   * SQL only: self-contained CREATE TABLE / INSERT statements run first in a fresh PGlite database (shown to the learner
   * as "Sample data"). Never relies on hidden state.
   */
  setup?: string;
  code: string;
  /**
   * `pglite`: setup+code run in PGlite (PostgreSQL 18) by src/test/klibExamples.test.ts; output must match exactly.
   * `cpython`: code runs with python3 (stdlib, pandas, numpy only; no network, no files outside a temp dir); stdout must
   *   match `output.text` exactly.
   * `none`: not executed (HTTP, bash, Dockerfile...). Any output is shown labelled "Illustrative".
   */
  run: "pglite" | "cpython" | "none";
  output?: ExampleOutput;
  /** Section 12, step-by-step: line ranges (1-based, inclusive) of `code` with an explanation each. */
  walkthrough: { lines: [number, number]; md: Md }[];
  /** For `run: "none"`: why it is illustrative / what a real run would need. */
  outputNote?: Md;
}

/** Interactive teaching widgets (components/klib/widgets). Content may reference only ids registered there. */
export type WidgetId =
  | "sql-logical-order" | "sql-join" | "sql-group-by" | "sql-window-frame"
  | "py-references" | "py-call-stack" | "py-generator" | "py-decorator"
  | "api-request-lifecycle" | "api-auth-flow" | "api-pagination" | "api-retry-backoff"
  | "de-etl-stages" | "de-batch-vs-stream" | "de-kafka-flow" | "de-airflow-dag" | "de-data-quality";

export interface ConceptMistake {
  title: string;
  wrong: { lang: ConceptLang; code: string } | { md: Md };
  right: { lang: ConceptLang; code: string } | { md: Md };
  why: Md;
}

export interface PracticeLink {
  kind: "sql-question" | "python-exercise" | "daily" | "project" | "lab" | "visual-tool";
  /** Real existing id (question slug, exercise slug, day id, project slug...). Tested to resolve. */
  ref: string;
  href: string;
  label: string;
}

/**
 * A concept note. The 20 owner sections map as follows:
 *  1 title · 2 subject/category · 3 difficulty · 4 learn · 5 definition · 6 why · 7 analogy · 8 howItWorks ·
 *  9 visual (+ interactive) · 10 syntax · 11 examples · 12 examples[].walkthrough · 13 examples[].output ·
 * 14 mistakes · 15 whenToUse · 16 whenNotToUse · 17 interview · 18 related (+ deeperReading) · 19 practice · 20 revision.
 * Optional fields are omitted when irrelevant (e.g. no SQL output table for an architecture concept).
 */
export interface ConceptNote {
  version: 1;
  /** kebab-case, subject-prefixed (`sql-`, `python-`, `api-`, `de-`, `pandas-`, `numpy-`, `dev-`). Entry id: `klib:${id}`. */
  id: string;
  subject: KlibSubject;
  category: string;
  title: string;
  difficulty: Difficulty;
  summary: string;
  keywords: string[];
  tags: string[];
  estMinutes: number;
  /** KLIB_TOPICS ids this note teaches. */
  topics: string[];
  prerequisites: string[]; // LibraryEntry ids
  related: string[]; // LibraryEntry ids
  status: "published" | "draft";
  /** Keys that map practice pages to this note for contextual links (question tags, learning topic ids, note slugs). */
  covers?: { tags?: string[]; learningTopics?: string[]; notes?: string[] };

  learn: Md[];
  definition: Md;
  why: Md;
  analogy?: Md;
  howItWorks: { heading: string; blocks: KlibBlock[] }[];
  visual: KlibBlock[];
  interactive?: { widget: WidgetId; caption: Md }[];
  syntax?: SyntaxSpec;
  examples: ConceptExample[];
  mistakes: ConceptMistake[];
  whenToUse: Md[];
  whenNotToUse: Md[];
  interview: { q: string; a: Md; level?: Difficulty }[];
  /** Existing DataForge pages that go deeper (reuse instead of copy). `entryId` must exist in the library index. */
  deeperReading: { entryId: string; label: string; href: string }[];
  practice: PracticeLink[];
  revision: Md[];
  keyTerms?: { term: string; md: Md }[];
  /** Plain-text names of authoritative references, e.g. "RFC 9110 (HTTP Semantics)", "PostgreSQL 18 docs: WITH Queries". */
  references?: string[];
}

export const defineConceptNote = (n: ConceptNote): ConceptNote => n;
