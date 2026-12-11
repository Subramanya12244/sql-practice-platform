/**
 * Knowledge Library search (agent E). Dependency-free, ranked, field-weighted search over `LibraryEntry` records.
 *
 * Ranking (per query word, best field wins): title 10 > keyword 7 > tag 5 > topic / subject / category 3 > summary 2.
 * Every query word must match some field (prefix of a word, or a synonym at 0.8). Phrase bonuses: title equals the query +40,
 * starts with it +20, contains it +12, a keyword equals it +8. Ties: kind order (concept first), subject order, title.
 *
 * The index is tokenised once (`buildSearchIndex`), never per keystroke. Highlights are returned as character ranges into the
 * original title/summary and rendered with <mark> from text segments (`segments`), never as HTML.
 *
 * Pure: no DOM, no storage, no React. Lives in the lazy library chunk (never import it from the entry).
 */
import { KLIB_SUBJECTS, LIBRARY_KINDS, type Difficulty, type KlibSubject, type LibraryEntry, type LibraryKind } from "./types";
import { topicById } from "./topics";

export type Range = [start: number, end: number];

export interface SearchFilters {
  kind?: LibraryKind | "";
  subject?: KlibSubject | "";
  difficulty?: Difficulty | "";
}

export interface SearchHit {
  entry: LibraryEntry;
  score: number;
  /** Character ranges of query matches in `entry.title` / `entry.summary` (sorted, merged). */
  highlight: { title: Range[]; summary: Range[] };
}

export interface Facets {
  kind: Record<LibraryKind, number>;
  subject: Record<KlibSubject, number>;
  difficulty: Record<Difficulty, number>;
}

export interface SearchResult {
  hits: SearchHit[];
  /** Matches before the limit. */
  total: number;
  /** Counts per facet value: each facet is counted with the query and the OTHER two filters applied (standard faceting). */
  facets: Facets;
  /** The normalised query words (after trimming). Empty for an empty query. */
  terms: string[];
}

interface Rec {
  entry: LibraryEntry;
  title: string[];
  keywords: string[];
  tags: string[];
  meta: string[];
  summary: string[];
  titleNorm: string;
  keywordNorm: string[];
  order: number;
}

export interface SearchIndex {
  records: Rec[];
  /** Every distinct word of titles and keywords (for "did you mean"). */
  vocabulary: string[];
}

// ── Normalisation ───────────────────────────────────────────────────────
/** Lowercase, strip accents and punctuation (keeps + and # for c++ / c#). Stable across index and query. */
export function normalize(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim();
}
export const tokenize = (s: string): string[] => (s ? normalize(s).split(" ").filter(Boolean) : []);

/**
 * Two-way synonym groups for single words a learner types. Kept short and literal: each group is words that name the same thing
 * in this site's content (a word maps to every other word of its groups).
 */
const SYNONYM_GROUPS: string[][] = [
  ["cte", "ctes", "with"],
  ["join", "joins", "joining"],
  ["http", "https"],
  ["df", "dataframe", "dataframes"],
  ["api", "apis", "rest"],
  ["db", "database", "databases"],
  ["py", "python"],
  ["pd", "pandas"],
  ["np", "numpy"],
  ["auth", "authentication", "authorization"],
  ["groupby", "group"],
  ["env", "environment", "environments"],
  ["venv", "virtualenv", "virtual"],
  ["func", "function", "functions"],
  ["param", "params", "parameter", "parameters"],
  ["null", "nulls", "missing"],
  ["dedup", "dedupe", "duplicate", "duplicates"],
  ["window", "windows", "over"],
  ["k8s", "kubernetes"],
  ["oop", "object", "classes"],
  ["async", "asyncio", "await"],
  ["regex", "regexp"],
  ["agg", "aggregate", "aggregation", "aggregations"],
  ["sproc", "procedure", "procedures"],
  ["dw", "warehouse", "warehousing"],
];
const SYNONYMS: Map<string, string[]> = (() => {
  const m = new Map<string, Set<string>>();
  for (const g of SYNONYM_GROUPS) for (const w of g) {
    const set = m.get(w) ?? new Set<string>();
    for (const o of g) if (o !== w) set.add(o);
    m.set(w, set);
  }
  return new Map([...m].map(([k, v]) => [k, [...v]]));
})();
export const synonymsOf = (word: string): string[] => SYNONYMS.get(word) ?? [];

const KIND_ORDER = new Map(LIBRARY_KINDS.map((k, i) => [k.id, i]));
const SUBJECT_ORDER = new Map(KLIB_SUBJECTS.map((s, i) => [s.id, i]));
const SUBJECT_LABEL = new Map(KLIB_SUBJECTS.map((s) => [s.id, s.label]));
const DIFFICULTIES: Difficulty[] = ["Beginner", "Intermediate", "Advanced"];

