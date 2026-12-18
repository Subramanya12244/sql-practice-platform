/**
 * Assemble the library from every source (Agent B). Pure: callers pass records the existing loaders return
 * (scripts/klibIndexBuild.ts does that at build time). Output is deterministic (sorted), so the committed JSON only changes
 * when content does.
 */
import { KLIB_TOPICS } from "../topics";
import type { ConceptNote, KlibSubject, LibraryEntry } from "../types";
import type { ConceptLite, KlibSubjectFile, KlibSummary, TopicCoverage } from "../indexTypes";
import { KLIB_INDEX_VERSION } from "../indexTypes";
import { SUBJECT_META } from "../subjects";
import { KIND_ORDER, clip } from "./common";
import { packSearch, type PackedSearch } from "../searchPack";
import { EXISTING_TOPIC_SOURCES } from "./topicCoverage";
import { adaptTheoryNotes } from "./theoryNotes";
import { adaptGuides } from "./guides";
import { adaptLessons } from "./lessons";
import { adaptDaily } from "./daily";
import { adaptPatterns } from "./patterns";
import { adaptMindMaps } from "./mindmaps";
import { adaptVisualNotes } from "./vnotes";
import { adaptCheatsheet, adaptShortcuts } from "./revision";
import { adaptLabDatasets, type LabDatasetLite } from "./labDatasets";
import { adaptTools } from "./tools";
import { adaptConceptNotes, conceptHref } from "./concepts";
import { handwrittenHref } from "../../dual/hrefs";
import type { LibraryEntryWithFormats } from "../../dual/formats";

export interface LibrarySources {
  notes: Parameters<typeof adaptTheoryNotes>[0];
  noteCategoryLabel: Record<string, string>;
  guides: Parameters<typeof adaptGuides>[0];
  lessons: Parameters<typeof adaptLessons>[0];
  days: Parameters<typeof adaptDaily>[0];
  phases: Parameters<typeof adaptDaily>[1];
  authoredDays: ReadonlySet<string>;
  patterns: Parameters<typeof adaptPatterns>[0];
  patternCategoryLabel: Record<string, string>;
  maps: Parameters<typeof adaptMindMaps>[0];
  visualNotes: Parameters<typeof adaptVisualNotes>[0];
  shortcuts: Parameters<typeof adaptShortcuts>[0];
  shortcutPages: Parameters<typeof adaptShortcuts>[1];
  cheatsheet: Parameters<typeof adaptCheatsheet>[0];
  labDatasets: readonly LabDatasetLite[];
  conceptNotes: readonly ConceptNote[];
  /**
   * Dual-format library (Agent B): source ids with a PUBLISHED handwritten note. Their entries gain
   * `formats: { printed, handwritten }` (lib/dual/formats.ts). Draft and review notes never appear in the index.
   */
  publishedHandwritten?: readonly string[];
}

/** Expand `notecat:<folder>` shorthands of the coverage table into note ids. */
function expandSources(ids: readonly string[], notes: LibrarySources["notes"]): string[] {
  return ids.flatMap((id) => (id.startsWith("notecat:") ? notes.filter((n) => n.category === id.slice(8)).map((n) => `note:${n.slug}`) : [id]));
}

const subjectRank = (s: KlibSubject) => SUBJECT_META.findIndex((m) => m.id === s);
const DIFF_RANK = { Beginner: 0, Intermediate: 1, Advanced: 2 } as const;
export function compareEntries(a: LibraryEntry, b: LibraryEntry): number {
  return subjectRank(a.subject) - subjectRank(b.subject)
    || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)
    || (a.source.type === "klib" ? 0 : 1) - (b.source.type === "klib" ? 0 : 1)
    || a.category.localeCompare(b.category)
    || (a.difficulty ? DIFF_RANK[a.difficulty] : 3) - (b.difficulty ? DIFF_RANK[b.difficulty] : 3)
    || a.title.localeCompare(b.title)
    || a.id.localeCompare(b.id);
}

/** Every entry, with topics filled from the coverage table and links reduced to ids that exist. */
export function buildEntries(s: LibrarySources): LibraryEntry[] {
  const vn = adaptVisualNotes(s.visualNotes);
  const vnIds = new Set(vn.map((e) => e.id));
  const all = [
    ...adaptConceptNotes(s.conceptNotes),
    ...adaptTheoryNotes(s.notes, s.noteCategoryLabel),
    ...adaptGuides(s.guides),
    ...adaptLessons(s.lessons),
    ...adaptDaily(s.days, s.phases, s.authoredDays),
    ...adaptPatterns(s.patterns, s.patternCategoryLabel),
    ...adaptMindMaps(s.maps),
    ...vn,
    ...adaptShortcuts(s.shortcuts, s.shortcutPages),
    ...adaptCheatsheet(s.cheatsheet),
    ...adaptLabDatasets(s.labDatasets, vnIds),
    ...adaptTools(),
  ];
  const ids = new Set(all.map((e) => e.id));
  const topicsOf = new Map<string, Set<string>>();
  for (const [topic, raw] of Object.entries(EXISTING_TOPIC_SOURCES)) {
    for (const id of expandSources(raw, s.notes)) {
      if (!topicsOf.has(id)) topicsOf.set(id, new Set());
      topicsOf.get(id)!.add(topic);
    }
  }
  const topicOrder = new Map(KLIB_TOPICS.map((t, i) => [t.id, i]));
  const hw = new Set(s.publishedHandwritten ?? []);
  return all.map((e): LibraryEntryWithFormats => ({
    ...e,
    // Printed href = the entry's own page (the same rule as lib/dual/hrefs.ts printedHref; src/test/dualEngine.test.ts).
    ...(hw.has(e.id) ? { formats: { printed: { href: e.source.href }, handwritten: { href: handwrittenHref(e.id), status: "published" as const } } } : {}),
    topics: [...new Set([...e.topics, ...(topicsOf.get(e.id) ?? [])])].sort((a, b) => (topicOrder.get(a) ?? 999) - (topicOrder.get(b) ?? 999)),
    prerequisites: e.prerequisites.filter((p) => ids.has(p)),
    related: e.related.filter((r) => ids.has(r)),
  })).sort(compareEntries);
}

