// Learner hints for common SQLSTATEs (lib/errorHelp.ts): one per code the editor's pre-run check and the results panel show, with
// the messages PostgreSQL (PGlite 0.5) really prints, and "did you mean" from the catalog. Titles the mistake log files by stay stable.
import { describe, expect, it } from "vitest";
import { explainError, nearestName, sqlstateOf, withHint } from "../site/lib/errorHelp";

const catalog = {
  tables: [
    { name: "products", columns: [{ name: "product_id" }, { name: "product_name" }, { name: "unit_price" }] },
    { name: "orders", columns: [{ name: "order_id" }, { name: "customer_id" }, { name: "order_date" }] },
    { name: "order_details", columns: [{ name: "order_id" }, { name: "product_id" }, { name: "quantity" }] },
  ],
};
const functions = ["round", "count", "sum", "coalesce", "date_trunc"];

describe("hints by SQLSTATE", () => {
  const cases: [string, string, string, RegExp][] = [
    ['column "prodct_name" does not exist', "42703", "Unknown column", /Did you mean `product_name`\?/],
    ["column p.prodct_id does not exist", "42703", "Unknown column", /Did you mean `product_id`\?/],
    ['column "product_nme" of relation "products" does not exist', "42703", "Unknown column", /Did you mean `product_name`\?.*Table `products`/],
    ['relation "prodcts" does not exist', "42P01", "Unknown table", /Did you mean `products`\?/],
    ['column "products.product_name" must appear in the GROUP BY clause or be used in an aggregate function', "42803", "Column not grouped", /GROUP BY/],
    ["aggregate functions are not allowed in WHERE", "42803", "Aggregate in WHERE", /HAVING/],
    ["function sumx(numeric) does not exist", "42883", "No matching function", /Did you mean `SUM`\?/],
    ["function date_trunc(integer) does not exist", "42883", "No matching function", /exists, but not for arguments \(integer\)/],
    ["function round(double precision, integer) does not exist", "42883", "ROUND on a float", /::numeric/],
    ["operator does not exist: integer = text", "42883", "Type mismatch", /Cast one side/],
    ["argument of WHERE must be type boolean, not type integer", "42804", "Type mismatch", /WHERE needs a true\/false test, but this is an integer/],
    ["UNION types text and integer cannot be matched", "42804", "Type mismatch", /mix text and integer/],
    ['column "quantity" is of type integer but expression is of type text', "42804", "Type mismatch", /value::integer/],
    ['column reference "product_id" is ambiguous', "42702", "Ambiguous column", /o\.product_id/],
    ["division by zero", "22012", "Division by zero", /NULLIF/],
    ['invalid input syntax for type integer: "abc"', "22P02", "Value doesn't fit the type", /'abc' can't be read as an integer/],
    ['syntax error at or near "FROM"', "42601", "Syntax error", /just before `FROM`/],
    ["syntax error at end of input", "42601", "Syntax error", /ends too early/],
    ["more than one row returned by a subquery used as an expression", "21000", "Subquery returned many rows", /IN \(\.\.\.\)/],
    ['duplicate key value violates unique constraint "products_pkey"', "23505", "Duplicate key", /ON CONFLICT/],
    ['null value in column "product_name" of relation "products" violates not-null constraint', "23502", "Missing required value", /`product_name` in `products` can't be NULL/],
    ['table name "orders" specified more than once', "42712", "Table used twice without an alias", /own alias/],
  ];
  for (const [message, code, title, fix] of cases) {
    it(`${code}: ${message.slice(0, 60)}`, () => {
      const h = explainError(message, { catalog, functions })!;
      expect(h.code).toBe(code);
      expect(h.title).toBe(title);
      expect(h.fix).toMatch(fix);
      expect(sqlstateOf(message)).toBe(code);
    });
  }

  it("narrows 'did you mean' to the tables the SQL names and resolves aliases", () => {
    // order_id exists in orders and order_details; with only products in scope there is no close name.
    expect(explainError('column "ordr_id" does not exist', { catalog, sql: "SELECT ordr_id FROM products" })!.fix).not.toMatch(/Did you mean/);
    expect(explainError('column "ordr_id" does not exist', { catalog, sql: "SELECT ordr_id FROM orders o" })!.fix).toMatch(/`order_id`/);
    expect(explainError("column od.quantty does not exist", { catalog, sql: "SELECT od.quantty FROM orders o JOIN order_details AS od USING (order_id)" })!.fix).toMatch(/Did you mean `quantity`\?/);
  });

  it("without a catalog the hint is generic, never a wrong guess; unknown messages give null", () => {
    expect(explainError('column "prodct_name" does not exist')!.fix).not.toMatch(/Did you mean/);
    expect(explainError('column "Germany" does not exist')!.fix).toMatch(/single quotes/);
    expect(explainError('relation "xyz_abc" does not exist', { catalog })!.fix).toMatch(/schema panel/);
    expect(explainError("something unusual")).toBeNull();
    expect(sqlstateOf("something unusual")).toBeUndefined();
  });

  it("nearestName: typos and prefixes, not unrelated names", () => {
    expect(nearestName("prodct_id", ["product_id", "order_id"])).toBe("product_id");
    expect(nearestName("product", ["product_id", "order_id"])).toBe("product_id");
    expect(nearestName("CustomerID", ["customerid"])).toBe("customerid");
    expect(nearestName("zebra", ["product_id", "order_id"])).toBeNull();
  });

  it("withHint keeps the raw message first and adds the hint on its own line", () => {
    const raw = 'column "x" does not exist';
    expect(withHint(raw, explainError(raw))).toMatch(/^column "x" does not exist\nUnknown column: /);
    expect(withHint("odd", null)).toBe("odd");
  });
});
