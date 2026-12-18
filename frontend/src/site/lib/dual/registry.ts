/**
 * Dual-format registry (Agent B). The ONLY loader of handwritten note modules and the only reader of their status.
 *
 *   hasPublished(sourceId)     SYNC: true when a published handwritten note exists (preview builds: any note file)
 *   statusOf(sourceId)         SYNC: "published" | "review" | "draft" | null (no file)
 *   listAvailable()            SYNC: source ids with a servable handwritten page (published; preview: every note file)
 *   loadHandwritten(sourceId)  ASYNC: the note module (one lazy chunk per note), or null when not servable
 *   handwrittenPaths()         prerender paths: /handwritten/<type>/<ref> and /both for every servable note
 *
 * Status is read from `content/klib/generated/dual.json`, a tiny list written by `npm run klib:index` from the note files
 * themselves (drift-checked by `check:klib-index` and src/test/klibRegistry.test.ts), so the sync checks never load a note.
 * Note modules load through a lazy `import.meta.glob`: nothing here joins the entry chunk. Import this module only from
 * lazy page chunks or with `await import()` (routes.tsx does the latter).
 *
 * Preview (local QA only): build with `VITE_DF_DUAL_PREVIEW=1`. Vite inlines the flag into the client AND the SSR bundle, so
 * prerender and hydration agree. Preview also serves `draft` and `review` notes (with a banner). Default and deploy builds
 * never do: without the flag `DUAL_PREVIEW` is false and only `published` notes are served (src/test/dualEngine.test.ts).
 */
import type { HandwrittenNote, HwSourceType } from "./types";
import { handwrittenHref, parseSourceId, printedHref } from "./hrefs";
import type { DualPrinted } from "./formats";
import type { PageData } from "../../types";
import { publicNote, releaseStatus, type NoteStatusLike } from "./status";
import dual from "../../content/klib/generated/dual.json";

export type HwStatus = HandwrittenNote["status"];
export interface DualStatusFile { published: string[]; preview: Record<string, Exclude<HwStatus, "published">> }

/** Build-time flag; see the header. Never set it for a deploy build. */
export const DUAL_PREVIEW: boolean = import.meta.env.VITE_DF_DUAL_PREVIEW === "1";

const FILE = dual as DualStatusFile;
const PUBLISHED: ReadonlySet<string> = new Set(FILE.published);

type NoteLoaders = Record<string, () => Promise<HandwrittenNote>>;
/** Public copies (generated/hw-<type>--<ref>.json) keyed like the source modules (`handwrittenPath`). */
const rekey = (m: Record<string, () => Promise<unknown>>): NoteLoaders =>
  Object.fromEntries(Object.entries(m).flatMap(([k, load]) => {
    const x = /\/hw-([a-z]+)--([^/]+)\.json$/.exec(k);
    return x ? [[`../../content/handwritten/${x[1]}/${x[2]}.ts`, load as () => Promise<HandwrittenNote>]] : [];
  }));

/**
 * Note loaders, one lazy chunk per note. Exported for the index script and tests.
 * - Dev server, tests, the index script and preview builds: the note source modules (every status).
 * - Production builds (no preview flag): ONLY the public copies of published notes that `npm run klib:index` writes to
 *   content/klib/generated (lib/dual/status.ts `publicNote`: no author, reviewer or review notes). The source-module glob sits
 *   in a branch that is the constant `false` there, so no chunk of a draft or review note, and no review comment or agent id,
 *   is emitted (Agent D; checked by e2e/dualStatus.spec.ts on dist-site-d).
 */
export const handwrittenModules: NoteLoaders = DUAL_PREVIEW || import.meta.env.DEV
  ? (import.meta.glob("../../content/handwritten/*/*.ts", { import: "default" }) as NoteLoaders)
  : rekey(import.meta.glob("../../content/klib/generated/hw-*.json", { import: "default" }));
export const handwrittenPath = (type: HwSourceType, ref: string) => `../../content/handwritten/${type}/${ref}.ts`;

/** Servable under a given preview setting (exported so tests can check both settings). */
export function servable(status: HwStatus | null | undefined, preview = DUAL_PREVIEW): boolean {
  return status === "published" || (preview && (status === "review" || status === "draft"));
}

export function statusOf(sourceId: string): HwStatus | null {
  if (PUBLISHED.has(sourceId)) return "published";
  return FILE.preview[sourceId] ?? null;
}

