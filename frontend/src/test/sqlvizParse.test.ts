// @vitest-environment node
/**
 * Agent B's analyzer (src/site/lib/sqlviz): block model details, read-only verdicts, the real question corpus, cache.
 * F_CASES structure (CP2) is checked here in short form; the complete per-case check is F's src/test/sqlvizCasesAnalyze.test.ts.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeSql, peekAnalysis, statementAt } from "../site/lib/sqlviz";
import type { ClauseDetail, QueryAnalysis, QueryBlock } from "../site/lib/sqlviz/types";
import { CASES, STRUCTURE } from "./sqlvizCases.data";

const blocksOf = (a: QueryAnalysis) => Object.values(a.blocks) as QueryBlock[];
const slice = (sql: string, r?: { start: number; end: number }) => (r ? sql.slice(r.start, r.end) : null);
function detail<K extends ClauseDetail["kind"]>(b: QueryBlock, kind: K): Extract<ClauseDetail, { kind: K }> {
  const c = b.clauses.find((x) => x.detail.kind === kind);
  expect(c, `${b.id} has a ${kind} clause`).toBeTruthy();
  return c!.detail as Extract<ClauseDetail, { kind: K }>;
}

describe("sqlviz parse: F_CASES structure (CP2, short form)", () => {
  for (const c of CASES) {
    const want = STRUCTURE[c.id];
    it(`${c.id} ${c.title}`, async () => {
      const a = await analyzeSql(c.sql);
      expect(a.backend).toBe("libpg-query");
      expect(want.status).toContain(a.status);
      if (want.errorAt !== undefined) {
        const d = a.diagnostics.find((x) => x.severity === "error" && x.source === "syntax");
        expect(Math.abs(d!.range.start - want.errorAt)).toBeLessThanOrEqual(1);
        return;
      }
      for (const b of blocksOf(a)) {
        expect(b.range.end).toBeLessThanOrEqual(c.sql.length);
        for (const cl of b.clauses) if (cl.range) expect(cl.range.end).toBeLessThanOrEqual(c.sql.length);
      }
      if (want.kinds) {
        const counts: Record<string, number> = {};
        for (const b of blocksOf(a)) if (b.kind !== "main") counts[b.kind] = (counts[b.kind] ?? 0) + 1;
        expect(counts).toEqual(want.kinds);
      }
      if (want.correlated !== undefined) expect(a.graph.correlated.length).toBe(want.correlated);
      if (want.features) for (const f of want.features) expect(a.features.map((u) => u.feature)).toContain(f);
    });
  }
});

describe("sqlviz parse: block model details", () => {
  it("GROUP BY ordinal resolves to the select item; clause ranges slice the text; logical order differs from textual", async () => {
    const sql = "SELECT customer_id AS c, COUNT(*) FROM orders GROUP BY 1 ORDER BY 2 DESC";
    const a = await analyzeSql(sql);
    const main = a.blocks[a.rootId!];
    const g = detail(main, "group-by");
    expect(g.keys[0]).toMatchObject({ via: "ordinal", selectItemIndex: 0 });
    expect(g.keys[0].resolvedExpr?.text).toBe("customer_id");
    expect(main.clauses.map((x) => x.kind)).toEqual(["from", "group-by", "select", "order-by"]);
    expect(main.clauses.map((x) => slice(sql, x.range))).toEqual(["FROM orders", "GROUP BY 1", "SELECT customer_id AS c, COUNT(*)", "ORDER BY 2 DESC"]);
    expect(main.clauses.find((x) => x.kind === "select")!.textualIndex).toBe(0);
  });

  it("GROUP BY alias: resolved when no input column has the name; candidate only when columns are unknown", async () => {
    const sql = "SELECT customer_id AS c, COUNT(*) FROM orders GROUP BY c";
    const schema = { version: "t1", tables: [{ name: "orders", columns: [{ name: "customer_id", type: "text" }, { name: "order_id", type: "integer" }] }] };
    const known = await analyzeSql(sql, { schema });
    const k = detail(known.blocks.main, "group-by").keys[0];
    expect(k).toMatchObject({ via: "alias", selectItemIndex: 0 });
    expect(k.resolvedExpr?.text).toBe("customer_id");
    expect(known.columnRefs.find((r) => r.clause === "group-by")?.status).toBe("output-alias");
    // No schema: cannot prove there is no input column "c". Not resolved; the alias is offered as a candidate.
    const noSchema = await analyzeSql(sql);
    const u = detail(noSchema.blocks.main, "group-by").keys[0];
    expect([u.via, u.resolvedExpr]).toEqual([undefined, undefined]);
    expect(u.aliasCandidate?.selectItemIndex).toBe(0);
    expect(u.aliasCandidate?.expr.text).toBe("customer_id");
    expect(noSchema.columnRefs.find((r) => r.clause === "group-by" && r.column === "c")?.status).toBe("unchecked");
  });

  it("GROUP BY name that is also an input column groups by the input column (PostgreSQL rule)", async () => {
    const schema = { version: "t2", tables: [{ name: "customers", columns: [{ name: "country", type: "text" }, { name: "city", type: "text" }] }] };
    const a = await analyzeSql("SELECT country AS city, COUNT(*) FROM customers GROUP BY city", { schema });
    const k = detail(a.blocks.main, "group-by").keys[0];
    expect([k.via, k.resolvedExpr?.text, k.selectItemIndex, k.aliasCandidate]).toEqual(["input", "city", undefined, undefined]);
    const ref = a.columnRefs.find((r) => r.clause === "group-by");
    expect([ref?.status, ref?.resolved?.column]).toEqual(["resolved", "city"]);
  });

  it("GROUP BY name in two input relations: ambiguous, not resolved (PostgreSQL rejects it)", async () => {
    const schema = { version: "t5", tables: [{ name: "customers", columns: [{ name: "city", type: "text" }, { name: "customer_id", type: "text" }] }, { name: "suppliers", columns: [{ name: "city", type: "text" }, { name: "supplier_id", type: "integer" }] }] };
    const a = await analyzeSql("SELECT c.city AS city, COUNT(*) FROM customers c JOIN suppliers s ON s.city = c.city GROUP BY city", { schema });
    const k = detail(a.blocks.main, "group-by").keys[0];
    expect([k.via, k.resolvedExpr, k.aliasCandidate]).toEqual([undefined, undefined, undefined]);
    const ref = a.columnRefs.find((r) => r.clause === "group-by");
    expect(ref?.status).toBe("ambiguous");
    expect(ref?.candidates?.map((c) => c.relationAlias).sort()).toEqual(["c", "s"]);
  });

  it("GROUP BY alias wins over an outer column of the same name", async () => {
    const schema = { version: "t3", tables: [{ name: "orders", columns: [{ name: "customer_id", type: "text" }, { name: "freight", type: "numeric" }] }, { name: "customers", columns: [{ name: "customer_id", type: "text" }, { name: "region", type: "text" }] }] };
    const sql = "SELECT * FROM customers c WHERE EXISTS (SELECT freight AS region FROM orders o WHERE o.customer_id = c.customer_id GROUP BY region)";
    const a = await analyzeSql(sql, { schema });
    const sub = blocksOf(a).find((b) => b.kind === "subquery-exists")!;
    expect(detail(sub, "group-by").keys[0]).toMatchObject({ via: "alias", selectItemIndex: 0 });
    expect(sub.outerRefs.map((o) => o.ref.text)).toEqual(["c.customer_id"]);
    // Inside an expression the name is not the alias: lower(region) reads the outer customers.region.
    const b = await analyzeSql(sql.replace("GROUP BY region", "GROUP BY lower(region)"), { schema });
    const sub2 = blocksOf(b).find((x) => x.kind === "subquery-exists")!;
    expect(sub2.outerRefs.map((o) => o.ref.text).sort()).toEqual(["c.customer_id", "region"]);
  });

  it("ORDER BY: a bare name may be an output alias; inside an expression it may not", async () => {
    const schema = { version: "t4", tables: [{ name: "orders", columns: [{ name: "customer_id", type: "text" }] }] };
    const bare = await analyzeSql("SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id ORDER BY n", { schema });
    expect(bare.columnRefs.find((r) => r.clause === "order-by")?.status).toBe("output-alias");
    const expr = await analyzeSql("SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id ORDER BY n + 1", { schema });
    expect(expr.columnRefs.find((r) => r.clause === "order-by")?.status).toBe("unknown-column");
  });

  it("window specs: partition, order, explicit frame, named window expanded, default frame labelled", async () => {
    const sql = "SELECT SUM(salary) OVER (PARTITION BY dept ORDER BY hired ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS s, RANK() OVER w FROM employees WINDOW w AS (PARTITION BY dept ORDER BY salary DESC)";
    const w = detail((await analyzeSql(sql)).blocks.main, "window");
    expect(w.calls).toHaveLength(2);
    const [sum, rank] = w.calls;
    expect(sum.spec.partitionBy.map((e) => e.text)).toEqual(["dept"]);
    expect(sum.spec.orderBy.map((k) => k.expr.text)).toEqual(["hired"]);
    expect(sum.spec.frame).toMatchObject({ source: "explicit", mode: "rows", start: { kind: "preceding" }, end: { kind: "current-row" } });
    expect(rank.spec.baseName).toBe("w");
    expect(rank.spec.partitionBy.map((e) => e.text)).toEqual(["dept"]);
    expect(rank.spec.orderBy.map((k) => [k.expr.text, k.direction])).toEqual([["salary", "desc"]]);
    expect(rank.spec.frame).toMatchObject({ source: "default", mode: "range", start: { kind: "unbounded-preceding" }, end: { kind: "current-row" } });
    expect(w.named.map((n) => n.name)).toEqual(["w"]);
  });

  it("DISTINCT ON keys are their own clause", async () => {
    const sql = "SELECT DISTINCT ON (customer_id) customer_id, order_date FROM orders ORDER BY customer_id, order_date DESC";
    const main = (await analyzeSql(sql)).blocks.main;
    expect(detail(main, "distinct-on").keys.map((k) => k.text)).toEqual(["customer_id"]);
    expect(main.clauses.some((c) => c.kind === "distinct")).toBe(false);
  });

  it("subquery kinds: ALL/ANY with operator, NOT EXISTS negated, IN, scalar; correlation with outer refs", async () => {
    const sql = "SELECT * FROM products p WHERE price > ALL (SELECT price FROM products q WHERE q.category_id = p.category_id) AND supplier_id = ANY (SELECT supplier_id FROM suppliers) AND NOT EXISTS (SELECT 1 FROM order_details d WHERE d.product_id = p.product_id) AND category_id IN (SELECT category_id FROM categories) AND price > (SELECT AVG(price) FROM products)";
    const a = await analyzeSql(sql);
    const subs = blocksOf(a).filter((b) => b.parentId === "main");
    expect(subs.map((b) => [b.kind, b.predicate?.negated, b.predicate?.operator ?? null, b.predicate?.quantifier ?? null])).toEqual([
      ["subquery-any", false, ">", "all"], ["subquery-any", false, "=", "any"], ["subquery-exists", true, null, null], ["subquery-in", false, null, null], ["subquery-scalar", false, null, null],
    ]);
    expect(slice(sql, subs[2].outerRange)).toMatch(/^NOT EXISTS \(/);
    expect(subs[0].outerRefs.map((o) => [o.ref.text, o.providerBlockId, o.levelsUp])).toEqual([["p.category_id", "main", 1]]);
    expect(subs[2].outerRefs.map((o) => o.ref.text)).toEqual(["p.product_id"]);
    expect(a.graph.correlated.sort()).toEqual([subs[0].id, subs[2].id].sort());
  });

  it("LATERAL block sees the items to its left (outer ref to c)", async () => {
    const sql = "SELECT c.customer_id, t.order_id FROM customers c CROSS JOIN LATERAL (SELECT o.order_id FROM orders o WHERE o.customer_id = c.customer_id LIMIT 1) t";
    const a = await analyzeSql(sql);
    const lat = blocksOf(a).find((b) => b.kind === "lateral")!;
    expect(lat.outerRefs.map((o) => [o.ref.text, o.providerAlias])).toEqual([["c.customer_id", "c"]]);
    expect(a.graph.edges.some((e) => e.kind === "lateral-ref")).toBe(true);
  });

  it("set operation: branches in order, trailing ORDER BY/LIMIT on the whole set", async () => {
    const sql = "SELECT city FROM customers UNION SELECT city FROM suppliers ORDER BY city LIMIT 5";
    const a = await analyzeSql(sql);
    const main = a.blocks.main;
    expect(main.shape).toBe("setop");
    expect(main.clauses.map((c) => [c.kind, slice(sql, c.range)])).toEqual([["setop", "SELECT city FROM customers UNION SELECT city FROM suppliers"], ["order-by", "ORDER BY city"], ["limit", "LIMIT 5"]]);
    const node = blocksOf(a).find((b) => b.kind === "setop")!;
    expect(node.setOp).toMatchObject({ op: "union", all: false });
    expect(slice(sql, node.setOp!.keywordRange)).toBe("UNION");
    expect([slice(sql, a.blocks[node.setOp!.leftId].range), slice(sql, a.blocks[node.setOp!.rightId].range)]).toEqual(["SELECT city FROM customers", "SELECT city FROM suppliers"]);
  });

  it("recursive CTE: anchor and step, self reference edge", async () => {
    const sql = "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5) SELECT i FROM n";
    const a = await analyzeSql(sql);
    const cte = a.blocks["cte:n"];
    expect(cte.cte).toMatchObject({ recursive: true, columnNames: ["i"] });
    expect(cte.setOp).toMatchObject({ op: "union", all: true });
    expect(slice(sql, a.blocks[cte.setOp!.leftId].range)).toBe("SELECT 1");
    expect(a.blocks[cte.setOp!.leftId].kind).toBe("recursive-anchor");
    expect(slice(sql, a.blocks[cte.setOp!.rightId].range)).toBe("SELECT i + 1 FROM n WHERE i < 5");
    expect(a.blocks[cte.setOp!.rightId].kind).toBe("recursive-step");
    expect(a.graph.edges.some((e) => e.kind === "recursive-self")).toBe(true);
  });
});

/** Regression (E's report 2026-12-07): every `JOIN … ON` was emitted as two identical join clauses. One clause per joined item. */
function expectOneClausePerJoin(a: QueryAnalysis, label: string) {
  for (const b of blocksOf(a)) {
    const joins = b.clauses.filter((c) => c.kind === "join");
    const joined = b.fromItems.filter((f) => f.join).length;
    expect(joins.length, `${label} ${b.id}: join clauses vs joined FROM items`).toBe(joined);
    expect(new Set(joins.map((c) => (c.detail.kind === "join" ? c.detail.item : -1))).size, `${label} ${b.id}: distinct items`).toBe(joins.length);
  }
}

