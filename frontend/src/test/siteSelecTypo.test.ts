// @vitest-environment node
// The "SELEC 1" quirk (security-regression brief 2.3): a typo in the first keyword was refused as "SELEC statements change data,
// the schema or the session … read-only" instead of PostgreSQL's syntax error. Now it is reported as PostgreSQL would report it
// (42601, `syntax error at or near "SELEC"`, position 1) and is still refused before anything reaches the database.
// Real statements that change data are still refused exactly as before.
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { HIDDEN_ROWS, execute, submit, unknownCommandWord, type SqlDb } from "../site/lib/sqlRunner";
import { explainError } from "../site/lib/errorHelp";

let pg: PGlite;
let db: SqlDb;
let sent: string[] = [];
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(northwind);
  // Record every statement sent, to prove a refused or mistyped statement never reaches PostgreSQL.
  db = { exec: (sql: string, o?: { rowMode?: "array" | "object" }) => { sent.push(sql); return pg.exec(sql, o); } } as SqlDb;
}, 90_000);
afterAll(async () => { await pg.close(); });

const REF = "SELECT 1 AS x";

describe("a mistyped first keyword is a syntax error", () => {
  it("PostgreSQL itself calls SELEC 1 a syntax error at SELEC (the message the app now shows)", async () => {
    await expect(pg.exec("SELEC 1")).rejects.toThrow('syntax error at or near "SELEC"');
  });

  it("Run (read-only exercise): SQL_ERROR with PostgreSQL's message and position, the Syntax error hint, nothing sent", async () => {
    sent = [];
    const r = await execute(db, "SELEC 1", { policy: "read-only" });
    expect(r).toMatchObject({ success: false, error_type: "SQL_ERROR", message: 'syntax error at or near "SELEC"', error_position: 1 });
    expect(explainError(r.message)?.title).toBe("Syntax error");
    expect(sent).toEqual([]);
  });

  it("keeps the case as typed and finds a later statement's typo", async () => {
    expect((await execute(db, "  slect *\nFROM products", { policy: "read-only" })).message).toBe('syntax error at or near "slect"');
    const r = await execute(db, "SELECT 1;\nSELCT 2", { policy: "read-only" });
    expect(r).toMatchObject({ error_type: "SQL_ERROR", message: 'syntax error at or near "SELCT"', error_position: 11 });
  });

  it("Submit: the usual error verdict, not the not-allowed verdict", async () => {
    const r = await submit(db, "SELEC 1", REF, false, null, HIDDEN_ROWS, { policy: "read-only" });
    expect(r.correct).toBe(false);
    expect(r.message).toBe("Your query has an error.");
    expect(r.feedback).toEqual(['syntax error at or near "SELEC"']);
  });

  it("own-tables / own-data exercises say syntax error too (they refused it as unreadable)", async () => {
    expect((await execute(db, "SELEC 1", { policy: "own-tables" })).message).toBe('syntax error at or near "SELEC"');
  });

  it("statements that do change data are still refused as before", async () => {
    sent = [];
    const del = await execute(db, "DELETE FROM products", { policy: "read-only" });
    expect(del.error_type).toBe("READ_ONLY");
    expect(del.message).toMatch(/DELETE statements change data/);
    const sub = await submit(db, "DELETE FROM products;", REF, false, null, HIDDEN_ROWS, { policy: "read-only" });
    expect(sub.message).toBe("This statement is not allowed in this exercise.");
    const set = await execute(db, "SET ROLE postgres", { policy: "read-only" });
    expect(set.error_type).toBe("READ_ONLY");
    expect(sent).toEqual([]);
  });

  it("without a policy (Playground) nothing changes: PostgreSQL's own error", async () => {
    const r = await execute(db, "SELEC 1");
    expect(r).toMatchObject({ error_type: "SQL_ERROR" });
    expect(r.message).toContain('syntax error at or near "SELEC"');
  });
});

describe("unknownCommandWord", () => {
  it("only words no PostgreSQL statement starts with", async () => {
    for (const ok of ["SELECT 1", "with x as (select 1) select * from x", "(SELECT 1)", "VALUES (1)", "TABLE products", "EXPLAIN SELECT 1", "DELETE FROM t", "-- note\nSELECT 1", ""]) {
      expect(await unknownCommandWord(ok), ok).toBeNull();
    }
    expect((await unknownCommandWord("/* c */ FORM products"))?.message).toBe('syntax error at or near "FORM"');
    expect(await unknownCommandWord("SELECT 'unterminated")).toBeNull();
  });
});
