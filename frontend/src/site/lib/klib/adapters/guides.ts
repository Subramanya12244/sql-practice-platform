/**
 * SQL concept guides (content/concepts/<slug>.md) → `guide:<slug>` at /concepts/<slug>. Guides have no difficulty or
 * category in their front matter, so none is invented. Two guides are revision sheets, not theory (audit A §3).
 */
import type { ConceptGuide } from "../../../types";
import type { LibraryEntry } from "../types";
import { clip, entry, slugWords, src } from "./common";

export const REVISION_GUIDES: ReadonlySet<string> = new Set(["leetcode-sql-patterns", "sql-interview-questions-for-data-analysts"]);

export function adaptGuides(guides: readonly Pick<ConceptGuide, "slug" | "title" | "description" | "keywords" | "related">[]): LibraryEntry[] {
  return guides.map((g) => {
    const revision = REVISION_GUIDES.has(g.slug);
    return entry({
      id: `guide:${g.slug}`,
      kind: revision ? "revision" : "concept",
      title: g.title,
      subject: "sql",
      category: revision ? "Interview revision" : "Concept guides",
      summary: clip(g.description),
      keywords: [slugWords(g.slug), ...g.keywords],
      tags: [revision ? "revision" : "concept guide"],
      related: g.related.map((r) => `guide:${r}`),
      source: src("concept-guide", g.slug, `/concepts/${g.slug}`),
    });
  });
}
