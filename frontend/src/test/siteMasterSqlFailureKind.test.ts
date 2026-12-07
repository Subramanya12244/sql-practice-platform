// @vitest-environment node
// Audit C-02: a failed SQL submit is filed under the right kind and Mistake Notebook category. Before, a query that ran but returned
// other columns, or matched the sample data but failed the hidden test, was filed as "SQL error" / "Other" (no row diff), and the
// exercise workspace filed every failure as "SQL error" (its failure text is never empty). Graded on real PostgreSQL (PGlite).
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { HIDDEN_ROWS, runRaw, submit, type SqlDb } from "../site/lib/sqlRunner";
import { SQL_KIND, categoryLabel, classifySqlMistake, sqlFailureKind, sqlFailureKindFromText } from "../site/lib/mistakes";
import { createProgressPort } from "../site/workspace/progressPort";
import type { ExerciseDef } from "../site/workspace/types";

interface Q { number: number; topic: string; referenceQuery: string; sortRequired: boolean; orderBy?: never }
const files = import.meta.glob("../../public/data/q/*.json", { eager: true, import: "default" }) as Record<string, Q>;
const questions = Object.values(files).sort((a, b) => a.number - b.number);
const q1 = questions.find((q) => q.number === 1)!;

let pg: PGlite;
let db: SqlDb;
beforeAll(async () => { pg = new PGlite(); await pg.exec(northwind); db = pg as unknown as SqlDb; }, 90_000);
afterAll(async () => { await pg.close(); });
const grade = (q: Q, sql: string) => submit(db, sql, q.referenceQuery, q.sortRequired, q.orderBy ?? null, HIDDEN_ROWS);

const lit = (v: unknown) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

describe("sqlFailureKind on real grader results", () => {
  it("other columns (fewer): Wrong columns, category columns, not SQL error", async () => {
    const r = await grade(q1, "SELECT 1 AS x");
    expect(r.correct).toBe(false);
    expect(r.diff ?? null).toBeNull();
    expect(sqlFailureKind(r)).toBe(SQL_KIND.columns);
    expect(classifySqlMistake(sqlFailureKind(r), q1.topic)).toBe("columns");
    expect(categoryLabel("sql", "columns")).toBe("Output columns");
  });

  it("same column count, renamed columns: Wrong columns", async () => {
    const r = await grade(q1, q1.referenceQuery.replace(/AS total_revenue/i, "AS revenue").replace(/ORDER BY total_revenue/i, "ORDER BY revenue"));
    expect(r.correct).toBe(false);
    expect(r.feedback[0]).toMatch(/Rename column/);
    expect(sqlFailureKind(r)).toBe(SQL_KIND.columns);
  });

  it("right columns, missing rows: Wrong result, filed under the question's topic (unchanged)", async () => {
    const r = await grade(q1, `SELECT * FROM (${q1.referenceQuery.replace(/;\s*$/, "")}) t LIMIT 2`);
    expect(r.diff).toBeTruthy();
    expect(sqlFailureKind(r)).toBe(SQL_KIND.wrong);
    expect(classifySqlMistake(sqlFailureKind(r), q1.topic)).toBe("aggregation");
  });

  it("a query that raises keeps its errorHelp title, or SQL error", async () => {
    const r = await grade(q1, "SELECT nope FROM products");
    expect(r.correct).toBe(false);
    expect(sqlFailureKind(r)).toBe("Unknown column");
    const s = await grade(q1, "SELECT FROM WHERE");
    expect([SQL_KIND.error, "Syntax error"]).toContain(sqlFailureKind(s));
  });

  it("a hard-coded copy of the visible result fails the hidden test: Hidden test failed, category edge-cases", async () => {
    let found = false;
    for (const q of questions.slice(0, 25)) {
      const ref = await runRaw(db, q.referenceQuery);
      if (!ref.rows.length || ref.rows.length > 120) continue;
      const cols = ref.columns.map((c) => `"${c}"`).join(", ");
      const values = ref.rows.map((row) => `(${row.map(lit).join(", ")})`).join(",\n");
      const r = await grade(q, `SELECT * FROM (VALUES ${values}) AS t(${cols})`);
      if (!r.hidden_failed) continue;
      found = true;
      expect(r.correct).toBe(false);
      expect(sqlFailureKind(r)).toBe(SQL_KIND.hidden);
      expect(classifySqlMistake(sqlFailureKind(r), q.topic)).toBe("edge-cases");
      break;
    }
    expect(found, "a question whose hidden data changes the result").toBe(true);
  }, 60_000);

  it("a pass has no kind", async () => {
    expect(sqlFailureKind(await grade(q1, q1.referenceQuery))).toBeUndefined();
  });
});

describe("sqlFailureKindFromText (exercise workspace failure text)", () => {
  it.each([
    ["The comparison shows different output columns (names, number, or order).\nYour query runs successfully, but the result does not match the expected result.", SQL_KIND.columns],
    ["Your query matches the sample data but not the hidden test data (rows the visible data does not have).", SQL_KIND.hidden],
    ["The comparison shows every expected row plus 3 extra.\nYour query runs successfully, but the result does not match the expected result. 10 row(s), expected 7.", SQL_KIND.wrong],
    ["", SQL_KIND.wrong],
    ['column "nope" does not exist', "Unknown column"],
  ])("%s -> %s", (text, kind) => expect(sqlFailureKindFromText(text)).toBe(kind));
});

describe("workspace progress port files SQL question failures like the practice page", () => {
  const recorded: { kind?: string; category?: string }[] = [];
  const deps = {
    recordAttempt: (_n: number, _c: string, _p: boolean, kind?: string) => { recorded.push({ kind }); return true; },
    recordMistake: (m: { category: string }) => { recorded[recorded.length - 1].category = m.category; },
  };
  const port = createProgressPort(new Proxy(deps, { get: (t, k) => (t as Record<string | symbol, unknown>)[k] ?? (() => undefined) }) as never);
  const ex = { id: "sql:1", topic: "aggregations", domain: "sql", source: { kind: "sql-question", number: 1, slug: "q01-product-revenue" } } as unknown as ExerciseDef;
  it("wrong columns, wrong result and hidden test are not 'SQL error'", () => {
    port.recordAttempt(ex, false, "The comparison shows different output columns (names, number, or order).");
    port.recordAttempt(ex, false, "The comparison shows every expected row plus 3 extra.\nYour query runs successfully, but the result does not match the expected result.");
    port.recordAttempt(ex, false, "Your query matches the sample data but not the hidden test data (rows the visible data does not have).");
    expect(recorded).toEqual([
      { kind: SQL_KIND.columns, category: "columns" },
      { kind: SQL_KIND.wrong, category: "aggregation" },
      { kind: SQL_KIND.hidden, category: "edge-cases" },
    ]);
  });
});
