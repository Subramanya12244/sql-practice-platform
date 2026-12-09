/**
 * The classic visualizer's view model (agent D): pure adapters from today's pipeline and from B/C's new pipeline types.
 * Fixtures are typed against lib/sqlviz/types.ts; ranges are computed from the SQL text, never typed in.
 */
import { describe, expect, it } from "vitest";
import type { Stage, Visualization } from "../site/lib/visualize";
import type { Structure } from "../site/lib/sqlAst";
import type { TeachCard } from "../site/lib/visual/classic/contract";
import type { ExecutionStage, LogicalClause, QueryAnalysis, QueryBlock, SourceRange, StageResult, StatementInfo } from "../site/lib/sqlviz/types";
import {
  correlatedFromCapture, cteGraphFromAnalysis, cteGraphFromLegacy, frameText, joinViewsFromLegacy, layoutCteGraph, legacyLabel, planRows,
  refusalFromAnalysis, timelineFromLegacy, timelineFromPipeline, treeFromAnalysis, treeFromLegacy, ERROR_TITLE,
} from "../site/lib/visual/classic/viewModel";

/* ───────── fixture: WITH a AS (…), b AS (… FROM a), unused AS (…) SELECT … FROM b WHERE x > (correlated scalar) ───────── */

const SQL = "WITH a AS (SELECT k, y FROM t), b AS (SELECT k, y AS x FROM a), unused AS (SELECT 1) SELECT k, x FROM b WHERE x > (SELECT AVG(y) FROM t t2 WHERE t2.k = b.k) ORDER BY x";
const at = (needle: string, from = 0): SourceRange => { const s = SQL.indexOf(needle, from); if (s < 0) throw new Error(needle); return { start: s, end: s + needle.length }; };
const ok: QueryBlock["support"] = { level: "full", reasons: [] };

function clause(blockId: string, kind: LogicalClause["kind"], text: string | null, logicalIndex: number, extra: Partial<LogicalClause> = {}): LogicalClause {
  return { kind, blockId, logicalIndex, textualIndex: logicalIndex, range: text ? at(text) : undefined, implicit: !text, subqueryIds: [], detail: { kind: "from", items: [] } as LogicalClause["detail"], support: ok, ...extra };
}

function block(id: string, kind: QueryBlock["kind"], text: string, outer: string, extra: Partial<QueryBlock> = {}): QueryBlock {
  return {
    id, kind, parentId: null, childIds: [], depth: 0, name: null, nameKey: null, range: at(text), outerRange: at(outer),
    context: { clause: "root", role: "root" }, shape: "select", clauses: [], fromItems: [], tablesRead: [], ctesRead: [], outerRefs: [], output: null, scopeId: id, support: ok, ...extra,
  };
}

const SUB = "SELECT AVG(y) FROM t t2 WHERE t2.k = b.k";
const MAIN = SQL.slice(SQL.indexOf("SELECT k, x"));
const blocks: Record<string, QueryBlock> = {
  main: block("main", "main", MAIN, MAIN, {
    childIds: ["sub1"],
    clauses: [clause("main", "from", "FROM b", 0), clause("main", "where", "WHERE x > (SELECT AVG(y) FROM t t2 WHERE t2.k = b.k)", 1, { subqueryIds: ["sub1"] }), clause("main", "select", "SELECT k, x", 2), clause("main", "order-by", "ORDER BY x", 3)],
  }),
  "cte:a": block("cte:a", "cte", "SELECT k, y FROM t", "a AS (SELECT k, y FROM t)", { name: "a", depth: 1, cte: { recursive: false, columnNames: null, materialized: "default", index: 0, usedBy: [], dataModifying: false } }),
  "cte:b": block("cte:b", "cte", "SELECT k, y AS x FROM a", "b AS (SELECT k, y AS x FROM a)", { name: "b", depth: 1 }),
  "cte:unused": block("cte:unused", "cte", "SELECT 1", "unused AS (SELECT 1)", { name: "unused", depth: 1 }),
  sub1: block("sub1", "subquery-scalar", SUB, `(${SUB})`, {
    parentId: "main", depth: 1, context: { clause: "where", role: "predicate" },
    outerRefs: [{ ref: { range: at("b.k", SQL.indexOf("t2.k")), text: "b.k", qualifier: "b", column: "k", blockId: "sub1", clause: "where", status: "resolved" }, providerBlockId: "main", providerAlias: "b", levelsUp: 1, certainty: "resolved" }],
  }),
};

