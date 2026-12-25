// @vitest-environment node
/**
 * SQL Debug Studio view-models (lib/debug/sqlVisual.ts) and the visual extras of lib/debug/sqlStages.ts, on a real PGlite with
 * Northwind. Window frame membership is checked row by row against an INDEPENDENT window query (array_agg of the row ids over
 * the same OVER clause), for default frames with and without ORDER BY, ties (peers), ROWS / GROUPS / RANGE offsets and EXCLUDE.
 * Where the frame depends on the undefined order of tied rows the view-model must say so instead of returning rows.
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import type { SqlDb } from "../site/lib/sqlRunner";
import { handleExecutor, runStages, type Executor } from "../site/lib/visual/exec/stageRunner";
import { ITERATION_ROW_CAP } from "../site/lib/visual/exec/derive";
import { ITERATION_COUNT_CAP, buildSqlModel, type SqlDebugModel, type SqlStageDetail } from "../site/lib/debug/sqlStages";
import { PREVIEW_ROWS, type DebugPlanNode } from "../site/lib/debug/types";
import {
  flowBars, groupStats, groupUnits, iterationTable, joinDiagram, layoutCteGraph, nullExtendedSides, outerVerdicts, planMismatch, planRows, treeKey, verdictSplit, windowFrame,
} from "../site/lib/debug/sqlVisual";

let db: PGlite;
let executor: Executor;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(northwind);
  executor = await handleExecutor(db as unknown as SqlDb);
}, 120_000);
afterAll(async () => { await db.close(); });

const model = async (sql: string): Promise<SqlDebugModel> => {
  const run = await runStages(sql, { executor, cache: false, sampleRows: PREVIEW_ROWS });
  expect(run.safety.ok).toBe(true);
  return buildSqlModel(run);
};
const rowsOf = async (sql: string) => (await db.query(sql, [], { rowMode: "array" })).rows as unknown[][];
const n1 = async (sql: string) => Number((await rowsOf(sql))[0][0]);
const at = (m: SqlDebugModel, id: string) => {
  const i = m.units.findIndex((u) => u.id === id);
  if (i < 0) throw new Error(`no unit ${id}: ${m.units.map((u) => u.id).join(", ")}`);
  return { unit: m.units[i], detail: m.details[i] as SqlStageDetail, index: i };
};

describe("caps", () => {
  it("the recursive counting cap shown equals the stage runner's", () => {
    expect(ITERATION_COUNT_CAP).toBe(ITERATION_ROW_CAP);
  });
});

describe("stage list", () => {
  it("flow bars scale to the largest measured count and keep exact numbers", async () => {
    const m = await model("SELECT product_name FROM products WHERE unit_price > 20");
    const bars = flowBars(m.units);
    const total = await n1("SELECT count(*) FROM products");
    const kept = await n1("SELECT count(*) FROM products WHERE unit_price > 20");
    const w = at(m, "main#where");
    expect(bars[w.index]).toEqual({ input: total, output: kept, inFrac: 1, outFrac: kept / total });
    expect(flowBars([{ inputRows: null, outputRows: 0 }])[0]).toEqual({ input: null, output: 0, inFrac: null, outFrac: 0 });
  });

  it("groups units by block and builds the CTE graph with clickable first units", async () => {
    const sql = "WITH a AS (SELECT customer_id FROM customers), b AS (SELECT customer_id, count(*) AS c FROM orders GROUP BY customer_id), ab AS (SELECT * FROM a JOIN b USING (customer_id)) SELECT * FROM ab";
    const m = await model(sql);
    const groups = groupUnits(m.units);
    expect(groups.map((g) => g.title)).toEqual(["CTE a", "CTE b", "CTE ab", "Main query"]);
    expect(groups.flatMap((g) => g.items.map((x) => x.index))).toEqual(m.units.map((_, i) => i));
    const graph = m.units[0].visual?.graph;
    expect(graph).toBeDefined();
    expect(graph!.nodes.map((n) => n.name)).toEqual(["a", "b", "ab", "main query"]);
    expect(graph!.edges).toEqual(expect.arrayContaining([{ from: "cte:a", to: "cte:ab" }, { from: "cte:b", to: "cte:ab" }, { from: "cte:ab", to: "main" }]));
    for (const n of graph!.nodes) {
      const u = m.units[n.firstUnit];
      expect(u.visual?.blockId === n.id || u.visual?.blockId.startsWith(`${n.id}/`) || (n.id === "main" && !u.visual?.blockId.startsWith("cte:"))).toBe(true);
    }
    const lay = layoutCteGraph(graph!);
    expect(lay.columns.map((c) => c.map((n) => n.name))).toEqual([["a", "b"], ["ab"], ["main query"]]);
    // One CTE: no graph.
    const one = await model("WITH a AS (SELECT 1 AS x) SELECT * FROM a");
    expect(one.units[0].visual?.graph).toBeUndefined();
  });
});

describe("join", () => {
  it("LEFT JOIN numbers match independent queries and NULL-extended rows are the unmatched ones", async () => {
    const m = await model("SELECT c.customer_id, o.order_id FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id");
    const j = at(m, "main#join:1");
    const left = await n1("SELECT count(*) FROM customers");
    const right = await n1("SELECT count(*) FROM orders");
    const pairs = await n1("SELECT count(*) FROM customers c JOIN orders o ON o.customer_id = c.customer_id");
    const unmatched = await n1("SELECT count(*) FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)");
    expect(unmatched).toBeGreaterThan(0);
    const d = joinDiagram(j.detail.join!, "left", j.unit.outputRows);
    expect(d.left).toEqual({ total: left, matched: left - unmatched, unmatched });
    expect(d.right.total).toBe(right);
    expect(d.matchedPairs).toBe(pairs);
    expect(d.nullExtendedLeft).toBe(unmatched);
    expect(d.output).toBe(pairs + unmatched);
    expect(d.output).toBe(await n1("SELECT count(*) FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id"));
    const v = j.detail.visual!.join!;
    expect(v).toMatchObject({ type: "left", condition: "on" });
    expect(v.leftColumns).toBe((await db.query("SELECT * FROM customers LIMIT 0")).fields.length);
    const sides = nullExtendedSides(j.detail.output!, "left", v.leftColumns);
    const noMatch = new Set((await rowsOf("SELECT c.customer_id FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)")).map((r) => r[0]));
    const idCol = 0;
    j.detail.output!.rows.forEach((r, i) => expect(sides[i] === "right").toBe(noMatch.has(r[idCol])));
    // A USING join: the column split is unknown, so nothing is highlighted.
    const u = await model("SELECT * FROM customers LEFT JOIN orders USING (customer_id)");
    const uj = at(u, "main#join:1").detail;
    expect(uj.visual?.join?.leftColumns ?? null).toBeNull();
    expect(nullExtendedSides(uj.output!, "left", uj.visual?.join?.leftColumns).every((s) => s === null)).toBe(true);
  });

  it("CROSS cardinality is L × R; semi/anti keep and drop", () => {
    const d = joinDiagram({ leftRows: 3, rightRows: 4, matchedPairs: 12, unmatchedLeft: 0, unmatchedRight: 0 }, "cross");
    expect(d.output).toBe(12);
    expect(d.formula).toContain("3 × 4 = 12");
    const s = joinDiagram({ leftRows: 10, rightRows: 5, matchedPairs: 7, unmatchedLeft: 4, unmatchedRight: 1 }, "semi");
    expect(s.output).toBe(6);
    expect(joinDiagram({ leftRows: 10, rightRows: 5, matchedPairs: 7, unmatchedLeft: 4, unmatchedRight: 1 }, "anti").output).toBe(4);
    expect(joinDiagram({ leftRows: 2, rightRows: 2, matchedPairs: 4, unmatchedLeft: 0, unmatchedRight: 0 }, "inner").fanOut).toBe(true);
  });
});

describe("where / group", () => {
  it("verdict split and group stats come from the run", async () => {
    const m = await model("SELECT category_id, count(*) FROM products WHERE units_in_stock > 10 GROUP BY category_id");
    const w = at(m, "main#where").detail;
    const sp = verdictSplit(w.verdicts!);
    expect(sp.kept).toBe(await n1("SELECT count(*) FROM products WHERE units_in_stock > 10"));
    expect(sp.total).toBe(await n1("SELECT count(*) FROM products"));
    const g = at(m, "main#group-by").detail;
    const st = groupStats(g.output, g.visual?.groupKeys)!;
    expect(st.groups).toBe(await n1("SELECT count(DISTINCT category_id) FROM products WHERE units_in_stock > 10"));
    expect(st.keys).toEqual([{ column: "_g0", text: "category_id" }]);
    const sizes = (await rowsOf("SELECT count(*) FROM products WHERE units_in_stock > 10 GROUP BY category_id")).map((r) => Number(r[0]));
    expect(st.sizes!.max).toBe(Math.max(...sizes));
    expect(st.sizes!.min).toBe(Math.min(...sizes));
    expect(st.sizes!.buckets.reduce((s, b) => s + b.groups, 0)).toBe(sizes.length);
  });
});

/* ───────────── window frames against an independent PGlite window query ───────────── */

