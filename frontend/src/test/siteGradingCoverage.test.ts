// @vitest-environment node
// H1 grading audit (production closure, Dec 25): the cases the earlier grading suites did not pin, each through the site's own
// submit() on a real PostgreSQL (PGlite) with Northwind, as siteGradingAuditFix.test.ts does. Grading is not loosened anywhere:
// every "accepted" case below is a query that returns the same rows, and every "rejected" case returns different rows or shape.
//
// Already covered elsewhere (not repeated here):
//  - numeric type rules, float noise vs a cent, NULL vs 0, NaN, bigints, char(n) padding: siteGradingAuditFix "CU-G"
//  - duplicates (UNION ALL vs UNION), ties (ROW_NUMBER vs RANK, LIMIT 1), unmatched rows: siteGradingAuditFix "R04", "FE-1"
//  - runaway cross join capped in the database: siteGradingAuditFix "AR-D"; transaction control refused: "AR-F"
//  - engine crash during the learner's or the hidden run is rethrown, never a verdict: siteGradingAuditFix "review: engine failures"
//  - SELEC typo as a syntax error: siteSelecTypo / siteWorkspaceSelecTypo
//  - timeout / start-up failure / Stop are not attempts (panel level): siteSqlRuntimeReliability; runQuery start-up: siteBrowserDbStartup
//  - submitQuery's own TIMEOUT and STARTUP results: siteGradingEngine.test.ts (this round)
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { HIDDEN_ROWS, isRuntimeFailure, submit, type SqlDb } from "../site/lib/sqlRunner";
import { derivePolicy } from "../site/workspace/adapters/sql/policy";

let pg: PGlite;
let db: SqlDb;
beforeAll(async () => { pg = new PGlite(); await pg.exec(northwind); db = pg as unknown as SqlDb; }, 90_000);
afterAll(async () => { await pg.close(); });

type Key = { column: string; desc: boolean };
const grade = (user: string, ref: string, sortRequired = false, orderBy: Key[] | null = null, hidden: string | null = HIDDEN_ROWS) =>
  submit(db, user, ref, sortRequired, orderBy, hidden);
/** The capability policy the practice page derives from the reference (PracticePanel.policyOpts). */
const withPolicy = async (user: string, ref: string) => submit(db, user, ref, false, null, HIDDEN_ROWS, { policy: (await derivePolicy(ref)).spec });
const count = async (table: string) => Number(((await pg.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]).n);

describe("equivalent queries are accepted (same rows, any spelling)", () => {
  const REF = "SELECT c.company_name, COUNT(o.order_id) AS orders FROM customers c JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.company_name";
  const same: [string, string][] = [
    ["other table aliases", "SELECT cu.company_name, COUNT(x.order_id) AS orders FROM customers cu JOIN orders x ON x.customer_id = cu.customer_id GROUP BY cu.company_name"],
    ["whitespace, tabs, newlines and keyword case", "select   C.COMPANY_NAME ,count( o.ORDER_ID ) as ORDERS\n\tfrom CUSTOMERS c inner join ORDERS o\n   on o.customer_id=c.customer_id\ngroup by 1 ;"],
    ["old-style join in WHERE", "SELECT c.company_name, COUNT(o.order_id) AS orders FROM customers c, orders o WHERE o.customer_id = c.customer_id GROUP BY c.company_name"],
    ["JOIN … USING", "SELECT company_name, COUNT(order_id) AS orders FROM customers JOIN orders USING (customer_id) GROUP BY company_name"],
    ["derived table (subquery in FROM)", "SELECT company_name, orders FROM (SELECT c.company_name, COUNT(*) AS orders FROM customers c JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.company_name) t"],
    ["CTE", "WITH t AS (SELECT c.company_name, COUNT(*) AS orders FROM customers c JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.company_name) SELECT company_name, orders FROM t"],
    ["comments and a trailing semicolon", "-- my answer\nSELECT c.company_name, /* count */ COUNT(o.order_id) AS orders\nFROM customers c JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.company_name; -- done"],
    ["rows in another order when order is not required", "SELECT c.company_name, COUNT(o.order_id) AS orders FROM customers c JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.company_name ORDER BY orders, c.company_name DESC"],
  ];
  it.each(same)("%s", async (_label, sql) => {
    const r = await grade(sql, REF);
    expect(r.feedback).toEqual([]);
    expect(r.correct).toBe(true);
  });

  it("an EXISTS subquery and an IN subquery give the same answer as the semi-join", async () => {
    const ref = "SELECT DISTINCT c.customer_id FROM customers c JOIN orders o ON o.customer_id = c.customer_id";
    expect((await grade("SELECT customer_id FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)", ref)).correct).toBe(true);
    expect((await grade("SELECT customer_id FROM customers WHERE customer_id IN (SELECT customer_id FROM orders)", ref)).correct).toBe(true);
  });
});

