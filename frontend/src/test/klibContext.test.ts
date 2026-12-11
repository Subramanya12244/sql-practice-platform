// Contextual concept-note links (agent E): build, ranking (note 3 > topic 2 > tag 1), top 4, page keys, nothing when irrelevant.
import { describe, expect, it } from "vitest";
import type { ConceptNote, LibraryEntry } from "../site/lib/klib/types";
import type { PageData } from "../site/types";
import { buildContextIndex, normalizeTag, pageKeys, resolveRelated, type KlibContextIndex } from "../site/lib/klib/context";
import cte from "../site/content/klib/sql/sql-cte";

const note = (id: string, over: Partial<ConceptNote> = {}): ConceptNote => ({ ...cte, id, title: id, topics: [], tags: [], covers: undefined, status: "published", ...over });

const NOTES: ConceptNote[] = [
  cte,
  note("sql-window-functions", { title: "Window functions", topics: ["sql-window-functions"], covers: { learningTopics: ["window-functions"], notes: ["window-functions-intro"], tags: ["RANK"] } }),
  note("sql-joins", { title: "Joins", topics: ["sql-joins"], covers: { tags: ["INNER JOIN", "LEFT JOIN"] } }),
  note("api-http", { subject: "apis", title: "HTTP fundamentals", topics: ["api-http-fundamentals"], covers: { tags: ["http", "headers"] } }),
  note("api-pagination", { subject: "apis", title: "Pagination", topics: ["api-pagination"], covers: { tags: ["pagination"] } }),
  note("sql-draft", { status: "draft", covers: { notes: ["cte"] } }),
];
const ENTRIES: LibraryEntry[] = [{
  id: "tool:api", kind: "visual", title: "API studio", subject: "apis", topics: [], category: "Interactive tools", summary: "", keywords: ["http", "pagination", "retry"],
  tags: ["interactive"], prerequisites: [], related: [], source: { type: "visual-tool", ref: "api", href: "/visual/api" }, status: "published",
}, {
  id: "note:cte", kind: "concept", title: "CTE", subject: "sql", topics: ["sql-ctes"], category: "", summary: "", keywords: [], tags: [], prerequisites: [], related: [],
  source: { type: "theory-note", ref: "cte", href: "/notes/cte" }, status: "published",
}];
const IDX: KlibContextIndex = buildContextIndex(NOTES, ENTRIES);

describe("buildContextIndex", () => {
  it("lists published concept notes only, sorted, with hrefs and covers; entry keys for tools only", () => {
    expect(IDX.concepts.map((c) => c.id)).toEqual(["klib:api-http", "klib:api-pagination", "klib:sql-cte", "klib:sql-joins", "klib:sql-window-functions"]);
    expect(IDX.concepts.find((c) => c.id === "klib:sql-cte")).toMatchObject({ href: "/knowledge-library/sql/sql-cte", covers: { notes: ["cte", "multiple-ctes", "cte-vs-subquery"] } });
    expect(Object.keys(IDX.entryKeys)).toEqual(["tool:api"]);
    expect(JSON.stringify(IDX).length).toBeLessThan(10_000);
  });
});

describe("resolveRelated", () => {
  it("note slug 3 > topic 2 > tag 1; sums; top 4; stable title tie-break", () => {
    const r = resolveRelated(IDX, { notes: ["window-functions-intro"], learningTopics: ["sql:cte"], tags: ["inner join (multi-table)"] });
    expect(r.map((x) => x.id)).toEqual(["klib:sql-window-functions", "klib:sql-cte", "klib:sql-joins"]);
    expect(resolveRelated(IDX, { tags: ["http", "headers", "pagination"] }).map((x) => x.id)).toEqual(["klib:api-http", "klib:api-pagination"]);
    expect(resolveRelated(IDX, { tags: ["http", "pagination", "rank", "inner join", "cte"] }, 4)).toHaveLength(4);
  });
  it("returns nothing when nothing relates, or the index is missing", () => {
    expect(resolveRelated(IDX, { notes: ["excel-pivots"], tags: ["vlookup"] })).toEqual([]);
    expect(resolveRelated(null, { notes: ["cte"] })).toEqual([]);
  });
  it("normalizes tags on both sides", () => {
    expect(normalizeTag("INNER JOIN (multi-table)")).toBe("inner join");
    expect(normalizeTag("Status codes")).toBe("status code");
    expect(normalizeTag("CTEs")).toBe("cte");
    expect(normalizeTag("class")).toBe("class");
  });
});

describe("pageKeys", () => {
  const base = { index: [], topics: [] } as unknown as PageData;
  it("SQL question: its notes, topic and concepts → sql-cte for q06", () => {
    const data = { ...base, question: { topic: "cte", concepts: ["CTE", "AVG"] }, notes: [{ slug: "cte" }] } as unknown as PageData;
    const keys = pageKeys("/questions/q06-customers-above-average-revenue", data, IDX)!;
    expect(keys.page.learningTopics).toEqual(["cte", "sql:cte"]);
    expect(resolveRelated(IDX, keys.page)[0].id).toBe("klib:sql-cte");
  });
  it("/visual/api uses the tool entry's keys; unknown tools have no slot", () => {
    expect(resolveRelated(IDX, pageKeys("/visual/api", base, IDX)!.page).map((x) => x.id)).toEqual(["klib:api-http", "klib:api-pagination"]);
    expect(pageKeys("/visual/charts", base, IDX)).toBeNull();
  });
  it("/data-engineering: one slot per track keyed by track id", () => {
    const keys = pageKeys("/data-engineering", base, IDX)!;
    expect(Object.keys(keys)).toEqual(expect.arrayContaining(["etl", "spark", "airflow"]));
    expect(keys.etl.notes!.length).toBeGreaterThan(3);
  });
  it("pages without a slot", () => {
    expect(pageKeys("/questions", base, IDX)).toBeNull();
    expect(pageKeys("/", base, IDX)).toBeNull();
  });
});
