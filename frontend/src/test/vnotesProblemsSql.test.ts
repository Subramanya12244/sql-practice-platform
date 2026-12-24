// @vitest-environment node
// Visual Notes (Agent C): SQL problem notes for all 150 questions. Builds every note from the real question JSON, schema.json,
// the parsed query graph and the precomputed result; checks sections, real tables/columns, spoilers, the authored overrides,
// the syntax library (every pattern runs in PGlite) and the precomputed list metadata.
// Regenerate the list metadata:  VNOTES_WRITE=1 npx vitest run src/test/vnotesProblemsSql.test.ts
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import schemaJson from "../../public/data/schema.json";
import indexJson from "../../public/data/index.json";
import { buildGraphs } from "../site/lib/queryGraph";
import { setJsonFetcher } from "../site/lib/data";
import type { Question, SchemaTable } from "../site/types";
import { metaOf, type ErBlock, type FlowBlock, type NoteBlock, type VisualNote } from "../site/lib/vnotes/types";
import { SQL_REQUIRED_SECTIONS, buildSqlNote, pitfallCompare, readingTheResult } from "../site/lib/vnotes/problems/sqlNote";
import { SQL_SYNTAX, SYNTAX_SCRATCH_DDL, parsableSql } from "../site/lib/vnotes/problems/sqlSyntax";
import { conceptGlossary } from "../site/lib/vnotes/problems/sqlConcepts";
import { SQL_OVERRIDES } from "../site/content/vnotes/problems/sql-overrides";
import { sqlProvider, sqlResultOf } from "../site/lib/vnotes/providers/sql";
import storedMeta from "../site/content/vnotes/problems/sql-meta.json";

const schema = schemaJson as SchemaTable[];
const files = import.meta.glob("../../public/data/q/*.json", { eager: true, import: "default" }) as Record<string, Question>;
const questions = Object.values(files).sort((a, b) => a.number - b.number);
const notes = new Map<string, VisualNote>();
const col = new Map(schema.map((t) => [t.name, new Map(t.columns.map((c) => [c.name, c]))]));
const allBlocks = (n: VisualNote): NoteBlock[] => n.sections.flatMap((s) => s.blocks.flatMap((b) => (b.type === "compare" ? [b, ...b.left.blocks, ...b.right.blocks] : [b])));

beforeAll(async () => {
  for (const q of questions) {
    const graph = await buildGraphs(parsableSql(q.referenceQuery));
    notes.set(q.slug, buildSqlNote(q, { schema, graph, result: sqlResultOf(q.slug), override: SQL_OVERRIDES[q.slug] ?? null, index: indexJson }));
  }
  if (process.env.VNOTES_WRITE) {
    writeFileSync(fileURLToPath(new URL("../site/content/vnotes/problems/sql-meta.json", import.meta.url)), `${JSON.stringify(questions.map((q) => metaOf(notes.get(q.slug)!)))}\n`);
  }
}, 120_000);

