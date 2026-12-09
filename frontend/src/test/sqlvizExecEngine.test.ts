// @vitest-environment node
/**
 * sqlviz stage 2, agent C: the execution engine (sqlRunner additions, the stage batch), the visualizer safety gate and EXPLAIN,
 * on a real in-process PGlite with Northwind.
 */
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { PG_POSITION_MARKER, RunCancelled, cursorable, decodeDbError, execute, runRaw, stripPositionMarker, type SqlDb } from "../site/lib/sqlRunner";
import { runBatch } from "../site/lib/visual/exec/batch";
import { checkVizSql } from "../site/lib/visual/exec/safety";
import { explainOn, toExplanationPlan } from "../site/lib/visual/exec/plan";

let pg: PGlite;
let db: SqlDb;
/** Every statement sent to the database, for "ran zero times" assertions. */
let sent: string[] = [];
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(northwind);
  await pg.exec("ANALYZE");
  const real = pg as unknown as SqlDb;
  db = {
    exec: (sql, o) => { sent.push(sql); return real.exec(sql, o); },
    query: (sql, params, o) => { sent.push(sql); return real.query!(sql, params, o); },
  };
}, 60_000);

const count = async (sql: string) => Number(((await pg.query(sql, [], { rowMode: "array" })).rows as unknown[][])[0][0]);

describe("row caps in the database", () => {
  it("reads at most maxRows + 1 rows through a cursor, with an exact count", async () => {
    const r = await execute(db, "SELECT g FROM generate_series(1, 5000) g ORDER BY g DESC");
    expect(r.success).toBe(true);
    expect(r.rows.length).toBe(1000);
    expect(r.row_count).toBe(5000);
    expect(r.truncated).toBe(true);
    expect(r.rows[0]).toEqual([5000]);
    expect(r.rows[999]).toEqual([4001]);
    expect(sent.some((s) => /FETCH FORWARD 1001 FROM __df_cap/.test(s))).toBe(true);
  });

  it("small results are unchanged and not truncated", async () => {
    const r = await execute(db, "SELECT company_name FROM shippers ORDER BY shipper_id");
    expect(r).toMatchObject({ success: true, row_count: 3, truncated: false });
    expect(r.rows.map((x) => x[0])).toEqual((await pg.query<{ company_name: string }>("SELECT company_name FROM shippers ORDER BY shipper_id")).rows.map((x) => x.company_name));
  });

  it("statements that are not one plain query take the old path (multi-statement, DML, data-changing CTE)", () => {
    expect(cursorable("SELECT 1")).toBe(true);
    expect(cursorable("  WITH a AS (SELECT 1) SELECT * FROM a;")).toBe(true);
    expect(cursorable("SELECT 1; SELECT 2")).toBe(false);
    expect(cursorable("DELETE FROM shippers")).toBe(false);
    expect(cursorable("WITH g AS (DELETE FROM shippers RETURNING *) SELECT * FROM g")).toBe(false);
    expect(cursorable("SELECT * INTO t FROM shippers")).toBe(false);
    expect(cursorable("SELECT 'delete' AS x -- update\n")).toBe(true);
  });

  it("an error keeps PostgreSQL's message and position, measured in the learner's text", async () => {
    const r = await execute(db, "SELECT nope FROM customers");
    expect(r.success).toBe(false);
    expect(r.message).toBe('column "nope" does not exist');
    expect(r.error_position).toBe(8);
  });

  it("decodes the worker's position marker and strips it from the message", () => {
    const e = decodeDbError(new Error(`syntax error at or near "FORM"${PG_POSITION_MARKER}10`)) as Error & { position?: number };
    expect(e.message).toBe('syntax error at or near "FORM"');
    expect(e.position).toBe(10);
    const withStack = new Error(`missing FROM-clause entry for table "p"${PG_POSITION_MARKER}159`);
    expect(withStack.stack ?? "").toContain("@@df-pg-position");
    decodeDbError(withStack);
    expect(withStack.message).toBe('missing FROM-clause entry for table "p"');
    expect(withStack.stack ?? "").not.toContain("@@df-pg-position");
    expect(stripPositionMarker(`a${PG_POSITION_MARKER}12 b${PG_POSITION_MARKER}3`)).toBe("a b");
  });
});

