// Audit F4, "Explain my error": the five most common SQLSTATEs each get a one-line worked fix (lib/errorFix.ts), and "Fix it"
// puts the corrected SQL in the editor only when the fix is mechanical and unambiguous. It never runs or submits anything.
// The messages are PostgreSQL's own text (as PGlite reports them); the catalog is Northwind's schema.json.
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import schema from "../../public/data/schema.json";
import { FIX_CODES, errorFix } from "../site/lib/errorFix";
import { sqlstateOf } from "../site/lib/errorRules";
import { ResultsPanel } from "../components/ResultsPanel";
import { ToastProvider } from "../components/Toast";
import type { ResultTab } from "../types";

const catalog = { tables: (schema as { name: string; columns: { name: string }[] }[]).map((t) => ({ name: t.name, columns: t.columns.map((c) => ({ name: c.name })) })) };
const fix = (message: string, sql: string, position?: number) => errorFix(message, sql, { catalog }, position);

afterEach(cleanup);

describe("the five SQLSTATEs and why", () => {
  it("covers 42703, 42P01, 42601, 42803, 42883: the families with the most rules in errorRules.ts", () => {
    expect([...FIX_CODES]).toEqual(["42703", "42P01", "42601", "42803", "42883"]);
  });

  it("every fix line is one line that starts with Fix:", () => {
    const samples: [string, string][] = [
      ['column "nope" does not exist', "SELECT nope FROM products"],
      ['relation "nowhere" does not exist', "SELECT * FROM nowhere"],
      ['syntax error at or near ")"', "SELECT (1))"],
      ['column "p.product_name" must appear in the GROUP BY clause or be used in an aggregate function', "SELECT p.product_name, COUNT(*) FROM products p UNION SELECT 'x', 1"],
      ["operator does not exist: integer = text", "SELECT * FROM orders WHERE order_id = '1'::text"],
    ];
    for (const [message, sql] of samples) {
      const f = fix(message, sql)!;
      expect(f.code).toBe(sqlstateOf(message));
      expect(f.text).toMatch(/^Fix: [^\n]+$/);
    }
  });

  it("other errors get no fix line (their existing hint stays)", () => {
    expect(fix("division by zero", "SELECT 1/0")).toBeNull();
    expect(fix("something unknown", "SELECT 1")).toBeNull();
  });
});

describe("42703 undefined column", () => {
  it("a near-miss column from the schema: text and Fix it, every use renamed, strings untouched", () => {
    const sql = "SELECT p.prodcut_name FROM products p WHERE 'prodcut_name' <> '' ORDER BY prodcut_name";
    const f = fix('column p.prodcut_name does not exist', sql)!;
    expect(f).toMatchObject({ code: "42703", text: "Fix: change p.prodcut_name to p.product_name." });
    expect(f.sql).toBe("SELECT p.product_name FROM products p WHERE 'prodcut_name' <> '' ORDER BY prodcut_name");
    const plain = fix('column "prodcut_name" does not exist', "SELECT prodcut_name FROM products ORDER BY prodcut_name")!;
    expect(plain).toEqual({ code: "42703", text: "Fix: change prodcut_name to product_name.", sql: "SELECT product_name FROM products ORDER BY product_name" });
  });

  it("text in double quotes becomes a single-quoted string", () => {
    const f = fix('column "Germany" does not exist', 'SELECT * FROM customers WHERE country = "Germany"')!;
    expect(f).toEqual({ code: "42703", text: "Fix: write text in single quotes: 'Germany'.", sql: "SELECT * FROM customers WHERE country = 'Germany'" });
  });

  it("a SELECT alias used in WHERE, or a name with no close match: text only", () => {
    const alias = fix('column "revenue" does not exist', "SELECT unit_price * 2 AS revenue FROM products WHERE revenue > 10")!;
    expect(alias.text).toBe("Fix: revenue is a SELECT alias, and WHERE and GROUP BY can't see it. Repeat its expression there.");
    expect(alias.sql).toBeUndefined();
    const far = fix('column "employee_id" does not exist', "SELECT employee_id FROM products")!;
    expect(far.text).toBe("Fix: use a column that exists (see the schema panel), e.g. SELECT product_name FROM products.");
    expect(far.sql).toBeUndefined();
  });

  it("two equally close columns: no Fix it (it would be a guess)", () => {
    const tied = errorFix('column "nam" does not exist', "SELECT nam FROM t", { catalog: { tables: [{ name: "t", columns: [{ name: "name" }, { name: "nim" }] }] } })!;
    expect(tied.sql).toBeUndefined();
  });
});

