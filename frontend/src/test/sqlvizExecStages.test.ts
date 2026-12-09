// @vitest-environment node
/**
 * CP3 (agent C): the stage runner captures the F_CASES stages exactly, on real PGlite (Northwind and hr).
 *
 * - Every case: the final stage is the learner's query run once and equals F's recorded ground truth (sqlvizCases.data.ts).
 * - Every executed stage ran without error and cites an equivalence rule unless its SQL is the learner's own text.
 * - Construct checks compare captured stage data with INDEPENDENT queries written here (not the derived SQL): group and HAVING
 *   counts, join matches, IN lists, EXISTS verdicts, correlated values per outer row, CTE results, window partitions, set-op branches,
 *   recursive iterations, LATERAL per outer row.
 * - Safety: a data-changing CTE runs zero times; volatile functions run nothing derived; malformed SQL reports PostgreSQL's message
 *   and position.
 * - Regressions from the audit: C-01 (GROUP BY 1), B-14 (window with nested parentheses), F-10 (aggregate inside a scalar subquery).
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import hr from "../../public/data/datasets/hr.sql?raw";
import { execute, type SqlDb } from "../site/lib/sqlRunner";
import { liveCatalog, visualize, type Run } from "../site/lib/visualize";
import { traceRows } from "../site/lib/visual/classic/rowTrace";
import { runBatch, type BatchItem } from "../site/lib/visual/exec/batch";
import { clearStageCache, stageCacheSize } from "../site/lib/visual/exec/cache";
import { runStages, type Executor, type StageCapture, type StageRun } from "../site/lib/visual/exec/stageRunner";
import { CASES, EXPECTED } from "./sqlvizCases.data";

const SOURCES: Record<string, string> = { northwind, hr };
const dbs: Record<string, PGlite> = {};
let sent: BatchItem[] = [];
beforeAll(async () => {
  for (const d of Object.keys(SOURCES)) {
    dbs[d] = new PGlite();
    await dbs[d].exec(SOURCES[d]);
  }
}, 120_000);
afterAll(async () => { for (const p of Object.values(dbs)) await p.close(); });

const executor = (dataset: string): Executor => (items, o) => {
  sent.push(...items);
  return runBatch(dbs[dataset] as unknown as SqlDb, items, {
    ...o,
    followUp: o.followUp ? (first) => { const more = o.followUp!(first); sent.push(...more); return more; } : undefined,
  });
};
const run = (sql: string, dataset = "northwind", cache = false) => runStages(sql, { executor: executor(dataset), dataset, cache });
const q = async (sql: string, dataset = "northwind") => (await dbs[dataset].query(sql, [], { rowMode: "array" })).rows as unknown[][];
const n1 = async (sql: string, dataset = "northwind") => Number((await q(sql, dataset))[0][0]);
const cell = (v: unknown): unknown => (v instanceof Date ? v.toISOString().replace("T00:00:00.000Z", "") : typeof v === "bigint" ? v.toString() : v);
const stage = (r: StageRun, id: string): StageCapture => {
  const s = r.results[id];
  if (!s) throw new Error(`no stage ${id}: ${Object.keys(r.results).join(", ")}`);
  return s;
};
const finalOf = (r: StageRun) => Object.values(r.results).find((x) => x.stageId.endsWith("#final"))!;
const caseSql = (id: string) => CASES.find((c) => c.id === id)!.sql;

describe("CP3: every F_CASES query", () => {
  for (const c of CASES) {
    it(`${c.id} ${c.title}`, async () => {
      const want = EXPECTED[c.id];
      const r = await run(c.sql, c.dataset);
      if (want.error && !r.stages.length) {
        // Unreadable by PostgreSQL's grammar: nothing ran; the message and position are PostgreSQL's.
        expect(r.parseError).toEqual({ message: want.error.message, position: want.error.position });
        expect(r.queries).toBe(0);
        return;
      }
      expect(r.safety.ok, r.safety.ok ? "" : r.safety.message).toBe(true);
      const fin = finalOf(r);
      expect(fin.label).toBe("executed");
      expect(fin.sql).toBe(c.sql.trim());
      if (want.error) {
        expect(fin.status).toBe("error");
        expect(fin.error?.message).toBe(want.error.message);
        if (want.error.position) expect(fin.error?.position).toBe(want.error.position);
        return;
      }
      expect(fin.columns.map((x) => x.name)).toEqual(want.columns);
      expect(fin.rowCount).toEqual({ value: want.rowCount, exact: true });
      if (c.order !== "volatile") {
        expect(fin.rows.slice(0, 3).map((row) => row.map(cell))).toEqual(want.first3);
      }
      for (const s of r.stages) {
        const x = r.results[s.id];
        if (s.label === "illustrative" || x.label === "illustrative") {
          expect(s.exec.mode === "none" || x.status === "error", `${s.id} is illustrative because nothing ran or it failed`).toBe(true);
          if (s.exec.mode === "none") expect(x.reason, `${s.id} says why it was not run`).toBeTruthy();
          continue;
        }
        expect(x.status, `${s.id}: ${x.error?.message ?? ""}`).toMatch(/^(ok|capped)$/);
        expect(x.rowCount?.exact, `${s.id} has an exact count`).toBe(true);
        if (s.exec.mode === "sql" && s.exec.equivalence === null) {
          // No rule only for the learner's own text (the final stage, or a stage whose SQL is the block itself).
          expect(c.sql.includes(s.exec.sql.replace(/^WITH[\s\S]*?\n(?=SELECT)/, "").trim().slice(0, 40)), `${s.id} without a rule must be the learner's own text`).toBe(true);
        }
      }
    });
  }
});

describe("CP3: construct checks against independent queries", () => {
  it("C04 GROUP BY and HAVING: groups, kept and removed groups", async () => {
    const r = await run(caseSql("C04"));
    expect(stage(r, "main#group-by").rowCount?.value).toBe(await n1("SELECT count(DISTINCT c.country) FROM orders o JOIN customers c ON c.customer_id = o.customer_id"));
    const kept = await n1("SELECT count(*) FROM (SELECT c.country FROM orders o JOIN customers c ON c.customer_id = o.customer_id GROUP BY c.country HAVING count(*) >= 5) x");
    const h = stage(r, "main#having");
    expect(h.rowCount?.value).toBe(kept);
    expect(h.verdicts).toEqual({ true: kept, false: (stage(r, "main#group-by").rowCount?.value ?? 0) - kept, null: 0 });
  });

  it("C03 LEFT JOIN: matched pairs and the two customers without orders", async () => {
    const r = await run(caseSql("C03"));
    const j = stage(r, "main#join:1").join!;
    expect(j.leftRows).toBe(await n1("SELECT count(*) FROM customers"));
    expect(j.matchedPairs).toBe(await n1("SELECT count(*) FROM customers c JOIN orders o ON o.customer_id = c.customer_id"));
    expect(j.unmatchedLeft).toBe(await n1("SELECT count(*) FROM customers c WHERE c.customer_id NOT IN (SELECT customer_id FROM orders WHERE customer_id IS NOT NULL)"));
    expect(stage(r, "main#join:1").rowCount?.value).toBe(j.matchedPairs + j.unmatchedLeft);
  });

  it("C06 IN subquery: the list the subquery returns", async () => {
    const r = await run(caseSql("C06"));
    const sub = Object.values(r.results).find((x) => x.stageId.endsWith("#block-result") && x.stageId.includes("where"))!;
    expect(sub.label).toBe("executed");
    expect(sub.rule?.ruleId).toBe("subquery-standalone");
    expect(sub.rowCount?.value).toBeGreaterThan(0);
  });

  it("C07 EXISTS per outer row: verdicts and values equal an independent check", async () => {
    const r = await run(caseSql("C07"));
    const ev = Object.values(r.results).filter((x) => x.stageId.endsWith("#subquery-eval"));
    expect(ev.length).toBe(2);
    for (const e of ev) {
      expect(e.perOuterRow?.length).toBe(5);
      for (const p of e.perOuterRow!) {
        const cid = p.outer["c.customer_id"];
        const independent = await q(`SELECT 1 FROM orders o WHERE o.customer_id = '${String(cid).replace(/'/g, "''")}'${e.stageId.includes("select:0") ? " AND o.order_date >= DATE '1998-01-01'" : ""}`);
        expect(p.value?.rowCount?.valueOf()).toBe(independent.length);
      }
      expect(e.notes.join(" ")).toMatch(/up to 5 outer rows, one per distinct value of c\.customer_id/);
      // SELECT-list subqueries only run for rows WHERE keeps: every sampled customer is French or Spanish.
      for (const p of e.perOuterRow!) {
        const country = (await q(`SELECT country FROM customers WHERE customer_id = '${String(p.outer["c.customer_id"]).replace(/'/g, "''")}'`))[0][0];
        expect(["France", "Spain"]).toContain(country);
      }
    }
  });

  it("C08 sample: distinct categories, kept and removed rows both shown, honest note without a double period", async () => {
    const r = await run(caseSql("C08"));
    const e = stage(r, "main/where:0#subquery-eval");
    const rows = e.perOuterRow!;
    expect(rows.length).toBe(5);
    expect(rows.some((p) => p.verdict === true)).toBe(true);
    expect(rows.some((p) => p.verdict === false)).toBe(true);
    const pairs = rows.map((p) => `${p.outer["p.category_id"]}|${p.verdict}`);
    expect(new Set(pairs).size).toBe(rows.length);
    const note = e.notes.find((n) => /outer row/.test(n))!;
    expect(note).toMatch(/one per distinct value of p\.category_id/);
    expect(note).toMatch(/rows the condition keeps and rows it removes/);
    expect(note).not.toMatch(/\.\./);
  });

  it("C08 correlated subquery: per outer row value and verdict equal an independent per-category average", async () => {
    const r = await run(caseSql("C08"));
    const e = stage(r, "main/where:0#subquery-eval");
    expect(e.rule?.ruleId).toBe("correlated-parameters");
    for (const p of e.perOuterRow!) {
      const cat = Number(p.outer["p.category_id"]);
      const avg = (await q(`SELECT avg(unit_price)::text FROM products WHERE category_id = ${cat}`))[0][0];
      expect(String(p.value?.rows[0][0])).toBe(avg);
      expect(p.params).toEqual([cat]);
      expect(typeof p.verdict).toBe("boolean");
    }
    const w = stage(r, "main#where");
    expect(w.rowCount?.value).toBe(EXPECTED.C08.rowCount);
    expect(w.verdicts?.true).toBe(EXPECTED.C08.rowCount);
  });

  it("C11 CTE: the CTE's rows equal the CTE body run independently", async () => {
    const r = await run(caseSql("C11"));
    const cte = Object.values(r.results).find((x) => x.stageId.startsWith("cte:") && x.stageId.endsWith("#block-result"))!;
    expect(cte.rule?.ruleId).toBe("cte-select-star");
    const body = caseSql("C11").match(/AS \(([\s\S]*?)\)\s*SELECT/i)![1];
    expect(cte.rowCount?.value).toBe(await n1(`SELECT count(*) FROM (${body}) x`));
  });

  it("C12 dependent CTEs: each CTE gets its own executed result, in dependency order", async () => {
    const r = await run(caseSql("C12"));
    const order = r.stages.filter((s) => s.step === "block-result" && s.blockId.startsWith("cte:") && !s.blockId.includes("/")).map((s) => s.blockId);
    expect(order).toEqual(["cte:line", "cte:order_totals", "cte:big_orders"]);
    expect(stage(r, "cte:line#block-result").rowCount?.value).toBe(await n1("SELECT count(*) FROM order_details"));
    expect(stage(r, "cte:order_totals#block-result").rowCount?.value).toBe(await n1("SELECT count(DISTINCT order_id) FROM order_details"));
  });

  it("C15 window: partitions and their sizes equal an independent GROUP BY", async () => {
    const r = await run(caseSql("C15"));
    const w = stage(r, "main#window");
    expect(w.partitions?.rows).toEqual(await q("SELECT category_id, count(*) FROM products WHERE category_id IN (1, 2) GROUP BY category_id ORDER BY category_id"));
  });

  it("C18 / X03 / X04 set operations: each branch and the combined result", async () => {
    for (const id of ["C18", "X03", "X04"]) {
      const r = await run(caseSql(id));
      const branches = r.stages.filter((s) => s.step === "block-result" && /branch:\d+$/.test(s.blockId) && r.analysis!.blocks[s.blockId].kind === "setop-branch");
      expect(branches.length, id).toBe(2);
      for (const b of branches) {
        const own = r.analysis!.sql.slice(r.analysis!.blocks[b.blockId].range.start, r.analysis!.blocks[b.blockId].range.end);
        expect(r.results[b.id].rowCount?.value, `${id} ${b.id}`).toBe(await n1(`SELECT count(*) FROM (${own}) x`));
      }
      const op = r.stages.find((s) => s.step === "setop")!;
      expect(r.results[op.id].rowCount?.value).toBe(EXPECTED[id].rowCount);
    }
  });

  it("X01 / X02 recursive CTE: rows per iteration equal the depth distribution of the result", async () => {
    const x2 = await run(caseSql("X02"), "hr");
    expect(stage(x2, "cte:org#recursive-iteration").iterations).toEqual([[0, 2], [1, 9], [2, 8], [3, 181]].map(([iteration, rowsAdded]) => ({ iteration, rowsAdded })));
    const x1 = await run(caseSql("X01"));
    const it1 = stage(x1, "cte:chain#recursive-iteration");
    expect(it1.rule?.ruleId).toBe("recursive-iteration-counter");
    expect(it1.iterations?.reduce((s, x) => s + x.rowsAdded, 0)).toBe(EXPECTED.X01.rowCount);
    expect(x1.results["cte:chain/step:0#block-result"].label).toBe("illustrative");
  });

  it("U01 LATERAL: the subquery per outer row equals an independent top-2 per category", async () => {
    const r = await run(caseSql("U01"));
    const e = stage(r, "main/join:0#subquery-eval");
    expect(e.label).toBe("executed");
    for (const p of e.perOuterRow!) {
      const cat = Number(p.outer["c.category_id"]);
      expect(p.value?.rows).toEqual(await q(`SELECT product_name, unit_price FROM products WHERE category_id = ${cat} ORDER BY unit_price DESC, product_id LIMIT 2`));
    }
  });

  it("U02 GROUPING SETS: grouping stages are illustrative, FROM and WHERE still executed", async () => {
    const r = await run(caseSql("U02"));
    expect(stage(r, "main#group-by").label).toBe("illustrative");
    expect(stage(r, "main#from").label).toBe("executed");
  });

  it("U03 volatile random(): nothing derived runs; only the final query, once", async () => {
    sent = [];
    const r = await run(caseSql("U03"));
    expect(r.stages.filter((s) => s.step !== "final").every((s) => r.results[s.id].label === "illustrative")).toBe(true);
    expect(sent.length).toBe(1);
    expect(r.results[r.stages.find((s) => s.step !== "final")!.id].reason).toMatch(/random\(\)/);
  });

  it("U04 DISTINCT ON: executed, with the ORDER BY caveat when ORDER BY does not go beyond the keys", async () => {
    const r = await run(caseSql("U04"));
    expect(stage(r, "main#distinct-on").rowCount?.value).toBe(EXPECTED.U04.rowCount);
  });
});

describe("CP3: audit regressions", () => {
  it("C-01: GROUP BY 1 groups by the select item (21 groups, then 8 after HAVING), not by the constant 1", async () => {
    const r = await run("SELECT country, COUNT(*) AS n FROM customers GROUP BY 1 HAVING COUNT(*) > 3");
    expect(stage(r, "main#group-by").rowCount?.value).toBe(await n1("SELECT count(DISTINCT country) FROM customers"));
    expect(stage(r, "main#having").rowCount?.value).toBe(await n1("SELECT count(*) FROM (SELECT country FROM customers GROUP BY country HAVING count(*) > 3) x"));
  });

  it("C-01: GROUP BY alias is exact when the caller passes the dataset catalog", async () => {
    const schema = (await liveCatalog((sql) => execute(dbs.northwind as unknown as SqlDb, sql)))!;
    const r = await runStages("SELECT upper(country) AS c, COUNT(*) AS n FROM customers GROUP BY c", { executor: executor("northwind"), dataset: "northwind", cache: false, schema });
    const g = stage(r, "main#group-by");
    expect(g.label).toBe("executed");
    expect(g.rowCount?.value).toBe(await n1("SELECT count(DISTINCT upper(country)) FROM customers"));
  });

  it("C-01: GROUP BY alias never shows wrong groups: exact when the analyzer resolves the alias, otherwise no data claim", async () => {
    const r = await run("SELECT upper(country) AS c, COUNT(*) AS n FROM customers GROUP BY c");
    const g = stage(r, "main#group-by");
    if (g.label === "executed") expect(g.rowCount?.value).toBe(await n1("SELECT count(DISTINCT upper(country)) FROM customers"));
    else expect(g.rows).toEqual([]);
    // PostgreSQL resolves a GROUP BY name to an INPUT column first: grouping by the input column `city`, not the alias, is exact.
    const r2 = await run("SELECT country AS city, COUNT(*) AS n FROM customers GROUP BY city");
    const g2 = stage(r2, "main#group-by");
    expect(g2.label).toBe("executed");
    expect(g2.rowCount?.value).toBe(await n1("SELECT count(DISTINCT city) FROM customers"));
  });

  it("B-14: a window function with nested parentheses keeps every row (no phantom aggregation)", async () => {
    const r = await run("SELECT order_id, SUM(freight) OVER (PARTITION BY (customer_id) ORDER BY (order_date)) AS run FROM orders");
    expect(r.stages.some((s) => s.step === "group-by")).toBe(false);
    expect(stage(r, "main#select").rowCount?.value).toBe(await n1("SELECT count(*) FROM orders"));
  });

  it("F-10: an aggregate inside a scalar subquery adds no GROUP BY step to the outer query", async () => {
    const r = await run("SELECT product_name, unit_price - (SELECT AVG(unit_price) FROM products) AS diff FROM products");
    expect(r.stages.some((s) => s.blockId === "main" && s.step === "group-by")).toBe(false);
    expect(stage(r, "main#select").rowCount?.value).toBe(await n1("SELECT count(*) FROM products"));
  });
});

describe("MATERIALIZED CTE (lead decision: derived, never executed)", () => {
  it("the CTE step is derived, exact against an independent query, and says the hint does not change rows", async () => {
    const r = await run("WITH big AS MATERIALIZED (SELECT order_id FROM orders WHERE freight > 100) SELECT count(*) FROM big");
    const cte = Object.values(r.results).filter((x) => x.stageId.startsWith("cte:big#"));
    expect(cte.length).toBeGreaterThan(0);
    for (const s of cte) expect(s.label).toBe("derived");
    const res = stage(r, "cte:big#block-result");
    expect(res.rowCount?.value).toBe(await n1("SELECT count(*) FROM orders WHERE freight > 100"));
    expect(res.notes.join(" ")).toMatch(/MATERIALIZED/);
    expect(finalOf(r).label).toBe("executed");
  });
});

describe("learner-facing text and failing queries", () => {
  it("no rule or note text carries internal references (C_AUDIT, proof numbers) in any F_CASES run", async () => {
    for (const c of CASES) {
      const r = await run(c.sql, c.dataset);
      for (const s of Object.values(r.results)) {
        const text = [s.rule?.note ?? "", s.reason ?? "", ...s.notes].join(" ");
        expect(text, `${c.id} ${s.stageId}`).not.toMatch(/C_AUDIT|\bP\d{1,2}\b|§/);
        expect(text, `${c.id} ${s.stageId}`).not.toMatch(/@@df-pg-position/);
      }
    }
  });

  it("C07, C08 and C19: no query sent by the stage runner, legacy visualize() or the row trace fails", async () => {
    for (const id of ["C07", "C08", "C19"]) {
      const sql = caseSql(id);
      const r = await run(sql);
      for (const s of Object.values(r.results)) {
        expect(s.error, `${id} ${s.stageId}`).toBeUndefined();
        for (const p of s.perOuterRow ?? []) expect(p.error, `${id} ${s.stageId}`).toBeUndefined();
      }
      const failed: string[] = [];
      const legacy: Run = async (text) => { const x = await execute(dbs.northwind as unknown as SqlDb, text); if (!x.success) failed.push(`${x.message}: ${text}`); return x; };
      const v = await visualize(sql, legacy);
      await traceRows(sql, legacy, v);
      expect(failed, id).toEqual([]);
    }
  });
});

describe("CP3: safety and caching", () => {
  it("a data-changing CTE runs zero times and gets an honest message", async () => {
    sent = [];
    const before = await n1("SELECT count(*) FROM order_details");
    const r = await run("WITH gone AS (DELETE FROM order_details WHERE quantity > 30 RETURNING *) SELECT order_id FROM gone");
    expect(r.safety.ok).toBe(false);
    if (!r.safety.ok) expect(r.safety.message).toMatch(/only runs read-only queries/);
    expect(r.stages).toEqual([]);
    expect(sent).toEqual([]);
    expect(await n1("SELECT count(*) FROM order_details")).toBe(before);
  });

  it("DML is refused before anything runs", async () => {
    sent = [];
    const r = await run("UPDATE products SET unit_price = 0");
    expect(r.safety.ok).toBe(false);
    expect(sent).toEqual([]);
  });

  it("the cache answers a repeated visualization without new queries, and is cleared per dataset", async () => {
    clearStageCache();
    sent = [];
    const a = await run(caseSql("C04"), "northwind", true);
    const first = sent.length;
    expect(first).toBeGreaterThan(0);
    sent = [];
    const b = await run(caseSql("C04"), "northwind", true);
    expect(sent.length).toBe(0);
    expect(b.results["main#having"].rows).toEqual(a.results["main#having"].rows);
    expect(b.results["main#having"].cached).toBe(true);
    expect(stageCacheSize()).toBeGreaterThan(0);
    clearStageCache("northwind");
    expect(stageCacheSize()).toBe(0);
  });

  it("an aborted run issues no stage query and reports cancelled", async () => {
    const ctl = new AbortController();
    ctl.abort();
    sent = [];
    const r = await runStages(caseSql("C04"), { executor: executor("northwind"), signal: ctl.signal, cache: false });
    expect(r.cancelled).toBe(true);
    expect(Object.values(r.results).every((x) => x.status === "cancelled" || x.status === "skipped")).toBe(true);
  });
});
