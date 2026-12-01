// @vitest-environment node
// SQL-002: a reference query whose LIMIT cuts inside a tie makes the answer depend on which tied rows PostgreSQL happens to
// return, so a correct answer with a different (valid) tie-break was graded wrong. Q5 (top 5 customers by order count: a 7-way
// tie for 5th place) and Q10 now state a tie-break (customer_id ascending) in the problem and in the reference query.
// Grading semantics are unchanged: the grader still compares exactly which rows survive the LIMIT.
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { HIDDEN_ROWS, execute, submit, type SqlDb } from "../site/lib/sqlRunner";

interface Q { number: number; slug: string; problem: string; objective: string; expectedOutput: string; approach: string; solution: string; mySolution: string; referenceQuery: string; sortRequired: boolean; orderBy: { column: string; desc: boolean }[] | null }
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

describe("Q5: top 5 customers by number of orders", () => {
  const withOrder = (order: string) => `SELECT cu.customer_id, cu.company_name, COUNT(DISTINCT o.order_id) AS order_count
FROM customers cu JOIN orders o ON o.customer_id = cu.customer_id
GROUP BY cu.customer_id, cu.company_name
${order}
LIMIT 5`;

  it("the problem states the tie-break, and says why", () => {
    const q = byNumber(5);
    expect(`${q.objective} ${q.problem}`).toMatch(/tie/i);
    expect(`${q.objective} ${q.problem}`).toMatch(/customer_id/);
  });

  it("the reference states the tie-break explicitly", () => {
    expect(byNumber(5).referenceQuery).toMatch(/ORDER BY\s+order_count DESC,\s*cu\.customer_id\b/i);
    expect(byNumber(5).solution).toBe(byNumber(5).referenceQuery);
    expect(byNumber(5).mySolution).toBe(byNumber(5).referenceQuery);
  });

  it("the stated tie-break (customer_id ascending) is graded correct", async () => {
    const r = await grade(5, withOrder("ORDER BY order_count DESC, customer_id"));
    expect(r.correct).toBe(true);
  });

  it("the reference itself is graded correct", async () => {
    expect((await grade(5, byNumber(5).referenceQuery)).correct).toBe(true);
  });

  it("the same stated tie-break written another way is correct too (qualified column, explicit ASC)", async () => {
    expect((await grade(5, withOrder("ORDER BY order_count DESC, cu.customer_id ASC"))).correct).toBe(true);
    expect((await grade(5, withOrder("ORDER BY 3 DESC, 1"))).correct).toBe(true);
  });

  it("an answer that breaks the tie differently is still wrong, with the existing 'missing / unexpected rows' message", async () => {
    for (const order of ["ORDER BY order_count DESC, customer_id DESC", "ORDER BY order_count DESC, company_name DESC"]) {
      const r = await grade(5, withOrder(order));
      expect(r.correct, order).toBe(false);
      expect(r.message, order).toBe("Your query runs successfully, but the result does not match the expected result.");
      expect(r.feedback.join(" "), order).toMatch(/expected row\(s\) are missing/);
    }
  });
});

describe("Q10: customers who bought from the most categories", () => {
  const withOrder = (order: string) => `SELECT cu.customer_id, cu.company_name, COUNT(DISTINCT p.category_id) AS category_count
FROM customers cu
JOIN orders o ON o.customer_id = cu.customer_id
JOIN order_details od ON od.order_id = o.order_id
JOIN products p ON p.product_id = od.product_id
GROUP BY cu.customer_id, cu.company_name
${order}
LIMIT 10`;

  it("the problem states the tie-break, and says why", () => {
    const q = byNumber(10);
    expect(`${q.objective} ${q.problem}`).toMatch(/tie/i);
    expect(`${q.objective} ${q.problem}`).toMatch(/customer_id/);
  });

  it("the reference states the tie-break explicitly, in all three stored copies", () => {
    expect(byNumber(10).referenceQuery).toMatch(/ORDER BY\s+category_count DESC,\s*cu\.customer_id\b/i);
    expect(byNumber(10).solution).toBe(byNumber(10).referenceQuery);
    expect(byNumber(10).mySolution).toBe(byNumber(10).referenceQuery);
  });

  it("the stated tie-break is graded correct, and so is the reference", async () => {
    expect((await grade(10, withOrder("ORDER BY category_count DESC, customer_id"))).correct).toBe(true);
    expect((await grade(10, byNumber(10).referenceQuery)).correct).toBe(true);
  });

  it("a different tie-break is still wrong, with the existing message", async () => {
    const r = await grade(10, withOrder("ORDER BY category_count DESC, customer_id DESC"));
    expect(r.correct).toBe(false);
    expect(r.message).toBe("Your query runs successfully, but the result does not match the expected result.");
    expect(r.feedback.join(" ")).toMatch(/expected row\(s\) are missing/);
  });
});

describe("no reference query cuts its result inside a tie (reduced dataset)", () => {
  /** A trailing top-level LIMIT n (or OFFSET after it) of a reference query. */
  const tail = /\bLIMIT\s+(\d+)\s*(?:OFFSET\s+(\d+))?[;\s]*$/i;

  it("for every question whose reference ends in LIMIT, the rows at the cut differ on the ORDER BY keys", async () => {
    const limited = questions.filter((q) => tail.test(q.referenceQuery));
    expect(limited.map((q) => q.number)).toEqual(expect.arrayContaining([3, 4, 5, 9, 10, 20, 171, 190]));
    const ties: string[] = [];
    for (const q of limited) {
      const m = tail.exec(q.referenceQuery)!;
      const limit = Number(m[1]);
      const offset = Number(m[2] ?? 0);
      const all = await execute(db, q.referenceQuery.replace(tail, ""));
      expect(all.success, `Q${q.number}`).toBe(true);
      const keys = (q.orderBy ?? []).map((k) => all.columns.findIndex((c) => c.toLowerCase() === k.column.toLowerCase()));
      expect(keys.length > 0 && keys.every((i) => i >= 0), `Q${q.number}: the ORDER BY keys must be result columns so the cut can be checked`).toBe(true);
      const cut = offset + limit;
      if (all.rows.length <= cut) continue; // nothing is cut off
      const key = (row: unknown[]) => JSON.stringify(keys.map((i) => row[i]));
      if (key(all.rows[cut - 1]) === key(all.rows[cut])) ties.push(`Q${q.number}: rows ${cut} and ${cut + 1} tie on ${(q.orderBy ?? []).map((k) => k.column).join(", ")}`);
    }
    expect(ties).toEqual([]);
  }, 120_000);
});
