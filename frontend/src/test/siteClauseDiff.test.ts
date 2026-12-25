// @vitest-environment node
// Audit F1 (clause line, now worded as "Most likely issue"; see siteClauseDiffCertainty.test.ts): each failure class the grader's diagnosis produces names the clause of the learner's query
// most likely responsible. Proven on real q01 variants through the site's own submit() on PGlite with Northwind and the hidden rows,
// as the grading tests do. Display only: the verdicts below are the grader's own and stay unchanged.
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { HIDDEN_ROWS, submit, type SqlDb } from "../site/lib/sqlRunner";
import { whereItWentWrong } from "../site/lib/clauseDiff";

interface Q { number: number; referenceQuery: string; sortRequired: boolean; orderBy: { column: string; desc: boolean }[] | null }
const files = import.meta.glob("../../public/data/q/*.json", { eager: true, import: "default" }) as Record<string, Q>;
const byNumber = (n: number) => Object.values(files).find((q) => q.number === n)!;

let pg: PGlite;
let db: SqlDb;
beforeAll(async () => { pg = new PGlite(); await pg.exec(northwind); db = pg as unknown as SqlDb; }, 90_000);
afterAll(async () => { await pg.close(); });

const grade = async (n: number, sql: string) => {
  const q = byNumber(n);
  const result = await submit(db, sql, q.referenceQuery, q.sortRequired, q.orderBy, HIDDEN_ROWS);
  return { result, blame: whereItWentWrong(sql, result) };
};

const REF = byNumber(1).referenceQuery;
const REVENUE = "SUM(od.unit_price * od.quantity * (1 - od.discount))";
const q01 = (parts: { select?: string; join?: string; where?: string; groupBy?: string | null; having?: string; orderBy?: string | null; limit?: string }) => [
  `SELECT ${parts.select ?? `p.product_id, p.product_name, ROUND(${REVENUE}::numeric, 2) AS total_revenue`}`,
  "FROM products p",
  parts.join ?? "JOIN order_details od ON od.product_id = p.product_id",
  parts.where ? `WHERE ${parts.where}` : "",
  parts.groupBy === null ? "" : `GROUP BY ${parts.groupBy ?? "p.product_id, p.product_name"}`,
  parts.having ? `HAVING ${parts.having}` : "",
  parts.orderBy === null ? "" : `ORDER BY ${parts.orderBy ?? "total_revenue DESC"}`,
  parts.limit ? `LIMIT ${parts.limit}` : "",
].filter(Boolean).join("\n");

