import { describe, expect, it } from "vitest";
import { ERROR_RULES, errorTitle, sqlstateOf } from "../site/lib/errorRules";
import { explainError } from "../site/lib/errorHelp";

// lib/errorRules.ts (entry bundle: titles only) and lib/errorHelp.ts (lazy: hint text) must agree on every message.
const MESSAGES = [
  'column "o.ship_city" must appear in the GROUP BY clause or be used in an aggregate function',
  "aggregate functions are not allowed in WHERE",
  "aggregate function calls cannot be nested",
  "window functions are not allowed in WHERE",
  'column reference "order_id" is ambiguous',
  'missing FROM-clause entry for table "x"',
  'table name "employees" specified more than once',
  'column "prce" of relation "products" does not exist',
  "column p.prodct_id does not exist",
  'column "prodct_id" does not exist',
  'column "Germany" does not exist',
  'relation "product" does not exist',
  "division by zero",
  "operator does not exist: integer = text",
  "function round(double precision, integer) does not exist",
  "function lenght(text) does not exist",
  "argument of WHERE must be type boolean, not type integer",
  'column "unit_price" is of type numeric but expression is of type text',
  "UNION types integer and text cannot be matched",
  'invalid input syntax for type integer: "abc"',
  "each UNION query must have the same number of columns",
  "more than one row returned by a subquery used as an expression",
  'duplicate key value violates unique constraint "products_pkey"',
  'null value in column "product_name" of relation "products" violates not-null constraint',
  "syntax error at end of input",
  'syntax error at or near "FROM"',
];

describe("error rules (titles) and error help (hints) agree", () => {
  it.each(MESSAGES)("%s", (msg) => {
    const help = explainError(msg);
    expect(help).not.toBeNull();
    expect(errorTitle(msg)).toBe(help!.title);
    expect(sqlstateOf(msg)).toBe(help!.code);
  });

  it("every rule is exercised by a sample message", () => {
    const hit = new Set(MESSAGES.map((m) => ERROR_RULES.find((r) => r.test.test(m))!.id));
    expect([...hit].sort()).toEqual(ERROR_RULES.map((r) => r.id).sort());
  });

  it("dynamic and unknown titles", () => {
    expect(errorTitle("each EXCEPT query must have the same number of columns")).toBe("EXCEPT column count");
    expect(errorTitle("something else entirely")).toBeUndefined();
    expect(errorTitle(null)).toBeUndefined();
  });
});
