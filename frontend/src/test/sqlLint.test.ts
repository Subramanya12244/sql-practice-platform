// The deterministic SQL lint (lib/sqlEditor/sqlLint.ts, owner `sql-lint`): `= NULL` / `<> NULL` / `!= NULL` warnings with an opt-in
// IS [NOT] NULL fix, read from the token stream so strings, comments, quoted identifiers and assignments are never flagged.
import { describe, expect, it } from "vitest";
import { NULL_COMPARE_CODE, lintSql } from "../site/lib/sqlEditor/sqlLint";

/** Apply a diagnostic's first fix to `text`. */
function fixed(text: string, i = 0): string {
  const d = lintSql(text)[i];
  const e = d.fixes![0].edits[0];
  return text.slice(0, e.from) + e.text + text.slice(e.to);
}

describe("lintSql: NULL comparisons", () => {
  it("flags = NULL with a warning, code, explanation and an IS NULL fix covering `= NULL`", () => {
    const text = "SELECT * FROM t WHERE a = NULL";
    const [d, ...rest] = lintSql(text);
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ severity: "warning", code: NULL_COMPARE_CODE, from: text.indexOf("="), to: text.length });
    expect(d.explanation).toMatch(/never true; NULL means unknown/);
    expect(d.fixes).toHaveLength(1);
    expect(fixed(text)).toBe("SELECT * FROM t WHERE a IS NULL");
  });
  it("<> NULL and != NULL become IS NOT NULL; lower-case NULL keeps lower case", () => {
    expect(fixed("SELECT 1 FROM t WHERE a <> NULL")).toBe("SELECT 1 FROM t WHERE a IS NOT NULL");
    expect(fixed("select 1 from t where a != null")).toBe("select 1 from t where a is not null");
    expect(fixed("SELECT 1 FROM t WHERE a=NULL")).toBe("SELECT 1 FROM t WHERE a IS NULL");
  });
  it("finds every comparison, including inside a subquery of an UPDATE's SET list and in its WHERE", () => {
    const text = "UPDATE t SET a = NULL, b = (SELECT max(x) FROM u WHERE y = NULL) WHERE c <> NULL AND d = NULL";
    const hits = lintSql(text).map((d) => text.slice(d.from, d.to));
    expect(hits).toEqual(["= NULL", "<> NULL", "= NULL"]);
    expect(lintSql(text)[0].from).toBe(text.indexOf("y = NULL") + 2);
  });
  it("CASE WHEN inside a SET list is a comparison, not an assignment", () => {
    expect(lintSql("UPDATE t SET a = CASE WHEN b = NULL THEN 1 END")).toHaveLength(1);
  });

  it("negatives: IS NULL, strings, comments, quoted identifiers", () => {
    expect(lintSql("SELECT * FROM t WHERE a IS NULL AND b IS NOT NULL")).toEqual([]);
    expect(lintSql("SELECT '= NULL' AS s, 'a <> NULL' FROM t")).toEqual([]);
    expect(lintSql("SELECT 1 -- WHERE a = NULL\n/* b <> NULL */")).toEqual([]);
    expect(lintSql("SELECT $$ x = NULL $$")).toEqual([]);
    expect(lintSql('SELECT "= NULL" FROM t')).toEqual([]);
  });
  it("negatives: assignments (UPDATE … SET, ON CONFLICT DO UPDATE SET, SET statement)", () => {
    expect(lintSql("UPDATE t SET a = NULL")).toEqual([]);
    expect(lintSql("UPDATE t SET a = NULL, t.b = NULL, \"C\" = NULL WHERE id = 1")).toEqual([]);
    expect(lintSql("INSERT INTO t (a) VALUES (1) ON CONFLICT (a) DO UPDATE SET b = NULL")).toEqual([]);
    expect(lintSql("SET my.setting = NULL")).toEqual([]);
  });
  it("negatives: NULLIF, NULL::type, function parameter defaults", () => {
    expect(lintSql("SELECT * FROM t WHERE x = NULLIF(a, 0)")).toEqual([]);
    expect(lintSql("SELECT * FROM t WHERE x = NULL::int")).toEqual([]);
    expect(lintSql("CREATE FUNCTION f(a int = NULL) RETURNS int AS $$ SELECT 1 $$ LANGUAGE sql")).toEqual([]);
    expect(lintSql("CREATE OR REPLACE PROCEDURE p(a int = NULL) AS $$ BEGIN END $$ LANGUAGE plpgsql")).toEqual([]);
  });
  it("statements are independent: a SET in one does not hide a comparison in the next", () => {
    const text = "UPDATE t SET a = NULL; SELECT * FROM t WHERE a = NULL";
    const d = lintSql(text);
    expect(d).toHaveLength(1);
    expect(d[0].from).toBe(text.lastIndexOf("="));
  });
  it("empty and over-long texts are not linted", () => {
    expect(lintSql("")).toEqual([]);
    expect(lintSql("  ")).toEqual([]);
    expect(lintSql(`SELECT 1 WHERE a = NULL ${" ".repeat(40_001)}`)).toEqual([]);
  });
});
