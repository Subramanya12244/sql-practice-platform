/**
 * Dual-format library: the handwritten counterpart of an existing printed resource (docs/roadmap/DUAL_FORMAT_CONTRACT.md).
 *
 * Format A (printed) is the existing page and its source file: never copied, never changed.
 * Format B (handwritten) is a `HandwrittenNote`: a visual re-teaching of the SAME source, authored as typed data in
 * `content/handwritten/<sourceType>/<ref>.ts` and rendered through the Visual Notes sheet + PDF pipeline.
 *
 * Canonical topic id = the printed source's LibraryEntry id (`note:cte`, `guide:cte`, `day:d001`, `map:joins`...).
 * The handwritten note never gets an id of its own in search: it is a second format of that entry.
 *
 * Change rules (lead-owned): add fields only as optional; never rename a source type or field.
 */
import type { Md, Tone } from "../vnotes/types";
import type { ConceptExample, KlibBlock } from "../klib/types";

/** Printed source families that get a handwritten counterpart. Folder name under content/handwritten/. */
export type HwSourceType = "note" | "guide" | "lesson" | "pattern" | "day" | "map" | "shortcut" | "cheatsheet";
export const HW_SOURCE_TYPES: readonly HwSourceType[] = ["note", "guide", "lesson", "pattern", "day", "map", "shortcut", "cheatsheet"];

/**
 * A NEW example the converter wrote (not in the source). It must be verified exactly like a concept-note example:
 * `pglite` / `cpython` run in src/test/handwrittenNotes.test.ts and must match `output`; `none` is labelled illustrative.
 * Code copied verbatim from the source goes in a plain `code` block instead (it is already the printed version's code).
 */
export interface HwExampleBlock { type: "example"; example: ConceptExample }

export type HwBlock = KlibBlock | HwExampleBlock;

export interface HwSection {
  /** kebab-case, unique within the note (anchor). */
  id: string;
  heading: string;
  kicker?: string;
  tone?: Tone;
  layout?: "single" | "two-col" | "wide";
  blocks: HwBlock[];
  /**
   * Exact source headings this section teaches (markdown `##`/`###` text without the #s; for mind maps the branch
   * labels; for shortcut categories the item `operation`s). The test requires every source heading to be covered
   * here or listed in `omitted`.
   */
  covers: string[];
}

export type ReviewState = "pending" | "passed" | "changes-requested";

export interface HandwrittenNote {
  version: 1;
  /** LibraryEntry id of the printed original, e.g. `guide:cte`. File must be content/handwritten/<type>/<ref>.ts. */
  sourceId: string;
  /** First 12 hex chars of sha1(source file bytes) when converted. A mismatch means the source changed: re-review. */
  sourceHash: string;
  title: string;
  /** One plain sentence: what the sheet teaches. */
  summary: string;
  sections: HwSection[];
  /** "Quick revision" card: 3-8 one-line takeaways. */
  takeaways: Md[];
  /** Source headings deliberately not carried over (e.g. a "Practice" list of links), each with a reason. */
  omitted?: { heading: string; reason: string }[];
  /**
   * Source fenced code blocks (0-based index in file order) not reproduced verbatim, each with a reason. Every other
   * source code block must appear (whitespace-normalised) in a `code` block of this note.
   */
  omittedCode?: { index: number; reason: string }[];
  /** Agent task label that converted it, e.g. "C1". */
  author: string;
  /**
   * Set ONLY by the QA reviewer (Agent H) after comparing the note to its source (content) and checking the rendered
   * sheet (visual). `published` requires both `passed`.
   */
  review: { content: ReviewState; visual: ReviewState; reviewer?: string; notes?: string[] };
  status: "draft" | "review" | "published";
}

export const defineHandwrittenNote = (n: HandwrittenNote): HandwrittenNote => n;

/** Block types that count as a real visual (diagram family). Tables and bullet lists alone do not make a sheet visual. */
export const HW_VISUAL_BLOCKS = ["diagram", "flow", "mindmap", "er", "dataframe", "array", "transform", "trace", "comparison", "compare"] as const;
/** Of those, the ones that are drawn diagrams (at least one per note). */
export const HW_DIAGRAM_BLOCKS = ["diagram", "flow", "mindmap", "er", "transform", "trace", "array", "dataframe"] as const;
