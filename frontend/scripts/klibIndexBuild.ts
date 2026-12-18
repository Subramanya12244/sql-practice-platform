// Builds the Knowledge Library index (Agent B): loads every source through the app's own loaders, runs the pure adapters
// (src/site/lib/klib/adapters) and returns the files of src/site/content/klib/generated/ as text. Used by
// scripts/build-klib-index.ts (write / --check) and by src/test/klibRegistry.test.ts (drift test).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { setJsonFetcher } from "../src/site/lib/data";
import { listNotes } from "../src/site/lib/vnotes/registry";
import { loadAllGuides, loadCheatsheet, loadLessonSummaries } from "../src/site/lib/content";
import { NOTE_CATEGORIES, PATTERN_CATEGORIES, loadAllMaps, loadNoteIndex, loadPatternIndex, loadShortcutPage, loadShortcuts } from "../src/site/lib/learning";
import { AUTHORED_IDS, CURRICULUM } from "../src/site/lib/daily";
import { datasetSlugs, loadDataset } from "../src/site/lib/lab/datasets/loader";
import { loadAllConceptNotes } from "../src/site/lib/klib/registry";
import { buildEntries, buildIndex, type LibrarySources } from "../src/site/lib/klib/adapters";
import { buildDualStatus, loadAllHandwritten } from "../src/site/lib/dual/registry";
import { buildDualProgress, publicNote, publicNoteFile, releaseStatus, type NoteStatusLike } from "../src/site/lib/dual/status";
import type { HandwrittenNote } from "../src/site/lib/dual/types";
import { listPrintedSources } from "../src/test/dualSources";
import type { ConceptNote, LibraryEntry } from "../src/site/lib/klib/types";

export const FRONTEND = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
export const GENERATED_DIR = path.join(FRONTEND, "src/site/content/klib/generated");
/** The shortcut pages routes.tsx prerenders (its `/shortcuts/:slug` paths list). */
export const SHORTCUT_PAGES = ["comparisons", "interview-revision"];

// E's context index builder, when E's module exists (an absent file gives an empty map, never an import error).
const contextModule = import.meta.glob("../src/site/lib/klib/context.ts") as Record<string, () => Promise<{ buildContextIndex?: (notes: ConceptNote[], entries: LibraryEntry[]) => unknown }>>;

/**
 * Sources plus every handwritten note's status and reviews (dual.json: published list, and draft/review for preview builds
 * only) and the in-scope printed source ids (dual-progress.json: per-category counts for /knowledge-library).
 */
export type KlibBuildSources = LibrarySources & { handwritten?: ({ sourceId: string } & NoteStatusLike)[]; printedSources?: { sourceId: string }[]; publishedNotes?: HandwrittenNote[] };

export async function loadSources(): Promise<KlibBuildSources> {
  setJsonFetcher(async (p) => JSON.parse(await readFile(path.join(FRONTEND, "public", p), "utf8")));
  const [notes, guides, lessons, patterns, maps, visualNotes, shortcuts, cheatsheet, concepts, handwritten] = await Promise.all([
    loadNoteIndex(), loadAllGuides(), loadLessonSummaries(), loadPatternIndex(), loadAllMaps(), listNotes(), loadShortcuts(), loadCheatsheet(), loadAllConceptNotes(),
    loadAllHandwritten(),
  ]);
  const shortcutPages = (await Promise.all(SHORTCUT_PAGES.map((s) => loadShortcutPage(s)))).filter((p) => !!p).map((p) => ({ slug: p!.slug, title: p!.title, description: p!.description }));
  const labDatasets = await Promise.all(datasetSlugs().map(async (slug) => {
    const d = await loadDataset(slug);
    return { slug, title: d.title, description: d.description, tables: d.tables.map((t) => t.name) };
  }));
  return {
    notes, noteCategoryLabel: Object.fromEntries(NOTE_CATEGORIES.map((c) => [c.slug, c.label])),
    guides: guides.map(({ slug, title, description, keywords, related }) => ({ slug, title, description, keywords, related })),
    lessons, days: CURRICULUM.days, phases: CURRICULUM.phases, authoredDays: AUTHORED_IDS,
    patterns, patternCategoryLabel: PATTERN_CATEGORIES, maps, visualNotes, shortcuts, shortcutPages,
    cheatsheet: cheatsheet ? { title: cheatsheet.title, description: cheatsheet.description } : undefined,
    labDatasets, conceptNotes: concepts.map((c) => c.note),
    handwritten: handwritten.map((h) => ({ sourceId: h.note.sourceId, status: h.note.status, review: { content: h.note.review?.content, visual: h.note.review?.visual } })),
    publishedHandwritten: handwritten.filter((h) => releaseStatus(h.note) === "published").map((h) => h.note.sourceId),
    printedSources: listPrintedSources().map((p) => ({ sourceId: p.sourceId })),
    publishedNotes: handwritten.filter((h) => releaseStatus(h.note) === "published").map((h) => h.note),
  };
}

const text = (v: unknown) => `${JSON.stringify(v, null, 1)}\n`;
/** Packed search file: compact JSON, one entry row per line (small file, readable diffs). */
const packedText = (p: { version: number; strings: string[]; rows: unknown[] }) =>
  `{"version":${p.version},\n"strings":${JSON.stringify(p.strings)},\n"rows":[\n${p.rows.map((r) => JSON.stringify(r)).join(",\n")}\n]}\n`;
/** One record per line: small diffs, small file. */
const lines = (o: Record<string, unknown>) => `{\n${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}\n`;

/** file name → file text, for every generated file. */
export async function buildKlibFiles(sources?: KlibBuildSources): Promise<Record<string, string>> {
  const s = sources ?? (await loadSources());
  const entries = buildEntries(s);
  const idx = buildIndex(entries, s.conceptNotes);
  const files: Record<string, string> = { "summary.json": text(idx.summary), "search.json": packedText(idx.search), "refs.json": lines(idx.refs) };
  for (const f of idx.subjects) files[`${f.subject}.json`] = text(f);
  // Dual-format status list (lib/dual/registry.ts reads it synchronously): always written, empty lists when there are no notes.
  files["dual.json"] = text(buildDualStatus(s.handwritten ?? []));
  // Dual-format progress per category (lib/dual/status.ts): tiny counts, read by the Knowledge Library hub.
  const progress = buildDualProgress(s.printedSources ?? [], s.handwritten ?? []);
  files["dual-progress.json"] = text({ learner: progress.learner });
  files["dual-progress-internal.json"] = text({ maintainer: progress.maintainer });
  // Public copies of published handwritten notes: the only note data a production build loads (lib/dual/registry.ts).
  for (const n of s.publishedNotes ?? []) files[publicNoteFile(n.sourceId)] = `${JSON.stringify(publicNote(n))}\n`;
  const ctx = Object.values(contextModule)[0];
  const build = ctx ? (await ctx()).buildContextIndex : undefined;
  if (build) files["context.json"] = text(build(s.conceptNotes.filter((n) => n.status === "published") as ConceptNote[], entries));
  return files;
}
