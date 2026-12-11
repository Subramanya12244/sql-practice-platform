/**
 * Shared helpers for the Knowledge Library adapters (Agent B). Adapters are pure: they take records the existing loaders
 * already return and produce `LibraryEntry` values that point at the existing page (`source.href`). No text is copied
 * beyond the one-line summary and short metadata each source already carries.
 */
import type { LibraryEntry, LibraryKind, SourceType } from "../types";

export const clip = (s: string, n = 240): string => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, "")}…`;
};

export const uniq = <T,>(xs: readonly T[]): T[] => [...new Set(xs)];

/** "left-join" → "left join": a search keyword from a slug. */
export const slugWords = (slug: string): string => slug.replace(/[-_]+/g, " ").trim();

export const lowerAll = (xs: readonly string[]): string[] => uniq(xs.map((x) => x.trim().toLowerCase()).filter(Boolean));

type Draft = Omit<LibraryEntry, "topics" | "keywords" | "tags" | "prerequisites" | "related" | "status"> &
  Partial<Pick<LibraryEntry, "topics" | "keywords" | "tags" | "prerequisites" | "related">>;

/** Fill the list fields and status so each adapter only states what it knows. */
export function entry(d: Draft): LibraryEntry {
  return {
    ...d,
    topics: d.topics ?? [],
    keywords: lowerAll(d.keywords ?? []),
    tags: lowerAll(d.tags ?? []),
    prerequisites: uniq(d.prerequisites ?? []),
    related: uniq(d.related ?? []).filter((r) => r !== d.id),
    status: "published",
  };
}

export const src = (type: SourceType, ref: string, href: string) => ({ type, ref, href });

export const KIND_ORDER: readonly LibraryKind[] = ["concept", "visual", "problem", "dataset", "mindmap", "revision"];
