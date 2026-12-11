/**
 * Contextual "Concept notes" links (agent E): which Knowledge Library concept notes relate to the page a learner is on.
 *
 * Data-driven, no per-page lists:
 *   - each concept note declares what it covers (`ConceptNote.covers`: practice tags, learning-topic ids, theory-note slugs) and
 *     its library `topics`/`tags`;
 *   - each page contributes the keys it already carries (a question's notes/topic/concepts, an exercise's note topic/category/
 *     concepts, a track's note slugs, a Visual Note's tags/topic/related notes, a /visual tool's library entry keywords);
 *   - `resolveRelated` ranks concept notes by key strength, note slug 3 > topic 2 > tag 1, summed, and keeps the top 4.
 *
 * The context index (`content/klib/generated/context.json`, written by B's `npm run klib:index` via `buildContextIndex`) is read
 * with `import.meta.glob`, so a missing file means "no related notes" and never a build error. This module is only reached by
 * `import()` from `loadPage` (routes.tsx), `dailyLinks.ts` and the ⌘K index; it never joins the entry chunk.
 */
import type { ConceptNote, KlibSubject, LibraryEntry } from "./types";
import type { PageData } from "../../types";
import { topicOfPython, topicOfSql } from "../learning/topics";
import { TRACKS } from "../tracks";

export const KLIB_CONTEXT_VERSION = 1;

/** One published concept note, as much as the resolver and the ⌘K index need. */
export interface KlibConceptRef {
  id: string; // "klib:<note id>"
  title: string;
  href: string;
  subject: KlibSubject;
  category: string;
  summary: string;
  topics: string[];
  tags: string[];
  keywords: string[];
  covers: { tags?: string[]; learningTopics?: string[]; notes?: string[] };
}

export interface KlibContextIndex {
  version: number;
  concepts: KlibConceptRef[];
  /** Keys of library entries whose page has no content record of its own (the /visual/* tools): KLIB topics and words. */
  entryKeys: Record<string, { topics: string[]; tags: string[] }>;
}

/** What a page knows about itself. All optional; unknown keys simply match nothing. */
export interface PageKeys {
  /** Theory-note slugs (content/notes): strongest signal. */
  notes?: string[];
  /** Learning-topic ids (`sql:cte`, `python:etl`) or their bare slugs (`cte`). */
  learningTopics?: string[];
  /** KLIB topic ids (topics.ts). */
  topics?: string[];
  /** Free-text practice tags (question concepts, exercise concepts, note tags). */
  tags?: string[];
}

/** One link in a slot. Kept tiny: it travels in the page data. */
export interface RelatedConcept { id: string; title: string; href: string }

/** Page data field: slot id → links ("page" for single-slot pages, a track id on /data-engineering). Absent when empty. */
export type KlibRelated = Record<string, RelatedConcept[]>;