const statement = (readOnly: boolean, reasons: StatementInfo["readOnly"]["reasons"] = [], kind: StatementInfo["kind"] = "with"): StatementInfo => ({ range: { start: 0, end: SQL.length }, kind, readOnly: { readOnly, reasons } });

const analysis: QueryAnalysis = {
  schemaVersion: 1, sql: SQL, key: SQL, backend: "libpg-query", status: "ok", statement: statement(true), statements: [statement(true)], rootId: "main", blocks,
  textualOrder: ["cte:a", "cte:b", "cte:unused", "main", "sub1"],
  graph: {
    nodes: Object.keys(blocks),
    edges: [
      { id: "e1", kind: "cte-ref", from: "cte:a", to: "cte:b", ranges: [] },
      { id: "e2", kind: "cte-ref", from: "cte:b", to: "main", ranges: [] },
      { id: "e3", kind: "correlation", from: "main", to: "sub1", ranges: [] },
    ],
    cteOrder: ["cte:a", "cte:b"], unusedCtes: ["cte:unused"], correlated: ["sub1"],
  },
  scopes: {}, columnRefs: [], features: [], fallbacks: [], volatile: [], diagnostics: [], tokens: [],
};

function stage(id: string, blockId: string, step: ExecutionStage["step"], title: string, extra: Partial<ExecutionStage> = {}): ExecutionStage {
  return { id, blockId, step, order: { logical: 0, textual: 0 }, inputs: [], outputRef: id, exec: { mode: "sql", sql: "SELECT 1", equivalence: null }, label: "executed", title, caps: { rows: 50, timeoutMs: 1000 }, ...extra };
}
const result = (stageId: string, value: number | null, extra: Partial<StageResult> = {}): StageResult => ({ stageId, status: "ok", columns: [], rows: [], rowCount: value === null ? null : { value, exact: true }, truncated: false, ...extra });

const stages: ExecutionStage[] = [
  stage("cte:a#from", "cte:a", "from", "FROM"),
  stage("cte:a#block-result", "cte:a", "block-result", "RESULT", { inputs: [{ kind: "stage", stageId: "cte:a#from" }] }),
  stage("cte:b#from", "cte:b", "from", "FROM"),
  stage("cte:b#block-result", "cte:b", "block-result", "RESULT"),
  stage("main#from", "main", "from", "FROM"),
  stage("main#where", "main", "where", "WHERE", { inputs: [{ kind: "stage", stageId: "main#from" }], range: at("WHERE x > (SELECT AVG(y) FROM t t2 WHERE t2.k = b.k)") }),
  stage("sub1#subquery-eval", "sub1", "subquery-eval", "PER ROW", { exec: { mode: "none", reason: { reason: { code: "empty" }, scope: "block", message: "Per-row values were not captured." } }, label: "illustrative" }),
  stage("main#order-by", "main", "order-by", "ORDER BY"),
];
const results: Record<string, StageResult> = {
  "cte:a#from": result("cte:a#from", 12), "cte:a#block-result": result("cte:a#block-result", 12),
  "cte:b#block-result": result("cte:b#block-result", 12),
  "main#from": result("main#from", 12), "main#where": result("main#where", 5, { rowCount: { value: 5, exact: false } }),
  "main#order-by": result("main#order-by", 0, { status: "error", error: { message: "boom" } }),
};

/* ───────────────────────────── tests ───────────────────────────── */