// ── Index ───────────────────────────────────────────────────────────────
/**
 * Tokenise every published entry once. Duplicates collapse: by `id` (first wins), then by `source.href` (an alias pointing at the
 * same page; the entry listed first wins, so adapters control which one shows).
 */
export function buildSearchIndex(entries: readonly LibraryEntry[]): SearchIndex {
  const seenId = new Set<string>();
  const seenHref = new Set<string>();
  const records: Rec[] = [];
  const vocab = new Set<string>();
  for (const e of entries) {
    if (e.status !== "published" || seenId.has(e.id)) continue;
    seenId.add(e.id);
    const href = e.source?.href;
    if (href) {
      if (seenHref.has(href)) continue;
      seenHref.add(href);
    }
    const topicWords = e.topics.flatMap((t) => [...tokenize(topicById(t)?.title ?? ""), ...tokenize(t)]);
    const rec: Rec = {
      entry: e,
      title: tokenize(e.title),
      keywords: e.keywords.flatMap(tokenize),
      tags: e.tags.flatMap(tokenize),
      meta: [...topicWords, ...tokenize(SUBJECT_LABEL.get(e.subject) ?? e.subject), ...tokenize(e.category)],
      summary: tokenize(e.summary),
      titleNorm: normalize(e.title),
      keywordNorm: e.keywords.map(normalize),
      order: records.length,
    };
    for (const w of rec.title) vocab.add(w);
    for (const w of rec.keywords) vocab.add(w);
    records.push(rec);
  }
  return { records, vocabulary: [...vocab].sort() };
}

// ── Matching ────────────────────────────────────────────────────────────
/** 1 for a whole-word match, 0.85 for a prefix match, 0 otherwise. One-letter words must match whole words. */
function wordScore(words: string[], t: string): number {
  let best = 0;
  for (const w of words) {
    if (w === t) return 1;
    if (t.length > 1 && w.startsWith(t)) best = 0.85;
  }
  return best;
}

const FIELD_WEIGHTS: [keyof Pick<Rec, "title" | "keywords" | "tags" | "meta" | "summary">, number][] = [
  ["title", 10], ["keywords", 7], ["tags", 5], ["meta", 3], ["summary", 2],
];

function scoreRecord(r: Rec, terms: string[], phrase: string): number {
  let score = 0;
  for (const t of terms) {
    let best = 0;
    for (const [alt, w] of [[t, 1] as const, ...synonymsOf(t).map((s) => [s, 0.8] as const)]) {
      for (const [field, weight] of FIELD_WEIGHTS) {
        const m = wordScore(r[field], alt);
        if (m) {
          best = Math.max(best, weight * m * w);
          break; // fields are in weight order: the first hit is this alternative's best
        }
      }
    }
    if (!best) return 0;
    score += best;
  }
  if (r.titleNorm === phrase) score += 40;
  else if (r.titleNorm.startsWith(phrase)) score += 20;
  else if (r.titleNorm.includes(phrase)) score += 12;
  else if (r.keywordNorm.includes(phrase)) score += 8;
  return score;
}

const passes = (e: LibraryEntry, f: SearchFilters, skip?: keyof SearchFilters) =>
  (skip === "kind" || !f.kind || e.kind === f.kind) &&
  (skip === "subject" || !f.subject || e.subject === f.subject) &&
  (skip === "difficulty" || !f.difficulty || e.difficulty === f.difficulty);

const emptyFacets = (): Facets => ({
  kind: Object.fromEntries(LIBRARY_KINDS.map((k) => [k.id, 0])) as Facets["kind"],
  subject: Object.fromEntries(KLIB_SUBJECTS.map((s) => [s.id, 0])) as Facets["subject"],
  difficulty: Object.fromEntries(DIFFICULTIES.map((d) => [d, 0])) as Facets["difficulty"],
});

const defaultOrder = (a: Rec, b: Rec) =>
  (KIND_ORDER.get(a.entry.kind) ?? 99) - (KIND_ORDER.get(b.entry.kind) ?? 99) ||
  (SUBJECT_ORDER.get(a.entry.subject) ?? 99) - (SUBJECT_ORDER.get(b.entry.subject) ?? 99) ||
  a.entry.title.localeCompare(b.entry.title) ||
  a.order - b.order;

/**
 * Search the index. An empty query lists every entry that passes the filters, in catalogue order (kind, subject, title), with no
 * highlights. `limit` caps `hits`; `total` and `facets` always cover every match.
 */
