// @vitest-environment node
// Editor pre-run check against real PostgreSQL (PGlite in process, nothing mocked): PREPARE finds unknown columns and tables,
// grouping and type errors with the right token marked, never executes or mutates anything, never leaves a prepared statement
// behind, refuses a smuggled second statement, and skips while the database lock is taken (a Run in flight).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { checkSql } from "../site/lib/sqlEditor/sqlCheck";
import { prepareEach, prepareExecutor } from "../site/lib/prepareCheck";
import { withTxLock, type SqlDb } from "../site/lib/sqlRunner";

let pg: PGlite;
const db = () => pg as unknown as SqlDb;
const exec = () => prepareExecutor("test", db);
const marked = async (text: string) => (await checkSql(text, exec()))!.map((d) => ({ token: text.slice(d.from, d.to), code: d.code, first: d.message.split("\n")[0], hint: d.message.split("\n")[1] }));
const count = async (sql: string) => Number((await pg.query<{ n: number }>(sql)).rows[0].n);

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(`
    CREATE TABLE products (product_id int PRIMARY KEY, product_name text NOT NULL, unit_price numeric);
    CREATE TABLE orders (order_id int PRIMARY KEY, product_id int, quantity int);
    INSERT INTO products VALUES (1, 'Chai', 18), (2, 'Chang', 19);
    INSERT INTO orders VALUES (10, 1, 5);
  `);
}, 60_000);
afterAll(async () => { await pg?.close(); });

describe("pre-run check on PGlite", () => {
  it("marks an unknown column on its token, in the second statement, with the hint", async () => {
    const text = "SELECT 1;\n\nSELECT product_name, employee_id\nFROM products;";
    const [d, ...rest] = await marked(text);
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ token: "employee_id", code: "42703", first: 'column "employee_id" does not exist' });
    expect(d.hint).toMatch(/^Unknown column: /);
  });

  it("finds 42P01, 42803, 42883, 42804, 42702 and 22P02 before running", async () => {
    const cases: [string, string, string][] = [
      ["SELECT * FROM prods", "prods", "42P01"],
      ["SELECT product_name, count(*) FROM products", "product_name", "42803"],
      ["SELECT round(unit_price::float8, 2) FROM products", "round", "42883"],
      ["SELECT * FROM products WHERE 1", "1", "42804"],
      ["SELECT product_id FROM products p JOIN orders o ON o.product_id = p.product_id", "product_id", "42702"],
      ["SELECT * FROM products WHERE product_id = 'abc'", "'abc'", "22P02"],
      ["UPDATE products SET product_nme = 'x'", "product_nme", "42703"],
    ];
    for (const [sql, token, code] of cases) {
      const out = await marked(sql);
      expect(out, sql).toHaveLength(1);
      expect(out[0], sql).toMatchObject({ token, code });
    }
  });

  it("runtime-only errors (division by zero, too many rows) are not raised: PREPARE never executes", async () => {
    expect(await marked("SELECT 1/0")).toEqual([]);
    expect(await marked("SELECT (SELECT product_id FROM products)")).toEqual([]);
  });

  it("never mutates data, and deallocates every prepared statement", async () => {
    const before = await count("SELECT count(*)::int AS n FROM products");
    const text = "INSERT INTO products VALUES (3, 'Aniseed', 10); UPDATE products SET unit_price = 0; DELETE FROM orders; SELECT * FROM products";
    expect(await marked(text)).toEqual([]);
    expect(await count("SELECT count(*)::int AS n FROM products")).toBe(before);
    expect(await count("SELECT count(*)::int AS n FROM orders")).toBe(1);
    expect(await count("SELECT count(*)::int AS n FROM products WHERE unit_price = 0")).toBe(0);
    expect(await count("SELECT count(*)::int AS n FROM pg_prepared_statements")).toBe(0);
  });

  it("a second statement smuggled past the splitter is refused by PostgreSQL, not run", async () => {
    const [r] = await prepareEach(db(), [{ from: 0, to: 0, sql: "SELECT 1; DROP TABLE orders", keyword: "select", params: false, open: false, selectInto: false }]);
    expect(r?.message).toMatch(/cannot insert multiple commands/);
    expect(await count("SELECT count(*)::int AS n FROM orders")).toBe(1);
  });

  it("stops at DDL: a table created earlier in the editor is not reported as missing", async () => {
    expect(await marked("CREATE TABLE scratch (a int); SELECT a FROM scratch")).toEqual([]);
  });

  it("skips (null) while the database lock is held, e.g. a Run in flight, and runs again once it is free", async () => {
    let release!: () => void;
    const held = withTxLock(db(), () => new Promise<void>((r) => { release = r; }));
    await new Promise((r) => setTimeout(r, 10));
    expect(await checkSql("SELECT nope FROM products", exec())).toBeNull();
    release();
    await held;
    expect((await checkSql("SELECT nope FROM products", exec()))!.map((d) => d.code)).toEqual(["42703"]);
  });

  it("skips when the database is not loaded (no handle): it never starts one", async () => {
    expect(await checkSql("SELECT 1", prepareExecutor("nothing-loaded", () => null))).toBeNull();
  });
});