describe("order: required vs not", () => {
  const REF = "SELECT product_id, unit_price FROM products ORDER BY unit_price DESC, product_id";
  const KEYS: Key[] = [{ column: "unit_price", desc: true }, { column: "product_id", desc: false }];

  it("order not required: any order of the same rows passes", async () => {
    expect((await grade("SELECT product_id, unit_price FROM products ORDER BY product_id DESC", REF, false, null)).correct).toBe(true);
  });

  it("order required: the wrong direction fails and says the order is wrong", async () => {
    const r = await grade("SELECT product_id, unit_price FROM products ORDER BY unit_price ASC, product_id", REF, true, KEYS);
    expect(r.correct).toBe(false);
    expect(r.feedback).toContain("The rows are right, but the order is not.");
  });

  it("order required: rows that tie on every ORDER BY key may come in any order", async () => {
    const ref = "SELECT category_id, product_name FROM products ORDER BY category_id";
    const keys: Key[] = [{ column: "category_id", desc: false }];
    expect((await grade("SELECT category_id, product_name FROM products ORDER BY category_id, product_name DESC", ref, true, keys)).correct).toBe(true);
    expect((await grade("SELECT category_id, product_name FROM products ORDER BY category_id DESC", ref, true, keys)).correct).toBe(false);
  });

  it("order required with no named keys: the exact sequence is compared", async () => {
    const ref = "SELECT product_id FROM products ORDER BY product_id";
    expect((await grade("SELECT product_id FROM products ORDER BY product_id DESC", ref, true, null)).correct).toBe(false);
    expect((await grade("SELECT product_id FROM products ORDER BY 1", ref, true, null)).correct).toBe(true);
  });

  it("NULL placement is part of the order (NULLS FIRST vs PostgreSQL's default NULLS LAST for ASC)", async () => {
    // The seeded region columns are all NULL, so the NULLs here come from NULLIF (category 1 becomes NULL).
    const ref = "SELECT product_id, NULLIF(category_id, 1) AS c FROM products ORDER BY c, product_id";
    const keys: Key[] = [{ column: "c", desc: false }, { column: "product_id", desc: false }];
    expect((await grade("SELECT product_id, NULLIF(category_id, 1) AS c FROM products ORDER BY c NULLS LAST, product_id", ref, true, keys)).correct).toBe(true);
    expect((await grade("SELECT product_id, NULLIF(category_id, 1) AS c FROM products ORDER BY c NULLS FIRST, product_id", ref, true, keys)).correct).toBe(false);
  });
});

describe("duplicates, NULLs, empty results", () => {
  it("a missing DISTINCT fails with a duplicates diagnosis; an extra DISTINCT fails too", async () => {
    const missing = await grade("SELECT country FROM customers", "SELECT DISTINCT country FROM customers");
    expect(missing.correct).toBe(false);
    expect(missing.diagnosis?.map((d) => d.kind)).toContain("duplicates");
    const extra = await grade("SELECT DISTINCT country FROM customers", "SELECT country FROM customers");
    expect(extra.correct).toBe(false);
    expect(extra.diagnosis?.map((d) => d.kind)).toContain("duplicates");
  });

  it("NULL is its own value: NULLs kept pass, NULL turned into '' fails", async () => {
    const ref = "SELECT product_id, NULLIF(category_id, 1) AS c FROM products";
    expect((await grade("SELECT product_id, CASE WHEN category_id = 1 THEN NULL ELSE category_id END AS c FROM products", ref)).correct).toBe(true);
    expect((await grade("SELECT product_id, COALESCE(NULLIF(category_id, 1), 0) AS c FROM products", ref)).correct).toBe(false);
  });

  it("both empty passes; empty vs rows fails either way; an empty result still needs the right columns", async () => {
    const ref = "SELECT product_id, product_name FROM products WHERE unit_price < 0";
    expect((await grade("SELECT product_id, product_name FROM products WHERE product_id < 0", ref)).correct).toBe(true);
    const extra = await grade("SELECT product_id, product_name FROM products WHERE product_id = 1", ref);
    expect(extra).toMatchObject({ correct: false, your_row_count: 1, expected_row_count: 0 });
    const missing = await grade("SELECT product_id, product_name FROM products WHERE false", "SELECT product_id, product_name FROM products WHERE product_id <= 3");
    expect(missing).toMatchObject({ correct: false, your_row_count: 0, expected_row_count: 3 });
    expect(missing.diagnosis?.length).toBeGreaterThan(0);
    expect((await grade("SELECT product_id FROM products WHERE false", ref)).correct).toBe(false);
  });
});

