// Knowledge Library search (agent E): ranking, synonyms, dedup, highlighting, facets with combined filters, empty states.
import { describe, expect, it } from "vitest";
import type { LibraryEntry } from "../site/lib/klib/types";
import { buildSearchIndex, didYouMean, highlightRanges, liveSuggestions, normalize, searchLibrary, segments } from "../site/lib/klib/search";

const e = (over: Partial<LibraryEntry> & Pick<LibraryEntry, "id" | "title">): LibraryEntry => ({
  kind: "concept", subject: "sql", topics: [], category: "General", summary: "", keywords: [], tags: [], prerequisites: [], related: [],
  source: { type: "theory-note", ref: over.id, href: `/x/${over.id}` }, status: "published", ...over,
});

const ENTRIES: LibraryEntry[] = [
  e({ id: "klib:sql-cte", title: "Common Table Expressions (WITH)", keywords: ["cte", "with clause"], tags: ["ctes"], topics: ["sql-ctes"], summary: "A CTE names a query with WITH.", difficulty: "Intermediate", source: { type: "klib", ref: "sql-cte", href: "/knowledge-library/sql/sql-cte" } }),
  e({ id: "note:cte", title: "CTE (WITH)", summary: "Full reference for common table expressions.", difficulty: "Intermediate" }),
  e({ id: "note:recursive-cte", title: "Recursive CTE", summary: "Walk hierarchies.", difficulty: "Advanced", topics: ["sql-recursive-ctes"] }),
  e({ id: "note:left-join", title: "LEFT JOIN", summary: "Keep every row of the left table.", keywords: ["outer join"], difficulty: "Beginner", topics: ["sql-joins"] }),
  e({ id: "vn:sql:q06", kind: "problem", title: "Customers above average revenue", summary: "Uses a CTE to compare totals with the average.", difficulty: "Intermediate", source: { type: "vnote", ref: "sql:q06", href: "/visual-notes/sql/q06" } }),
  e({ id: "map:joins", kind: "mindmap", title: "Joins mind map", summary: "Every join type.", source: { type: "mindmap", ref: "joins", href: "/mindmaps/joins" } }),
  e({ id: "klib:api-http", kind: "concept", subject: "apis", title: "HTTP fundamentals", keywords: ["request", "response"], tags: ["http"], summary: "How HTTPS requests and responses work.", difficulty: "Beginner", topics: ["api-http-fundamentals"] }),
  e({ id: "dataset:shop", kind: "dataset", subject: "pandas-numpy", title: "Shop orders dataset", summary: "Orders as a DataFrame.", keywords: ["dataframe"] }),
  e({ id: "draft:x", title: "Draft CTE note", status: "draft" }),
  // Duplicates: same id again, and an alias pointing at the same page as note:cte.
  e({ id: "note:cte", title: "CTE duplicate id", summary: "should not appear" }),
  e({ id: "alias:cte", title: "CTE alias", source: { type: "theory-note", ref: "cte", href: "/x/note:cte" } }),
];
const idx = buildSearchIndex(ENTRIES);
const ids = (q: string, f = {}) => searchLibrary(idx, q, f).hits.map((h) => h.entry.id);

describe("ranking", () => {
  it("title beats keyword beats summary; phrase bonus for an exact title", () => {
    const r = ids("cte");
    // "CTE (WITH)" and "Recursive CTE" have the word in the title; the concept note has it as a keyword; q06 only in its summary.
    expect(r.indexOf("note:cte")).toBeLessThan(r.indexOf("klib:sql-cte"));
    expect(r.indexOf("klib:sql-cte")).toBeLessThan(r.indexOf("vn:sql:q06"));
    expect(ids("recursive cte")[0]).toBe("note:recursive-cte");
  });
  it("every word must match; prefix matching works", () => {
    expect(ids("left join")).toEqual(["note:left-join"]);
    expect(ids("recur")).toEqual(["note:recursive-cte"]);
    expect(ids("left zzz")).toEqual([]);
  });
  it("synonyms: with → cte, joins → join, https → http, df → dataframe", () => {
    expect(ids("with")).toContain("note:cte");
    expect(ids("joins")).toEqual(expect.arrayContaining(["note:left-join", "map:joins"]));
    expect(ids("https")[0]).toBe("klib:api-http");
    expect(ids("df")).toEqual(["dataset:shop"]);
  });
  it("topic titles are searchable (meta field)", () => {
    expect(ids("recursive ctes")).toContain("note:recursive-cte");
  });
  it("normalises case, accents and punctuation", () => {
    expect(normalize("  Café — LEFT-JOIN!  ")).toBe("cafe left join");
    expect(ids("LEFT-JOIN")).toEqual(["note:left-join"]);
  });
});