/** True when the handwritten page exists in this build (published; in preview also draft/review). */
export const hasPublished = (sourceId: string): boolean => servable(statusOf(sourceId));

export function listAvailable(preview = DUAL_PREVIEW): string[] {
  return [...FILE.published, ...(preview ? Object.keys(FILE.preview) : [])].sort();
}

/** The note for a source when it is servable in this build; null for unknown ids, missing files and unpublished notes. */
export async function loadHandwritten(sourceId: string, preview = DUAL_PREVIEW): Promise<HandwrittenNote | null> {
  const p = parseSourceId(sourceId);
  if (!p) return null;
  const load = handwrittenModules[handwrittenPath(p.type, p.ref)];
  if (!load) return null;
  const note = await load();
  // The file's own status decides (dual.json may lag in a dev session); the id must match its path. "published" counts
  // only with both reviews passed (lib/dual/status.ts releaseStatus).
  return note && note.sourceId === sourceId && servable(releaseStatus(note), preview) ? note : null;
}

/** Every handwritten note module (all statuses), sorted by path: the index script and tests. */
export async function loadAllHandwritten(): Promise<{ path: string; note: HandwrittenNote }[]> {
  const out = await Promise.all(Object.entries(handwrittenModules).map(async ([path, load]) => ({ path, note: await load() })));
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * dual.json content from the note files (pure; the index script writes it). A file counts as published only when its status
 * is "published" and both reviews passed (releaseStatus); otherwise it is listed under preview with its effective status.
 */
export function buildDualStatus(notes: readonly ({ sourceId: string } & NoteStatusLike)[]): DualStatusFile {
  const sorted = [...notes].map((n) => ({ sourceId: n.sourceId, status: releaseStatus(n) })).sort((a, b) => a.sourceId.localeCompare(b.sourceId));
  return {
    published: sorted.filter((n) => n.status === "published").map((n) => n.sourceId),
    preview: Object.fromEntries(sorted.filter((n) => n.status !== "published").map((n) => [n.sourceId, n.status as Exclude<HwStatus, "published">])),
  };
}

/** Prerender paths for the handwritten and Study-both pages (published only, unless preview). */
export function handwrittenPaths(preview = DUAL_PREVIEW): string[] {
  return listAvailable(preview).flatMap((id) => [handwrittenHref(id), `${handwrittenHref(id)}/both`]);
}

// ── Route loaders (routes.tsx calls these through `await import()`) ─────────

/** Prerender paths (alias used by routes.tsx). */
export const dualPaths = async (): Promise<string[]> => handwrittenPaths();

const printedLoaders = import.meta.glob("./printedSource.ts") as Record<string, () => Promise<{ loadPrinted?: (id: string) => Promise<DualPrinted | null> }>>;

/**
 * Page data of /handwritten/:type/:ref (and /both): the note, its printed source (title, page and library subject from the
 * Knowledge Library refs) and, for /both, the printed text from G's loadPrinted (lib/dual/printedSource.ts, when present).
 * null → the site's 404 (unknown id, no note file, not servable in this build, or the printed entry is not in the library).
 */
export async function handwrittenPageData(type: string, ref: string, both: boolean): Promise<Pick<PageData, "dualNote" | "dualSource" | "dualPrinted"> | null> {
  const sourceId = `${type}:${ref}`;
  const p = parseSourceId(sourceId);
  if (!p) return null;
  const href = printedHref(sourceId);
  if (!href) return null;
  const note = await loadHandwritten(sourceId);
  if (!note) return null;
  const refs = await (await import("../klib/registry")).refsFor([sourceId]);
  const entry = refs[sourceId];
  const dualSource = { sourceId, title: entry?.title ?? note.title, href: entry?.href ?? href, subject: entry?.subject ?? (await import("./toVisualNote")).subjectOfSource(sourceId), kind: entry?.kind };
  // Outside preview the page data never carries author, reviewer or review notes (the production copy has none already).
  const dualNote = DUAL_PREVIEW ? note : publicNote(note);
  if (!both) return { dualNote, dualSource };
  const load = Object.values(printedLoaders)[0];
  const loadPrinted = load ? (await load()).loadPrinted : undefined;
  return { dualNote, dualSource, dualPrinted: loadPrinted ? await loadPrinted(sourceId) : null };
}
