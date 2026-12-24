// Editor pre-run check (lib/sqlEditor/sqlCheck.ts), pure parts: statement splitting, skip rules, PostgreSQL positions mapped to
// editor offsets, the dedupe against parser diagnostics, and `checkSql` over a fake executor. The real-PostgreSQL run is in
// sqlEditorPrepareCheckPglite.test.ts.
import { describe, expect, it } from "vitest";
import {
  checkSql,
  dedupeAgainstParser,
  diagnosticForFailure,
  planChecks,
  positionInStatement,
  prepareText,
  splitStatements,
  type CheckDiagnostic,
  type PrepareExecutor,
} from "../site/lib/sqlEditor/sqlCheck";

const at = (text: string, d: { from: number; to: number }) => text.slice(d.from, d.to);

describe("splitStatements", () => {
  it("splits at top-level semicolons only, with exact ranges and no trailing ';'", () => {
    const text = "SELECT ';' AS a;\n-- c; d\nSELECT $$x;y$$ /* ; */ ;\n  UPDATE t SET a = 1  ";
    const s = splitStatements(text);
    expect(s.map((x) => x.sql)).toEqual(["SELECT ';' AS a", "SELECT $$x;y$$", "UPDATE t SET a = 1"]);
    expect(s.map((x) => x.keyword)).toEqual(["select", "select", "update"]);
    for (const x of s) expect(text.slice(x.from, x.to)).toBe(x.sql);
  });

  it("first keyword skips opening parentheses; flags params, half-typed text and SELECT INTO", () => {
    const [a, b, c, d, e] = splitStatements("(SELECT 1) UNION SELECT 2; SELECT * FROM t WHERE id = $1; SELECT 'abc; SELECT a INTO t2 FROM t");
    expect(a.keyword).toBe("select");
    expect(b.params).toBe(true);
    expect(c.open).toBe(true); // the unclosed string swallows the rest
    expect(d).toBeUndefined();
    expect(e).toBeUndefined();
    const [x, y, z] = splitStatements("SELECT a INTO t2 FROM t; INSERT INTO t VALUES (1); WITH w AS (SELECT 1) INSERT INTO t SELECT * FROM w");
    expect([x.selectInto, y.selectInto, z.selectInto]).toEqual([true, false, false]);
  });

  it("a -- comment is not half-typed text; an unclosed block comment is", () => {
    expect(splitStatements("SELECT 1 -- note").map((s) => s.open)).toEqual([false]);
    expect(splitStatements("SELECT 1 /* note").map((s) => s.open)).toEqual([true]);
  });
});

describe("planChecks: skip rules", () => {
  it("checks SELECT / WITH / INSERT / UPDATE / DELETE / VALUES / MERGE", () => {
    const text = "SELECT 1; WITH w AS (SELECT 1) SELECT * FROM w; INSERT INTO t VALUES (1); UPDATE t SET a = 1; DELETE FROM t; VALUES (1); MERGE INTO t USING s ON true WHEN MATCHED THEN DELETE";
    expect(planChecks(text).map((s) => s.keyword)).toEqual(["select", "with", "insert", "update", "delete", "values", "merge"]);
  });

  it("skips statements with parameters and half-typed statements, and continues past them", () => {
    expect(planChecks("SELECT $1; SELECT 2").map((s) => s.sql)).toEqual(["SELECT 2"]);
  });

  it("stops at the first DDL, SET, transaction control or SELECT INTO: later statements may depend on it", () => {
    expect(planChecks("SELECT 1; CREATE TABLE x (a int); SELECT a FROM x").map((s) => s.sql)).toEqual(["SELECT 1"]);
    expect(planChecks("BEGIN; SELECT 1").map((s) => s.sql)).toEqual([]);
    expect(planChecks("SET search_path = x; SELECT 1")).toEqual([]);
    expect(planChecks("SELECT 1; SELECT a INTO t2 FROM t; SELECT * FROM t2").map((s) => s.sql)).toEqual(["SELECT 1", "SELECT a INTO t2 FROM t"]);
    expect(planChecks("DROP TABLE t")).toEqual([]);
  });

  it("continues past EXPLAIN and SHOW without checking them", () => {
    expect(planChecks("EXPLAIN SELECT 1; SHOW work_mem; SELECT 2").map((s) => s.sql)).toEqual(["SELECT 2"]);
  });

  it("skips a statement that holds a parser syntax error", () => {
    const text = "SELECT 1; SELEC 2 FROM t; SELECT 3";
    const bad = text.indexOf("SELEC 2");
    expect(planChecks(text, { parser: [{ from: bad, to: bad + 5 }] }).map((s) => s.sql)).toEqual(["SELECT 1", "SELECT 3"]);
  });

  it("caps the statements per pass", () => {
    expect(planChecks(Array.from({ length: 30 }, (_, i) => `SELECT ${i}`).join(";")).length).toBe(12);
  });
});

