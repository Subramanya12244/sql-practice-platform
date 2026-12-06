// @vitest-environment node
// Phase 6 stage 2: lib/lab/checks/sql.ts. sqlResultCheck (compareResults wrapped as a Validator) and runSqlDebugCheck (primary
// plus regression run, each inside a rolled-back transaction). Fixtures fail on every named check (contract rule 6).
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DebugChallengeDoc } from "../site/lib/lab/contract";
import { exampleSqlCheck, exampleSqlFixtures, runSqlDebugCheck, sqlExecFor, sqlResultCheck, toCell, type SqlExec, type SqlResult } from "../site/lib/lab/checks/sql";
import { assertFixtures } from "../site/lib/lab/validators";

const failing = (r: { checks: { id: string; ok: boolean }[] }) => r.checks.filter((c) => !c.ok).map((c) => c.id);

describe("sqlResultCheck fixtures", () => {
  it("every pass fixture passes and every fail fixture fails on its named check", () => {
    expect(assertFixtures(exampleSqlCheck, exampleSqlFixtures)).toEqual([]);
  });

  it("has a failing fixture for each named check", () => {
    expect(exampleSqlFixtures.fail.map((f) => f.failing).sort()).toEqual(["columns", "order", "row-count", "rows"]);
  });

  it("assertFixtures notices a fixture that does not fail where it claims", () => {
    const wrong = { pass: [], fail: [{ value: exampleSqlFixtures.fail[0].value, failing: "rows" }] };
    expect(assertFixtures(exampleSqlCheck, wrong)).toEqual(["sql.example: fail fixture 0 did not fail on rows"]);
  });

  it("describes what it checks", () => {
    expect(exampleSqlCheck.describe).toBe("Columns region, orders, revenue; 4 rows equal to the reference, ordered by revenue DESC (tied rows may swap).");
  });
});

const EXP: SqlResult = { columns: ["name", "n"], rows: [["a", 3], ["b", 2], ["c", 1]] };

describe("ordered vs unordered", () => {
  const unordered = sqlResultCheck("t.unordered", { ordered: false }, EXP);
  const strict = sqlResultCheck("t.strict", { ordered: true }, EXP);
  const shuffled: SqlResult = { columns: ["name", "n"], rows: [["c", 1], ["a", 3], ["b", 2]] };

  it("unordered accepts any order and has no order check", () => {
    const r = unordered.check(shuffled);
    expect(r.ok).toBe(true);
    expect(r.checks.map((c) => c.id)).toEqual(["columns", "row-count", "rows"]);
  });

  it("ordered without orderBy compares the order strictly and names the first wrong position", () => {
    const r = strict.check(shuffled);
    expect(failing(r)).toEqual(["order"]);
    const order = r.checks.find((c) => c.id === "order")!;
    expect(order.expected).toBe("ordered by the reference order; row 1 is ('a', 3)");
    expect(order.actual).toBe("row 1 is ('c', 1)");
    expect(order.samples).toEqual([["c", 1], ["a", 3], ["b", 2]]);
    expect(strict.check(EXP).ok).toBe(true);
  });

  it("an unordered multiset still counts duplicates", () => {
    const dup = sqlResultCheck("t.dup", { ordered: false }, { columns: ["x"], rows: [[1], [1], [2]] });
    expect(dup.check({ columns: ["x"], rows: [[1], [2], [2]] }).ok).toBe(false);
    expect(failing(dup.check({ columns: ["x"], rows: [[1], [2], [2]] }))).toEqual(["rows"]);
    expect(dup.check({ columns: ["x"], rows: [[2], [1], [1]] }).ok).toBe(true);
  });
});

describe("ties under orderBy", () => {
  const exp: SqlResult = { columns: ["name", "total"], rows: [["a", 10], ["b", 7], ["c", 7], ["d", 1]] };
  const check = sqlResultCheck("t.ties", { ordered: true, orderBy: [{ column: "total", desc: true }] }, exp);

  it("tied rows may swap", () => {
    expect(check.check({ columns: ["name", "total"], rows: [["a", 10], ["c", 7], ["b", 7], ["d", 1]] }).ok).toBe(true);
  });

  it("rows that do not tie must keep the order", () => {
    const r = check.check({ columns: ["name", "total"], rows: [["b", 7], ["a", 10], ["c", 7], ["d", 1]] });
    expect(failing(r)).toEqual(["order"]);
    expect(r.checks.find((c) => c.id === "order")!.expected).toBe("ordered by total DESC; row 1 is ('a', 10)");
  });

  it("a second key breaks the tie again", () => {
    const two = sqlResultCheck("t.two", { ordered: true, orderBy: [{ column: "total", desc: true }, { column: "name", desc: false }] }, exp);
    expect(two.check({ columns: ["name", "total"], rows: [["a", 10], ["c", 7], ["b", 7], ["d", 1]] }).ok).toBe(false);
  });
});