describe("42P01 undefined table", () => {
  it("a near-miss table name: Fix it renames it", () => {
    const f = fix('relation "order_detail" does not exist', "SELECT * FROM order_detail od")!;
    expect(f).toEqual({ code: "42P01", text: "Fix: change order_detail to order_details.", sql: "SELECT * FROM order_details od" });
  });

  it("a misspelt alias: Fix it uses the alias the table was given", () => {
    const f = fix('missing FROM-clause entry for table "o"', "SELECT o.order_id FROM orders od")!;
    expect(f).toMatchObject({ code: "42P01", text: "Fix: change o. to od. (the alias you gave the table).", sql: "SELECT od.order_id FROM orders od" });
  });

  it("an unknown table with no close name: text only", () => {
    expect(fix('relation "invoices" does not exist', "SELECT * FROM invoices")).toEqual({ code: "42P01", text: "Fix: use a table name from the schema panel, e.g. FROM order_details." });
  });
});

describe("42601 syntax error", () => {
  it("a misspelt first keyword (SELEC): Fix it at PostgreSQL's position", () => {
    expect(fix('syntax error at or near "SELEC"', "SELEC 1", 1)).toEqual({ code: "42601", text: "Fix: change SELEC to SELECT.", sql: "SELECT 1" });
  });

  it("a misspelt keyword before the word PostgreSQL stopped at (FORM)", () => {
    const sql = "SELECT product_name FORM products";
    expect(fix('syntax error at or near "products"', sql, sql.indexOf("products") + 1)).toEqual({ code: "42601", text: "Fix: change FORM to FROM.", sql: "SELECT product_name FROM products" });
  });

  it("an extra comma before FROM, and a trailing comma at the end", () => {
    const sql = "SELECT product_id, product_name, FROM products";
    expect(fix('syntax error at or near "FROM"', sql, sql.indexOf("FROM") + 1)).toEqual({ code: "42601", text: "Fix: remove the comma before FROM.", sql: "SELECT product_id, product_name FROM products" });
    expect(fix("syntax error at end of input", "SELECT product_id,")).toEqual({ code: "42601", text: "Fix: remove the comma at the end.", sql: "SELECT product_id" });
  });

  it("anything else: text only", () => {
    expect(fix('syntax error at or near ")"', "SELECT (1))")).toEqual({ code: "42601", text: "Fix: look just before ): a missing or extra comma, or clauses out of order (SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT)." });
    expect(fix("syntax error at end of input", "SELECT * FROM products WHERE")).toEqual({ code: "42601", text: "Fix: finish what comes after WHERE, or remove it." });
  });
});

describe("42803 grouping error", () => {
  const msg = 'column "p.product_name" must appear in the GROUP BY clause or be used in an aggregate function';
  it("adds the column to an existing GROUP BY", () => {
    const sql = "SELECT p.product_id, p.product_name, COUNT(*)\nFROM products p\nGROUP BY p.product_id\nORDER BY 3 DESC;";
    expect(fix(msg, sql)).toEqual({ code: "42803", text: "Fix: add p.product_name to GROUP BY.", sql: "SELECT p.product_id, p.product_name, COUNT(*)\nFROM products p\nGROUP BY p.product_id, p.product_name\nORDER BY 3 DESC;" });
  });

  it("adds GROUP BY after WHERE when there is none", () => {
    const sql = "SELECT p.product_name, COUNT(*) FROM products p WHERE p.discontinued = false ORDER BY 2";
    expect(fix(msg, sql)).toEqual({ code: "42803", text: "Fix: add GROUP BY p.product_name.", sql: "SELECT p.product_name, COUNT(*) FROM products p WHERE p.discontinued = false\nGROUP BY p.product_name ORDER BY 2" });
  });

  it("an aggregate in WHERE: text only", () => {
    expect(fix("aggregate functions are not allowed in WHERE", "SELECT 1 FROM orders WHERE SUM(freight) > 1")).toEqual({ code: "42803", text: "Fix: move the condition with SUM, COUNT or AVG from WHERE to HAVING, after GROUP BY." });
  });
});