describe("positions", () => {
  it("prepareText puts the statement after a known prefix", () => {
    const p = prepareText("df_chk_1", { sql: "SELECT x" });
    expect(p.sql).toBe("PREPARE df_chk_1 AS SELECT x");
    expect(p.sql.slice(p.prefix)).toBe("SELECT x");
  });

  it("maps PostgreSQL's 1-based character position back into the statement", () => {
    const { sql, prefix } = prepareText("n", { sql: "SELECT bad FROM t" });
    expect(positionInStatement(sql, prefix, prefix + 8)).toBe(8); // "bad" starts at char 8 of the statement
    expect(positionInStatement(sql, prefix, 3)).toBeNull(); // inside "PREPARE …": not the learner's text
    expect(positionInStatement(sql, prefix, undefined)).toBeNull();
  });

  it("counts characters, not UTF-16 units (an emoji before the error)", () => {
    const stmt = "SELECT '😀', bad";
    const { sql, prefix } = prepareText("n", { sql: stmt });
    const pgPos = [...sql].length - 2; // characters: "bad" starts 3 from the end, 1-based
    expect(stmt.slice(positionInStatement(sql, prefix, pgPos)! - 1)).toBe("bad");
  });

  it("diagnosticForFailure marks the offending token at the statement's offset in the editor", () => {
    const text = "SELECT 1;\n\nSELECT product_name, employee_id FROM products";
    const stmt = splitStatements(text)[1];
    const d = diagnosticForFailure(text, stmt, { message: 'column "employee_id" does not exist', position: 22 })!;
    expect(at(text, d)).toBe("employee_id");
    expect(d.code).toBe("42703");
    expect(d.severity).toBe("error");
    expect(d.message.split("\n")[0]).toBe('column "employee_id" does not exist'); // raw message first, hint after
    expect(d.message).toMatch(/Unknown column/);
  });

  it("without a position, marks the one occurrence of the quoted name, else the first token", () => {
    const text = "SELECT a FROM prods";
    const s = splitStatements(text)[0];
    expect(at(text, diagnosticForFailure(text, s, { message: 'relation "prods" does not exist' })!)).toBe("prods");
    expect(at(text, diagnosticForFailure(text, s, { message: "something odd" })!)).toBe("SELECT");
  });

  it("a position on whitespace marks the next token; failures not about the SQL give no diagnostic", () => {
    const text = "SELECT a  FROM t";
    const s = splitStatements(text)[0];
    expect(at(text, diagnosticForFailure(text, s, { message: "x", position: 9 })!)).toBe("FROM");
    expect(diagnosticForFailure(text, s, { message: "current transaction is aborted, commands ignored until end of transaction block" })).toBeNull();
    expect(diagnosticForFailure(text, s, { message: "cannot insert multiple commands into a prepared statement" })).toBeNull();
  });

  it("uses the catalog for a specific hint", () => {
    const text = "SELECT prodct_name FROM products";
    const s = splitStatements(text)[0];
    const catalog = { tables: [{ name: "products", columns: [{ name: "product_name" }, { name: "product_id" }] }] };
    const d = diagnosticForFailure(text, s, { message: 'column "prodct_name" does not exist', position: 8 }, { hint: { catalog } })!;
    expect(d.message).toMatch(/Did you mean product_name\?/);
  });
});

describe("dedupeAgainstParser", () => {
  const text = "SELECT a FROM t; SELECT b FROM u";
  const syntax: CheckDiagnostic = { from: 17, to: 23, severity: "error", message: 'syntax error at or near "SELECT"', raw: 'syntax error at or near "SELECT"', code: "42601" };
  const column: CheckDiagnostic = { from: 24, to: 25, severity: "error", message: 'column "b" does not exist', raw: 'column "b" does not exist', code: "42703" };

  it("drops every PREPARE syntax error once the parser has analysed the text (it is the authority on syntax)", () => {
    expect(dedupeAgainstParser([syntax, column], [], true, text)).toEqual([column]);
  });

  it("keeps a PREPARE syntax error while the parser has not analysed the text", () => {
    expect(dedupeAgainstParser([syntax, column], [], false, text)).toEqual([syntax, column]);
  });

  it("drops anything overlapping a parser diagnostic, or inside a statement the parser flagged", () => {
    expect(dedupeAgainstParser([column], [{ from: 24, to: 25 }], true, text)).toEqual([]);
    expect(dedupeAgainstParser([column], [{ from: 31, to: 32 }], true, text)).toEqual([]); // same statement, other token
    expect(dedupeAgainstParser([column], [{ from: 0, to: 6 }], true, text)).toEqual([column]); // other statement
  });
});

describe("checkSql over an executor", () => {
  it("maps each failed statement, ignores clean ones, and passes only planned statements", async () => {
    const text = "SELECT 1; SELECT nope FROM t; CREATE TABLE z (a int); SELECT * FROM z";
    let seen: string[] = [];
    const exec: PrepareExecutor = async (stmts) => {
      seen = stmts.map((s) => s.sql);
      return stmts.map((s) => (s.sql.includes("nope") ? { message: 'column "nope" does not exist', position: 8 } : null));
    };
    const out = await checkSql(text, exec);
    expect(seen).toEqual(["SELECT 1", "SELECT nope FROM t"]);
    expect(out!.map((d) => at(text, d))).toEqual(["nope"]);
  });

  it("null when the executor skipped (database busy or not loaded) or the check was aborted; [] when nothing to check", async () => {
    expect(await checkSql("SELECT 1", async () => null)).toBeNull();
    const ctl = new AbortController();
    ctl.abort();
    expect(await checkSql("SELECT 1", async () => [null], { signal: ctl.signal })).toBeNull();
    let called = false;
    expect(await checkSql("CREATE TABLE x (a int)", async () => { called = true; return []; })).toEqual([]);
    expect(called).toBe(false);
  });
});