const ids = (rel: { rows: unknown[][] }, idx: number[], col: number) => idx.map((i) => Number(rel.rows[i][col])).sort((a, b) => a - b);

/**
 * Run `select … <fn> OVER (<over>) …` through the stage runner, then compare every row's frame with
 * `array_agg(order_id) OVER (<over>)` from PGlite. Returns how many rows were exact and how many were reported as not determinable.
 */
async function checkFrames(over: string, opts: { fn?: string; where?: string; cols?: string } = {}) {
  const where = opts.where ?? "order_id < 10300";
  const cols = opts.cols ?? "order_id, employee_id, ship_via, freight, ship_country, order_date";
  const fn = opts.fn ?? "sum(freight)";
  const m = await model(`SELECT ${cols}, ${fn} OVER (${over}) AS w FROM orders WHERE ${where}`);
  const win = at(m, "main#window").detail;
  const rel = win.output!;
  expect(rel.truncated).toBe(false);
  const call = win.visual!.windows![0];
  const idCol = rel.columns.findIndex((c) => c.name === "order_id");
  const oracle = new Map<number, number[]>((await rowsOf(`SELECT order_id, array_agg(order_id) OVER (${over}) FROM orders WHERE ${where}`)).map((r) => [Number(r[0]), ((r[1] as unknown[] | null) ?? []).map(Number).sort((a, b) => a - b)]));
  let exact = 0, undetermined = 0;
  rel.rows.forEach((_, i) => {
    const res = windowFrame(rel, call, i);
    if (res.status === "ok") {
      exact++;
      expect(ids(rel, res.frame, idCol), `row ${rel.rows[i][idCol]} ${over}`).toEqual(oracle.get(Number(rel.rows[i][idCol])));
    } else {
      expect(res.status).toBe("partition-only");
      expect(res.reason).toBeTruthy();
      undetermined++;
    }
  });
  return { exact, undetermined, rows: rel.rows.length, call, rel, idCol };
}