describe("cancellation", () => {
  it("an aborted run sends nothing to the database", async () => {
    const ctl = new AbortController();
    ctl.abort();
    sent = [];
    await expect(runRaw(db, "SELECT 1", { signal: ctl.signal })).rejects.toBeInstanceOf(RunCancelled);
    expect(sent).toEqual([]);
  });

  it("an aborted batch stops before its next stage, rolls back and releases the lock", async () => {
    const ctl = new AbortController();
    sent = [];
    const out = await runBatch(db, [
      { key: "a", sql: "SELECT 1 AS one", maxRows: 5 },
      { key: "b", sql: "SELECT 2 AS two", maxRows: 5 },
      { key: "c", sql: "SELECT 3 AS three", maxRows: 5 },
    ], { signal: ctl.signal, onItem: (i) => { if (i === 0) ctl.abort(); } });
    expect(out[0]).toMatchObject({ ok: true, rows: [[1]] });
    expect(out[1]).toMatchObject({ ok: false, cancelled: true });
    expect(out[2]).toMatchObject({ ok: false, cancelled: true });
    expect(sent.some((s) => s.includes("SELECT 2"))).toBe(false);
    expect(sent[sent.length - 1]).toBe("ROLLBACK");
    // The lock is free: a normal run goes through at once.
    expect((await execute(db, "SELECT 42")).rows).toEqual([[42]]);
  });
});

describe("the stage batch", () => {
  it("one READ ONLY transaction, a savepoint per stage, stable now(), caps and exact counts, typed columns, parameters", async () => {
    const out = await runBatch(db, [
      { key: "ro", sql: "SELECT current_setting('transaction_read_only') AS ro, now()::text AS t", maxRows: 5 },
      { key: "err", sql: "SELECT 1/0", maxRows: 5 },
      { key: "big", sql: "SELECT order_id FROM orders ORDER BY order_id", maxRows: 10, count: true },
      { key: "param", sql: "SELECT count(*) AS n FROM orders WHERE customer_id = $1::varchar", params: ["ALFKI"], maxRows: 5 },
      { key: "again", sql: "SELECT now()::text AS t", maxRows: 5 },
    ]);
    expect(out[0]).toMatchObject({ ok: true, rows: [["on", expect.any(String)]] });
    expect(out[1]).toMatchObject({ ok: false, error: { message: "division by zero" } });
    expect(out[2]).toMatchObject({ ok: true, truncated: true, rowCount: await count("SELECT count(*) FROM orders") });
    expect((out[2] as { rows: unknown[] }).rows.length).toBe(10);
    expect((out[2] as { columns: unknown[] }).columns).toEqual([{ name: "order_id", type: "integer" }]);
    expect(out[3]).toMatchObject({ ok: true, rows: [[await count("SELECT count(*) FROM orders WHERE customer_id = 'ALFKI'")]] });
    // now() is the transaction's start time: identical in every stage of the batch.
    expect((out[4] as { rows: unknown[][] }).rows[0][0]).toBe((out[0] as { rows: unknown[][] }).rows[0][1]);
  });

  it("refuses anything that is not one plain query without sending it", async () => {
    sent = [];
    const out = await runBatch(db, [
      { key: "dm", sql: "WITH g AS (DELETE FROM order_details RETURNING *) SELECT * FROM g", maxRows: 5 },
      { key: "del", sql: "DELETE FROM order_details", maxRows: 5 },
    ]);
    expect(out.every((o) => !o.ok && o.refused)).toBe(true);
    expect(sent.some((s) => /DELETE/i.test(s))).toBe(false);
    expect(await count("SELECT count(*) FROM order_details")).toBeGreaterThan(0);
  });

  it("PostgreSQL itself refuses writes a stage could still contain (READ ONLY + no cursor over data-changing SQL)", async () => {
    const out = await runBatch(db, [{ key: "nv", sql: "SELECT nextval('orders_order_id_seq')", maxRows: 1 }]);
    expect(out[0]).toMatchObject({ ok: false, error: { message: expect.stringMatching(/read-only transaction/) } });
  });

  it("an error position maps back into the stage SQL", async () => {
    const out = await runBatch(db, [{ key: "pos", sql: "SELECT nope FROM customers", maxRows: 1 }]);
    expect(out[0]).toMatchObject({ ok: false, error: { position: 8 } });
  });
});

