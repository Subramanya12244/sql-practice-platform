/**
 * Library browse filters (Agent B): kind, subject and difficulty combine; state lives in the address
 * (`?kind=&subject=&difficulty=&q=`, read after mount through useUrlFilter). Pure helpers, tested.
 * There is no "all kinds" view on purpose: theory (concept) and exercise (problem) notes are never mixed in one list.
 */
import type { Difficulty, KlibSubject, LibraryKind } from "./types";
import { LIBRARY_KINDS } from "./types";
import { DIFFICULTIES, isKlibSubject } from "./subjects";

export interface LibraryFilter { q: string; kind: LibraryKind; subject: KlibSubject | "all"; difficulty: Difficulty | "all" }
export const DEFAULT_FILTER: LibraryFilter = { q: "", kind: "concept", subject: "all", difficulty: "all" };
const KIND_IDS = LIBRARY_KINDS.map((k) => k.id) as string[];

/**
 * Address parameter names of the browse filter. They differ from the search box's (`kind`, `subject`, `difficulty`, owned by
 * E's LibrarySearch on the same page), so the two never overwrite each other; `q` is shared only by the fallback search form.
 */
export const BROWSE_PARAMS = { q: "q", kind: "browse", subject: "in", difficulty: "level" } as const;
type Names = { q: string; kind: string; subject: string; difficulty: string };

export function filterFromSearch(search: string, base: LibraryFilter = DEFAULT_FILTER, names: Names = BROWSE_PARAMS): LibraryFilter {
  const p = new URLSearchParams(search);
  const kind = p.get(names.kind) ?? "";
  const subject = p.get(names.subject) ?? "";
  const difficulty = p.get(names.difficulty) ?? "";
  return {
    q: (p.get(names.q) ?? "").slice(0, 80),
    kind: KIND_IDS.includes(kind) ? (kind as LibraryKind) : base.kind,
    subject: isKlibSubject(subject) ? subject : base.subject,
    difficulty: (DIFFICULTIES as readonly string[]).includes(difficulty) ? (difficulty as Difficulty) : base.difficulty,
  };
}

/**
 * The address for `f`. `keep` is the current query string: parameters this filter does not own are preserved (the search box's).
 * Pass `ownQ: false` when another component owns `q`.
 */
export function filterToSearch(f: LibraryFilter, base: LibraryFilter = DEFAULT_FILTER, keep = "", ownQ = true, names: Names = BROWSE_PARAMS): string {
  const p = new URLSearchParams(keep);
  for (const k of [names.kind, names.subject, names.difficulty, ...(ownQ ? [names.q] : [])]) p.delete(k);
  if (ownQ && f.q.trim()) p.set(names.q, f.q.trim());
  if (f.kind !== base.kind) p.set(names.kind, f.kind);
  if (f.subject !== base.subject) p.set(names.subject, f.subject);
  if (f.difficulty !== base.difficulty) p.set(names.difficulty, f.difficulty);
  const s = p.toString();
  return s ? `?${s}` : "";
}

interface Filterable { kind: LibraryKind; subject: KlibSubject; difficulty?: Difficulty; title: string; summary: string; category: string; keywords?: string[]; tags?: string[] }

/** Every word of `q` must appear in the title, category, summary, keywords or tags (case-insensitive). */
export function matchesQuery(e: Filterable, q: string): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [e.title, e.category, e.summary, ...(e.keywords ?? []), ...(e.tags ?? [])].join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

export function applyFilter<T extends Filterable>(entries: readonly T[], f: LibraryFilter): T[] {
  return entries.filter((e) => e.kind === f.kind && (f.subject === "all" || e.subject === f.subject)
    && (f.difficulty === "all" || e.difficulty === f.difficulty) && matchesQuery(e, f.q));
}