describe("sqlviz parse: one join clause per JOIN", () => {
  const forms: [string, number, string[]][] = [
    ["SELECT * FROM orders o JOIN customers c ON c.customer_id = o.customer_id", 1, ["JOIN customers c ON c.customer_id = o.customer_id"]],
    ["SELECT * FROM orders o LEFT JOIN customers c ON c.customer_id = o.customer_id JOIN employees e ON e.employee_id = o.employee_id AND e.country = 'UK'", 2,
      ["LEFT JOIN customers c ON c.customer_id = o.customer_id", "JOIN employees e ON e.employee_id = o.employee_id AND e.country = 'UK'"]],
    ["SELECT * FROM orders JOIN order_details USING (order_id)", 1, ["JOIN order_details USING (order_id)"]],
    ["SELECT * FROM orders NATURAL JOIN order_details", 1, ["NATURAL JOIN order_details"]],
    ["SELECT * FROM shippers CROSS JOIN categories", 1, ["CROSS JOIN categories"]],
    ["SELECT * FROM shippers, categories", 0, []],
    ["SELECT * FROM orders o JOIN (order_details d JOIN products p ON p.product_id = d.product_id) ON d.order_id = o.order_id", 2, []],
  ];
  for (const [sql, n, texts] of forms) {
    it(sql, async () => {
      const a = await analyzeSql(sql);
      expectOneClausePerJoin(a, sql);
      const all = blocksOf(a).flatMap((b) => b.clauses.filter((c) => c.kind === "join"));
      expect(all).toHaveLength(n);
      if (texts.length) expect(all.map((c) => slice(sql, c.range))).toEqual(texts);
      for (const c of all) if (c.detail.kind === "join" && c.detail.join.condition.kind === "on") expect(slice(sql, c.bodyRange)).toBe(c.detail.join.condition.expr.text);
    });
  }
  it("holds for every F case", async () => {
    for (const c of CASES) expectOneClausePerJoin(await analyzeSql(c.sql), c.id);
  });
});