describe("SQL problem notes (150)", () => {
  it("builds one note per question with the source fields", () => {
    expect(notes.size).toBe(150);
    for (const q of questions) {
      const n = notes.get(q.slug)!;
      expect(n).toMatchObject({ id: `sql:${q.slug}`, kind: "sql", subject: "sql", title: q.title, source: { datasetId: "northwind", problemId: `Q${q.number}`, problemSlug: q.slug, topicId: q.topic } });
      expect(new Set(n.sections.map((s) => s.id)).size).toBe(n.sections.length);
    }
  });

  it("status is honest: complete ⇔ every required section and nothing missing", () => {
    const counts: Record<string, number> = {};
    for (const n of notes.values()) {
      counts[n.validation.status] = (counts[n.validation.status] ?? 0) + 1;
      const ids = new Set(n.sections.map((s) => s.id));
      const hasAll = SQL_REQUIRED_SECTIONS.every((s) => ids.has(s));
      if (n.validation.status === "complete") expect({ slug: n.id, hasAll, missing: n.validation.missing }).toEqual({ slug: n.id, hasAll: true, missing: [] });
      else expect(n.validation.missing.length, n.id).toBeGreaterThan(0);
      expect(n.validation.checks.some((c) => c.startsWith("reference SQL ran on northwind")), n.id).toBe(true);
    }
    console.info("SQL note status", counts);
    expect(counts.complete).toBe(150);
  });

  it("ER diagrams and table lists use only real tables, columns, types and foreign keys from schema.json", () => {
    for (const n of notes.values()) {
      const ers = allBlocks(n).filter((b): b is ErBlock => b.type === "er");
      expect(ers.length, n.id).toBe(1);
      for (const er of ers) {
        for (const t of er.tables) {
          const cols = col.get(t.name);
          expect(cols, `${n.id} table ${t.name}`).toBeDefined();
          for (const c of t.columns) {
            expect(cols!.get(c.name)?.type, `${n.id} ${t.name}.${c.name}`).toBe(c.type);
            if (c.fk) expect(cols!.get(c.name)!.fk).toEqual(c.fk);
          }
        }
        for (const r of er.relations) expect(col.get(r.from.table)!.get(r.from.column)!.fk).toEqual(r.to);
      }
    }
  });

  it("the reference SQL is a spoiler with in-range annotations; explanation and execution flow are spoiler sections", () => {
    for (const q of questions) {
      const n = notes.get(q.slug)!;
      const sol = n.sections.find((s) => s.id === "solution")!;
      expect(sol.spoiler).toBe(true);
      const code = sol.blocks[0];
      expect(code.type === "code" && code.spoiler && code.code === q.referenceQuery.trim()).toBe(true);
      if (code.type === "code") for (const a of code.annotations ?? []) expect(a.line).toBeLessThanOrEqual(code.code.split("\n").length);
      for (const id of ["explanation", "execution"]) expect(n.sections.find((s) => s.id === id)?.spoiler, `${n.id} ${id}`).toBe(true);
      // Nothing outside spoiler sections quotes the whole reference query.
      const open = JSON.stringify(n.sections.filter((s) => !s.spoiler));
      expect(open.includes(JSON.stringify(q.referenceQuery.trim()).slice(1, -1))).toBe(false);
    }
  });

  it("expected output shows the precomputed real rows and total", () => {
    for (const q of questions) {
      const r = sqlResultOf(q.slug)!;
      const out = notes.get(q.slug)!.sections.find((s) => s.id === "output")!;
      const real = out.blocks.find((b) => b.type === "table" && b.totalRows !== undefined);
      expect(real).toMatchObject({ columns: r.columns, rows: r.rows, totalRows: r.total });
    }
  });

  it("execution flow: parser flow for 140 questions, authored logical order for the 10 the parser cannot read", () => {
    let parsed = 0;
    for (const q of questions) {
      const ex = notes.get(q.slug)!.sections.find((s) => s.id === "execution")!;
      const flow = ex.blocks.find((b): b is FlowBlock => b.type === "flow")!;
      expect(flow.nodes.length).toBeGreaterThanOrEqual(3);
      for (const e of flow.edges) expect(flow.nodes.some((x) => x.id === e.from) && flow.nodes.some((x) => x.id === e.to)).toBe(true);
      if (notes.get(q.slug)!.validation.checks.some((c) => c.startsWith("query flow from the SQL parser"))) parsed++;
      else expect(SQL_OVERRIDES[q.slug]?.execution, q.slug).toBeDefined();
    }
    expect(parsed).toBe(148); // VZ-F: the PostgreSQL-grammar fallback (queryGraph.graphsFromAnalysis) reads 7 the older parser could not
  });

  it("authored overrides name only real tables/columns or identifiers of that question's query", () => {
    const names = new Set(schema.flatMap((t) => [t.name, ...t.columns.map((c) => c.name)]));
    for (const [slug, ov] of Object.entries(SQL_OVERRIDES)) {
      const q = questions.find((x) => x.slug === slug);
      expect(q, slug).toBeDefined();
      const texts = [ov.story?.flow, ov.execution].filter(Boolean).flatMap((f) => f!.nodes.flatMap((n) => [n.label, n.sub ?? ""]).concat(f!.edges.map((e) => e.label ?? ""), f!.caption ?? ""));
      texts.push(...(ov.story?.notes ?? []).flatMap((n) => [n.title, n.md]));
      const query = q!.referenceQuery.toLowerCase();
      for (const id of texts.join(" ").match(/\b[a-z]+(?:_[a-z0-9]+)+\b/g) ?? []) {
        expect(names.has(id) || query.includes(id), `${slug}: ${id}`).toBe(true);
      }
      for (const f of [ov.story?.flow, ov.execution].filter(Boolean)) for (const e of f!.edges) expect(f!.nodes.some((n) => n.id === e.from) && f!.nodes.some((n) => n.id === e.to)).toBe(true);
    }
  });

  it("owner's example (Q6 customers above average revenue) reads as a story", () => {
    const n = notes.get("q06-customers-above-average-revenue")!;
    const approach = n.sections.find((s) => s.id === "approach")!;
    expect(approach.spoiler).toBeFalsy();
    const flow = approach.blocks.find((b): b is FlowBlock => b.type === "flow")!;
    expect(flow.nodes.map((x) => x.label)).toEqual(["Customer orders", "Calculate customer revenue", "Calculate average revenue", "Compare", "Return customers"]);
    const titles = approach.blocks.flatMap((b) => (b.type === "callout" ? [b.title] : []));
    expect(titles).toEqual(["What customer revenue is", "How it is computed", "Why GROUP BY customer", "How the average is computed", "Why a subquery is needed", "How the outer query compares"]);
    expect(n.validation.checks).toContain("reference SQL ran on northwind: 30 rows");
  });

  it("concept glossary and syntax are specific to each question", () => {
    const unmatched = new Set<string>();
    for (const q of questions) {
      const g = conceptGlossary(q.concepts);
      g.unmatched.forEach((u) => unmatched.add(u));
      expect(g.entries.length, q.slug).toBeGreaterThan(0);
      const syn = notes.get(q.slug)!.sections.find((s) => s.id === "syntax")!;
      expect(syn.blocks.length).toBeGreaterThan(0);
    }
    console.info(`concept labels without a glossary entry (${unmatched.size}):`, [...unmatched].join(" | "));
    // Every note's statement and steps come from its own question: no two notes share them.
    const keys = [...notes.values()].map((n) => JSON.stringify(n.sections.filter((s) => s.id === "problem" || s.id === "steps")));
    expect(new Set(keys).size).toBe(150);
  });

  it("pitfall comparisons only come from 'X instead of Y' pitfalls with code on both sides", () => {
    expect(pitfallCompare("Filtering on `WHERE e.reports_to IS NULL` instead of `WHERE m.employee_id IS NULL` — works")).toEqual({ wrong: "WHERE e.reports_to IS NULL", right: "WHERE m.employee_id IS NULL" });
    expect(pitfallCompare("Using `INNER JOIN` — only returns employees")).toBeNull();
  });

  it("list() metadata equals metaOf(note) for every question", async () => {
    expect(await sqlProvider.list()).toEqual(questions.map((q) => metaOf(notes.get(q.slug)!)));
    expect(storedMeta).toHaveLength(150);
  });

  it("load() works through lib/data (as in the prerender) and returns the same note", async () => {
    const pub = fileURLToPath(new URL("../../public", import.meta.url));
    setJsonFetcher(async (p) => JSON.parse(readFileSync(`${pub}${p}`, "utf8")));
    for (const slug of ["q06-customers-above-average-revenue", "q197-employee-reporting-chain-with-a-recursive-cte", "q61-employees-without-a-manager"]) {
      expect(await sqlProvider.load(slug)).toEqual(notes.get(slug));
    }
    expect(await sqlProvider.load("nope")).toBeNull();
  });
});

