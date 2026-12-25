// @vitest-environment node
// H2 (production closure, Dec 25): the clause line is worded by certainty. A confirmed syntax or execution error (PostgreSQL said
// so) is told apart from a probable semantic error (one clause singled out by a heuristic), a result mismatch with no single
// suspect, and unknown. A heuristic is never stated as confirmed, several suspects mean saying less, and the reference SQL is
// never repeated. Proven through the real grader (submit on PGlite with Northwind), as siteClauseDiff.test.ts does.
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { submit, type SqlDb } from "../site/lib/sqlRunner";
import { diagnoseSubmit, whereItWentWrong, type ClauseDiagnosis } from "../site/lib/clauseDiff";
import type { SubmitResult } from "../types";

interface Q { number: number; referenceQuery: string; sortRequired: boolean; orderBy: { column: string; desc: boolean }[] | null }
const files = import.meta.glob("../../public/data/q/*.json", { eager: true, import: "default" }) as Record<string, Q>;
const q1 = Object.values(files).find((q) => q.number === 1)!;

let pg: PGlite;
let db: SqlDb;
beforeAll(async () => { pg = new PGlite(); await pg.exec(northwind); db = pg as unknown as SqlDb; }, 90_000);
afterAll(async () => { await pg.close(); });

const LABEL = /^(Confirmed syntax error|Confirmed execution error|Most likely issue, check this clause: [A-Z ]+|Result mismatch|Cause unknown)$/;
const seen: { ref: string; d: ClauseDiagnosis }[] = [];

async function diag(user: string, ref: string, hidden: string | null = null, sortRequired = false, orderBy: Q["orderBy"] = null) {
  const r = await submit(db, user, ref, sortRequired, orderBy, hidden);
  expect(r.correct, `${user} should be wrong`).toBe(false);
  const d = diagnoseSubmit(user, r)!;
  expect(d, user).not.toBeNull();
  expect(d.label).toMatch(LABEL);
  seen.push({ ref, d });
  return { r, d };
}

const PRODUCTS = "SELECT product_id, product_name FROM products WHERE unit_price > 20";
const JOINED = "SELECT p.product_name, c.category_name FROM products p JOIN categories c ON c.category_id = p.category_id";