describe("timeline", () => {
  const legacyStage = (clause: Stage["clause"], extra: Partial<Stage> = {}): Stage => ({ clause, title: clause.toUpperCase(), explanation: "", ...extra });

  it("labels a UNION ALL step UNION ALL and a UNION step UNION (D-03)", () => {
    const setOp = (all: boolean) => ({ op: "union", all } as unknown as Stage["setOp"]);
    expect(legacyLabel(legacyStage("union", { setOp: setOp(true) }), "UNION")).toBe("UNION ALL");
    expect(legacyLabel(legacyStage("union", { setOp: setOp(false) }), "UNION")).toBe("UNION");
    expect(legacyLabel(legacyStage("where"), "WHERE")).toBe("WHERE");
  });

  it("legacy: copies counts and provenance, marks the error stage illustrative, never invents a count", () => {
    const viz = { parsed: {} as Visualization["parsed"], stages: [legacyStage("from", { rowsOut: 9, source: "executed" }), legacyStage("where"), { ...legacyStage("select"), title: ERROR_TITLE, error: "column z does not exist" }], final: { columns: [], rows: [], rowCount: 4 } } as Visualization;
    const cards = [{ label: "FROM", provenance: "executed", rowsOut: 9 }, { label: "WHERE", provenance: "parsed" }] as unknown as TeachCard[];
    const tl = timelineFromLegacy(viz, cards, (s) => (s.clause === "from" ? [0, 4] : undefined));
    expect(tl.items.map((i) => i.label)).toEqual(["FROM", "WHERE", "ERROR"]);
    expect(tl.items[0]).toMatchObject({ rowsOut: 9, source: "executed", range: [0, 4], exact: true });
    expect(tl.items[1].rowsOut).toBeUndefined();
    expect(tl.items[1].source).toBe("parsed");
    expect(tl.items[2]).toMatchObject({ source: "illustrative", error: true, reason: "column z does not exist" });
    expect(tl.groups).toEqual([{ blockId: "main", kind: "main", label: "main query", depth: 0, items: [0, 1, 2], rows: 4 }]);
  });

  it("pipeline: one item per stage in C's order, grouped by block, step count grows with the query (S7)", () => {
    const tl = timelineFromPipeline(analysis, stages, results);
    expect(tl.items).toHaveLength(stages.length);
    expect(tl.groups.map((g) => [g.label, g.items.length])).toEqual([["CTE a", 2], ["CTE b", 2], ["main query", 2], ["scalar subquery in WHERE", 1], ["main query", 1]]);
    const where = tl.items[5];
    expect(where).toMatchObject({ rowsIn: 12, rowsOut: 5, exact: false, source: "executed", range: [at("WHERE x").start, at("WHERE x").start + "WHERE x > (SELECT AVG(y) FROM t t2 WHERE t2.k = b.k)".length] });
    expect(tl.groups[0].rows).toBe(12);
  });

  it("pipeline: a stage that was not run, or failed, is downgraded to illustrative with C's reason", () => {
    const tl = timelineFromPipeline(analysis, stages, results);
    expect(tl.items[6]).toMatchObject({ source: "illustrative", reason: "Per-row values were not captured." });
    expect(tl.items[7]).toMatchObject({ source: "illustrative", reason: "boom", error: true });
    expect(tl.items[2].rowsOut).toBeUndefined(); // no result: no number
  });
});

describe("structure tree", () => {
  it("main first, then CTEs in dependency order then unused; clauses show the learner's own text; the subquery sits under its WHERE", () => {
    const tree = treeFromAnalysis(analysis, stages, results);
    expect(tree.map((n) => n.label)).toEqual(["main query", "CTE a", "CTE b", "CTE unused"]);
    const main = tree[0];
    expect(main.children.map((c) => c.label)).toEqual(["FROM", "WHERE", "SELECT", "ORDER BY"]);
    const where = main.children[1];
    expect(where.detail).toBe("WHERE x > (SELECT AVG(y) FROM t t2 WHERE t2.k = b.k)");
    expect(SQL.slice(...(where.range as [number, number]))).toBe(where.detail);
    expect(where.children[0]).toMatchObject({ id: "sub1", label: "scalar subquery in WHERE", outerRefs: ["b.k"], firstStage: 6 });
    expect(tree[1]).toMatchObject({ rows: 12, source: "executed", firstStage: 0 });
    expect(tree[3]).toMatchObject({ source: "parsed", firstStage: undefined, rows: undefined });
  });

  it("legacy tree: CTE counts are executed only when the host ran them", () => {
    const st = { source: "ast", statement: "SELECT", tables: [], joins: [], ctes: [{ name: "a", dependsOn: [] }, { name: "b", dependsOn: ["a"] }], branches: [], subqueries: 1, windows: [], volatile: [] } as unknown as Structure;
    const [, a, b] = treeFromLegacy(st, { ctes: { a: 7, b: "error" }, branches: [] });
    expect(a).toMatchObject({ label: "CTE a", rows: 7, source: "executed" });
    expect(b).toMatchObject({ label: "CTE b", detail: "reads a", source: "parsed" });
  });
});

