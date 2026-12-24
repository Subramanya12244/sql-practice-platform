// @vitest-environment node
/**
 * Visualizer engine defects from the Dec 23 audit, on real PGlite (Northwind), in both engines:
 * - public: visualize() (lib/visualize.ts, sqlClauses.ts) with rowTrace/rowFlow boards and the Structure / Flow diagrams;
 * - question: runStages() (lib/visual/exec/*, lib/sqlviz/*).
 * Truth values come from the audit and are re-checked here with independent queries where cheap.
 * The last block asserts that every clause the parser finds gets a step, or an explicit "could not show" note.
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { execute, type SqlDb } from "../site/lib/sqlRunner";
import { visualize, type Run, type Visualization } from "../site/lib/visualize";
import { parseSelect, parseSetOperation } from "../site/lib/sqlClauses";
import { analyze, cteFlow, volatileFunctions } from "../site/lib/sqlAst";
import { buildGraphs } from "../site/lib/queryGraph";
import { plainStageQuery, runBatch } from "../site/lib/visual/exec/batch";
import { runStages, type StageRun } from "../site/lib/visual/exec/stageRunner";
import { traceRows } from "../site/lib/visual/rowTrace";
import { traceRows as traceRowsClassic } from "../site/lib/visual/classic/rowTrace";
import { fmtCell } from "../site/lib/visual/rowFlow";
import { fmtCell as fmtCellClassic } from "../site/lib/visual/classic/rowFlow";

let pg: PGlite;
let run: Run;
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(northwind);
  run = (sql) => execute(pg as unknown as SqlDb, sql);
}, 120_000);
afterAll(async () => { await pg.close(); });

const question = (sql: string) => runStages(sql, { executor: (items, o) => runBatch(pg as unknown as SqlDb, items, o), cache: false });
const n1 = async (sql: string) => Number((await pg.query<[unknown]>(sql, [], { rowMode: "array" })).rows[0][0]);
const rows = (r: StageRun, id: string) => {
  const c = r.results[id];
  if (!c) throw new Error(`no stage ${id}: ${Object.keys(r.results).join(", ")}`);
  expect(c.error, `${id}: ${c.error?.message}`).toBeUndefined();
  return c.rowCount?.value;
};
const pub = (v: Visualization, clause: string) => v.stages.find((s) => s.clause === clause)!;

export const Q = {
  now: "SELECT order_id, order_date, now() AS t FROM orders WHERE order_date < now() ORDER BY order_id LIMIT 3",
  group1: "SELECT 'customer' AS source, country, COUNT(*) AS n FROM customers GROUP BY 1, 2 HAVING COUNT(*) > 5 ORDER BY n DESC;",
  copy: "SELECT shipper_id, generate_series(1,2) AS copy FROM shippers",
  setop: "SELECT country FROM customers UNION SELECT country FROM suppliers INTERSECT SELECT country FROM employees ORDER BY country LIMIT 5;",
  window: "SELECT order_id, employee_id, freight, SUM(freight) OVER w AS running FROM orders WINDOW w AS (PARTITION BY employee_id ORDER BY order_date, order_id) ORDER BY employee_id, order_date, order_id;",
  recursive: "WITH RECURSIVE chain(employee_id, name, depth) AS (SELECT employee_id, last_name, 1 FROM employees WHERE reports_to IS NULL UNION ALL SELECT e.employee_id, e.last_name, c.depth + 1 FROM employees e JOIN chain c ON e.reports_to = c.employee_id) SELECT * FROM chain ORDER BY depth, employee_id;",
  orderWindow: "SELECT product_name, unit_price FROM products ORDER BY ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC), product_name LIMIT 10",
  comma: "SELECT o.order_id, s.company_name FROM orders o JOIN customers c ON c.customer_id = o.customer_id, shippers s WHERE s.shipper_id = o.ship_via AND c.country = 'France'",
  ctes: "WITH spend AS (SELECT customer_id, SUM(freight) AS total FROM orders GROUP BY customer_id), big AS (SELECT customer_id FROM spend WHERE total > 50), unused AS (SELECT 1 AS x) SELECT s.customer_id, s.total FROM spend s JOIN big b ON b.customer_id = s.customer_id ORDER BY s.total DESC",
  distinctOn: "SELECT DISTINCT ON (category_id) category_id, product_name, unit_price FROM products ORDER BY category_id, unit_price DESC",
  notIn: "SELECT product_name FROM products WHERE category_id NOT IN (SELECT category_id FROM categories WHERE category_id > 6 UNION ALL SELECT NULL)",
  noStop: "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT i FROM n LIMIT 5",
} as const;

describe("VZ-G: now() is STABLE, not volatile", () => {
  it("runs every step for now(); random() is still refused", async () => {
    expect(volatileFunctions(Q.now)).toEqual([]);
    expect(volatileFunctions("SELECT random() FROM t")).toEqual(["random()"]);
    const r = await question(Q.now);
    expect(r.stages.every((s) => r.results[s.id].label === "executed")).toBe(true);
    expect(rows(r, "main#where")).toBe(100);
    expect(rows(r, "main#final")).toBe(3);
    const v = await visualize(Q.now, run);
    expect(v.volatile).toBeUndefined();
    expect(pub(v, "where").rowsOut).toBe(100);
    const rnd = await question("SELECT product_name FROM products WHERE random() < 2");
    expect(rnd.results["main#where"].label).toBe("illustrative");
  }, 60_000);
});

describe("VZ-H: GROUP BY 1 naming a constant SELECT item", () => {
  it("groups 91 rows into 21 groups, 5 after HAVING, in both engines", async () => {
    const r = await question(Q.group1);
    expect(rows(r, "main#from")).toBe(91);
    expect(rows(r, "main#group-by")).toBe(21);
    expect(rows(r, "main#having")).toBe(5);
    expect(rows(r, "main#select")).toBe(5);
    expect(r.results["main#having"].verdicts).toEqual({ true: 5, false: 16, null: 0 });
    const v = await visualize(Q.group1, run);
    expect(v.stages.every((s) => !s.error)).toBe(true);
    expect([pub(v, "from").rowsOut, pub(v, "group by").rowsOut, pub(v, "having").rowsOut, v.final?.rowCount]).toEqual([91, 21, 5, 5]);
  }, 60_000);
});

describe("VZ-L: a column named copy is not a COPY statement", () => {
  it("statement keywords are checked as statements", async () => {
    expect(plainStageQuery(Q.copy)).toBe(true);
    expect(plainStageQuery("SELECT 1 AS update, 2 AS do, 3 AS call FROM shippers")).toBe(true);
    expect(plainStageQuery("WITH d AS (DELETE FROM shippers RETURNING *) SELECT * FROM d")).toBe(false);
    expect(plainStageQuery("WITH d AS MATERIALIZED (UPDATE shippers SET phone = '' RETURNING *) SELECT * FROM d")).toBe(false);
    expect(plainStageQuery("SELECT * INTO copy_of FROM shippers")).toBe(false);
    expect(plainStageQuery("SELECT 1; SELECT 2")).toBe(false);
    expect(plainStageQuery("DELETE FROM shippers")).toBe(false);
    const r = await question(Q.copy);
    expect(rows(r, "main#select")).toBe(6);
    expect(rows(r, "main#final")).toBe(6);
  }, 60_000);
});

describe("VZ-D: ORDER BY and LIMIT after UNION / INTERSECT", () => {
  it("INTERSECT (2), then UNION (21), then ORDER BY (21), then LIMIT (5)", async () => {
    const r = await question(Q.setop);
    const order = r.stages.map((s) => s.id);
    const inter = r.stages.find((s) => s.step === "setop" && s.title.startsWith("INTERSECT"))!;
    const union = r.stages.find((s) => s.step === "setop" && s.title.startsWith("UNION"))!;
    expect(rows(r, inter.id)).toBe(2);
    expect(rows(r, union.id)).toBe(21);
    expect(rows(r, "main#order-by")).toBe(21);
    expect(rows(r, "main#limit")).toBe(5);
    expect(order.indexOf(inter.id)).toBeLessThan(order.indexOf(union.id));
    expect(order.indexOf(union.id)).toBeLessThan(order.indexOf("main#order-by"));
    expect(order.indexOf("main#order-by")).toBeLessThan(order.indexOf("main#limit"));
    expect(r.results["main#limit"].rows.map((x) => x[0])).toEqual(r.results["main#final"].rows.map((x) => x[0]));
    const v = await visualize(Q.setop, run);
    expect(v.stages.map((s) => [s.clause, s.rowsOut])).toEqual([["intersect", 2], ["union", 21], ["order by", 21], ["limit", 5]]);
  }, 60_000);
});

describe("VZ-E: named WINDOW clause", () => {
  it("every stage keeps the WINDOW definition: 100 rows each, no error", async () => {
    const r = await question(Q.window);
    for (const id of ["main#from", "main#window", "main#select", "main#order-by", "main#final"]) expect(rows(r, id)).toBe(100);
    expect(r.results["main#window"].sql).toContain("WINDOW w AS (PARTITION BY employee_id ORDER BY order_date, order_id)");
    const v = await visualize(Q.window, run);
    expect(v.stages.filter((s) => s.error)).toEqual([]);
    expect(pub(v, "select").rowsOut).toBe(100);
    expect(pub(v, "select").sql).toContain("WINDOW w AS");
  }, 60_000);
});

describe("VZ-K: recursive CTE with a column list", () => {
  it("shows the iterations: 1, 5, 3 rows added", async () => {
    const r = await question(Q.recursive);
    const it = r.results["cte:chain#recursive-iteration"];
    expect(it.label).toBe("executed");
    expect(it.iterations?.map((x) => x.rowsAdded)).toEqual([1, 5, 3]);
    expect(rows(r, "main#final")).toBe(9);
  }, 60_000);
});

describe("VZ-M: a window function only in ORDER BY", () => {
  it("gets a window step in both engines", async () => {
    const r = await question(Q.orderWindow);
    expect(rows(r, "main#window")).toBe(77);
    expect(r.results["main#window"].columns.map((c) => c.name)).toContain("order_window_1");
    expect(rows(r, "main#limit")).toBe(10);
    const v = await visualize(Q.orderWindow, run);
    const w = pub(v, "window");
    expect(w).toBeDefined();
    expect(w.explanation).toContain("ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC)");
    expect(w.partitions?.rows.length).toBe(8);
  }, 60_000);
});

describe("VZ-I: a comma table after a JOIN", () => {
  it("is its own cross-join step: join 100, x3 shippers 300, WHERE 13", async () => {
    const p = parseSelect(Q.comma);
    expect(p.joins.map((j) => [j.kind, j.source, j.on ?? null])).toEqual([
      ["FROM", "orders o", null], ["JOIN", "customers c", "c.customer_id = o.customer_id"], ["CROSS JOIN", "shippers s", null],
    ]);
    const v = await visualize(Q.comma, run);
    const from = pub(v, "from");
    expect(from.joins!.map((j) => j.resultRows)).toEqual([100, 300]);
    expect([from.rowsOut, pub(v, "where").rowsOut, v.final?.rowCount]).toEqual([300, 13, 13]);
    const r = await question(Q.comma);
    expect([rows(r, "main#join:1"), rows(r, "main#join:2"), rows(r, "main#where")]).toEqual([100, 300, 13]);
  }, 60_000);
});

describe("VZ-J: Structure diagram links", () => {
  it("spend feeds big and the main query; unused feeds nothing", async () => {
    const s = await analyze(Q.ctes);
    expect(s.mainReads).toEqual(["spend", "big"]);
    const flow = cteFlow(s);
    expect(flow).toContain("c_spend --> c_big");
    expect(flow).toContain("c_spend --> main");
    expect(flow).toContain("c_big --> main");
    expect(flow).not.toContain("c_unused --> main");
  });
});

describe("VZ-F: Flow diagram from PostgreSQL's grammar", () => {
  const flowOf = async (sql: string) => {
    const g = await buildGraphs(sql);
    if (!g.ok) throw new Error(g.reason);
    return g;
  };
  it("reads INTERSECT, EXCEPT, window frames, named windows and HAVING without GROUP BY", async () => {
    const s = await flowOf(Q.setop);
    expect(s.flow.nodes.filter((n) => n.kind === "setop").map((n) => n.title)).toEqual(["INTERSECT", "UNION"]);
    // ORDER BY / LIMIT follow the outer set operation, not the last branch.
    const union = s.flow.nodes.find((n) => n.title === "UNION")!;
    const order = s.flow.nodes.find((n) => n.kind === "order")!;
    expect(s.flow.edges.some((e) => e.from === union.id && e.to === order.id)).toBe(true);
    expect(s.flow.nodes.filter((n) => n.kind === "order")).toHaveLength(1);
    const ex = await flowOf("SELECT country FROM customers EXCEPT SELECT country FROM suppliers");
    expect(ex.flow.nodes.find((n) => n.kind === "setop")!.title).toBe("EXCEPT");
    const frame = await flowOf("SELECT order_id, SUM(freight) OVER (ORDER BY order_id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) FROM orders");
    expect(frame.flow.nodes.find((n) => n.kind === "window")!.detail.join(" ")).toContain("ROWS BETWEEN 2 PRECEDING AND CURRENT ROW");
    const named = await flowOf(Q.window);
    expect(named.flow.nodes.find((n) => n.kind === "window")!.detail.join(" ")).toContain("WINDOW w AS (PARTITION BY employee_id ORDER BY order_date, order_id)");
    const having = await flowOf("SELECT COUNT(*) FROM orders HAVING COUNT(*) > 5");
    expect(having.flow.nodes.map((n) => n.kind)).toEqual(["source", "group", "having", "select", "result"]);
    const union2 = await flowOf("SELECT city FROM customers UNION SELECT city FROM suppliers ORDER BY city LIMIT 3");
    const u = union2.flow.nodes.find((n) => n.kind === "setop")!;
    const o = union2.flow.nodes.find((n) => n.kind === "order")!;
    expect(union2.flow.edges.some((e) => e.from === u.id && e.to === o.id)).toBe(true);
    expect(union2.flow.nodes.filter((n) => n.kind === "order")).toHaveLength(1);
  }, 60_000);
});

describe("R13: a recursive CTE with no stop, stopped by LIMIT", () => {
  it("finishes in both engines and keeps the learner's result", async () => {
    const t0 = Date.now();
    const r = await question(Q.noStop);
    expect(r.results["main#final"].rows.map((x) => Number(x[0]))).toEqual([1, 2, 3, 4, 5]);
    // Counting stopped at the cap: the count is unknown, and the step says why.
    expect(r.results["main#from"].rowCount).toBeNull();
    expect(r.results["main#from"].notes.join(" ")).toMatch(/counting stopped/);
    expect(r.results["cte:n#recursive-iteration"].notes.join(" ")).toMatch(/no stop condition/);
    const v = await visualize(Q.noStop, run);
    expect(v.final?.rows.map((x) => Number(x[0]))).toEqual([1, 2, 3, 4, 5]);
    expect(pub(v, "from").rowsOut).toBeUndefined();
    expect(Date.now() - t0).toBeLessThan(45_000);
  }, 90_000);
});

describe("DISTINCT ON board compares the ON key", () => {
  it("draws dropped rows (77 → 8) in both rowFlow copies", async () => {
    const v = await visualize(Q.distinctOn, run);
    expect([pub(v, "distinct").rowsIn, pub(v, "distinct").rowsOut]).toEqual([77, 8]);
    const i = v.stages.findIndex((s) => s.clause === "distinct");
    for (const trace of [traceRows, traceRowsClassic]) {
      const t = await trace(Q.distinctOn, run, v);
      const f = t.frames[i]!;
      expect(f.kind).toBe("distinct");
      expect(f.facts?.removed.length).toBeGreaterThan(0);
      expect(f.summary).toMatch(/^DISTINCT ON:/);
    }
  }, 90_000);
});

describe("NOT IN against a list with NULL", () => {
  it("the public WHERE step separates FALSE from NULL", async () => {
    const v = await visualize(Q.notIn, run);
    const w = pub(v, "where");
    const falseN = await n1("SELECT count(*) FROM products WHERE category_id IN (7, 8)");
    expect(w.verdicts).toEqual({ true: 0, false: falseN, null: 77 - falseN });
    expect(w.explanation).toContain(`${77 - falseN} made it NULL`);
  }, 60_000);
});

describe("dates in visualizer cells", () => {
  it("show as YYYY-MM-DD, also after JSON", () => {
    for (const f of [fmtCell, fmtCellClassic]) {
      expect(f(new Date("1996-07-04T00:00:00.000Z"))).toBe("1996-07-04");
      expect(f("1996-07-04T00:00:00.000Z")).toBe("1996-07-04");
      expect(f("1996-07-04T10:30:00.000Z")).toBe("1996-07-04T10:30:00.000Z");
    }
  });
});

describe("every clause the parser finds gets a step or an explicit 'could not show' note", () => {
  const ALL = Object.entries(Q);
  for (const [name, sql] of ALL) {
    it(`question engine: ${name}`, async () => {
      const r = await question(sql);
      const a = r.analysis!;
      expect(r.safety.ok).toBe(true);
      const has = (blockId: string, pred: (step: string) => boolean) => r.stages.some((s) => s.blockId === blockId && pred(s.step));
      const missing: string[] = [];
      for (const b of Object.values(a.blocks)) {
        // Blocks shown as one unit: a correlated subquery (per outer row), a recursive step (per iteration), a CTE nothing reads
        // (one "never runs" note).
        const blockNote = r.stages.some((s) => s.blockId === b.id && s.step === "block-result" && s.exec.mode === "none");
        if (has(b.id, (s) => s === "subquery-eval") || b.kind === "recursive-step" || (b.kind === "cte" && b.cte?.recursive) || blockNote) {
          if (!r.stages.some((s) => s.blockId === b.id)) missing.push(`${b.id} (no step at all)`);
          continue;
        }
        for (const c of b.clauses) {
          if (c.kind === "with" || c.kind === "values" || c.kind === "locking") continue;
          const ok =
            c.kind === "setop" ? r.stages.some((s) => s.step === "setop" && s.blockId.startsWith(b.id)) :
            c.kind === "join" ? has(b.id, (s) => s === "join") :
            c.kind === "limit" || c.kind === "offset" || c.kind === "fetch" ? has(b.id, (s) => s === "limit" || s === "offset" || s === "fetch") :
            has(b.id, (s) => s === c.kind);
          if (!ok) missing.push(`${b.id}#${c.kind}`);
        }
        // Comma items after a join are FROM items without a clause of their own.
        b.fromItems.forEach((f, j) => {
          if (f.comma && b.fromItems.slice(0, j).some((x) => x.join) && !r.stages.some((s) => s.id === `${b.id}#join:${j}`)) missing.push(`${b.id} comma item ${j}`);
        });
      }
      expect(missing).toEqual([]);
      // A step either ran (rows or an error the learner's own query also has) or says why it could not show its rows.
      for (const s of r.stages) {
        const c = r.results[s.id];
        if (s.exec.mode === "none") expect(c.reason, s.id).toBeTruthy();
        else if (s.step !== "final") expect(c.error, `${s.id}: ${c.error?.message}`).toBeUndefined();
      }
    }, 90_000);
    it(`public engine: ${name}`, async () => {
      const v = await visualize(sql, run);
      expect(v.unsupported).toBeUndefined();
      expect(v.stages.filter((s) => s.error).map((s) => `${s.clause}: ${s.error}`)).toEqual([]);
      const have = new Set(v.stages.map((s) => s.clause));
      const so = parseSetOperation(sql);
      const want: string[] = [];
      if (so.kind === "setop") {
        for (const op of ["union", "intersect", "except"] as const) if (new RegExp(`\\b${op}\\b`, "i").test(sql)) want.push(op);
        if (so.query.tail.orderBy) want.push("order by");
        if (so.query.tail.limit || so.query.tail.offset) want.push("limit");
      } else {
        const p = parseSelect(sql);
        const map: Record<string, string> = { from: "from", where: "where", "group by": "group by", having: "having", window: "window", select: "select", "order by": "order by", limit: "limit", offset: "limit" };
        for (const k of Object.keys(p.clauses)) if (map[k]) want.push(map[k]);
        if (p.distinct) want.push("distinct");
        if (p.windows.length) want.push("window");
        if (/\bover\b/i.test(p.clauses["order by"] ?? "")) want.push("window");
      }
      expect(want.filter((k) => !have.has(k as never))).toEqual([]);
      // Each stage explains itself; stages without rows are explicitly "parsed" (explained, not run).
      for (const s of v.stages) {
        expect(s.explanation.length, s.clause).toBeGreaterThan(0);
        expect(s.source === "executed" || s.source === "parsed").toBe(true);
      }
    }, 90_000);
  }
});