// ── Build (called by B's index script) ──────────────────────────────────
/** Pure: the context index from the concept notes and every library entry. Published notes only; sorted for stable output. */
export function buildContextIndex(notes: readonly ConceptNote[], entries: readonly LibraryEntry[]): KlibContextIndex {
  const concepts = notes
    .filter((n) => n.status === "published")
    .map((n): KlibConceptRef => ({
      id: `klib:${n.id}`,
      title: n.title,
      href: `/knowledge-library/${n.subject}/${n.id}`,
      subject: n.subject,
      category: n.category,
      summary: n.summary,
      topics: [...n.topics],
      tags: [...n.tags],
      keywords: [...n.keywords],
      covers: {
        ...(n.covers?.tags?.length ? { tags: [...n.covers.tags] } : {}),
        ...(n.covers?.learningTopics?.length ? { learningTopics: [...n.covers.learningTopics] } : {}),
        ...(n.covers?.notes?.length ? { notes: [...n.covers.notes] } : {}),
      },
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const entryKeys: KlibContextIndex["entryKeys"] = {};
  for (const e of [...entries].sort((a, b) => a.id.localeCompare(b.id))) {
    if (e.source.type !== "visual-tool" || e.status !== "published") continue;
    entryKeys[e.id] = { topics: [...e.topics], tags: [...e.keywords, ...e.tags] };
  }
  return { version: KLIB_CONTEXT_VERSION, concepts, entryKeys };
}

// ── Resolve ─────────────────────────────────────────────────────────────
/** "INNER JOIN (multi-table)" → "inner join"; "Status codes" → "status code". Used on both sides of a tag match. */
export function normalizeTag(s: string): string {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    // Plural of the head noun only (last word): "status codes" → "status code"; "status", "class", "analysis" stay.
    .map((w, i, all) => (i === all.length - 1 && w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w))
    .join(" ");
}
/** `sql:cte` matches `sql:cte` and `cte`; a bare `cte` matches `cte` and any `<domain>:cte`. */
const topicForms = (t: string): string[] => {
  const s = t.trim().toLowerCase();
  const i = s.indexOf(":");
  return i >= 0 ? [s, s.slice(i + 1)] : [s];
};

export const WEIGHT = { note: 3, topic: 2, tag: 1 } as const;

/** Score every concept note against the page keys; top `limit` (default 4) with score > 0, best first. */
export function resolveRelated(index: KlibContextIndex | null | undefined, keys: PageKeys, limit = 4, exclude: readonly string[] = []): RelatedConcept[] {
  if (!index?.concepts.length) return [];
  const notes = new Set((keys.notes ?? []).map((s) => s.toLowerCase()));
  const lts = new Set((keys.learningTopics ?? []).flatMap(topicForms));
  const topics = new Set(keys.topics ?? []);
  const tags = new Set((keys.tags ?? []).map(normalizeTag).filter(Boolean));
  const scored: { c: KlibConceptRef; score: number }[] = [];
  for (const c of index.concepts) {
    if (exclude.includes(c.id)) continue;
    let score = 0;
    for (const n of c.covers.notes ?? []) if (notes.has(n.toLowerCase())) score += WEIGHT.note;
    for (const lt of c.covers.learningTopics ?? []) {
      const s = lt.trim().toLowerCase();
      // A concept's bare slug matches the page's bare form; a qualified id must match exactly.
      if (lts.has(s)) score += WEIGHT.topic;
    }
    for (const t of c.topics) if (topics.has(t)) score += WEIGHT.topic;
    const conceptTags = new Set([...(c.covers.tags ?? []), ...c.tags].map(normalizeTag));
    for (const t of conceptTags) if (t && tags.has(t)) score += WEIGHT.tag;
    if (score > 0) scored.push({ c, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.c.title.localeCompare(b.c.title))
    .slice(0, limit)
    .map(({ c }) => ({ id: c.id, title: c.title, href: c.href }));
}

// ── Page keys (what each page already carries) ──────────────────────────
const slugOfNoteHref = (href: string) => (href.startsWith("/notes/") ? href.slice(7).split(/[?#]/)[0] : null);

/** Slot → keys for a page, from its own page data. Null when the page has no concept-notes slot. */
export function pageKeys(path: string, data: PageData, index: KlibContextIndex | null): Record<string, PageKeys> | null {
  const clean = path.length > 1 ? path.replace(/\/$/, "") : path;
  if (clean.startsWith("/questions/") && data.question) {
    const q = data.question;
    return { page: { notes: (data.notes ?? []).map((n) => n.slug), learningTopics: [q.topic, topicOfSql(q)], tags: q.concepts ?? [] } };
  }
  if (clean.startsWith("/practice/python/") && data.exercise) {
    const ex = data.exercise;
    return { page: { notes: ex.topic ? [ex.topic] : [], learningTopics: [topicOfPython(ex)], tags: [...(ex.concepts ?? []), ex.skill, ex.category].filter(Boolean) } };
  }
  if (clean === "/data-engineering") {
    return Object.fromEntries(TRACKS.map((t) => [t.id, { notes: t.topics.map((x) => x.slug) }]));
  }
  if (/^\/visual\/[^/]+$/.test(clean)) {
    const k = index?.entryKeys[`tool:${clean.slice(8)}`];
    return k ? { page: { topics: k.topics, tags: k.tags } } : null;
  }
  if (clean.startsWith("/visual-notes/") && data.vnote) {
    const n = data.vnote;
    return {
      page: {
        notes: n.related.map((l) => slugOfNoteHref(l.href)).filter((s): s is string => !!s),
        learningTopics: n.topic ? [n.topic] : [],
        tags: [...n.tags, ...(n.topic ? [n.topic] : [])],
      },
    };
  }
  return null;
}

/** Paths that have a concept-notes slot (checked in routes.tsx before this module is imported). */
export const CONTEXT_PATH = /^\/(questions|practice\/python|visual|visual-notes)\/|^\/data-engineering\/?$/;

// ── Loading ─────────────────────────────────────────────────────────────
const generated = import.meta.glob<KlibContextIndex>("../../content/klib/generated/context.json", { import: "default" });
let cached: Promise<KlibContextIndex | null> | null = null;
export function loadContextIndex(): Promise<KlibContextIndex | null> {
  const load = Object.values(generated)[0];
  cached ??= load ? load().then((x) => (x?.version === KLIB_CONTEXT_VERSION ? x : null), () => { cached = null; return null; }) : Promise.resolve(null);
  return cached;
}

/** For a route load(): every slot's links, or undefined when the page has none (no empty boxes, nothing in the page data). */
export async function relatedForPage(path: string, data: PageData): Promise<KlibRelated | undefined> {
  const index = await loadContextIndex();
  if (!index) return undefined;
  const slots = pageKeys(path, data, index);
  if (!slots) return undefined;
  const out: KlibRelated = {};
  for (const [slot, keys] of Object.entries(slots)) {
    const links = resolveRelated(index, keys);
    if (links.length) out[slot] = links;
  }
  return Object.keys(out).length ? out : undefined;
}

/** For dailyLinks.ts: concept notes for a Daily lesson from the theory notes it links to and its topic words. */
export async function relatedForDay(keys: PageKeys): Promise<RelatedConcept[]> {
  return resolveRelated(await loadContextIndex(), keys);
}