const SOURCE_RANK = ["theory-note", "concept-guide", "lesson", "pattern", "daily"];
const sourceRank = (e: LibraryEntry) => { const i = SOURCE_RANK.indexOf(e.source.type); return i < 0 ? 99 : i; };

export function topicCoverage(subject: KlibSubject, entries: readonly LibraryEntry[]): TopicCoverage[] {
  return KLIB_TOPICS.filter((t) => t.subject === subject).sort((a, b) => a.order - b.order).map((t) => {
    // Coverage is theory only: interactive tools and problem notes may carry topics (for contextual links) but never cover one.
    const teaching = entries.filter((e) => e.kind === "concept" && e.topics.includes(t.id));
    return {
      id: t.id, title: t.title, order: t.order,
      klib: teaching.filter((e) => e.source.type === "klib").map((e) => e.id),
      // Canonical first (audit A §3): a theory note, then a guide, a lesson, a pattern, a Daily lesson.
      existing: teaching.filter((e) => e.source.type !== "klib").sort((a, b) => sourceRank(a) - sourceRank(b)).map((e) => e.id),
    };
  });
}

const zeroKinds = () => Object.fromEntries(KIND_ORDER.map((k) => [k, 0])) as KlibSummary["byKind"];
const countKinds = (entries: readonly LibraryEntry[]) => {
  const c = zeroKinds();
  for (const e of entries) c[e.kind]++;
  return c;
};


export interface GeneratedIndex {
  summary: KlibSummary;
  subjects: KlibSubjectFile[];
  search: PackedSearch;
  /** id → [title, href, kind, subject]: the small lookup every page uses to title its links. */
  refs: Record<string, [string, string, string, string]>;
}

export function buildIndex(entries: readonly LibraryEntry[], conceptNotes: readonly ConceptNote[]): GeneratedIndex {
  const subjects: KlibSubjectFile[] = SUBJECT_META.map((m) => ({
    version: KLIB_INDEX_VERSION,
    subject: m.id,
    entries: entries.filter((e) => e.subject === m.id),
    topics: topicCoverage(m.id, entries),
  }));
  const concepts: ConceptLite[] = conceptNotes.filter((n) => n.status === "published")
    .map((n) => ({ id: `klib:${n.id}`, title: n.title, subject: n.subject, category: n.category, difficulty: n.difficulty, summary: clip(n.summary, 120), href: conceptHref(n), estMinutes: n.estMinutes }))
    .sort((a, b) => subjectRank(a.subject) - subjectRank(b.subject) || a.title.localeCompare(b.title));
  const summary: KlibSummary = {
    version: KLIB_INDEX_VERSION,
    total: entries.length,
    byKind: countKinds(entries),
    subjects: subjects.map((f) => {
      const m = SUBJECT_META.find((x) => x.id === f.subject)!;
      return {
        id: m.id, label: m.label, blurb: m.blurb, total: f.entries.length, byKind: countKinds(f.entries),
        coverage: {
          topics: f.topics.length,
          klib: f.topics.filter((t) => t.klib.length > 0).length,
          existing: f.topics.filter((t) => t.klib.length === 0 && t.existing.length > 0).length,
          missing: f.topics.filter((t) => t.klib.length === 0 && t.existing.length === 0).length,
        },
      };
    }),
    concepts,
    foundations: SUBJECT_META.flatMap((m) => entries
      .filter((e) => e.subject === m.id && e.kind === "concept" && e.difficulty === "Beginner" && e.prerequisites.length === 0 && (e.source.type === "klib" || e.source.type === "theory-note"))
      .slice(0, 2)
      .map((e) => ({ id: e.id, title: e.title, href: e.source.href, kind: e.kind, subject: e.subject }))),
  };
  // Search ranks title > keywords > tags/topics > summary; the summary is the weakest field, so it is clipped
  // (problem notes harder: their title, tags and dataset carry the match).
  // Measured (gzip): summaries are ~40 % of the file. Problem notes keep a 60-character lead-in (the exercise title, tags and
  // dataset carry their match); everything else keeps 120 characters. The full summary stays in the subject files and pages.
  // Daily lessons keep 60 characters too: their summary is "Day N (path). Covers <topics>", and the topics are already the
  // entry's keywords (dual-format: 67 analytics days joined the index, measured 75.9 kB gzip before this rule).
  const search = packSearch(entries, (e) => clip(e.summary, e.kind === "problem" || e.source.type === "daily" ? 60 : 120));
  const refs = Object.fromEntries(entries.map((e) => [e.id, [e.title, e.source.href, e.kind, e.subject] as [string, string, string, string]]));
  return { summary, subjects, search, refs };
}
