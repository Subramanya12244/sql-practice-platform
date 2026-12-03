// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { COUNTRY_TOTALS, DIM_ROWS, FACT_ROWS, HERO_QUERY, HERO_ROWS, HOME_SQL, OPEN_TOTAL, ORDER_FACTS, RAW_ORDERS, STRIPS } from "../site/components/home/northwindHome";

/** The home page shows real Northwind rows: every constant is the output of the SQL next to it, run on the shipped dataset. */
describe("home page data is the real Northwind result", () => {
  it("every shown row equals what PGlite returns for its query", async () => {
    const pg = new PGlite();
    await pg.exec(northwind);
    const run = async (sql: string) => (await pg.query(sql)).rows;
    expect(await run(HOME_SQL.HERO)).toEqual(HERO_ROWS);
    expect((await run(HOME_SQL.FACTS))[0]).toEqual(ORDER_FACTS);
    expect(await run(HOME_SQL.RAW)).toEqual(RAW_ORDERS);
    expect(await run(HOME_SQL.STRIPS)).toEqual(STRIPS);
    expect(await run(HOME_SQL.FACT)).toEqual(FACT_ROWS);
    expect(await run(HOME_SQL.DIM)).toEqual(DIM_ROWS);
    expect(await run(HOME_SQL.COUNTRY)).toEqual(COUNTRY_TOTALS);
    expect((await run(HOME_SQL.OPEN))[0]).toEqual(OPEN_TOTAL);
    await pg.close();
  }, 60_000);

  it("the displayed hero query is the query that was run, and the figures agree with each other", () => {
    expect(HERO_QUERY).toBe(`${HOME_SQL.HERO};`);
    expect(HERO_ROWS).toHaveLength(5);
    expect(HERO_ROWS.map((r) => Number(r.total))).toEqual([...HERO_ROWS.map((r) => Number(r.total))].sort((a, b) => b - a));
    expect(COUNTRY_TOTALS.reduce((s, c) => s + c.orders, 0)).toBe(OPEN_TOTAL.orders);
    expect(OPEN_TOTAL.orders).toBe(ORDER_FACTS.open);
    expect(STRIPS.filter((s) => s.open).length).toBeGreaterThan(0);
    const dim = new Set(DIM_ROWS.map((d) => d.product_id));
    expect(FACT_ROWS.every((f) => dim.has(f.product_id))).toBe(true); // every fact row finds its dimension row
    expect(DIM_ROWS.length).toBeGreaterThan(FACT_ROWS.length); // and the dimension has rows no fact row points at
  });
});
