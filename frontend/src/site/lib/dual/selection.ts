/**
 * Dual-format library (Agent G): the learner's export selection. Local only (`sqlp.dual.selection.v1`, registered in
 * lib/localData.ts as learner data). Keyed by the stable library entry id (`note:joins`, `guide:cte`, `day:d001`...), so it
 * survives filter changes, reloads and index rebuilds; titles are display copies only.
 *
 * Rules (tested in src/test/dualSelection.test.ts):
 * - Only SELECTABLE entries can be added: an entry is selectable when it is a printed source of the dual library (its id
 *   prefix is one of the eight source types, `formatsOf` not null). Visual Notes, datasets, tools and library concept notes
 *   are exported through the study pack instead and are never added here.
 * - Bulk selection (all results, a course, a module, a difficulty) works on the list the caller passes: the VISIBLE, filtered
 *   result set. Nothing hidden by a filter is ever added. Every bulk call reports how many it added, how many were already
 *   selected and how many it skipped as unavailable.
 * - Whether a topic has a handwritten version is decided at export time (exportPlan), not here: a topic is selected once and
 *   the plan lists it as unavailable for a format it does not have.
 */
import { createLocalStore, useLocalStore } from "../vnotes/prefs";
import type { Difficulty, KlibSubject } from "../klib/types";
import { SUBJECT_IDS } from "../klib/subjects";

export const DUAL_SELECTION_KEY = "sqlp.dual.selection.v1";
/** 505 sources today; the cap only protects storage from a damaged value. */
export const DUAL_SELECTION_LIMIT = 1000;
const SOURCE_PREFIX = /^(note|guide|lesson|pattern|day|map|shortcut|cheatsheet):[A-Za-z0-9_.-]+$/;
const SUBJECTS: readonly string[] = SUBJECT_IDS;
const LEVELS: readonly string[] = ["Beginner", "Intermediate", "Advanced"];

export interface SelItem {
  id: string;
  title: string;
  href: string;
  /** Course = library subject. */
  course: KlibSubject;
  /** Module = the entry's category within the course ("Joins", "Daily: Foundations"). */
  module: string;
  difficulty?: Difficulty;
}

/** The fields of a library entry the selection reads (LibraryEntry, EntryLite and SearchEntry all fit). */
export interface Selectable {
  id: string;
  title: string;
  subject: KlibSubject;
  category: string;
  difficulty?: Difficulty;
  href?: string;
  source?: { href: string };
}

export const isSelectableId = (id: string) => SOURCE_PREFIX.test(id);
export const toSelItem = (e: Selectable): SelItem => ({
  id: e.id, title: e.title, href: e.href ?? e.source?.href ?? "/", course: e.subject, module: e.category,
  ...(e.difficulty ? { difficulty: e.difficulty } : {}),
});

export function parseSelection(raw: unknown): SelItem[] | null {
  const list = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as { items?: unknown }).items : raw;
  if (!Array.isArray(list)) return null;
  const seen = new Set<string>();
  const out: SelItem[] = [];
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const x = r as Record<string, unknown>;
    if (typeof x.id !== "string" || !isSelectableId(x.id) || seen.has(x.id)) continue;
    if (typeof x.title !== "string" || typeof x.href !== "string" || !x.href.startsWith("/") || x.href.startsWith("//")) continue;
    if (typeof x.course !== "string" || !SUBJECTS.includes(x.course) || typeof x.module !== "string") continue;
    seen.add(x.id);
    out.push({
      id: x.id, title: x.title.slice(0, 200), href: x.href, course: x.course as KlibSubject, module: x.module.slice(0, 120),
      ...(typeof x.difficulty === "string" && LEVELS.includes(x.difficulty) ? { difficulty: x.difficulty as Difficulty } : {}),
    });
    if (out.length >= DUAL_SELECTION_LIMIT) break;
  }
  return out;
}

// ── Pure operations ──────────────────────────────────────────────────────
export interface AddResult { list: SelItem[]; added: number; already: number; unavailable: number }