describe("CTE dependency graph", () => {
  it("layers by longest path; the unused CTE is flagged; main reads b", () => {
    const g = cteGraphFromAnalysis(analysis, stages, results)!;
    const by = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
    expect(by["cte:a"]).toMatchObject({ layer: 0, rows: 12, source: "executed", unused: false });
    expect(by["cte:b"]).toMatchObject({ layer: 1, dependsOn: ["cte:a"] });
    expect(by.main).toMatchObject({ layer: 2, dependsOn: ["cte:b"], name: "main query" });
    expect(by["cte:unused"]).toMatchObject({ unused: true, layer: 0, row: 1, source: "parsed" });
  });

  it("layout is cycle-safe and ignores self-references", () => {
    const n = layoutCteGraph([{ id: "x", name: "x", dependsOn: ["x", "y"], recursive: true, unused: false, source: "parsed" }, { id: "y", name: "y", dependsOn: ["x"], recursive: false, unused: false, source: "parsed" }]);
    expect(n.map((x) => x.layer).every((l) => Number.isFinite(l))).toBe(true);
  });

  it("legacy graph keeps 'error' counts out of the numbers", () => {
    const st = { source: "ast", statement: "SELECT", tables: [{ name: "b" }], joins: [], ctes: [{ name: "a", dependsOn: [] }, { name: "b", dependsOn: ["a"] }], branches: [], subqueries: 0, windows: [], volatile: [] } as unknown as Structure;
    const g = cteGraphFromLegacy(st, { a: 3, b: "relation missing" })!;
    expect(g.nodes.map((n) => [n.name, n.layer, n.rows])).toEqual([["a", 0, 3], ["b", 1, undefined], ["main query", 2, undefined]]);
  });
});

describe("window frames", () => {
  it("spells out PostgreSQL's default frame, which differs with and without ORDER BY", () => {
    const frame = { mode: "range", start: { kind: "unbounded-preceding" }, end: { kind: "current-row" }, exclude: "no-others", source: "default" } as never;
    expect(frameText(frame, "", true)).toMatch(/RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW.*tie/);
    expect(frameText(frame, "", false)).toMatch(/whole partition/);
  });
  it("an explicit frame is shown as written", () => {
    const sql = "ROWS BETWEEN 2 PRECEDING AND CURRENT ROW";
    const frame = { mode: "rows", start: { kind: "preceding", offset: { range: { start: 13, end: 14 }, text: "2", key: "2" } }, end: { kind: "current-row" }, exclude: "no-others", source: "explicit" } as never;
    expect(frameText(frame, sql, true)).toBe("ROWS BETWEEN 2 PRECEDING AND CURRENT ROW");
  });
});