describe("probable semantic errors: one clause, worded as a probability", () => {
  it("wrong WHERE → WHERE", async () => {
    const { d } = await diag("SELECT product_id, product_name FROM products WHERE unit_price > 40", PRODUCTS);
    expect(d).toMatchObject({ status: "probable_semantic", clause: "WHERE", label: "Most likely issue, check this clause: WHERE" });
    expect(d.text).toMatch(/^Your WHERE probably filters out \d+ rows? the answer keeps\.$/);
  });

  it("missing join condition (CROSS JOIN) → JOIN, not 'no WHERE'", async () => {
    const { d } = await diag("SELECT p.product_name, c.category_name FROM products p CROSS JOIN categories c", JOINED);
    expect(d).toMatchObject({ status: "probable_semantic", clause: "JOIN" });
    expect(d.text).toMatch(/seems to join tables with no join condition/);
  });

  it("missing join condition (comma join, no WHERE) → FROM", async () => {
    const { d } = await diag("SELECT p.product_name, c.category_name FROM products p, categories c", JOINED);
    expect(d).toMatchObject({ status: "probable_semantic", clause: "FROM" });
    expect(d.text).toMatch(/seems to join tables with no join condition/);
  });

  it("wrong join type (INNER where the answer keeps unmatched rows) → JOIN", async () => {
    const ref = "SELECT c.category_name, p.product_name FROM categories c LEFT JOIN products p ON p.category_id = c.category_id AND p.unit_price > 1000";
    const { d } = await diag("SELECT c.category_name, p.product_name FROM categories c JOIN products p ON p.category_id = c.category_id AND p.unit_price > 1000", ref);
    expect(d).toMatchObject({ status: "probable_semantic", clause: "JOIN" });
    expect(d.text).toMatch(/probably drops .* Check the join type/);
  });

  it("fan-out duplicates (join, no GROUP BY) → JOIN", async () => {
    const ref = "SELECT c.category_name FROM categories c WHERE EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.category_id)";
    const { d } = await diag("SELECT c.category_name FROM categories c JOIN products p ON p.category_id = c.category_id", ref);
    expect(d).toMatchObject({ status: "probable_semantic", clause: "JOIN", kind: "duplicates" });
    expect(d.text).toMatch(/^Your JOIN may give one row per match/);
  });

  it("too-coarse GROUP BY (merges rows the answer keeps apart) → GROUP BY", async () => {
    const ref = "SELECT category_id FROM products";
    const { d } = await diag("SELECT category_id FROM products GROUP BY category_id", ref);
    expect(d).toMatchObject({ status: "probable_semantic", clause: "GROUP BY" });
    expect(d.text).toMatch(/^Your GROUP BY may be merging rows/);
  });

  it("HAVING that drops groups → HAVING", async () => {
    const ref = "SELECT category_id, COUNT(*) AS n FROM products GROUP BY category_id";
    const { d } = await diag("SELECT category_id, COUNT(*) AS n FROM products GROUP BY category_id HAVING COUNT(*) > 100", ref);
    expect(d).toMatchObject({ status: "probable_semantic", clause: "HAVING" });
    expect(d.text).toMatch(/^Your HAVING probably filters out/);
  });

  it("wrong column → SELECT (names the columns, not the answer's expressions)", async () => {
    const { d } = await diag("SELECT product_id, supplier_id FROM products", "SELECT product_id, category_id FROM products");
    expect(d).toMatchObject({ status: "probable_semantic", clause: "SELECT", kind: "columns" });
  });

  it("wrong aggregate under the right name → SELECT expression, 'probably'", async () => {
    const { d } = await diag("SELECT category_id, ROUND(AVG(unit_price)::numeric, 2) AS total FROM products GROUP BY category_id", "SELECT category_id, ROUND(SUM(unit_price)::numeric, 2) AS total FROM products GROUP BY category_id");
    expect(d).toMatchObject({ status: "probable_semantic", clause: "SELECT" });
    expect(d.text).toMatch(/^Your SELECT expression for total probably differs/);
    expect(d.text).not.toMatch(/SUM/);
  });

  it("ORDER BY wrong → ORDER BY, naming only the expected keys the grader already shows", async () => {
    const { r, d } = await diag(q1.referenceQuery.replace(/\bdesc\b/i, "ASC"), q1.referenceQuery, null, q1.sortRequired, q1.orderBy);
    expect(d).toMatchObject({ status: "probable_semantic", clause: "ORDER BY" });
    const keys = /The expected order is (ORDER BY .+)\.$/.exec(d.text)?.[1];
    expect(r.feedback).toContain(`Expected order: ${keys}`);
  });

  it("LIMIT cuts rows → LIMIT", async () => {
    const { d } = await diag("SELECT product_id FROM products ORDER BY product_id LIMIT 3", "SELECT product_id FROM products");
    expect(d).toMatchObject({ status: "probable_semantic", clause: "LIMIT" });
    expect(d.text).toMatch(/^Your LIMIT 3 probably cuts/);
  });

  it("NULL where the answer has 0 → SELECT, a possible fix (not a certainty)", async () => {
    const { d } = await diag("SELECT product_id, NULLIF(category_id, 1) AS c FROM products", "SELECT product_id, COALESCE(NULLIF(category_id, 1), 0) AS c FROM products");
    expect(d).toMatchObject({ status: "probable_semantic", clause: "SELECT", kind: "null_vs_zero" });
    expect(d.text).toMatch(/Possible fix: COALESCE/);
  });

  it("empty expected result: rows let through → WHERE", async () => {
    const { r, d } = await diag("SELECT product_id FROM products WHERE product_id < 3", "SELECT product_id FROM products WHERE product_id < 0");
    expect(r.expected_row_count).toBe(0);
    expect(d).toMatchObject({ status: "probable_semantic", clause: "WHERE" });
    expect(d.text).toMatch(/probably lets through 2 rows/);
  });

  it("empty actual result: every row filtered out → WHERE", async () => {
    const { r, d } = await diag("SELECT product_id FROM products WHERE product_id < 0", "SELECT product_id FROM products WHERE product_id < 4");
    expect(r.your_row_count).toBe(0);
    expect(d).toMatchObject({ status: "probable_semantic", clause: "WHERE" });
    expect(d.text).toMatch(/probably filters out 3 rows/);
  });
});