describe("window frames vs PGlite", () => {
  it("default frame with ORDER BY includes peers (ties)", async () => {
    const r = await checkFrames("PARTITION BY employee_id ORDER BY ship_via");
    expect(r.exact).toBe(r.rows);
    expect(r.call.frame.source).toBe("default");
  });

  it("default frame without ORDER BY is the whole partition", async () => {
    const r = await checkFrames("PARTITION BY ship_via");
    expect(r.exact).toBe(r.rows);
  });

  it("text ORDER BY keys follow the database's ordering", async () => {
    const r = await checkFrames("ORDER BY ship_country DESC");
    expect(r.exact).toBe(r.rows);
  });

  it("explicit ROWS on a unique key is exact", async () => {
    const r = await checkFrames("PARTITION BY employee_id ORDER BY order_id ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING");
    expect(r.exact).toBe(r.rows);
  });

  it("ROWS over tied keys is exact only where ties cannot change the frame", async () => {
    const r = await checkFrames("PARTITION BY employee_id ORDER BY ship_via ROWS BETWEEN 1 PRECEDING AND CURRENT ROW");
    expect(r.undetermined).toBeGreaterThan(0);
    expect(r.exact + r.undetermined).toBe(r.rows);
    const u = await checkFrames("ORDER BY ship_via ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING");
    expect(u.exact).toBe(u.rows);
  });

  it("GROUPS counts peer groups", async () => {
    const r = await checkFrames("ORDER BY ship_via GROUPS BETWEEN 1 PRECEDING AND CURRENT ROW");
    expect(r.exact).toBe(r.rows);
  });

  it("RANGE with numeric offsets, ASC and DESC", async () => {
    const a = await checkFrames("ORDER BY freight RANGE BETWEEN 10 PRECEDING AND 10 FOLLOWING");
    expect(a.exact).toBe(a.rows);
    const d = await checkFrames("PARTITION BY ship_via ORDER BY freight DESC RANGE BETWEEN 20 PRECEDING AND CURRENT ROW");
    expect(d.exact).toBe(d.rows);
  });

  it("EXCLUDE CURRENT ROW / GROUP / TIES", async () => {
    for (const ex of ["CURRENT ROW", "GROUP", "TIES"]) {
      const r = await checkFrames(`ORDER BY ship_via RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW EXCLUDE ${ex}`);
      expect(r.exact, ex).toBe(r.rows);
    }
  });

  it("RANGE with an interval offset is not computed: partition only, with the reason", async () => {
    const m = await model("SELECT order_id, order_date, count(*) OVER (ORDER BY order_date RANGE BETWEEN INTERVAL '7 days' PRECEDING AND CURRENT ROW) AS w FROM orders WHERE order_id < 10300");
    const win = at(m, "main#window").detail;
    const res = windowFrame(win.output!, win.visual!.windows![0], 0);
    expect(res.status).toBe("partition-only");
    expect(res.frame).toEqual([]);
    expect(res.reason).toMatch(/not a number literal|numeric/);
  });

  it("a partition key that is not an output column: nothing is guessed", async () => {
    const m = await model("SELECT order_id, sum(freight) OVER (PARTITION BY employee_id) AS w FROM orders WHERE order_id < 10300");
    const win = at(m, "main#window").detail;
    const res = windowFrame(win.output!, win.visual!.windows![0], 0);
    expect(res.status).toBe("unknown");
    expect(res.partition).toEqual([]);
  });

  it("LAG reads the row its offset names; RANK peers are the tied rows", async () => {
    const where = "order_id < 10300";
    const m = await model(`SELECT order_id, employee_id, ship_via, lag(freight, 2) OVER (PARTITION BY employee_id ORDER BY order_id) AS l, rank() OVER (PARTITION BY employee_id ORDER BY ship_via) AS r FROM orders WHERE ${where}`);
    const win = at(m, "main#window").detail;
    const rel = win.output!;
    const [lag, rank] = win.visual!.windows!;
    expect(lag.offset).toEqual({ direction: "back", rows: 2 });
    expect(rank.peerBased).toBe(true);
    const idCol = 0;
    const want = new Map((await rowsOf(`SELECT order_id, lag(order_id, 2) OVER (PARTITION BY employee_id ORDER BY order_id) FROM orders WHERE ${where}`)).map((r) => [Number(r[0]), r[1] === null ? null : Number(r[1])]));
    const rk = new Map((await rowsOf(`SELECT order_id, employee_id, rank() OVER (PARTITION BY employee_id ORDER BY ship_via) FROM orders WHERE ${where}`)).map((r) => [Number(r[0]), `${r[1]}:${r[2]}`]));
    rel.rows.forEach((row, i) => {
      const res = windowFrame(rel, lag, i);
      const t = res.offsetTarget;
      expect(t === null ? null : Number(rel.rows[t as number][idCol])).toBe(want.get(Number(row[idCol])));
      const pr = windowFrame(rel, rank, i);
      const peerIds = ids(rel, pr.peers, idCol);
      const sameRank = [...rk.entries()].filter(([, k]) => k === rk.get(Number(row[idCol]))).map(([id]) => id).sort((a, b) => a - b);
      expect(peerIds).toEqual(sameRank);
    });
  });
});