describe("sqlviz parse: statement kind and read-only verdict", () => {
  const cases: [string, string, boolean, string | null][] = [
    ["SELECT 1", "select", true, null],
    ["WITH a AS (SELECT 1) SELECT * FROM a", "with", true, null],
    ["WITH d AS (DELETE FROM orders RETURNING *) SELECT * FROM d", "with", false, "data-modifying-cte"],
    ["UPDATE orders SET freight = 0", "dml", false, "dml"],
    ["CREATE TABLE t AS SELECT 1", "ddl", false, "ddl"],
    ["SELECT * FROM orders FOR UPDATE", "select", false, "locking"],
    ["SELECT 1 INTO t", "select", false, "select-into"],
  ];
  for (const [sql, kind, ro, code] of cases) {
    it(sql, async () => {
      const a = await analyzeSql(sql);
      expect(a.statement?.kind).toBe(kind);
      expect(a.statement?.readOnly.readOnly).toBe(ro);
      if (code) expect(a.statement?.readOnly.reasons.map((r) => r.code)).toContain(code);
    });
  }
  it("two statements: unsupported, with both listed", async () => {
    const a = await analyzeSql("SELECT 1; SELECT 2");
    expect(a.status).toBe("unsupported");
    expect(a.statements).toHaveLength(2);
    expect(a.fallbacks[0].reason.code).toBe("multi-statement");
  });
  it("statementAt finds the statement around an offset", () => {
    const sql = "SELECT 1;\nSELECT 'a;b' -- x;\n;";
    expect(slice(sql, statementAt(sql, 3)!)).toBe("SELECT 1");
    expect(slice(sql, statementAt(sql, 14)!)).toContain("SELECT 'a;b'");
  });
});