describe("dedup and published only", () => {
  it("collapses duplicate ids and aliases of the same page; drops drafts", () => {
    const all = ids("");
    expect(all.filter((x) => x === "note:cte")).toHaveLength(1);
    expect(all).not.toContain("alias:cte");
    expect(all).not.toContain("draft:x");
    expect(searchLibrary(idx, "cte").hits.find((h) => h.entry.id === "note:cte")!.entry.title).toBe("CTE (WITH)");
  });
});

describe("highlighting", () => {
  it("marks matched word prefixes in the original text, merges overlaps", () => {
    const t = "Common Table Expressions (WITH)";
    const r = highlightRanges(t, ["comm", "with"]);
    expect(r.map(([s, x]) => t.slice(s, x))).toEqual(["Comm", "WITH"]);
    expect(highlightRanges("abc", [])).toEqual([]);
  });
  it("highlights synonyms too and returns ranges on hits", () => {
    const hit = searchLibrary(idx, "with").hits.find((h) => h.entry.id === "klib:sql-cte")!;
    const s = hit.entry.summary;
    expect(hit.highlight.summary.map(([a, b]) => s.slice(a, b))).toEqual(["CTE", "with", "WITH"]);
  });
  it("segments() splits text for <mark> rendering without losing characters", () => {
    const text = "LEFT JOIN keeps rows";
    const seg = segments(text, highlightRanges(text, ["join"]));
    expect(seg).toEqual([{ text: "LEFT ", mark: false }, { text: "JOIN", mark: true }, { text: " keeps rows", mark: false }]);
    expect(seg.map((x) => x.text).join("")).toBe(text);
    expect(segments("abc", [[5, 9]])).toEqual([{ text: "abc", mark: false }]);
  });
});

describe("filters and facets", () => {
  it("combines query with kind, subject and difficulty", () => {
    expect(ids("cte", { kind: "problem" })).toEqual(["vn:sql:q06"]);
    expect(ids("cte", { difficulty: "Advanced" })).toEqual(["note:recursive-cte"]);
    expect(ids("", { subject: "apis" })).toEqual(["klib:api-http"]);
    expect(ids("cte", { kind: "concept", difficulty: "Intermediate" })).toEqual(["note:cte", "klib:sql-cte"]);
  });
  it("each facet counts with the other filters applied", () => {
    const r = searchLibrary(idx, "cte", { kind: "concept" });
    expect(r.facets.kind.problem).toBe(1); // kind filter not applied to its own facet
    expect(r.facets.difficulty.Advanced).toBe(1);
    expect(r.facets.difficulty.Intermediate).toBe(2); // concept + note; q06 excluded by kind
    expect(r.total).toBe(3);
  });
  it("limit caps hits, not total", () => {
    const r = searchLibrary(idx, "", {}, { limit: 2 });
    expect(r.hits).toHaveLength(2);
    expect(r.total).toBe(8);
  });
});

describe("empty states", () => {
  it("empty index and empty query behave", () => {
    const none = buildSearchIndex([]);
    expect(searchLibrary(none, "cte").hits).toEqual([]);
    expect(searchLibrary(none, "").total).toBe(0);
    expect(searchLibrary(idx, "   ").terms).toEqual([]);
  });
  it("did you mean corrects a typo only when the correction finds something", () => {
    expect(didYouMean(idx, "recursve")).toBe("recursive");
    expect(didYouMean(idx, "cte")).toBeNull();
    expect(didYouMean(idx, "qqqqqqqq")).toBeNull();
  });
  it("live suggestions keep only queries with results", () => {
    expect(liveSuggestions(idx, ["cte", "kafka", "joins"])).toEqual(["cte", "joins"]);
  });
});