describe("subqueries and recursion", () => {
  it("EXISTS verdicts per outer row match an independent EXISTS", async () => {
    const m = await model("SELECT c.company_name FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id AND o.freight > 100)");
    const ev = m.details.find((d) => (d as SqlStageDetail).visual?.step === "subquery-eval") as SqlStageDetail;
    expect(ev.visual?.semi).toEqual({ kind: "exists", negated: false });
    // The stage evaluates a sample of outer rows: the counts cover exactly those rows and say so.
    const counts = outerVerdicts(ev.output)!;
    expect(counts.sampled).toBe(true);
    const shown = ev.output!.rows.map((r) => String(r[0]));
    expect(counts.total).toBe(shown.length);
    const list = shown.map((id) => `'${id}'`).join(", ");
    expect(counts.kept).toBe(await n1(`SELECT count(*) FROM customers c WHERE c.customer_id IN (${list}) AND EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id AND o.freight > 100)`));
    expect(counts.kept + counts.dropped + counts.unknown).toBe(shown.length);
    expect(ev.visual!.perOuterRow!.length).toBeGreaterThan(0);
  });

  it("scalar subquery value and recursive iterations with running totals", async () => {
    const m = await model("SELECT product_name FROM products WHERE unit_price > (SELECT avg(unit_price) FROM products)");
    const sc = m.details.find((d) => (d as SqlStageDetail).visual?.scalar) as SqlStageDetail;
    expect(Number(sc.visual!.scalar!.value)).toBeCloseTo(await n1("SELECT avg(unit_price) FROM products"), 6);
    const r = await model("WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n WHERE x < 6) SELECT x FROM n");
    const it = r.details.find((d) => d.iterations?.length) as SqlStageDetail;
    const tab = iterationTable(it.iterations!);
    expect(tab.map((t) => t.total)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(it.visual?.iterationCapped).toBe(false);
    expect(it.visual?.iterationRows?.rows.length).toBe(6);
  });
});

describe("plan view-model", () => {
  const plan: DebugPlanNode = {
    id: "0", type: "Hash Join", joinType: "Inner", estimatedRows: 100, totalCost: 50, actualRows: 2000, loops: 1, children: [
      { id: "1", type: "Seq Scan", relation: "orders", estimatedRows: 830, totalCost: 20, actualRows: 830, children: [] },
      { id: "2", type: "Hash", estimatedRows: 91, totalCost: 10, children: [{ id: "3", type: "Seq Scan", relation: "customers", estimatedRows: 91, totalCost: 8, children: [] }] },
    ],
  };
  it("rows, cost shares and the mismatch badge only when actual rows exist", () => {
    const rows = planRows(plan);
    expect(rows.map((r) => r.node.id)).toEqual(["0", "1", "2", "3"]);
    expect(rows[1].costFrac).toBeCloseTo(0.4);
    expect(planMismatch(plan)).toEqual({ ratio: 20, direction: "more" });
    expect(planMismatch(plan.children[0])).toBeNull();
    expect(planMismatch(plan.children[1])).toBeNull(); // no actual rows: no badge
    expect(planRows(plan, new Set(["2"])).map((r) => r.node.id)).toEqual(["0", "1", "2"]);
  });
  it("tree keys follow the WAI-ARIA tree pattern", () => {
    const none = new Set<string>();
    const rows = planRows(plan, none);
    expect(treeKey(rows, "0", "ArrowDown", none).focus).toBe("1");
    expect(treeKey(rows, "1", "ArrowLeft", none).focus).toBe("0");
    expect(treeKey(rows, "2", "ArrowLeft", none)).toEqual({ focus: "2", toggle: "2" });
    expect(treeKey(rows, "2", "ArrowRight", none).focus).toBe("3");
    expect(treeKey(rows, "2", "ArrowRight", new Set(["2"]))).toEqual({ focus: "2", toggle: "2" });
    expect(treeKey(rows, "1", "End", none).focus).toBe("3");
    expect(treeKey(rows, "3", "Home", none).focus).toBe("0");
  });
});
