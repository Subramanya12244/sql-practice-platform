// @vitest-environment node
/**
 * Master audit D-04 and D-05: question text and dataset edge-case text that Visual Notes (and the question page and the
 * Playground) show. Every corrected claim is checked here against the real data in PGlite, and the wrong phrases may not
 * come back. The question source is the sibling northwind-sql-practice repo: the same fixes are needed there (owner action).
 */
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PUB = path.resolve(__dirname, "../../public/data");
const q = (slug: string) => JSON.parse(fs.readFileSync(path.join(PUB, "q", `${slug}.json`), "utf8")) as Record<string, unknown> & { referenceQuery: string; why: string; pitfalls: string[]; followups: { question: string; answer: string }[]; concepts: string[] };
const text = (slug: string) => fs.readFileSync(path.join(PUB, "q", `${slug}.json`), "utf8");

let nw: PGlite;
beforeAll(async () => {
  nw = new PGlite();
  await nw.exec(fs.readFileSync(path.join(PUB, "northwind.sql"), "utf8"));
}, 60_000);
afterAll(async () => nw?.close());

const REV = "od.unit_price * od.quantity * (1 - od.discount)";
const BASE = "FROM customers cu JOIN orders o ON o.customer_id = cu.customer_id JOIN order_details od ON od.order_id = o.order_id GROUP BY cu.customer_id";

describe("D-04 q06: HAVING and AVG explained correctly", () => {
  it("the nested aggregate is a PostgreSQL error, as the note now says", async () => {
    await expect(nw.query(`SELECT cu.customer_id ${BASE} HAVING SUM(${REV}) > AVG(SUM(${REV}))`)).rejects.toThrow("aggregate function calls cannot be nested");
    const d = q("q06-customers-above-average-revenue");
    expect(d.why).toContain("aggregate function calls cannot be nested");
    expect(d.followups[0].answer).toContain("aggregate function calls cannot be nested");
  });

  it("HAVING SUM > AVG(line) keeps every multi-line customer: 70 of 89, against 30 correct rows", async () => {
    const wrong = await nw.query(`SELECT cu.customer_id ${BASE} HAVING SUM(${REV}) > AVG(${REV})`);
    const lines = await nw.query<{ customers: number; multi: number }>(`SELECT COUNT(*)::int AS customers, (COUNT(*) FILTER (WHERE n > 1))::int AS multi FROM (SELECT COUNT(*) AS n ${BASE}) s`);
    const ref = await nw.query(q("q06-customers-above-average-revenue").referenceQuery);
    expect([wrong.rows.length, lines.rows[0].customers, lines.rows[0].multi, ref.rows.length]).toEqual([70, 89, 70, 30]);
    const d = q("q06-customers-above-average-revenue");
    expect(d.pitfalls[0]).toContain("70 of the 89 customers with orders instead of the 30");
    expect(d.followups[0].answer).toContain("70 of the 89 customers with orders on the practice data, against 30 correct rows");
  });

  it("the wrong claims are gone", () => {
    const t = text("q06-customers-above-average-revenue");
    expect(t).not.toContain("x > x");
    expect(t).not.toContain("would just equal `SUM()`");
    expect(t).not.toContain("would just average the *current group's* single revenue value");
  });
});

describe("D-04 q15–q17: not correlated, and the text says so", () => {
  for (const slug of ["q15-customers-above-average-orders-correlated-subquery", "q16-customers-above-average-revenue-correlated-subquery", "q17-employees-above-average-revenue-correlated-subquery"]) {
    it(slug, () => {
      const d = q(slug);
      // The inner query never references an outer alias (cu / e / o / od): it uses its own o2 / od2 or a derived table.
      const inner = d.referenceQuery.slice(d.referenceQuery.search(/\(\s*SELECT\s+AVG/i));
      expect(inner).not.toMatch(/\b(cu|e|o|od)\.\w+/);
      expect(d.concepts).toContain("Subquery (non-correlated)");
      expect(d.why).toMatch(/not\*? (technically )?correlated|non-correlated/i);
    });
  }
});

describe("D-04 q51/q52: MySQL has no FULL OUTER JOIN, in any version", () => {
  it("no 'before version 8' or 'older MySQL'", () => {
    for (const slug of ["q51-customers-and-orders-full-outer-join", "q52-products-and-categories-full-outer-join"]) {
      const t = text(slug);
      expect(t).not.toMatch(/MySQL before version 8|older MySQL/);
      expect(t).toContain("MySQL, including 8.x");
    }
  });
});

describe("D-05 dataset edge-case text matches the data", () => {
  const index = JSON.parse(fs.readFileSync(path.join(PUB, "datasets/index.json"), "utf8")) as { id: string; edgeCases: string[] }[];
  const source = fs.readFileSync(path.resolve(__dirname, "../../../scripts/build_datasets.py"), "utf8");
  async function on<T>(id: string, sql: string): Promise<T> {
    const db = new PGlite();
    await db.exec(fs.readFileSync(path.join(PUB, `datasets/${id}.sql`), "utf8"));
    const r = await db.query<T>(sql);
    await db.close();
    return r.rows[0];
  }

  it("HR: salaries are multiples of 500, most of them whole thousands", async () => {
    const r = await on<{ n: number; m500: number; m1000: number }>("hr", "SELECT COUNT(*)::int n, (COUNT(*) FILTER (WHERE salary % 500 = 0))::int m500, (COUNT(*) FILTER (WHERE salary % 1000 = 0))::int m1000 FROM employees");
    expect(r.m500).toBe(r.n);
    expect(r.m1000).toBeGreaterThan(r.n / 2);
    expect(r.m1000).toBeLessThan(r.n);
    const s = "Salaries are multiples of 500, most of them whole thousands: many ties within departments";
    expect(index.find((d) => d.id === "hr")!.edgeCases).toContain(s);
    expect(source).toContain(s);
    expect(source).not.toContain("Salaries rounded to 1000s");
  });

  it("Sales: line price equals list price on every line; discounts are in order_items.discount", async () => {
    const r = await on<{ diff: number; discounted: number }>("sales", "SELECT (COUNT(*) FILTER (WHERE oi.unit_price <> p.unit_price))::int diff, (COUNT(*) FILTER (WHERE oi.discount > 0))::int discounted FROM order_items oi JOIN products p USING (product_id)");
    expect(r.diff).toBe(0);
    expect(r.discounted).toBeGreaterThan(0);
    const s = "order_items.unit_price equals the product's list price on every line; discounts are stored separately in order_items.discount";
    expect(index.find((d) => d.id === "sales")!.edgeCases).toContain(s);
    expect(source).toContain(s);
    expect(source).not.toContain("may differ from current products.unit_price");
  });
});