describe("visualizer safety gate (S3, C-02)", () => {
  it("allows one read-only query", async () => {
    expect(await checkVizSql("WITH r AS (SELECT * FROM orders) SELECT count(*) FROM r")).toEqual({ ok: true });
  });

  it.each([
    ["DML", "DELETE FROM order_details WHERE quantity > 30"],
    ["data-changing CTE", "WITH gone AS (DELETE FROM order_details WHERE quantity > 30 RETURNING *) SELECT order_id FROM gone"],
    ["DDL", "CREATE TABLE t (a int)"],
    ["SELECT INTO", "SELECT * INTO t FROM shippers"],
  ])("refuses %s with an honest message", async (_label, sql) => {
    const v = await checkVizSql(sql);
    expect(v.ok).toBe(false);
    if (!v.ok) {
      expect(v.message).toMatch(/only runs read-only queries/);
      expect(v.message).toMatch(/Nothing was run/);
    }
  });

  it("refuses several statements", async () => {
    const v = await checkVizSql("SELECT 1; SELECT 2");
    expect(v).toMatchObject({ ok: false, code: "multi-statement" });
  });
});

describe("EXPLAIN (S4, S6, C-03)", () => {
  it("plain EXPLAIN of a query: estimates only, nothing executed, statistics present", async () => {
    const r = await explainOn(db, "SELECT c.company_name FROM customers c JOIN orders o ON o.customer_id = c.customer_id");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.analyzed).toBe(false);
    expect(r.statistics).toBe(true);
    expect(r.root.actual).toBeUndefined();
    expect(r.root.estimated.totalCost).toBeGreaterThan(0);
    expect(r.planningMs).toBeUndefined();
  });

  it("plain EXPLAIN of DML is allowed (Plan Mode) and executes nothing", async () => {
    const before = await count("SELECT count(*) FROM order_details");
    const r = await explainOn(db, "DELETE FROM order_details WHERE quantity > 30");
    expect(r).toMatchObject({ ok: true, analyzed: false, root: { type: "ModifyTable", operation: "Delete" } });
    expect(await count("SELECT count(*) FROM order_details")).toBe(before);
  });

  it("EXPLAIN ANALYZE refuses DML and data-changing CTEs before anything runs", async () => {
    for (const sql of ["DELETE FROM order_details WHERE quantity > 30", "WITH g AS (DELETE FROM order_details RETURNING *) SELECT * FROM g"]) {
      sent = [];
      const r = await explainOn(db, sql, { analyze: true });
      expect(r).toMatchObject({ ok: false, refused: true });
      if (!r.ok) expect(r.message).toMatch(/EXPLAIN ANALYZE runs the statement/);
      expect(sent).toEqual([]);
    }
  });

  it("EXPLAIN ANALYZE of a read-only query: actual rows per loop and loops, no timing unless asked", async () => {
    const sql = "SELECT c.customer_id, (SELECT count(*) FROM orders o WHERE o.customer_id = c.customer_id) FROM customers c";
    const r = await explainOn(db, sql, { analyze: true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.analyzed).toBe(true);
    expect(r.root.actual).toMatchObject({ rowsPerLoop: await count("SELECT count(*) FROM customers"), loops: 1 });
    expect(r.root.actual?.totalMs).toBeUndefined();
    expect(r.executionMs).toBeUndefined();
    const sub = r.root.children.find((c) => c.subplanName?.startsWith("SubPlan"));
    expect(sub?.actual?.loops).toBe(await count("SELECT count(*) FROM customers"));
    const t = await explainOn(db, sql, { analyze: true, timing: true });
    expect(t.ok && typeof t.executionMs === "number" && typeof t.root.actual?.totalMs === "number").toBe(true);
    expect(toExplanationPlan(r)).toMatchObject({ analyze: true });
  });

  it("an EXPLAIN error reports the position in the learner's text", async () => {
    const r = await explainOn(db, "SELECT nope FROM customers");
    expect(r).toMatchObject({ ok: false, position: 8 });
  });
});