describe("F1: clause-level diff on q01 variants", () => {
  it("the reference passes and has no clause line; q01() rebuilds the reference", async () => {
    const { result, blame } = await grade(1, REF);
    expect(result.correct).toBe(true);
    expect(blame).toBeNull();
    expect((await grade(1, q01({}))).result.correct).toBe(true);
  });

  it("no ORDER BY → ORDER BY, naming the expected order", async () => {
    const { result, blame } = await grade(1, q01({ orderBy: null }));
    expect(result.correct).toBe(false);
    expect(blame).toMatchObject({ clause: "ORDER BY", kind: "order" });
    expect(blame!.text).toBe("Your query has no ORDER BY. The expected order is ORDER BY total_revenue DESC.");
  });

  it("the wrong direction → ORDER BY sorts differently", async () => {
    const { blame } = await grade(1, q01({ orderBy: "total_revenue ASC" }));
    expect(blame).toMatchObject({ clause: "ORDER BY", text: "Your ORDER BY sorts differently. The expected order is ORDER BY total_revenue DESC." });
  });

  it("other columns → the SELECT list", async () => {
    const { blame } = await grade(1, "SELECT 1 AS x;");
    expect(blame).toMatchObject({ clause: "SELECT", kind: "columns", text: "Your SELECT list is missing product_id, product_name, total_revenue." });
  });

  it("too few rows with a LIMIT → LIMIT", async () => {
    const { result, blame } = await grade(1, q01({ limit: "5" }));
    expect(result.your_row_count).toBe(5);
    expect(blame).toMatchObject({ clause: "LIMIT", text: "Your LIMIT 5 probably cuts the result to 5 rows. The answer has 75." });
  });

  it("a hard-coded filter that fails the hidden data → WHERE, said as hidden data", async () => {
    const { result, blame } = await grade(1, q01({ where: "p.product_id < 78" }));
    expect(result.hidden_failed).toBe(true);
    expect(blame?.clause).toBe("WHERE");
    expect(blame!.text).toMatch(/^On the hidden test data, your WHERE probably filters out \d+ rows? the answer keeps\.$/);
  });

  it("a HAVING that drops groups → HAVING", async () => {
    const { blame } = await grade(1, q01({ having: `${REVENUE} > 10000` }));
    expect(blame).toMatchObject({ clause: "HAVING", kind: "missing_rows" });
    expect(blame!.text).toMatch(/^Your HAVING probably filters out \d+ rows the answer keeps\.$/);
  });

  it("LEFT JOIN keeps products with no order lines → JOIN, check the join type", async () => {
    const { blame } = await grade(1, q01({ join: "LEFT JOIN order_details od ON od.product_id = p.product_id", orderBy: "total_revenue DESC NULLS LAST" }));
    expect(blame).toMatchObject({ clause: "JOIN", kind: "extra_rows" });
    expect(blame!.text).toMatch(/^Your LEFT JOIN probably keeps \d+ rows? the answer drops\. Check the join type: an INNER JOIN drops them\.$/);
  });

  it("one row per order line (JOIN fan-out, no GROUP BY) → JOIN", async () => {
    const sql = q01({ select: `p.product_id, p.product_name, ROUND((SUM(od.unit_price * od.quantity * (1 - od.discount)) OVER (PARTITION BY p.product_id))::numeric, 2) AS total_revenue`, groupBy: null });
    const { result, blame } = await grade(1, sql);
    expect(result.diagnosis?.[0].kind).toBe("duplicates");
    expect(blame).toMatchObject({ clause: "JOIN", text: "Your JOIN may give one row per match, so rows repeat. Check the join keys, or whether GROUP BY or DISTINCT is needed." });
  });

  it("UNION ALL keeps repeats → UNION", async () => {
    const body = q01({ orderBy: null });
    const { blame } = await grade(1, `${body}\nUNION ALL\n${body}\nORDER BY total_revenue DESC`);
    expect(blame).toMatchObject({ clause: "UNION", kind: "duplicates", text: "Your UNION ALL may be keeping repeated rows. UNION removes them." });
  });

  it("no ROUND → rounding, in the SELECT, naming the column", async () => {
    const { result, blame } = await grade(1, q01({ select: `p.product_id, p.product_name, ${REVENUE}::numeric AS total_revenue` }));
    expect(result.diagnosis?.[0]).toMatchObject({ kind: "rounding", column: "total_revenue" });
    expect(blame).toMatchObject({ clause: "SELECT", text: "Your SELECT may need to round total_revenue: the values differ only by rounding. Check how many decimals the question asks for." });
  });

  it("text where a number is expected → the cast in the SELECT", async () => {
    const { result, blame } = await grade(1, q01({ select: `p.product_id, p.product_name, ROUND(${REVENUE}::numeric, 2)::text AS total_revenue`, orderBy: "ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) DESC" }));
    expect(result.diagnosis?.[0]).toMatchObject({ kind: "type", message: expect.stringMatching(/^Column total_revenue is text/) });
    expect(blame).toMatchObject({ clause: "SELECT", text: "Your SELECT seems to cast total_revenue to text. Without that cast it stays a number." });
  });

  it("a formula without the discount → the SELECT expression of total_revenue", async () => {
    const { result, blame } = await grade(1, q01({ select: "p.product_id, p.product_name, ROUND(SUM(od.unit_price * od.quantity)::numeric, 2) AS total_revenue" }));
    expect(result.correct).toBe(false);
    expect(blame?.clause).toBe("SELECT");
    expect(blame!.text).toMatch(/^Your SELECT expression for total_revenue probably differs: \d+ rows have other values\. Check how it is built\.$/);
  });

  it("an INNER JOIN where the answer keeps unmatched rows (Q35 on hidden data) → JOIN", async () => {
    const inner = byNumber(35).referenceQuery.replace(/left join/i, "JOIN");
    const { result, blame } = await grade(35, inner);
    expect(result.hidden_failed).toBe(true);
    expect(blame).toMatchObject({ clause: "JOIN", kind: "unmatched_rows" });
    expect(blame!.text).toMatch(/^On the hidden test data, your JOIN probably drops \d+ rows? with no match\. Check the join type: LEFT JOIN keeps them\.$/);
  });

  it("no clause line for a query that errors, or when nothing points at one clause", async () => {
    const { result, blame } = await grade(1, "SELECT nope FROM products");
    expect(result.correct).toBe(false);
    expect(blame).toBeNull();
    expect(whereItWentWrong("SELECT 1", { correct: false, message: "", feedback: [], level_changed: false, diagnosis: [{ kind: "missing_rows", message: "3 expected row(s) are missing" }] })).toBeNull();
  });
});