describe("aggregates", () => {
  it("COUNT(*) is not COUNT(column) when the column has NULLs", async () => {
    const r = await grade("SELECT COUNT(region) AS n FROM customers", "SELECT COUNT(*) AS n FROM customers");
    expect(r.correct).toBe(false);
    expect(r.diagnosis?.length).toBeGreaterThan(0);
  });

  it("the same average computed another way passes", async () => {
    const ref = "SELECT ROUND(AVG(unit_price)::numeric, 2) AS avg_price FROM products";
    expect((await grade("SELECT ROUND(SUM(unit_price)::numeric / COUNT(*), 2) AS avg_price FROM products", ref)).correct).toBe(true);
  });

  it("an aggregate over the wrong groups fails", async () => {
    const ref = "SELECT category_id, COUNT(*) AS n FROM products GROUP BY category_id";
    expect((await grade("SELECT category_id, COUNT(*) AS n FROM products GROUP BY category_id, discontinued", ref)).correct).toBe(false);
  });
});

describe("column names", () => {
  const REF = "SELECT product_id, product_name FROM products";
  it("names are compared case-insensitively, as PostgreSQL folds unquoted names", async () => {
    expect((await grade("SELECT product_id AS PRODUCT_ID, product_name AS Product_Name FROM products", REF)).correct).toBe(true);
    // Quoted mixed case keeps its case in PostgreSQL; the grader still compares names case-insensitively (documented behaviour).
    expect((await grade('SELECT product_id AS "Product_Id", product_name FROM products', REF)).correct).toBe(true);
  });
  it("a different alias, a swapped column order, an extra or a missing column fails", async () => {
    for (const sql of [
      "SELECT product_id AS id, product_name FROM products",
      "SELECT product_name, product_id FROM products",
      "SELECT product_id, product_name, unit_price FROM products",
      "SELECT product_id FROM products",
    ]) {
      const r = await grade(sql, REF);
      expect(r.correct, sql).toBe(false);
      expect(r.feedback[0], sql).toBeTruthy();
    }
  });
});

describe("numeric precision", () => {
  it("float vs numeric of the same value passes (noise under 1e-6); a value rounded differently fails as rounding", async () => {
    expect((await grade("SELECT 1::float8 / 3 AS v", "SELECT 1.0 / 3 AS v", false, null, null)).correct).toBe(true);
    const r = await grade("SELECT 1.0 / 3 AS v", "SELECT ROUND(1.0 / 3, 2) AS v", false, null, null);
    expect(r.correct).toBe(false);
    expect(r.diagnosis?.[0].kind).toBe("rounding");
  });
  it("ROUND to 2 places vs 1 place fails", async () => {
    expect((await grade("SELECT ROUND(AVG(unit_price)::numeric, 1) AS v FROM products", "SELECT ROUND(AVG(unit_price)::numeric, 2) AS v FROM products")).correct).toBe(false);
  });
});

