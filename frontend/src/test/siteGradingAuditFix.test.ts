// @vitest-environment node
// Grading fixes from the Dec 23 audit, each proven through the site's own submit() on a real PostgreSQL (PGlite) with Northwind:
//  - CU-A / R03: order_details.discount is NUMERIC(4,2) (was REAL): the reference and a learner's `discount::numeric` agree to the
//    cent on every discount question, and `WHERE discount = 0.1` finds the 10% lines.
//  - CU-B..E / R04: the hidden test rows catch the typical wrong answer of the outer-join, UNION and tie questions.
//  - CU-G / R20: values are compared by column type (numbers numerically, text exactly).
//  - AR-D: submit reads the learner's rows only up to one past the expected count.
//  - AR-F: the transaction guard reads strings before comments.
//  - FE-1: a wrong result carries `diagnosis` (kind + message).
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { HIDDEN_ROWS, cursorable, execute, gradeRowCap, isRuntimeFailure, runRaw, stripComments, submit, type SqlDb } from "../site/lib/sqlRunner";
import { compareResults, diagnoseResults, normalizeCell, normalizeValue } from "../site/lib/resultCompare";

interface Q { number: number; referenceQuery: string; sortRequired: boolean; orderBy: { column: string; desc: boolean }[] | null }
const files = import.meta.glob("../../public/data/q/*.json", { eager: true, import: "default" }) as Record<string, Q>;
const questions = Object.values(files).sort((a, b) => a.number - b.number);
const byNumber = (n: number) => questions.find((q) => q.number === n)!;

let pg: PGlite;
let db: SqlDb;
beforeAll(async () => { pg = new PGlite(); await pg.exec(northwind); db = pg as unknown as SqlDb; }, 90_000);
afterAll(async () => { await pg.close(); });

const grade = (n: number, sql: string) => {
  const q = byNumber(n);
  return submit(db, sql, q.referenceQuery, q.sortRequired, q.orderBy, HIDDEN_ROWS);
};