describe("plan ledger rows", () => {
  it("keeps loops, per-loop actual rows, SubPlan/InitPlan tags and CTE scans", () => {
    const rows = planRows({
      "Node Type": "Seq Scan", "Relation Name": "orders", Alias: "o", "Plan Rows": 830, "Actual Rows": 830, "Actual Loops": 1, Filter: "(freight > (SubPlan 1))",
      Plans: [
        { "Node Type": "Aggregate", "Subplan Name": "SubPlan 1", "Parent Relationship": "SubPlan", "Actual Rows": 1, "Actual Loops": 830, Plans: [{ "Node Type": "CTE Scan", "CTE Name": "totals", Alias: "t" }] },
      ],
    });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ depth: 0, label: "Seq Scan on orders o", detail: "(freight > (SubPlan 1))", estRows: 830, loops: 1 });
    expect(rows[1]).toMatchObject({ depth: 1, tag: "SubPlan 1", actualRowsPerLoop: 1, loops: 830 });
    expect(rows[2]).toMatchObject({ depth: 2, label: "CTE Scan on totals t" });
    expect(planRows(null)).toEqual([]);
  });
});

describe("refusal (honest fallback)", () => {
  it("read-only: no refusal", () => {
    expect(refusalFromAnalysis(analysis)).toBeNull();
  });
  it("DML is refused, from B's verdict, and the plan view stays available (estimates only)", () => {
    const st = statement(false, [{ code: "dml", detail: "UPDATE" }], "dml");
    const r = refusalFromAnalysis({ statement: st, statements: [st], status: "unsupported" })!;
    expect(r.message).toMatch(/changes data/);
    expect(r.message).toMatch(/nothing is executed/);
    expect(r.planAllowed).toBe(true);
  });
  it("a data-changing CTE and several statements are refused", () => {
    const st = statement(false, [{ code: "data-modifying-cte", detail: "DELETE in WITH" }]);
    expect(refusalFromAnalysis({ statement: st, statements: [st], status: "unsupported" })?.message).toMatch(/WITH clause that changes data/);
    const one = statement(true);
    expect(refusalFromAnalysis({ statement: one, statements: [one, one], status: "unsupported" })?.title).toBe("One statement at a time");
  });
});

describe("correlated per outer row (C's StageCapture.perOuterRow)", () => {
  it("one row per sampled outer row: the outer reference values, the inner result and the verdict", () => {
    const m = correlatedFromCapture({
      label: "executed", notes: ["first 5 outer rows only"],
      perOuterRow: [
        { outer: { "p.category_id": 1 }, verdict: true, value: { columns: [{ name: "avg" }], rows: [[37.98]], rowCount: 1 } },
        { outer: { "p.category_id": 2 }, verdict: null, value: { columns: [{ name: "avg" }], rows: [[null]], rowCount: 1 } },
        { outer: { "p.category_id": 9 }, error: "division by zero" },
      ],
    }, SUB, 77)!;
    expect(m.outerRefs).toEqual(["p.category_id"]);
    expect(m.rows[0]).toMatchObject({ bindings: [{ ref: "p.category_id", value: 1 }], inner: { columns: ["avg"], rows: [[37.98]], total: 1 }, verdict: "true" });
    expect(m.rows[1].verdict).toBe("null");
    expect(m.rows[2]).toMatchObject({ error: "division by zero", verdict: undefined });
    expect(m).toMatchObject({ selection: "first 5 outer rows only", outerTotal: 77, source: "executed" });
  });
  it("nothing captured: null, never a guess", () => {
    expect(correlatedFromCapture(undefined, SUB)).toBeNull();
    expect(correlatedFromCapture({ perOuterRow: [] }, SUB)).toBeNull();
  });
});

describe("join view", () => {
  it("LEFT JOIN keeps left unmatched rows, INNER keeps none; fan-out is detected from the counts", () => {
    const j = (kind: string, extra = {}) => ({ kind, left: "a", right: "b", on: "a.id = b.id", leftRows: 4, rightRows: 5, matchedPairs: 6, unmatchedLeft: 1, unmatchedRight: 0, resultRows: 7, ...extra });
    const st = { clause: "from", title: "", explanation: "", joins: [j("LEFT JOIN"), j("INNER JOIN", { matchedPairs: 3 })], source: "executed" } as unknown as Stage;
    const [left, inner] = joinViewsFromLegacy(st);
    expect(left).toMatchObject({ keepsLeft: true, keepsRight: false, fanOut: true, source: "executed" });
    expect(inner).toMatchObject({ keepsLeft: false, keepsRight: false, fanOut: false });
    expect(left.result).toBeUndefined(); // two joins: the step's sample is not one join's result
  });
});

