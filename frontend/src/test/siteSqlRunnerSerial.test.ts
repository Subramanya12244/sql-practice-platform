// @vitest-environment node
// Stage 3 QA: runRaw serialises its wrapped transactions per database. Without it, two concurrent runs on one PGlite connection
// (the visualizer still stepping while Submit grades with hidden rows) interleaved BEGIN / setup / ROLLBACK and a correct answer
// failed at random with "duplicate key value violates unique constraint". Real PostgreSQL (PGlite), nothing mocked.
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { runRaw } from "../site/lib/sqlRunner";

describe("runRaw: one wrapped transaction at a time per database", () => {
  it("concurrent runs that insert the same key as trusted setup all succeed and leave the table unchanged", async () => {
    const pg = new PGlite();
    await pg.exec("CREATE TABLE customers (id text PRIMARY KEY); INSERT INTO customers VALUES ('ALFKI');");
    const setup = "INSERT INTO customers VALUES ('ZZHID1'), ('ZZHID2')";
    const runs = Array.from({ length: 6 }, (_, i) => runRaw(pg, i % 2 ? "SELECT count(*)::int AS n FROM customers" : "SELECT id FROM customers ORDER BY id", { setup }));
    const results = await Promise.all(runs);
    expect(results[1].rows).toEqual([[3]]);
    expect(results[0].rows.map((r) => r[0])).toEqual(["ALFKI", "ZZHID1", "ZZHID2"]);
    const after = await pg.query<{ n: number }>("SELECT count(*)::int AS n FROM customers");
    expect(after.rows[0].n).toBe(1); // every setup was rolled back
    await pg.close();
  }, 60_000);

  it("a refused or failing run releases the lock for the next one", async () => {
    const pg = new PGlite();
    await pg.exec("CREATE TABLE t (id int PRIMARY KEY)");
    const bad = runRaw(pg, "SELECT * FROM missing_table");
    const ctl = runRaw(pg, "COMMIT");
    const good = runRaw(pg, "SELECT 1 AS x");
    await expect(bad).rejects.toThrow();
    await expect(ctl).rejects.toThrow(/Transaction control/);
    expect((await good).rows).toEqual([[1]]);
    await pg.close();
  }, 60_000);
});