describe("dates", () => {
  const REF = "SELECT order_id, order_date FROM orders WHERE order_id BETWEEN 10248 AND 10250";
  it("a date literal or a date computed another way passes", async () => {
    expect((await grade("SELECT order_id, order_date::timestamp::date AS order_date FROM orders WHERE order_id IN (10248, 10249, 10250)", REF, false, null, null)).correct).toBe(true);
    expect((await grade("SELECT order_id, (order_date + INTERVAL '0 day')::date AS order_date FROM orders WHERE order_id BETWEEN 10248 AND 10250", REF, false, null, null)).correct).toBe(true);
  });
  it("a date returned as text is not the date (text is compared exactly)", async () => {
    expect((await grade("SELECT order_id, order_date::text AS order_date FROM orders WHERE order_id BETWEEN 10248 AND 10250", REF, false, null, null)).correct).toBe(false);
  });
  it("a different day fails", async () => {
    expect((await grade("SELECT order_id, order_date + 1 AS order_date FROM orders WHERE order_id BETWEEN 10248 AND 10250", REF, false, null, null)).correct).toBe(false);
  });
});

describe("invalid, incomplete and multiple statements", () => {
  const REF = "SELECT product_id FROM products";
  it.each([
    ["incomplete", "SELECT product_id FROM", /syntax error at end of input/],
    ["unterminated string", "SELECT 'abc FROM products", /unterminated quoted string/],
    ["unknown column", "SELECT nope FROM products", /column "nope" does not exist/],
    ["runtime error", "SELECT product_id / 0 AS product_id FROM products", /division by zero/],
  ])("%s: an error verdict with PostgreSQL's message, never a pass", async (_label, sql, msg) => {
    const r = await grade(sql, REF);
    expect(r).toMatchObject({ correct: false, message: "Your query has an error." });
    expect(r.feedback.join(" ")).toMatch(msg);
  });

  it("SELECT with no columns runs but has the wrong shape", async () => {
    expect((await grade("SELECT FROM products", REF)).correct).toBe(false);
  });

  it("empty or comment-only text asks for a query", async () => {
    expect(await grade("   \n\t", REF)).toMatchObject({ correct: false, message: "Write a query first." });
    const r = await grade("-- nothing yet", REF);
    expect(r.correct).toBe(false);
  });

  it("several statements: the last one that returns rows is graded (documented)", async () => {
    expect((await grade("SELECT 1 AS x; SELECT product_id FROM products", REF)).correct).toBe(true);
    expect((await grade("SELECT product_id FROM products; SELECT 1 AS x", REF)).correct).toBe(false);
  });
});

describe("dangerous statements", () => {
  const REF = "SELECT product_id FROM products";
  it("with the practice page's derived policy: DELETE, DROP, UPDATE, CREATE are refused before reaching the database", async () => {
    const before = await count("order_details");
    for (const sql of ["DELETE FROM order_details; SELECT product_id FROM products", "DROP TABLE order_details", "UPDATE products SET unit_price = 0; SELECT product_id FROM products", "CREATE TABLE t AS SELECT product_id FROM products; SELECT product_id FROM t"]) {
      const r = await withPolicy(sql, REF);
      expect(r, sql).toMatchObject({ correct: false, message: "This statement is not allowed in this exercise." });
    }
    expect(await count("order_details")).toBe(before);
  });

  it("without a policy (Playground-style callers) a destructive statement is rolled back: the data is intact afterwards", async () => {
    const before = await count("order_details");
    const r = await grade("DELETE FROM order_details; DROP TABLE order_details; SELECT product_id FROM products", REF);
    expect(r.correct).toBe(true); // the rows it returned are right; nothing it did survives
    expect(await count("order_details")).toBe(before);
  });
});

describe("engine failure is never a wrong answer", () => {
  it("a database whose dataset did not load (no tables): submit throws instead of returning a verdict", async () => {
    const empty = new PGlite();
    try {
      // The reference fails on the empty database; submit rethrows, PracticePanel files the throw as CLIENT (no attempt, no mistake).
      await expect(submit(empty as unknown as SqlDb, "SELECT product_id FROM products", "SELECT product_id FROM products", false, null, HIDDEN_ROWS)).rejects.toThrow(/does not exist/);
    } finally {
      await empty.close();
    }
  });

  it("a closed database is an engine failure (rethrown), not an SQL error", async () => {
    const gone = new PGlite();
    await gone.waitReady;
    await gone.close();
    const err = await submit(gone as unknown as SqlDb, "SELECT 1 AS x", "SELECT 1 AS x", false, null).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(isRuntimeFailure(err)).toBe(true);
  });
});
