// Quick fixes (lib/sqlEditor/sqlLint.ts new rules, lib/sqlEditor/quickFixes.ts for pre-run PREPARE diagnostics, and the CodeMirror
// watcher lib/editor/prepareWatch.ts attaching them): each fix positive and negative, and the watcher's versioned re-publish.
import { afterEach, describe, expect, it, vi } from "vitest";
import { MISSING_COMMA_CODE, RESERVED_NAME_CODE, lintSql } from "../site/lib/sqlEditor/sqlLint";
import { editDistance, fixesForPrepare, withPrepareFixes } from "../site/lib/sqlEditor/quickFixes";
import { createPrepareWatch, type PublishedPrepareDiagnostic } from "../site/lib/editor/prepareWatch";
import type { PrepareFailure } from "../site/lib/sqlEditor/sqlCheck";

let failures: (PrepareFailure | null)[] = [];
vi.mock("../site/lib/prepareCheck", () => ({ prepareExecutor: () => async (stmts: unknown[]) => stmts.map((_, i) => failures[i] ?? null) }));

afterEach(() => { failures = []; });

const CATALOG = {
  tables: [
    { name: "orders", columns: [{ name: "id" }, { name: "customer_id" }, { name: "order" }, { name: "total" }] },
    { name: "customers", columns: [{ name: "id" }, { name: "name" }, { name: "email" }] },
    { name: "user", columns: [{ name: "id" }, { name: "login" }] },
  ],
};

function apply(text: string, edits: { from: number; to: number; text: string }[]): string {
  let out = text;
  for (const e of [...edits].sort((a, b) => b.from - a.from)) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  return out;
}
const lintOf = (text: string, code: string, catalog?: typeof CATALOG) => lintSql(text, catalog).filter((d) => d.code === code);

describe("lint: missing comma between select-list items", () => {
  it("three names on separate lines: one fix inserting both commas", () => {
    const sql = "SELECT id\n  name\n  email\nFROM customers";
    const [d] = lintOf(sql, MISSING_COMMA_CODE);
    expect(d.severity).toBe("warning");
    expect(sql.slice(d.from, d.to)).toBe("name");
    expect(d.fixes).toHaveLength(1);
    expect(apply(sql, d.fixes![0].edits)).toBe("SELECT id,\n  name,\n  email\nFROM customers");
  });

  it("a qualified name after another reference on the next line", () => {
    const sql = "SELECT c.name\n  c.email FROM customers c";
    const [d] = lintOf(sql, MISSING_COMMA_CODE);
    expect(apply(sql, d.fixes![0].edits)).toBe("SELECT c.name,\n  c.email FROM customers c");
    expect(d.fixes![0].confirm).toBeUndefined();
    const dist = "SELECT DISTINCT id\n name\n email FROM t";
    expect(apply(dist, lintOf(dist, MISSING_COMMA_CODE)[0].fixes![0].edits)).toBe("SELECT DISTINCT id,\n name,\n email FROM t");
  });

  it("not offered when the text is valid or uncertain", () => {
    for (const sql of [
      "SELECT id\n  name\nFROM customers", // `id name`: name is an alias
      "SELECT id name email FROM customers", // same line: not this rule
      "SELECT c.name\n  email FROM customers c", // alias
      "SELECT count(*)\n  total\n  x FROM t", // expression
      "SELECT id,\n  name,\n  email FROM t",
      "SELECT 'a\n b\n c' FROM t",
    ]) expect(lintOf(sql, MISSING_COMMA_CODE), sql).toEqual([]);
  });
});

describe("lint: reserved word used as a name (needs the catalog)", () => {
  it("a reserved table name after FROM / JOIN and a reserved column alone in the select list", () => {
    const sql = "SELECT id, order FROM orders JOIN user ON true";
    // `user` is valid in a FROM list (it is CURRENT_USER), so only `order` is flagged; a FROM `order` table would be.
    const ds = lintOf(sql, RESERVED_NAME_CODE, CATALOG);
    expect(ds.map((d) => sql.slice(d.from, d.to))).toEqual(["order"]);
    expect(apply(sql, ds[0].fixes![0].edits)).toBe('SELECT id, "order" FROM orders JOIN user ON true');
    const t = { tables: [{ name: "order", columns: [{ name: "id" }] }] };
    const sql2 = "SELECT id FROM order";
    expect(lintOf(sql2, RESERVED_NAME_CODE, t).map((d) => apply(sql2, d.fixes![0].edits))).toEqual(['SELECT id FROM "order"']);
  });

  it("off without a catalog, and never for clause words, qualified names or names the catalog does not have", () => {
    expect(lintOf("SELECT id, order FROM orders", RESERVED_NAME_CODE)).toEqual([]);
    for (const sql of [
      "SELECT id FROM orders ORDER BY id",
      "SELECT o.order FROM orders o",
      'SELECT "order" FROM orders',
      "SELECT id, limit FROM orders",
      "SELECT a IS DISTINCT FROM order FROM orders",
    ]) expect(lintOf(sql, RESERVED_NAME_CODE, CATALOG), sql).toEqual([]);
  });

  it("the NULL rule still works and results are sorted", () => {
    const sql = "SELECT a\n b\n c FROM t WHERE x = NULL";
    expect(lintSql(sql).map((d) => d.code)).toEqual([MISSING_COMMA_CODE, "sql-null-compare"]);
  });
});