describe("NUMERIC text, NULL and column names", () => {
  it("NUMERIC as PostgreSQL text equals the same number", () => {
    const check = sqlResultCheck("t.num", { ordered: false }, { columns: ["amount"], rows: [["12.50"], ["3.00"], ["-0.25"]] });
    expect(check.check({ columns: ["amount"], rows: [[12.5], [3], ["-0.250"]] }).ok).toBe(true);
    const r = check.check({ columns: ["amount"], rows: [[12.5], [3.01], [-0.25]] });
    expect(failing(r)).toEqual(["rows"]);
    expect(r.checks.find((c) => c.id === "rows")).toMatchObject({ expected: "1 reference row missing, e.g. ('3.00')", actual: "1 unexpected row, e.g. (3.01)", samples: [[3.01]] });
  });

  it("NULL equals only NULL, never 0 or an empty string", () => {
    const check = sqlResultCheck("t.null", { ordered: false }, { columns: ["k", "v"], rows: [["a", null], ["b", 1]] });
    expect(check.check({ columns: ["k", "v"], rows: [["b", 1], ["a", null]] }).ok).toBe(true);
    expect(failing(check.check({ columns: ["k", "v"], rows: [["a", 0], ["b", 1]] }))).toEqual(["rows"]);
    expect(failing(check.check({ columns: ["k", "v"], rows: [["a", ""], ["b", 1]] }))).toEqual(["rows"]);
    const r = check.check({ columns: ["k", "v"], rows: [["a", 0], ["b", 1]] });
    expect(r.checks.find((c) => c.id === "rows")!.expected).toBe("1 reference row missing, e.g. ('a', NULL)");
  });

  it("column names are case-insensitive but must match in name and order", () => {
    const check = sqlResultCheck("t.cols", { ordered: false }, EXP);
    expect(check.check({ columns: ["NAME", "N"], rows: EXP.rows }).ok).toBe(true);
    const renamed = check.check({ columns: ["name", "count"], rows: EXP.rows });
    expect(failing(renamed)).toEqual(["columns"]);
    expect(renamed.checks[0]).toMatchObject({ expected: "name, n", actual: "name, count" });
    expect(failing(check.check({ columns: ["n", "name"], rows: EXP.rows.map(([a, b]) => [b, a]) }))).toEqual(["columns", "rows"]); // swapped: rows compare by position too
  });

  it("a different column count fails columns and rows; the row count is still reported", () => {
    const r = sqlResultCheck("t.width", { ordered: true }, EXP).check({ columns: ["name"], rows: [["a"], ["b"], ["c"]] });
    expect(failing(r)).toEqual(["columns", "rows", "order"]);
    expect(r.checks.find((c) => c.id === "row-count")!.ok).toBe(true);
    expect(r.checks.find((c) => c.id === "rows")!.actual).toBe("1 column per row; rows not compared");
  });

  it("row-count failure reports both counts and the missing rows", () => {
    const r = sqlResultCheck("t.count", { ordered: false }, EXP).check({ columns: ["name", "n"], rows: [["a", 3]] });
    expect(failing(r)).toEqual(["row-count", "rows"]);
    expect(r.checks.find((c) => c.id === "row-count")).toMatchObject({ expected: "3", actual: "1" });
    expect(r.checks.find((c) => c.id === "rows")!.expected).toBe("2 reference rows missing, e.g. ('b', 2); ('c', 1)");
  });

  it("toCell keeps numbers and NULL, shows dates as YYYY-MM-DD", () => {
    expect([toCell(null), toCell(undefined), toCell(4), toCell(BigInt(7)), toCell(new Date("2025-03-01T00:00:00Z")), toCell(true), toCell({ a: 1 })]).toEqual([
      null, null, 4, 7, "2025-03-01", "true", '{"a":1}',
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// runSqlDebugCheck
// ---------------------------------------------------------------------------------------------

const DOC: DebugChallengeDoc = {
  id: "t-null-filter",
  version: 1,
  lang: "sql",
  title: "t",
  brief: "t",
  broken: "SELECT id FROM t WHERE v = NULL ORDER BY id",
  fixed: "SELECT id FROM t WHERE v IS NULL ORDER BY id",
  symptom: "t",
  rootCause: "t",
  category: "null",
  hints: [],
  topic: "sql:aggregations",
  difficulty: "Easy",
  check: { compare: { ordered: true, orderBy: [{ column: "id", desc: false }] }, regressionSql: "INSERT INTO t VALUES (10, NULL), (11, 5)" },
};

describe("runSqlDebugCheck on PGlite", () => {
  let pg: PGlite;
  let exec: SqlExec;
  beforeAll(async () => {
    pg = new PGlite();
    await pg.exec("CREATE TABLE t (id int PRIMARY KEY, v int); INSERT INTO t VALUES (1, NULL), (2, 3), (3, NULL);");
    exec = sqlExecFor(pg);
  }, 60_000);
  afterAll(async () => pg?.close(), 60_000);

  it("the reference passes both phases", async () => {
    const r = await runSqlDebugCheck(DOC, DOC.fixed, exec);
    expect(r).toMatchObject({ validator: "debug:t-null-filter", ok: true, errors: {} });
    expect(r.checks.map((c) => [c.id, c.ok])).toEqual([["primary", true], ["regression", true]]);
    expect(r.details.primary!.ok && r.details.regression!.ok).toBe(true);
  });

  it("the broken query fails the primary phase with the real rows", async () => {
    const r = await runSqlDebugCheck(DOC, DOC.broken, exec);
    expect(r.ok).toBe(false);
    expect(failing(r)).toEqual(["primary", "regression"]);
    expect(r.checks[0]).toMatchObject({ label: "Result on the dataset: Row count", expected: "2", actual: "0" });
  });

  it("a fix that only matches the primary data fails the regression phase", async () => {
    const r = await runSqlDebugCheck(DOC, "SELECT id FROM t WHERE id IN (1, 3) ORDER BY id", exec);
    expect(failing(r)).toEqual(["regression"]);
    expect(r.checks[1]).toMatchObject({ label: "Result on the regression data: Row count", expected: "3", actual: "2" });
  });

  it("an SQL error is a failed phase with the message, not a thrown error", async () => {
    const r = await runSqlDebugCheck(DOC, "SELECT idd FROM t", exec);
    expect(failing(r)).toEqual(["primary", "regression"]);
    expect(r.errors.primary).toMatch(/column "idd" does not exist/);
    expect(r.checks[0].actual).toMatch(/^SQL error: column "idd" does not exist/);
    expect(r.details.primary).toBeNull();
  });

  it("never changes the data: regression rows and learner DML are rolled back", async () => {
    await runSqlDebugCheck(DOC, "DELETE FROM t WHERE id = 2; SELECT id FROM t WHERE v IS NULL ORDER BY id", exec);
    const res = await pg.query("SELECT id, v FROM t ORDER BY id", [], { rowMode: "array" });
    expect(res.rows).toEqual([[1, null], [2, 3], [3, null]]);
  });

  it("a broken reference is a content bug and throws", async () => {
    await expect(runSqlDebugCheck({ ...DOC, fixed: "SELECT nope FROM t" }, DOC.fixed, exec)).rejects.toThrow(/nope/);
  });

  it("refuses a Python challenge", async () => {
    await expect(runSqlDebugCheck({ ...DOC, lang: "python", check: { tests: "", hidden: "" } }, DOC.fixed, exec)).rejects.toThrow(/not an SQL challenge/);
  });
});

describe("runSqlDebugCheck with a recording exec", () => {
  it("runs the reference and the learner SQL on the primary data, then both after regressionSql", async () => {
    const calls: [string, string | undefined][] = [];
    const exec: SqlExec = async (sql, setup) => {
      calls.push([sql, setup]);
      return { columns: ["id"], rows: setup ? [[1], [3], [10]] : [[1], [3]] };
    };
    const r = await runSqlDebugCheck(DOC, "learner", exec);
    expect(r.ok).toBe(true);
    expect(calls).toEqual([[DOC.fixed, undefined], ["learner", undefined], [DOC.fixed, "INSERT INTO t VALUES (10, NULL), (11, 5)"], ["learner", "INSERT INTO t VALUES (10, NULL), (11, 5)"]]);
  });
});
