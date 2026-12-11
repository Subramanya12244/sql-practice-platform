/** SQL patterns (content/patterns/<slug>.md) → `pattern:<slug>` concept entries (techniques) at /patterns/<slug>. */
import type { PatternMeta } from "../../learning";
import type { LibraryEntry } from "../types";
import { normalizeDifficulty } from "../subjects";
import { clip, entry, slugWords, src } from "./common";

export function adaptPatterns(patterns: readonly PatternMeta[], categoryLabel: Readonly<Record<string, string>>): LibraryEntry[] {
  return patterns.map((p) => entry({
    id: `pattern:${p.slug}`,
    kind: "concept",
    title: p.title,
    subject: "sql",
    category: `Patterns: ${categoryLabel[p.category] ?? p.category}`,
    difficulty: normalizeDifficulty(p.difficulty),
    summary: clip(p.description),
    keywords: [slugWords(p.slug)],
    tags: ["sql pattern"],
    related: [...p.notes.map((n) => `note:${n}`), ...p.guides.map((g) => `guide:${g}`)],
    source: src("pattern", p.slug, `/patterns/${p.slug}`),
  }));
}