export function searchLibrary(index: SearchIndex, query: string, filters: SearchFilters = {}, opts: { limit?: number } = {}): SearchResult {
  const terms = tokenize(query).slice(0, 12);
  const phrase = terms.join(" ");
  const facets = emptyFacets();
  const matched: { r: Rec; score: number }[] = [];
  for (const r of index.records) {
    const score = terms.length ? scoreRecord(r, terms, phrase) : 1;
    if (!score) continue;
    const e = r.entry;
    if (passes(e, filters, "kind")) facets.kind[e.kind] = (facets.kind[e.kind] ?? 0) + 1;
    if (passes(e, filters, "subject")) facets.subject[e.subject] = (facets.subject[e.subject] ?? 0) + 1;
    if (e.difficulty && passes(e, filters, "difficulty")) facets.difficulty[e.difficulty] = (facets.difficulty[e.difficulty] ?? 0) + 1;
    if (passes(e, filters)) matched.push({ r, score });
  }
  matched.sort((a, b) => b.score - a.score || defaultOrder(a.r, b.r));
  const limit = opts.limit ?? 50;
  const hits = matched.slice(0, limit).map(({ r, score }) => ({
    entry: r.entry,
    score,
    highlight: terms.length ? { title: highlightRanges(r.entry.title, terms), summary: highlightRanges(r.entry.summary, terms) } : { title: [], summary: [] },
  }));
  return { hits, total: matched.length, facets, terms };
}

// ── Highlighting ────────────────────────────────────────────────────────
/**
 * Ranges of `text` where a word starts with one of `terms` (or a synonym). The matched prefix is marked, not the whole word.
 * Works on the original string (so ranges index into what is displayed). Overlapping ranges are merged.
 */
export function highlightRanges(text: string, terms: readonly string[]): Range[] {
  if (!text || !terms.length) return [];
  const alts = [...new Set(terms.flatMap((t) => [t, ...synonymsOf(t)]))].filter((t) => t.length > 0);
  const out: Range[] = [];
  const re = /[\p{L}\p{N}+#]+/gu;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const word = m[0];
    const norm = normalize(word).replace(/ /g, "");
    if (!norm) continue;
    let len = 0;
    for (const a of alts) {
      if (norm === a || (a.length > 1 && norm.startsWith(a))) len = Math.max(len, a.length);
    }
    if (!len) continue;
    // Map the normalised prefix length back onto the original word (accents removed by NFKD keep one char per letter).
    out.push([m.index, m.index + Math.min(word.length, len)]);
  }
  return mergeRanges(out);
}

export function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

/** Split `text` into plain and marked segments for rendering (<mark> for `mark: true`). */
export function segments(text: string, ranges: readonly Range[]): { text: string; mark: boolean }[] {
  const out: { text: string; mark: boolean }[] = [];
  let at = 0;
  for (const [s, e] of ranges) {
    if (s < at || e <= s || s >= text.length) continue;
    if (s > at) out.push({ text: text.slice(at, s), mark: false });
    out.push({ text: text.slice(s, Math.min(e, text.length)), mark: true });
    at = Math.min(e, text.length);
  }
  if (at < text.length) out.push({ text: text.slice(at), mark: false });
  return out;
}

// ── Empty-state help ────────────────────────────────────────────────────
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * "Did you mean": replace each query word that matches nothing with the closest title/keyword word (edit distance ≤ 2, ≤ 1 for
 * short words). Returns null when no word changes or the corrected query still finds nothing.
 */
export function didYouMean(index: SearchIndex, query: string, filters: SearchFilters = {}): string | null {
  const terms = tokenize(query);
  if (!terms.length) return null;
  let changed = false;
  const fixed = terms.map((t) => {
    if (searchLibrary(index, t, {}, { limit: 1 }).total > 0) return t;
    const max = t.length <= 4 ? 1 : 2;
    let best: string | null = null;
    let bestD = max + 1;
    for (const w of index.vocabulary) {
      if (w.length < 2) continue;
      const d = editDistance(t, w, max);
      if (d < bestD) { best = w; bestD = d; }
    }
    if (best) { changed = true; return best; }
    return t;
  });
  if (!changed) return null;
  const q = fixed.join(" ");
  return searchLibrary(index, q, filters, { limit: 1 }).total > 0 ? q : null;
}

/** Of the candidate queries, the ones that find at least one entry (honest suggestion chips). */
export function liveSuggestions(index: SearchIndex, candidates: readonly string[], filters: SearchFilters = {}, max = 8): string[] {
  return candidates.filter((c) => searchLibrary(index, c, filters, { limit: 1 }).total > 0).slice(0, max);
}