/** Add the selectable entries of `entries` (the visible set) that are not selected yet, keeping order. */
export function addEntries(list: readonly SelItem[], entries: readonly Selectable[]): AddResult {
  const have = new Set(list.map((i) => i.id));
  const out = [...list];
  let added = 0, already = 0, unavailable = 0;
  for (const e of entries) {
    if (!isSelectableId(e.id)) { unavailable++; continue; }
    if (have.has(e.id)) { already++; continue; }
    if (out.length >= DUAL_SELECTION_LIMIT) { unavailable++; continue; }
    have.add(e.id);
    out.push(toSelItem(e));
    added++;
  }
  return { list: out, added, already, unavailable };
}
export const removeIds = (list: readonly SelItem[], ids: readonly string[]): SelItem[] => {
  const drop = new Set(ids);
  return list.filter((i) => !drop.has(i.id));
};
export function toggleEntry(list: readonly SelItem[], e: Selectable, on?: boolean): SelItem[] {
  const has = list.some((i) => i.id === e.id);
  if (on ?? !has) return addEntries(list, [e]).list;
  return removeIds(list, [e.id]);
}

/** Visible entries of one course / module / difficulty (bulk selection helpers). */
export const inCourse = <T extends Selectable>(entries: readonly T[], course: KlibSubject) => entries.filter((e) => e.subject === course);
export const inModule = <T extends Selectable>(entries: readonly T[], course: KlibSubject, module: string) => entries.filter((e) => e.subject === course && e.category === module);
export const atDifficulty = <T extends Selectable>(entries: readonly T[], d: Difficulty) => entries.filter((e) => e.difficulty === d);

export interface Group<T> { course: KlibSubject; modules: { module: string; entries: T[] }[]; entries: T[] }
/** Course → module tree of `entries`, in first-seen order. */
export function groupByCourse<T extends Selectable>(entries: readonly T[]): Group<T>[] {
  const courses = new Map<KlibSubject, Group<T>>();
  for (const e of entries) {
    let g = courses.get(e.subject);
    if (!g) { g = { course: e.subject, modules: [], entries: [] }; courses.set(e.subject, g); }
    g.entries.push(e);
    let m = g.modules.find((x) => x.module === e.category);
    if (!m) { m = { module: e.category, entries: [] }; g.modules.push(m); }
    m.entries.push(e);
  }
  return [...courses.values()];
}

export interface SelectionSummary { count: number; courses: KlibSubject[]; modules: number }
export function summarize(list: readonly SelItem[]): SelectionSummary {
  return { count: list.length, courses: [...new Set(list.map((i) => i.course))], modules: new Set(list.map((i) => `${i.course}/${i.module}`)).size };
}

/** "Added 12 topics (3 were already selected, 2 unavailable were skipped)." */
export function addMessage(r: Pick<AddResult, "added" | "already" | "unavailable">, what = "shown"): string {
  const t = (n: number) => `${n} topic${n === 1 ? "" : "s"}`;
  const extra = [r.already ? `${r.already} already selected` : "", r.unavailable ? `${t(r.unavailable)} without a printed version skipped` : ""].filter(Boolean).join(", ");
  return `Added ${t(r.added)} ${what === "shown" ? "from the results shown" : what}${extra ? ` (${extra})` : ""}.`;
}

// ── Store ────────────────────────────────────────────────────────────────
const EMPTY: SelItem[] = [];
export const selectionStore = createLocalStore<SelItem[]>(DUAL_SELECTION_KEY, parseSelection, EMPTY);
/** Server render and the first client render see an empty selection (hydration matches). */
export const useSelection = (): SelItem[] => useLocalStore(selectionStore, EMPTY);
const write = (list: SelItem[]) => selectionStore.set(list);
export const selectEntries = (entries: readonly Selectable[]): AddResult => {
  const r = addEntries(selectionStore.get(), entries);
  if (r.added) write(r.list);
  return r;
};
export const deselect = (ids: readonly string[]) => write(removeIds(selectionStore.get(), ids));
export const toggleSelected = (e: Selectable, on?: boolean) => write(toggleEntry(selectionStore.get(), e, on));
export const clearSelection = () => write([]);
export const readSelection = (): SelItem[] => selectionStore.get();