describe("sqlviz parse: cache", () => {
  it("same text returns the cached analysis; peekAnalysis sees it", async () => {
    const sql = "SELECT order_id FROM orders WHERE freight > 1";
    const a = await analyzeSql(sql);
    expect(await analyzeSql(sql)).toBe(a);
    expect(peekAnalysis(sql)).toBe(a);
    expect(await analyzeSql(sql + " ")).not.toBe(a);
  });
  it("an aborted signal rejects", async () => {
    const c = new AbortController();
    c.abort();
    await expect(analyzeSql("SELECT 1", { signal: c.signal })).rejects.toThrow();
  });
});

describe("sqlviz parse: the real question corpus (public/data/q)", () => {
  it("parses every reference, solution and own-solution query; counts by status", async () => {
    const dir = path.resolve(__dirname, "../../public/data/q");
    const counts: Record<string, number> = {};
    const notOk: string[] = [];
    let n = 0;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
      const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      for (const key of ["referenceQuery", "solution", "mySolution"]) {
        const sql = d[key];
        if (typeof sql !== "string" || !sql.trim() || (key !== "referenceQuery" && sql === d.referenceQuery)) continue;
        n++;
        const a = await analyzeSql(sql);
        counts[a.status] = (counts[a.status] ?? 0) + 1;
        if (a.status !== "ok") notOk.push(`${f.split("-")[0]}:${key}:${a.status}`);
        for (const b of blocksOf(a)) expect(b.range.end, `${f} ${b.id}`).toBeLessThanOrEqual(sql.length);
        expectOneClausePerJoin(a, `${f}:${key}`);
      }
    }
    // Measured 2026-12-07 (libpg-query 18.3.0): 174 queries.
    expect(n).toBe(174);
    expect(counts).toEqual({ ok: 162, partial: 3, unsupported: 8, error: 1 });
    // partial: set-returning functions in FROM (structure-only); unsupported: DML/DDL questions; error: a learner's own draft.
    expect(notOk.sort()).toEqual([
      "q184:referenceQuery:unsupported", "q185:referenceQuery:unsupported", "q186:referenceQuery:unsupported", "q187:referenceQuery:unsupported",
      "q188:referenceQuery:unsupported", "q189:referenceQuery:unsupported", "q190:referenceQuery:unsupported", "q191:referenceQuery:unsupported",
      "q195:referenceQuery:partial", "q203:referenceQuery:partial", "q208:referenceQuery:partial", "q71:mySolution:error",
    ]);
  }, 30_000);
});