describe("fixesForPrepare", () => {
  const diag = (sql: string, word: string, code: string, raw: string, n = 0) => {
    let from = -1;
    for (let i = 0; i <= n; i++) from = sql.indexOf(word, from + 1);
    return { from, to: from + word.length, code, message: `${raw}\nHint …`, raw };
  };

  it("42601 at a reserved word the catalog has: quote it", () => {
    const sql = "SELECT id FROM orders WHERE order > 2";
    const fixes = fixesForPrepare(diag(sql, "order", "42601", 'syntax error at or near "order"'), sql, CATALOG);
    expect(fixes.map((f) => apply(sql, f.edits))).toEqual(['SELECT id FROM orders WHERE "order" > 2']);
    expect(fixes[0].confirm).toBeUndefined();
  });

  it("42601 negatives: not reserved, not in the catalog, ORDER BY, no catalog", () => {
    const sql = "SELECT id FROM orders WHERE select > 2 ORDER BY id";
    expect(fixesForPrepare(diag(sql, "select", "42601", 'syntax error at or near "select"', 1), sql, CATALOG)).toEqual([]);
    const s2 = "SELECT id FROM orders o ORDER BY";
    expect(fixesForPrepare(diag(s2, "ORDER", "42601", 'syntax error at or near "ORDER"'), s2, CATALOG)).toEqual([]);
    const s3 = "SELECT a FROM t WHERE lmit > 1";
    expect(fixesForPrepare(diag(s3, "lmit", "42601", 'syntax error at or near "lmit"'), s3, CATALOG)).toEqual([]);
    expect(fixesForPrepare(diag(s3, "lmit", "42601", 'syntax error at or near "order"'), s3, null)).toEqual([]);
  });

  it("42702 ambiguous column: one confirmed fix per FROM item that has it", () => {
    const sql = "SELECT id FROM orders o JOIN customers ON customers.id = o.customer_id";
    const fixes = fixesForPrepare(diag(sql, "id", "42702", 'column reference "id" is ambiguous'), sql, CATALOG);
    expect(fixes.map((f) => [f.title, f.confirm, apply(sql, f.edits).slice(0, 18)])).toEqual([
      ['Read "id" from orders (o)', true, "SELECT o.id FROM o"],
      ['Read "id" from customers', true, "SELECT customers.i"],
    ]);
  });

  it("42702 negatives: already qualified, or no FROM item has the column in the catalog", () => {
    const sql = "SELECT o.id FROM orders o JOIN customers c ON true";
    expect(fixesForPrepare(diag(sql, "id", "42702", 'column reference "id" is ambiguous'), sql, CATALOG)).toEqual([]);
    const s2 = "SELECT zip FROM orders JOIN customers ON true";
    expect(fixesForPrepare(diag(s2, "zip", "42702", 'column reference "zip" is ambiguous'), s2, CATALOG)).toEqual([]);
  });

  it("42703 unknown column: the closest column of the statement's tables (distance ≤ 2), confirmed", () => {
    const sql = "SELECT nmae FROM customers";
    const fixes = fixesForPrepare(diag(sql, "nmae", "42703", 'column "nmae" does not exist'), sql, CATALOG);
    expect(fixes.map((f) => [f.title, f.confirm, apply(sql, f.edits)])).toEqual([['Change to "name"', true, "SELECT name FROM customers"]]);
    // Qualified: PostgreSQL reports `column c.emial does not exist` at `c`.
    const q = "SELECT c.emial FROM customers c JOIN orders o ON true";
    const qf = fixesForPrepare(diag(q, "c.", "42703", "column c.emial does not exist"), q, CATALOG);
    expect(qf.map((f) => apply(q, f.edits))).toEqual(["SELECT c.email FROM customers c JOIN orders o ON true"]);
    // Two tables: the title says which table has it.
    const two = "SELECT totl FROM customers JOIN orders ON true";
    expect(fixesForPrepare(diag(two, "totl", "42703", 'column "totl" does not exist'), two, CATALOG).map((f) => f.title)).toEqual(['Change to "total" (orders)']);
  });

  it("42703 negatives: too far, unknown tables", () => {
    const sql = "SELECT xyzzy FROM customers";
    expect(fixesForPrepare(diag(sql, "xyzzy", "42703", 'column "xyzzy" does not exist'), sql, CATALOG)).toEqual([]);
    const s2 = "SELECT nmae FROM somewhere_else";
    expect(fixesForPrepare(diag(s2, "nmae", "42703", 'column "nmae" does not exist'), s2, CATALOG)).toEqual([]);
  });

  it("42P01 unknown table: the closest catalog table or CTE name", () => {
    const sql = "SELECT * FROM custmers";
    expect(fixesForPrepare(diag(sql, "custmers", "42P01", 'relation "custmers" does not exist'), sql, CATALOG).map((f) => [f.confirm, apply(sql, f.edits)]))
      .toEqual([[true, "SELECT * FROM customers"]]);
    const cte = "WITH totals AS (SELECT 1) SELECT * FROM totls";
    expect(fixesForPrepare(diag(cte, "totls", "42P01", 'relation "totls" does not exist'), cte, CATALOG).map((f) => apply(cte, f.edits)))
      .toEqual(["WITH totals AS (SELECT 1) SELECT * FROM totals"]);
    const far = "SELECT * FROM inventory";
    expect(fixesForPrepare(diag(far, "inventory", "42P01", 'relation "inventory" does not exist'), far, CATALOG)).toEqual([]);
  });

  it("other codes get nothing; withPrepareFixes attaches only where there are fixes", () => {
    const sql = "SELECT nmae FROM customers";
    const d = diag(sql, "nmae", "42703", 'column "nmae" does not exist');
    expect(fixesForPrepare({ ...d, code: "22012" }, sql, CATALOG)).toEqual([]);
    const out = withPrepareFixes([d, { ...d, code: "22012" }], sql, CATALOG);
    expect(out[0].fixes).toHaveLength(1);
    expect(out[1]).not.toHaveProperty("fixes");
  });

  it("editDistance", () => {
    expect(editDistance("nmae", "name")).toBe(2);
    expect(editDistance("Name", "name")).toBe(1);
    expect(editDistance("abc", "abcdef")).toBe(3);
  });
});