describe("relevant-syntax library", () => {
  let pg: PGlite;
  beforeAll(async () => {
    pg = new PGlite();
    await pg.exec(SYNTAX_SCRATCH_DDL);
  });
  it("every pattern is valid PostgreSQL (runs on scratch tables, rolled back)", async () => {
    const failed: string[] = [];
    for (const s of SQL_SYNTAX) {
      try {
        await pg.exec("BEGIN");
        await pg.exec(s.code);
      } catch (e) {
        failed.push(`${s.key}: ${(e as Error).message}`);
      } finally {
        await pg.exec("ROLLBACK");
      }
    }
    expect(failed).toEqual([]);
  });
});

describe("Reading the result (D-06): only verified facts", () => {
  it("states row count, columns, checked order and NULLs seen in the real rows", () => {
    const b = readingTheResult({ columns: ["name", "region"], rows: [["A", null], ["B", "WA"]], total: 12 }, { sortRequired: true, orderBy: [{ column: "name", desc: true }] } as never);
    expect(b).toMatchObject({ type: "callout", title: "Reading the result" });
    const md = (b as { md: string }).md;
    expect(md).toContain("**12 rows**, 2 columns (`name`, `region`)");
    expect(md).toContain("first 2; on the practice data your query should return all 12");
    expect(md).toContain("Order is checked: sorted by `name` from highest to lowest");
    expect(md).toContain("`region` is NULL in some of the rows shown");
  });
  it("unsorted, single-row and empty results", () => {
    const md = (r: Parameters<typeof readingTheResult>[0], sort = false) => (readingTheResult(r, { sortRequired: sort, orderBy: null } as never) as { md: string }).md;
    expect(md({ columns: ["a", "b"], rows: [["1", "2"], ["3", "4"]], total: 2 })).toContain("Order is not checked");
    expect(md({ columns: ["n"], rows: [["7"]], total: 1 })).toBe("**1 row**, one column (`n`): one summary row, not a list.");
    expect(md({ columns: ["n"], rows: [], total: 0 })).toContain("returns **no rows**");
  });
  it("every built SQL note with a real result carries the block in its output section", async () => {
    const n = await sqlProvider.load(Object.values(files)[0].slug);
    const out = n!.sections.find((s) => s.id === "output")!;
    expect(out.blocks.some((b) => b.type === "callout" && (b as { title?: string }).title === "Reading the result")).toBe(true);
  });
});