describe("no single suspect: say less, do not guess", () => {
  it("several differences that point at different clauses → result mismatch, no clause named", async () => {
    // 5 rows filtered out AND every remaining price off by a rounding step: the diagnosis names both, so no single clause is named.
    const user = "SELECT product_id, unit_price::numeric(10,3) + 0.004 AS unit_price FROM products WHERE product_id > 5";
    const { r, d } = await diag(user, "SELECT product_id, unit_price FROM products");
    expect(r.diagnosis?.map((x) => x.kind)).toEqual(["rounding", "missing_rows"]);
    expect(r.diagnosis?.[1].message).toBe("5 other expected row(s) are missing from your result as well.");
    expect(d).toMatchObject({ status: "result_mismatch", label: "Result mismatch" });
    expect(d.clause).toBeUndefined();
    expect(whereItWentWrong(user, r)).toBeNull();
  });

  it("two diagnosis lines blaming different clauses (unit) → result mismatch, and whereItWentWrong says nothing", () => {
    const sql = "SELECT product_id, ROUND(unit_price::numeric, 1) AS unit_price FROM products WHERE product_id > 5";
    const result: SubmitResult = {
      correct: false, message: "Your query runs successfully, but the result does not match the expected result.", feedback: [], level_changed: false,
      your_row_count: 72, expected_row_count: 77,
      diagnosis: [{ kind: "missing_rows", message: "5 expected row(s) are missing from your result." }, { kind: "rounding", message: "Column unit_price differs only by rounding.", column: "unit_price" }],
    };
    const d = diagnoseSubmit(sql, result)!;
    expect(d).toMatchObject({ status: "result_mismatch", label: "Result mismatch" });
    expect(d.clause).toBeUndefined();
    expect(d.text).toMatch(/more than one way.*no single clause is named.*Possible cause: more than one mistake/);
    expect(d.text).not.toMatch(/WHERE|SELECT/);
    expect(whereItWentWrong(sql, result)).toBeNull();
  });

  it("valid but unexpected, no clause visible (the filter is inside a CTE) → result mismatch", async () => {
    const { d } = await diag("WITH t AS (SELECT * FROM products WHERE product_id > 5) SELECT product_id FROM t", "SELECT product_id FROM products");
    expect(d).toMatchObject({ status: "result_mismatch", label: "Result mismatch" });
    expect(d.clause).toBeUndefined();
  });

  it("a wrong result with no diagnosis at all → cause unknown", () => {
    const d = diagnoseSubmit("SELECT 1", { correct: false, message: "Your query runs successfully, but the result does not match the expected result.", feedback: [], level_changed: false });
    expect(d).toMatchObject({ status: "unknown", label: "Cause unknown" });
  });
});

describe("confirmed errors are labelled as confirmed, and nothing else is", () => {
  it("syntax error → Confirmed syntax error", async () => {
    const { d } = await diag("SELECT product_id FROM products WHERE", PRODUCTS);
    expect(d).toMatchObject({ status: "syntax_error", label: "Confirmed syntax error" });
    const t = await diag("SELECT 'abc FROM products", PRODUCTS);
    expect(t.d.status).toBe("syntax_error");
  });

  it("execution errors (unknown column, division by zero) → Confirmed execution error", async () => {
    expect((await diag("SELECT nope FROM products", PRODUCTS)).d).toMatchObject({ status: "execution_error", label: "Confirmed execution error" });
    expect((await diag("SELECT product_id / 0 AS product_id, product_name FROM products", PRODUCTS)).d.status).toBe("execution_error");
  });

  it("an error only on the hidden test data → execution error with a possible (not certain) cause", () => {
    // The shape hiddenCheck returns when the learner's query errors on the hidden rows only.
    const d = diagnoseSubmit("SELECT 1 / unit_price::int FROM products", { correct: false, message: "Your query errors on the hidden test data.", feedback: ["division by zero"], level_changed: false })!;
    expect(d).toMatchObject({ status: "execution_error", label: "Confirmed execution error" });
    expect(d.text).toMatch(/hidden test data.*Possible cause/);
  });

  it("pass, empty editor and a refused statement get no line", () => {
    const base = { feedback: [], level_changed: false };
    expect(diagnoseSubmit("SELECT 1", { ...base, correct: true, message: "Correct!" })).toBeNull();
    expect(diagnoseSubmit("", { ...base, correct: false, message: "Write a query first." })).toBeNull();
    expect(diagnoseSubmit("DROP TABLE x", { ...base, correct: false, message: "This statement is not allowed in this exercise." })).toBeNull();
  });
});

describe("wording rules across every case above", () => {
  it("only errors PostgreSQL reported say 'Confirmed'; heuristics never claim certainty; the reference SQL is never repeated", () => {
    expect(seen.length).toBeGreaterThan(15);
    const norm = (s: string) => s.replace(/\s+/g, " ").trim();
    for (const { ref, d } of seen) {
      if (/^Confirmed/.test(d.label)) expect(["syntax_error", "execution_error"]).toContain(d.status);
      expect(`${d.label} ${d.text}`).not.toMatch(/\b(definitely|certainly|for sure|the problem is|is the bug|Where it first went wrong)\b/i);
      // No 25-character piece of the reference (other than its ORDER BY, which the grader prints as "Expected order") appears.
      const r = norm(ref.replace(/\border\s+by\b[\s\S]*$/i, ""));
      for (let i = 0; i + 25 <= r.length; i++) expect(d.text, `${d.text} repeats "${r.slice(i, i + 25)}"`).not.toContain(r.slice(i, i + 25));
    }
  });
});