describe("legacy statement reader (parse tree, until B's analyzeSql lands)", () => {
  it("reads kind, the read-only verdict and CTE ranges that include a body's final parenthesis", async () => {
    const { parseStatement } = await import("../site/lib/visual/classic/legacyParse");
    const sql = "WITH a AS (SELECT SUM(amount) AS total FROM t GROUP BY k), b AS (SELECT * FROM a WHERE total > (SELECT AVG(total) FROM a)) SELECT * FROM b";
    const r = (await parseStatement(sql))!;
    expect(r.statement.readOnly.readOnly).toBe(true);
    expect(r.ctes.map((c) => sql.slice(...c.bodyRange))).toEqual(["SELECT SUM(amount) AS total FROM t GROUP BY k", "SELECT * FROM a WHERE total > (SELECT AVG(total) FROM a)"]);
    expect(sql.slice(...r.mainRange)).toBe("SELECT * FROM b");
    const del = (await parseStatement("DELETE FROM orders WHERE order_id = 1"))!;
    expect(refusalFromAnalysis(del)?.planAllowed).toBe(true);
    const cte = (await parseStatement("WITH g AS (DELETE FROM orders RETURNING *) SELECT count(*) FROM g"))!;
    expect(cte.statement.readOnly.reasons[0].code).toBe("data-modifying-cte");
    const rec = (await parseStatement("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 5) SELECT * FROM n"))!;
    expect(rec.ctes[0].name).toBe("n");
    expect(await parseStatement("SELEC oops")).toBeNull();
  });
});

describe("editor caret to tree node", () => {
  it("picks the innermost block (not a clause) containing the offset", async () => {
    const { nodeAt } = await import("../site/lib/visual/classic/viewModel");
    const tree = treeFromAnalysis(analysis, stages, results);
    expect(nodeAt(tree, SQL.indexOf("t2.k"))?.id).toBe("sub1");
    expect(nodeAt(tree, SQL.indexOf("ORDER BY x"))?.id).toBe("main");
    expect(nodeAt(tree, SQL.indexOf("y AS x"))?.id).toBe("cte:b");
  });
});

describe("block and step names (lead review)", () => {
  it("branches are numbered and named after their first table; nested subqueries name their block; steps have short distinct labels", async () => {
    const { blockLabel, stepLabel } = await import("../site/lib/visual/classic/viewModel");
    const blocksX: Record<string, QueryBlock> = {
      main: block("main", "main", MAIN, MAIN, { childIds: ["s"] }),
      s: block("s", "setop", MAIN, MAIN, { parentId: "main", childIds: ["b0", "b1"], setOp: { op: "union", all: true, leftId: "b0", rightId: "b1" } }),
      b0: block("b0", "setop-branch", MAIN, MAIN, { parentId: "s", tablesRead: ["customers"] }),
      b1: block("b1", "setop-branch", MAIN, MAIN, { parentId: "s", tablesRead: ["suppliers"] }),
      q: block("q", "subquery-scalar", SUB, SUB, { parentId: "cte:b", context: { clause: "where", role: "predicate" } }),
      "cte:b": blocks["cte:b"],
    };
    const a = { blocks: blocksX };
    expect(blockLabel(a, "b0")).toBe("branch 1 · customers");
    expect(blockLabel(a, "b1")).toBe("branch 2 · suppliers");
    expect(blockLabel(a, "q")).toBe("scalar subquery in WHERE of CTE b");
    expect([stepLabel(a, { step: "setop", blockId: "s", title: "UNION ALL" }), stepLabel(a, { step: "block-result", blockId: "s", title: "UNION ALL" }), stepLabel(a, { step: "final", blockId: "main", title: "Result" }), stepLabel(a, { step: "from", blockId: "b0", title: "FROM · Set-operation input" })])
      .toEqual(["UNION ALL", "RESULT", "FINAL", "FROM"]);
  });
});
