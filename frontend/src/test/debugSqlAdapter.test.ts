// @vitest-environment node
/**
 * SQL Debug Studio adapter (lib/debug/sqlAdapter.ts) on a real PGlite with Northwind, through the stage runner's handleExecutor.
 *
 * Covers: start states (paused at unit 0 or at the first breakpoint), honest failures (syntax error with its location, DML and
 * several statements refused with nothing sent), navigation (over / back / into a CTE / out to the consumer / resume between
 * breakpoints / completed at the end), cancellation and stale starts, EXPLAIN and EXPLAIN ANALYZE (refused after a refusal), and
 * the adapter inside a DebugSession.
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import type { SqlDb } from "../site/lib/sqlRunner";
import { explainOn } from "../site/lib/visual/exec/plan";
import { handleExecutor, type Executor } from "../site/lib/visual/exec/stageRunner";
import { SQL_CAPABILITIES, SqlDebugAdapter } from "../site/lib/debug/sqlAdapter";
import { DebugSession } from "../site/lib/debug/session";
import type { DebugBreakpoint, DebugStartRequest } from "../site/lib/debug/types";

let db: PGlite;
let base: Executor;
let sent = 0;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(northwind);
  base = await handleExecutor(db as unknown as SqlDb);
}, 120_000);
afterAll(async () => { await db.close(); });

const executor: Executor = (items, o) => { sent += items.length; return base(items, o); };
const make = () => new SqlDebugAdapter({ executor, dataset: "northwind", explain: (sql, o) => explainOn(db as unknown as SqlDb, sql, o) });
const req = (source: string, breakpoints?: DebugBreakpoint[]): DebugStartRequest => ({ source, docVersion: 1, dataset: "northwind", ...(breakpoints ? { breakpoints } : {}) });
const go = (a: SqlDebugAdapter, source: string, breakpoints?: DebugBreakpoint[]) => a.start(req(source, breakpoints), new AbortController().signal);
const bp = (line: number, id = `bp${line}`): DebugBreakpoint => ({ id, line, enabled: true });

const CTE_SQL = "WITH a AS (SELECT * FROM orders WHERE freight > 50),\nb AS (SELECT customer_id, count(*) AS n FROM a GROUP BY customer_id)\nSELECT * FROM b WHERE n > 1";

describe("start", () => {
  it("pauses at the first unit with honest capabilities and one stage event per unit", async () => {
    const a = make();
    const s = await go(a, "SELECT company_name FROM customers WHERE country = 'Germany'");
    expect(a.language).toBe("sql");
    expect(a.mode).toBe("sql-logical");
    expect(a.capabilities).toEqual(SQL_CAPABILITIES);
    expect(SQL_CAPABILITIES).toMatchObject({ breakpoints: true, stepInto: true, stepOver: true, stepOut: true, stepBack: true, intermediateResults: true, executionPlan: true, traceReplay: false, variableInspection: false, stackInspection: false, livePause: false, conditionalBreakpoints: false, hitCountBreakpoints: false, logpoints: false });
    expect(s.status).toBe("paused");
    expect(s.position).toBe(0);
    expect(s.stopReason).toBe("start");
    expect(s.total).toBe(s.units.length);
    expect(s.timeline).toHaveLength(s.units.length);
    expect(s.timeline.every((e) => e.kind === "stage")).toBe(true);
    expect(s.location).toEqual(s.units[0].location);
    expect(s.stage?.unitId).toBe(s.units[0].id);
    expect(s.notes.join(" ")).toMatch(/Logical inspection checkpoints/);
    expect(await a.getVariables()).toEqual([]);
    expect(await a.getFrames()).toEqual([]);
  });

  it("starts at the first unit containing an enabled breakpoint line", async () => {
    const a = make();
    const s = await go(a, CTE_SQL, [bp(1, "off-1"), bp(2)].map((b) => (b.id === "off-1" ? { ...b, enabled: false } : b)));
    expect(s.status).toBe("paused");
    expect(s.units[s.position].block).toBe("b");
    expect(s.stopReason).toBe("bp2");
    expect(s.position).toBe(s.units.findIndex((u) => u.block === "b"));
  });
});

describe("honest failures", () => {
  it("invalid syntax: failed with PostgreSQL's message and location, nothing sent", async () => {
    const before = sent;
    const s = await go(make(), "SELECT *\nFROM customers\nWHERE country = = 'x'");
    expect(s.status).toBe("failed");
    expect(s.error?.type).toBe("SyntaxError");
    expect(s.error?.message).toMatch(/syntax error/);
    expect(s.error?.location?.line).toBe(3);
    expect(s.units).toEqual([]);
    expect(s.notes.join(" ")).toMatch(/Run/);
    expect(sent).toBe(before);
  });

  it("DML is refused and never runs", async () => {
    const rows = Number(((await db.query("SELECT count(*) FROM shippers", [], { rowMode: "array" })).rows as unknown[][])[0][0]);
    const before = sent;
    const a = make();
    const s = await go(a, "DELETE FROM shippers");
    expect(s.status).toBe("failed");
    expect(s.error?.type).toBe("Refused");
    expect(s.error?.message).toMatch(/read-only/);
    expect(sent).toBe(before);
    expect(Number(((await db.query("SELECT count(*) FROM shippers", [], { rowMode: "array" })).rows as unknown[][])[0][0])).toBe(rows);
    const plan = await a.explain({ analyze: true });
    expect(plan.ok).toBe(false);
    expect(plan.message).toMatch(/read-only/);
  });

  it("several statements are refused", async () => {
    const s = await go(make(), "SELECT 1; SELECT 2");
    expect(s.status).toBe("failed");
    expect(s.error?.type).toBe("MultipleStatements");
  });

  it("a runtime error in the query itself is the result: failed, with its location", async () => {
    const s = await go(make(), "SELECT 1 / (freight - freight)\nFROM orders");
    expect(s.status).toBe("failed");
    expect(s.error?.type).toBe("QueryError");
    expect(s.error?.message).toMatch(/division by zero/);
    expect(s.units.length).toBeGreaterThan(0);
  });
});

describe("navigation", () => {
  it("over, back, goTo and completed at the end", async () => {
    const a = make();
    const s0 = await go(a, "SELECT company_name FROM customers WHERE country = 'Germany'");
    const s1 = await a.stepOver();
    expect(s1.position).toBe(1);
    expect(s1.location).toEqual(s0.units[1].location);
    expect((await a.stepBack()).position).toBe(0);
    expect((await a.stepBack()).position).toBe(0);
    let s = s1;
    for (let i = 0; i < s0.total + 2; i++) s = await a.stepOver();
    expect(s.position).toBe(s0.total - 1);
    expect(s.status).toBe("completed");
    expect(s.stopReason).toBe("end");
    expect(s.units[s.position].kind).toBe("final");
    const back = await a.goTo(1);
    expect(back.status).toBe("paused");
    expect(back.position).toBe(1);
  });

  it("stepInto enters the CTE a checkpoint reads; stepOut returns to the consumer", async () => {
    const a = make();
    const s0 = await go(a, CTE_SQL);
    const mainFrom = s0.units.findIndex((u) => u.id === "main#from");
    const s1 = await a.goTo(mainFrom);
    expect(s1.position).toBe(mainFrom);
    const into = await a.stepInto();
    expect(into.units[into.position].block).toBe("b");
    expect(into.position).toBe(s0.units.findIndex((u) => u.block === "b"));
    // b reads a: into again from b's FROM goes to a's first checkpoint.
    const intoA = await a.stepInto();
    expect(intoA.units[intoA.position].block).toBe("a");
    expect(intoA.position).toBe(0);
    // Out of a: the first checkpoint after a's block, i.e. b's first one.
    const out = await a.stepOut();
    expect(out.units[out.position].block).toBe("b");
    const out2 = await a.stepOut();
    expect(out2.units[out2.position].id).toBe("main#from");
    // A checkpoint that reads only tables: into = next.
    const first = await a.goTo(0);
    expect(first.units[0].id).toBe("cte:a#from");
    expect((await a.stepInto()).position).toBe(1);
    // Out of the main query: the end.
    await a.goTo(mainFrom);
    const end = await a.stepOut();
    expect(end.status).toBe("completed");
  });

  it("resume stops at each checkpoint containing a breakpoint line, then completes", async () => {
    const a = make();
    const s0 = await go(a, CTE_SQL, [bp(2)]);
    const hits = [s0.position];
    let s = s0;
    for (let guard = 0; guard < 50 && s.status !== "completed"; guard++) {
      s = await a.resume();
      hits.push(s.position);
    }
    expect(s.status).toBe("completed");
    for (const i of hits) {
      const loc = s0.units[i].location!;
      expect(2 >= loc.line && 2 <= (loc.endLine ?? loc.line)).toBe(true);
    }
    expect(hits).toEqual(s0.units.map((u, i) => (u.location && u.location.line <= 2 && (u.location.endLine ?? u.location.line) >= 2 ? i : -1)).filter((i) => i >= 0));
    // Breakpoints changed mid-session: resume uses the new list.
    await a.goTo(0);
    await a.setBreakpoints([bp(3, "main")]);
    const r = await a.resume();
    expect(r.stopReason).toBe("main");
    expect(r.units[r.position].block).toBe("main");
    // No breakpoints left ahead: resume runs to the end.
    await a.setBreakpoints([]);
    const e = await a.resume();
    expect(e.status).toBe("completed");
    expect(e.stopReason).toBe("end");
  });
});

describe("cancel and stale", () => {
  it("an aborted signal gives a cancelled state with nothing sent", async () => {
    const before = sent;
    const ctl = new AbortController();
    const p = make().start(req("SELECT * FROM customers"), ctl.signal);
    ctl.abort();
    const s = await p;
    expect(s.status).toBe("cancelled");
    expect(s.units).toEqual([]);
    expect(sent).toBe(before);
  });

  it("cancel() stops the in-flight start; a newer start makes the older one stale", async () => {
    const a = make();
    const p = go(a, "SELECT * FROM customers");
    await a.cancel();
    expect((await p).status).toBe("cancelled");
    const older = go(a, "SELECT * FROM orders");
    const newer = go(a, "SELECT * FROM customers WHERE country = 'France'");
    const [o, n] = await Promise.all([older, newer]);
    expect(o.status).toBe("cancelled");
    expect(n.status).toBe("paused");
    expect(n.units.some((u) => u.sql?.includes("France"))).toBe(true);
    await a.dispose();
    const after = await a.stepOver();
    expect(after.units).toEqual([]);
  });
});

describe("explain", () => {
  it("plain EXPLAIN gives estimates with plan-node help; ANALYZE says it executed", async () => {
    const a = make();
    expect((await a.explain({ analyze: false })).ok).toBe(false);
    await go(a, "SELECT c.country, count(*) FROM customers c JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.country");
    const p = await a.explain({ analyze: false });
    expect(p.ok).toBe(true);
    expect(p.analyze).toBe(false);
    expect(p.root?.type).toBeTruthy();
    expect(p.root?.actualRows).toBeUndefined();
    const all: NonNullable<typeof p.root>[] = [];
    const walk = (n: NonNullable<typeof p.root>) => { all.push(n); n.children.forEach(walk); };
    walk(p.root!);
    expect(all.some((n) => n.help)).toBe(true);
    expect(p.message).toMatch(/does not run/);
    const an = await a.explain({ analyze: true });
    expect(an.ok).toBe(true);
    expect(an.analyze).toBe(true);
    expect(an.root?.actualRows).toBeDefined();
    expect(an.message).toMatch(/executed your query/);
  });
});

describe("inside a DebugSession", () => {
  it("start, step and dispose through the session", async () => {
    const session = new DebugSession(make());
    const s = await session.start(req("SELECT company_name FROM customers ORDER BY company_name LIMIT 5"));
    expect(s.status).toBe("paused");
    const s1 = await session.command("stepOver");
    expect(s1.position).toBe(1);
    const end = await session.goTo(s.total - 1);
    expect(end.status).toBe("completed");
    expect(end.units[end.position].outputRows).toBe(5);
    await session.dispose();
    expect(session.state.status).toBe("disposed");
  });
});