describe("prepareWatch attaches fixes (CodeMirror watcher)", () => {
  const host = (text: string, version: number | undefined) => {
    const published: PublishedPrepareDiagnostic[][] = [];
    const h = {
      getText: () => text,
      dataset: () => "northwind",
      parser: () => ({ ranges: [], active: false }),
      engine: () => [],
      hint: () => ({ catalog: CATALOG }),
      publish: (list: PublishedPrepareDiagnostic[]) => { published.push(list); },
      ...(version === undefined ? {} : { version: () => version }),
    };
    return { h, published };
  };

  it("re-publishes the diagnostic with a versioned fix", async () => {
    failures = [{ message: 'column "nmae" does not exist', code: "42703", position: 8 }];
    const { h, published } = host("SELECT nmae FROM customers", 5);
    const w = createPrepareWatch(h, 0);
    w.changed();
    await vi.waitFor(() => expect(published.some((l) => l[0]?.fixes)).toBe(true), { timeout: 4000 });
    const last = published[published.length - 1][0];
    expect(last).toMatchObject({ code: "42703", version: 5, fixes: [{ title: 'Change to "name"', confirm: true }] });
    w.dispose();
  });

  it("no fixes without a host version (a fix needs a version check)", async () => {
    failures = [{ message: 'column "nmae" does not exist', code: "42703", position: 8 }];
    const { h, published } = host("SELECT nmae FROM customers", undefined);
    const w = createPrepareWatch(h, 0);
    w.changed();
    await vi.waitFor(() => expect(published.some((l) => l.length > 0)).toBe(true), { timeout: 4000 });
    await new Promise((r) => setTimeout(r, 50));
    expect(published.every((l) => l.every((d) => !d.fixes))).toBe(true);
    w.dispose();
  });
});