describe("CU-A: discount is NUMERIC(4,2)", () => {
  // Q189 only names the column in an INSERT column list: there is no discount expression to cast.
  const discountQs = () => questions.filter((q) => /\bdiscount\b/i.test(q.referenceQuery) && q.number !== 189);
  // Cast the column (not the word inside a string literal such as Q196's '1. No discount').
  const cast = (sql: string, to: string) => sql.replace(/(\b(?:\w+\.)?discount\b)(?!\s*::|')/gi, `$1::${to}`);

  it("the column type is numeric(4,2)", async () => {
    const r = await pg.query<{ t: string }>("SELECT format_type(atttypid, atttypmod) AS t FROM pg_attribute WHERE attrelid = 'order_details'::regclass AND attname = 'discount'");
    expect(r.rows[0].t).toBe("numeric(4,2)");
  });

  it("every discount question accepts `discount::numeric` (the cast the audit saw fail 41 of 48)", async () => {
    const qs = discountQs();
    expect(qs.length).toBe(48);
    const bad: string[] = [];
    for (const q of qs) {
      const variant = cast(q.referenceQuery, "numeric");
      expect(variant).not.toBe(q.referenceQuery);
      const r = await grade(q.number, variant);
      if (!r.correct) bad.push(`Q${q.number}: ${r.message} ${r.feedback.slice(0, 2).join(" | ")}`);
    }
    expect(bad).toEqual([]);
  }, 300_000);

  it("every discount question also accepts the double-precision route (`discount::float8`), rounded as the reference rounds", async () => {
    const bad: string[] = [];
    for (const q of discountQs()) {
      const variant = cast(q.referenceQuery, "float8");
      const r = await grade(q.number, variant);
      if (!r.correct) bad.push(`Q${q.number}`);
    }
    expect(bad).toEqual([]);
  }, 300_000);

  it("`WHERE discount = 0.1` finds the 10% lines (with REAL it found none: 0.1::real <> 0.1)", async () => {
    const [eq] = (await runRaw(db, "SELECT count(*) FROM order_details WHERE discount = 0.1")).rows;
    const [between] = (await runRaw(db, "SELECT count(*) FROM order_details WHERE discount BETWEEN 0.09 AND 0.11")).rows;
    expect(Number(eq[0])).toBeGreaterThan(0);
    expect(Number(eq[0])).toBe(Number(between[0]));
  });
});

describe("R04: the hidden test rows catch the typical wrong answer", () => {
  const toInner = (sql: string) => sql.replace(/\b(left|right|full)(\s+outer)?\s+join\b/gi, "JOIN");
  const OUTER = [35, 36, 38, 39, 41, 42, 47, 48, 52, 54, 182];
  // Not catchable by added rows: Q62 and Q69 (INNER is equivalent under the foreign keys), Q203 (needs a month with no open
  // orders), Q50 and Q58 (needs order lines without a customer, which would make "total revenue" ambiguous elsewhere).
  const UNION = [79, 80, 81, 82, 83, 84];
  const RANKED = [14, 23, 24, 149];

  it("every reference still grades itself correct with the hidden rows", async () => {
    const bad: string[] = [];
    for (const n of [...OUTER, ...UNION, ...RANKED, 62, 69, 184, 190, 203]) {
      const r = await grade(n, byNumber(n).referenceQuery);
      if (!r.correct) bad.push(`Q${n}: ${r.message} ${r.feedback.join(" | ")}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it("INNER JOIN instead of the outer join fails (11 outer-join questions), with an unmatched-rows diagnosis", async () => {
    const passed: number[] = [];
    for (const n of OUTER) {
      const wrong = toInner(byNumber(n).referenceQuery);
      expect(wrong, `Q${n}`).not.toBe(byNumber(n).referenceQuery);
      const r = await grade(n, wrong);
      if (r.correct) passed.push(n);
      else expect(r.diagnosis?.map((d) => d.kind), `Q${n}`).toContain("unmatched_rows");
    }
    expect(passed).toEqual([]);
  }, 120_000);

  it("UNION ALL instead of UNION fails Q79-84, with a duplicates diagnosis", async () => {
    for (const n of UNION) {
      const wrong = byNumber(n).referenceQuery.replace(/\bunion\b(?!\s+all)/gi, "UNION ALL");
      const r = await grade(n, wrong);
      expect(r.correct, `Q${n}`).toBe(false);
      expect(r.diagnosis?.map((d) => d.kind), `Q${n}`).toContain("duplicates");
    }
  }, 60_000);

  it("ROW_NUMBER instead of RANK / DENSE_RANK fails Q14, Q23, Q24, Q149 (ties)", async () => {
    for (const n of RANKED) {
      const wrong = byNumber(n).referenceQuery.replace(/\b(dense_rank|rank)\s*\(\s*\)/gi, "ROW_NUMBER()");
      expect(wrong).not.toBe(byNumber(n).referenceQuery);
      expect((await grade(n, wrong)).correct, `Q${n}`).toBe(false);
    }
  }, 60_000);

  it("Q58 and Q50: keeping one top customer (LIMIT 1) instead of every tied one fails, with a ties diagnosis", async () => {
    const q58 = byNumber(58).referenceQuery.replace(/\/\*[\s\S]*?\*\//g, "").replace(/where total_revenue >= \(select max\(total_revenue\) from rev\)[\s;]*$/i, "ORDER BY total_revenue DESC LIMIT 1");
    expect(q58).toMatch(/LIMIT 1$/);
    const r58 = await grade(58, q58);
    expect(r58.correct).toBe(false);
    expect(r58.diagnosis?.map((d) => d.kind)).toContain("ties");
    const q50 = byNumber(50).referenceQuery.replace(/WHERE r\.total_revenue >= m\.max_rev;?\s*$/i, "ORDER BY r.total_revenue DESC LIMIT 1");
    expect(q50).toMatch(/LIMIT 1$/);
    expect((await grade(50, q50)).correct).toBe(false);
  }, 60_000);

  it("a reference that cannot run on the full hidden rows is graded on the base rows instead (never blamed on the learner)", async () => {
    // Errors only when shipper 90 (a hidden row) exists; a constant 1 / 0 would be folded at plan time and fail everywhere.
    const ref = "SELECT CASE WHEN EXISTS (SELECT 1 FROM shippers WHERE shipper_id = 90) THEN (SELECT 1 / (count(*) - count(*))::int FROM shippers) ELSE 1 END AS x";
    expect((await submit(db, "SELECT 1 AS x", ref, false, null, HIDDEN_ROWS)).correct).toBe(true);
  });

  it("Q190 (keys a table on customer_id) and Q184 (inserts shippers) still grade with the hidden rows", async () => {
    expect((await grade(184, byNumber(184).referenceQuery)).correct).toBe(true);
    expect((await grade(190, byNumber(190).referenceQuery)).correct).toBe(true);
    // The base hidden rows still catch a hard-coded answer on Q190.
    const hard = "SELECT customer_id, order_count, revenue FROM (VALUES ('x', 1, 1.0)) v(customer_id, order_count, revenue) WHERE false";
    expect((await grade(190, hard)).correct).toBe(false);
  }, 60_000);
});

describe("AR-D: submit stops reading the learner's rows at a bounded cap (gradeRowCap)", () => {
  it("a cross join is cut inside the database, and says so", async () => {
    const ref = "SELECT customer_id FROM customers ORDER BY customer_id LIMIT 3";
    // 93^3 x 2155 rows if read in full; the grader reads gradeRowCap(3) = 130.
    const t0 = Date.now();
    const r = await submit(db, "SELECT a.customer_id || b.customer_id AS customer_id FROM customers a, customers b, customers c, order_details d", ref, false, null);
    expect(Date.now() - t0).toBeLessThan(20_000);
    expect(r.correct).toBe(false);
    expect(r.rows_truncated).toBe(true);
    expect(r.your_row_count).toBe(gradeRowCap(3));
    expect(gradeRowCap(3)).toBe(130);
    expect(r.diagnosis?.map((d) => d.kind)).toContain("row_limit");
    expect(r.feedback.join(" ")).toMatch(/more than 130 rows where 3 are expected/);
  }, 60_000);
});

describe("AR-F: the transaction guard reads strings before comments", () => {
  const refused = ["SELECT '--'; COMMIT", "SELECT '/*'; COMMIT; SELECT '*/'", "SELECT E'\\'--'; COMMIT", "SELECT 1 AS \"--\"; COMMIT", "SELECT $$--$$; COMMIT", "/* nested /* */ COMMIT */ SELECT 1; END"];
  const allowed = ["SELECT 'x; COMMIT'", "SELECT 1 -- ; COMMIT", "SELECT 1 /* ; COMMIT */", "SELECT $f$ BEGIN; END $f$", "SELECT 'it''s; end'"];
  it.each(refused)("refuses %s", async (sql) => {
    await expect(runRaw(db, sql)).rejects.toThrow(/Transaction control/);
  });
  it.each(allowed)("allows %s", async (sql) => {
    await expect(runRaw(db, sql)).resolves.toBeTruthy();
  });
  it("blanks strings, identifiers and comments in one pass", () => {
    expect(stripComments("SELECT '--' AS \"a--b\" -- c\n, 1 /* ' */")).toBe("SELECT '' AS \"\"  \n, 1  ");
  });
});

describe("CU-G: values are compared by column type", () => {
  const INT4 = 23, INT8 = 20, NUMERIC = 1700, FLOAT8 = 701, TEXT = 25, VARCHAR = 1043, BPCHAR = 1042;
  // [label, user value, user type, expected value, expected type, equal?]
  const cases: [string, unknown, number | undefined, unknown, number | undefined, boolean][] = [
    ["NULL = NULL", null, TEXT, null, TEXT, true],
    ["NULL <> 0", null, INT4, 0, INT4, false],
    ["NULL <> 'NaN'", null, NUMERIC, "NaN", NUMERIC, false],
    ["float NaN = numeric NaN", NaN, FLOAT8, "NaN", NUMERIC, true],
    ["NaN <> NULL (untyped)", NaN, undefined, null, undefined, false],
    ["Infinity <> NULL", Infinity, FLOAT8, null, FLOAT8, false],
    ["padded text differs", " Berlin", VARCHAR, "Berlin", VARCHAR, false],
    ["trailing space differs", "Berlin ", TEXT, "Berlin", TEXT, false],
    ["char(n) pad is ignored, as PostgreSQL does", "ab  ", BPCHAR, "ab", BPCHAR, true],
    ["'00042' text is not 42", "00042", TEXT, 42, INT4, false],
    ["'42' text is not 42", "42", TEXT, 42, INT4, false],
    ["'00042' text is not '42' text", "00042", TEXT, "42", TEXT, false],
    ["numeric '42.50' = int 42.5 float", "42.50", NUMERIC, 42.5, FLOAT8, true],
    ["numeric = bigint", "17", NUMERIC, 17n, INT8, true],
    ["float noise is ignored", 0.1 + 0.2, FLOAT8, "0.3", NUMERIC, true],
    ["a cent is not noise", "10.01", NUMERIC, "10.02", NUMERIC, false],
    ["large bigints compare exactly", 9007199254740993n, INT8, 9007199254740992n, INT8, false],
    ["large numerics compare exactly", "12345678901234567890.12", NUMERIC, "12345678901234567890.13", NUMERIC, false],
    ["large numerics: trailing zeros", "12345678901234567890.10", NUMERIC, "12345678901234567890.1", NUMERIC, true],
    ["-0 = 0", -0, FLOAT8, 0, INT4, true],
  ];
  it.each(cases)("%s", (_label, u, ut, e, et, equal) => {
    const r = compareResults(["v"], [[u]], ["v"], [[e]], false, null, { user: [ut], expected: [et] });
    expect(r.match).toBe(equal);
  });

  it("untyped values: only PostgreSQL's canonical NUMERIC text reads as a number", () => {
    expect(normalizeValue("42.50")).toBe(42.5);
    expect(normalizeValue("00042")).toBe("00042");
    expect(normalizeValue(" 42")).toBe(" 42");
    expect(normalizeValue(NaN)).not.toBe(normalizeValue(null));
    expect(normalizeCell(" x", TEXT)).toBe(" x");
  });

  it("submit grades by column type: LPAD text is not the integer", async () => {
    const r = await submit(db, "SELECT LPAD('42', 5, '0') AS v", "SELECT 42 AS v", false, null);
    expect(r.correct).toBe(false);
    expect((await submit(db, "SELECT 42::numeric(10,2) AS v", "SELECT 42 AS v", false, null)).correct).toBe(true);
  });
});

describe("FE-1: diagnosis of a wrong result", () => {
  it("names rounding, unmatched rows, duplicates, ties and order", () => {
    const kinds = (u: unknown[][], e: unknown[][]) => diagnoseResults(["name", "total"], u, ["name", "total"], e).map((d) => d.kind);
    expect(kinds([["a", 10.01], ["b", 5]], [["a", 10], ["b", 5]])).toEqual(["rounding"]);
    expect(diagnoseResults(["name", "total"], [["a", 10.01], ["b", 5]], ["name", "total"], [["a", 10], ["b", 5]])[0].message).toMatch(/differ only by rounding \(by at most 0\.01\)/);
    expect(kinds([["a", 10]], [["a", 10], ["b", 0]])).toEqual(["unmatched_rows"]);
    expect(kinds([["a", 10]], [["a", 10], [null, 3]])).toEqual(["unmatched_rows"]);
    expect(kinds([["a", 10], ["a", 10]], [["a", 10]])).toEqual(["duplicates"]);
    expect(kinds([["a", 10]], [["a", 10], ["a", 10]])).toEqual(["duplicates"]);
    expect(kinds([["a", 10]], [["a", 10], ["b", 10]])).toEqual(["ties"]);
    expect(kinds([["b", 5], ["a", 10]], [["a", 10], ["b", 5]])).toEqual(["order"]);
  });

  it("submit returns it as `diagnosis` and leads `feedback` with it", async () => {
    const r = await submit(db, "SELECT company_name FROM customers UNION ALL SELECT company_name FROM customers", "SELECT company_name FROM customers", false, null);
    expect(r.correct).toBe(false);
    // Read whole (91 x 2 rows is under the cap), so the full duplicates diagnosis applies.
    expect(r.diagnosis?.map((d) => d.kind)).toEqual(["duplicates"]);
    expect(r.feedback[0]).toBe(r.diagnosis?.[0].message);
    // Same row count, one row twice: the full duplicates diagnosis.
    const twice = await submit(db, "SELECT 1 AS x UNION ALL SELECT 1", "SELECT 1 AS x UNION SELECT 2", false, null);
    expect(twice.diagnosis?.[0].kind).toBe("mismatch");
    const dup = await submit(db, "SELECT 1 AS x UNION ALL SELECT 1", "SELECT 1 AS x", false, null);
    expect(dup.diagnosis?.[0].kind).toBe("duplicates");
    expect((await submit(db, "SELECT 1 AS x", "SELECT 1 AS x", false, null)).diagnosis).toBeUndefined();
  });
});

/** The real database, except that statements containing `marker` throw `err` (a worker crash, or a PostgreSQL error as the worker forwards it). */
function failing(marker: string, err: () => Error): SqlDb {
  return {
    exec: (sql, options) => (sql.includes(marker) ? Promise.reject(err()) : db.exec(sql, options)),
  };
}

describe("review: engine failures are never a verdict", () => {
  const restarted = () => new Error("Worker terminated: the database was restarted");
  it("classifies engine failures apart from PostgreSQL errors (in process with a SQLSTATE, or message-only through the worker)", () => {
    expect(isRuntimeFailure(restarted())).toBe(true);
    expect(isRuntimeFailure(Object.assign(new Error("memory access out of bounds"), { name: "RuntimeError" }))).toBe(true);
    expect(isRuntimeFailure(new Error("Leader changed, pending operation in indeterminate state"))).toBe(true);
    expect(isRuntimeFailure(new Error('relation "nope" does not exist'))).toBe(false);
    expect(isRuntimeFailure(Object.assign(new Error("out of memory"), { code: "53200" }))).toBe(false);
    expect(isRuntimeFailure(new Error("Transaction control statements are not allowed here."))).toBe(false);
  });

  it("a crash during the learner's run is rethrown (PracticePanel files it as CLIENT: no attempt), a SQL error is still a wrong answer", async () => {
    await expect(submit(failing("__crash__", restarted), "SELECT 1 AS x /* __crash__ */", "SELECT 1 AS x", false, null)).rejects.toThrow(/restarted/);
    const sqlErr = await submit(failing("__pgerr__", () => new Error('relation "nope" does not exist')), "SELECT 1 AS x /* __pgerr__ */", "SELECT 1 AS x", false, null);
    expect(sqlErr).toMatchObject({ correct: false, message: "Your query has an error." });
  });

  it("a crash during the hidden test is rethrown, never a silent pass (Q35's INNER JOIN would otherwise be marked correct)", async () => {
    const q = byNumber(35);
    const wrong = q.referenceQuery.replace(/left join/i, "JOIN");
    await expect(submit(failing("INSERT INTO categories", restarted), wrong, q.referenceQuery, q.sortRequired, q.orderBy, HIDDEN_ROWS)).rejects.toThrow(/restarted/);
    // A crash in the learner's hidden run is rethrown too.
    await expect(submit(failing("/* hidden-crash */", restarted), `${q.referenceQuery.replace(/;\s*$/, "")} /* hidden-crash */`, q.referenceQuery, q.sortRequired, q.orderBy, HIDDEN_ROWS)).rejects.toThrow(/restarted/);
  });
});

describe("review: a position reported at FETCH time is kept and shifted into the learner's SQL", () => {
  it("execute() keeps error_position for an error raised while the cursor is read", async () => {
    const sql = "SELECT customer_id FROM customers";
    let declare = "";
    const spy: SqlDb = {
      exec: (text, options) => {
        if (text.includes("DECLARE")) declare = text;
        if (text.startsWith("FETCH")) {
          const prefix = declare.indexOf(sql);
          return Promise.reject(Object.assign(new Error("boom"), { position: String(prefix + 8) }));
        }
        return db.exec(text, options);
      },
    };
    const r = await execute(spy, sql);
    expect(declare).toContain("DECLARE");
    expect(r.success).toBe(false);
    expect(r.error_position).toBe(8);
  });
});

describe("review: cursorable only refuses real data-modifying forms", () => {
  it.each([
    ["SELECT 1 AS update, 2 AS delete, 3 AS insert, 4 AS call, 5 AS copy, 6 AS merge, 7 AS do", true],
    ['SELECT "into", "do" FROM (VALUES (1, 2)) v("into", "do")', true],
    ["SELECT 'insert into x' AS note -- delete\n", true],
    ["SELECT * FROM products FOR UPDATE", true],
    ["WITH x AS (UPDATE products SET units_in_stock = 0 RETURNING *) SELECT * FROM x", false],
    ["WITH x AS MATERIALIZED (DELETE FROM shippers RETURNING *) SELECT * FROM x", false],
    ["WITH x AS NOT MATERIALIZED (INSERT INTO shippers (company_name) VALUES ('a') RETURNING *) SELECT * FROM x", false],
    ["SELECT * INTO t FROM customers", false],
    ["SELECT 1; SELECT 2", false],
  ])("%s -> %s", (sql, ok) => {
    expect(cursorable(sql as string)).toBe(ok);
  });

  it("a cross join whose column is named update is still capped", async () => {
    const r = await submit(db, "SELECT a.customer_id AS update FROM customers a, customers b, customers c, order_details d", "SELECT customer_id AS update FROM customers LIMIT 3", false, null);
    expect(r.rows_truncated).toBe(true);
  }, 60_000);
});

describe("review: exact text comparison is explained", () => {
  it("names a column that differs only in spaces, and text where a number is expected", () => {
    const d = (u: unknown[][], e: unknown[][], t?: { user: number[]; expected: number[] }) => diagnoseResults(["country", "n"], u, ["country", "n"], e, t);
    expect(d([[" Germany", 1]], [["Germany", 1]])).toEqual([{ kind: "spaces", message: expect.stringMatching(/^Column country differs only in spaces/) }]);
    expect(d([["Germany", "5"]], [["Germany", 5]], { user: [25, 25], expected: [25, 23] })).toEqual([{ kind: "type", message: expect.stringMatching(/^Column n is text but the expected answer is a number/) }]);
    expect(d([["Germany", 5]], [["Germany", "05"]], { user: [25, 23], expected: [25, 25] })[0].kind).toBe("type");
  });

  it("submit carries them", async () => {
    const spaces = await submit(db, "SELECT ' ' || country AS country FROM customers WHERE customer_id = 'ALFKI'", "SELECT country FROM customers WHERE customer_id = 'ALFKI'", false, null);
    expect(spaces.diagnosis?.[0].kind).toBe("spaces");
    const typed = await submit(db, "SELECT LPAD('42', 5, '0') AS v", "SELECT 42 AS v", false, null);
    expect(typed.diagnosis?.[0]).toMatchObject({ kind: "type", message: expect.stringMatching(/check your cast/) });
  });
});
