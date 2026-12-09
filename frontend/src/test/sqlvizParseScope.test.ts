// @vitest-environment node
/** scopeAt (src/site/lib/sqlviz/scope.ts): what the editor's completion may offer at a cursor, on complete and incomplete SQL. */
import { beforeAll, describe, expect, it } from "vitest";
import { preloadParser, scopeAt } from "../site/lib/sqlviz";
import type { CursorScope } from "../site/lib/sqlviz/types";

const names = (s: CursorScope) => s.visible.map((level) => level.map((r) => r.alias ?? r.name));
/** Cursor at the "|" marker. */
const at = (marked: string) => ({ sql: marked.replace("|", ""), offset: marked.indexOf("|") });

beforeAll(async () => {
  expect(await preloadParser()).toBe("libpg-query");
});

describe("sqlviz scopeAt", () => {
  it("qualifier after a dot, with a later unfinished WHERE: relations of the block, ranges in the caller's text", () => {
    const { sql, offset } = at("SELECT o.| FROM orders o JOIN customers c ON c.customer_id = o.customer_id WHERE ");
    const s = scopeAt(sql, offset);
    expect(s.confidence).toBe("repaired");
    expect(s.clause).toBe("select");
    expect(names(s)).toEqual([["o", "c"]]);
    expect(s.qualifier?.text).toBe("o");
    expect(s.qualifier?.resolved?.name).toBe("orders");
    const o = s.visible[0][0];
    expect(sql.slice(o.range.start, o.range.end)).toBe("orders o");
  });

  it("inside a correlated subquery: inner relations first, then the outer block", () => {
    const { sql, offset } = at("SELECT * FROM orders o WHERE o.freight > (SELECT AVG(freight) FROM orders i WHERE i.|");
    const s = scopeAt(sql, offset);
    expect(s.clause).toBe("where");
    expect(names(s)).toEqual([["i"], ["o"]]);
    expect(s.qualifier?.resolved?.alias).toBe("i");
  });

  it("derived table body does not see the outer FROM; CTEs are listed with their columns", () => {
    const { sql, offset } = at("WITH x AS (SELECT 1 AS a) SELECT * FROM orders o, (SELECT | FROM x) t");
    const s = scopeAt(sql, offset);
    expect(s.confidence).toBe("parsed");
    expect(names(s)).toEqual([["x"]]);
    expect(s.ctes.map((c) => [c.name, c.columns])).toEqual([["x", ["a"]]]);
  });

  it("LATERAL sees the items to its left only", () => {
    const { sql, offset } = at("SELECT * FROM customers c CROSS JOIN LATERAL (SELECT | FROM orders o) t, shippers s");
    const s = scopeAt(sql, offset);
    expect(names(s)).toEqual([["o"], ["c"]]);
  });

  it("ORDER BY offers output aliases; WHERE does not", () => {
    const q = "SELECT customer_id AS cid, COUNT(*) AS n FROM orders ";
    expect(scopeAt(q + "ORDER BY ", (q + "ORDER BY ").length).outputAliases.map((x) => x.name)).toEqual(["cid", "n"]);
    const w = scopeAt(q + "WHERE ", (q + "WHERE ").length);
    expect([w.clause, w.confidence]).toEqual(["where", "parsed"]);
    expect(w.outputAliases).toEqual([]);
  });

  it("schema columns fill table relations; no schema leaves columns null (never guessed)", () => {
    const sql = "SELECT  FROM orders";
    const schema = { version: "s1", tables: [{ name: "orders", columns: [{ name: "order_id", type: "integer" }] }] };
    expect(scopeAt(sql, 7, schema).visible[0][0].columns?.map((c) => c.name)).toEqual(["order_id"]);
    expect(scopeAt(sql, 7).visible[0][0].columns).toBeNull();
  });

  it("second statement: scope of the statement under the cursor only", () => {
    const sql = "SELECT * FROM orders; SELECT  FROM customers c";
    const s = scopeAt(sql, 29);
    expect(names(s)).toEqual([["c"]]);
    expect(sql.slice(s.visible[0][0].range.start, s.visible[0][0].range.end)).toBe("customers c");
  });

  it("text that cannot be repaired falls back to a labelled lexical scope", () => {
    const sql = "SELECT o. FROM orders o JOIN customers c ON c.customer_id = o.customer_id WHERE ";
    const s = scopeAt(sql, sql.length);
    expect(s.confidence).toBe("lexical");
    expect(s.blockId).toBeNull();
    expect(names(s)).toEqual([["o", "c"]]);
  });
});
