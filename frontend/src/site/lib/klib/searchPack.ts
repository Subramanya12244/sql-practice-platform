/**
 * Compact encoding of the library search file (Agent B). search.json ships every published entry; as plain objects it repeated
 * every key, the source block and the same tags/categories hundreds of times. Packed: one string table for the repeated values
 * (kind, subject, difficulty, category, keywords, tags, topics), one array row per entry, and `source` left out wherever it
 * follows from the id (all prefixes except `day:` and `shortcut:`, whose page is stored). `unpackSearch` restores the
 * `SearchEntry` objects E's search reads (status is always "published": drafts never reach the index). Lossy on purpose, and
 * only in this file: summaries are clipped by the caller, and problem notes keep their first 8 tags (the generic
 * "visual note" tag dropped; the kind facet says it).
 */
import type { LibraryEntry, SourceType } from "./types";
import type { SearchEntry } from "./indexTypes";

export const SEARCH_PACK_VERSION = 2;
/** [id, kind, title, subject, category, difficulty (-1 none), summary, keywords[], tags[], topics[], href ("" = derived)] */
type Row = [string, number, string, number, number, number, string, number[], number[], number[], string];
export interface PackedSearch { version: number; strings: string[]; rows: Row[] }

const TYPE_OF: Record<string, SourceType> = {
  note: "theory-note", guide: "concept-guide", lesson: "lesson", day: "daily", pattern: "pattern", map: "mindmap", vn: "vnote",
  shortcut: "shortcut", cheatsheet: "cheatsheet", dataset: "dataset", tool: "visual-tool", klib: "klib",
};
const BASE: Record<string, string> = {
  note: "/notes/", guide: "/concepts/", lesson: "/learn/", pattern: "/patterns/", map: "/mindmaps/", tool: "/visual/", dataset: "/datasets/",
};

/** The page an id implies, or null when it must be stored (Daily days, shortcut anchors). */
export function derivedHref(id: string, subject: string): string | null {
  const i = id.indexOf(":");
  const prefix = id.slice(0, i);
  const ref = id.slice(i + 1);
  if (prefix in BASE) return BASE[prefix] + ref;
  if (prefix === "vn") return `/visual-notes/${ref.replace(":", "/")}`;
  if (prefix === "klib") return `/knowledge-library/${subject}/${ref}`;
  if (prefix === "cheatsheet") return "/cheatsheet";
  return null;
}

export function packSearch(entries: readonly LibraryEntry[], clipSummary: (e: LibraryEntry) => string): PackedSearch {
  const strings: string[] = [];
  const index = new Map<string, number>();
  const s = (v: string) => {
    let n = index.get(v);
    if (n === undefined) { n = strings.length; strings.push(v); index.set(v, n); }
    return n;
  };
  const rows = entries.map((e): Row => {
    const derived = derivedHref(e.id, e.subject);
    return [e.id, s(e.kind), e.title, s(e.subject), s(e.category), e.difficulty ? s(e.difficulty) : -1, clipSummary(e),
      e.keywords.map(s), (e.kind === "problem" ? e.tags.filter((t) => t !== "visual note").slice(0, 8) : e.tags).map(s), e.topics.map(s), derived === e.source.href ? "" : e.source.href];
  });
  return { version: SEARCH_PACK_VERSION, strings, rows };
}

export function unpackSearch(p: PackedSearch): SearchEntry[] {
  const t = p.strings;
  return p.rows.map(([id, kind, title, subject, category, difficulty, summary, keywords, tags, topics, href]) => {
    const prefix = id.slice(0, id.indexOf(":"));
    return {
      id, kind: t[kind] as SearchEntry["kind"], title, subject: t[subject] as SearchEntry["subject"], category: t[category],
      ...(difficulty >= 0 ? { difficulty: t[difficulty] as SearchEntry["difficulty"] } : {}),
      summary, keywords: keywords.map((n) => t[n]), tags: tags.map((n) => t[n]), topics: topics.map((n) => t[n]),
      source: { type: TYPE_OF[prefix], ref: id.slice(id.indexOf(":") + 1), href: href || derivedHref(id, t[subject])! },
      status: "published",
    };
  });
}