describe("42883 undefined function or operator", () => {
  it("ROUND on a float: Fix it casts its first argument to numeric", () => {
    const sql = "SELECT ROUND(AVG(unit_price)::float8, 2) FROM products";
    expect(fix("function round(double precision, integer) does not exist", sql)).toEqual({
      code: "42883", text: "Fix: cast the value to numeric first: ROUND(value::numeric, 2).", sql: "SELECT ROUND((AVG(unit_price)::float8)::numeric, 2) FROM products",
    });
    expect(fix("function round(double precision, integer) does not exist", "SELECT ROUND(freight, 2) FROM orders")!.sql).toBe("SELECT ROUND(freight::numeric, 2) FROM orders");
    // Two ROUND calls: which one is the float is not known, so text only.
    expect(fix("function round(double precision, integer) does not exist", "SELECT ROUND(a, 2), ROUND(b, 2) FROM t")!.sql).toBeUndefined();
  });

  it("comparing different types: cast one side (text only)", () => {
    expect(fix("operator does not exist: integer = text", "SELECT 1 WHERE 1 = '1'::text")).toEqual({ code: "42883", text: "Fix: cast one side so both are the same type, e.g. value::integer." });
  });

  it("a misspelt function, when the function list is known", () => {
    const f = errorFix("function coount(integer) does not exist", "SELECT coount(order_id) FROM orders", { functions: ["count", "sum", "avg"] })!;
    expect(f).toEqual({ code: "42883", text: "Fix: change coount to COUNT.", sql: "SELECT COUNT(order_id) FROM orders" });
  });
});

describe("results panel: the fix line and Fix it", () => {
  const errTab = (sql: string, message: string, extra: Partial<ResultTab> = {}): ResultTab => ({
    id: "a", title: "Result 1", sql, scope: "all", result: { success: false, columns: [], rows: [], error_type: "SQL_ERROR", message }, ...extra,
  });
  const panel = (tab: ResultTab, onApplyFix = vi.fn(), stale = false) => {
    render(createElement(ToastProvider, null, createElement(ResultsPanel, { tabs: [tab], activeTabId: "a", onSelectTab: () => {}, onCloseTab: () => {}, hintCatalog: catalog, onApplyFix, stale })));
    return onApplyFix;
  };

  it("shows the fix under the hint; Fix it hands the corrected SQL to the editor once and runs nothing", async () => {
    const onApply = panel(errTab("SELECT prodcut_name FROM products", 'column "prodcut_name" does not exist'));
    const line = await screen.findByTestId("sql-error-fix");
    expect(line.dataset.code).toBe("42703");
    expect(line.textContent).toContain("Fix: change prodcut_name to product_name.");
    expect(screen.getByTestId("sql-error-hint")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fix it" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith("SELECT product_name FROM products");
  });

  it("text only when the fix is not mechanical", async () => {
    panel(errTab("SELECT employee_id FROM products", 'column "employee_id" does not exist'));
    expect((await screen.findByTestId("sql-error-fix")).textContent).toContain("Fix: use a column that exists");
    expect(screen.queryByRole("button", { name: "Fix it" })).toBeNull();
  });

  it("no Fix it for a stale result or a selection run (the fix would rewrite other text)", async () => {
    panel(errTab("SELEC 1", 'syntax error at or near "SELEC"'), vi.fn(), true);
    await screen.findByTestId("sql-error-fix");
    expect(screen.queryByRole("button", { name: "Fix it" })).toBeNull();
    cleanup();
    panel(errTab("SELEC 1", 'syntax error at or near "SELEC"', { scope: "selection" }));
    await screen.findByTestId("sql-error-fix");
    expect(screen.queryByRole("button", { name: "Fix it" })).toBeNull();
  });

  it("no fix line for a refusal or a timeout (not SQL errors)", async () => {
    panel({ ...errTab("DELETE FROM products", "DELETE statements change data."), result: { success: false, columns: [], rows: [], error_type: "READ_ONLY", message: "DELETE statements change data." } });
    await screen.findByText("SQL Error");
    expect(screen.queryByTestId("sql-error-fix")).toBeNull();
  });
});
