import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/lessons/01-select-basics.md (/learn/select-basics). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:select-basics",
  sourceHash: "7fe5e801561e",
  title: "SELECT basics: read columns from a table",
  summary: "SELECT names the columns (or computed expressions) you want and FROM names the table; the database answers with a result set, a table of rows in no guaranteed order.",
  author: "C4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HC", notes: ["Content: passed. Re-run in PGlite on northwind.sql: shippers 3 rows/phones, products 10 columns and 77 rows, Chai/Chang/Aniseed stock_value 378.00/418.00/230.00, double-quote error text; 4/4 teaching blocks + 3 solutions verbatim.", "Visual: passed. e2e/dual-qa-c.spec.ts on preview dist-site-c at 390 and 1280 px, light and dark, reduced motion: 200, no overflow, switcher, SVGs non-empty, no clipped SVG or HTML text, heading order, axe contrast clean, no console errors; every diagram screenshot inspected. PDF (src/test/dualQaPdfC.test.ts): all headings present, nothing outside the page, no overlaps, no blank pages. Engine-wide only: table headers wrap (E-B)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "SELECT", md: "How you **read** data. You name the **columns** you want and the **table** they come from; the database returns a **result set**: a table of rows. Every other lesson builds on this statement." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["shipper_id", "company_name", "phone"], rows: [[1, "Speedy Express", "(503) 555-9831"], [2, "United Package", "(503) 555-3199"], [3, "Federal Shipping", "(503) 555-9931"]], highlightCols: [1], caption: "shippers (all 3 rows, this site's Northwind)" },
          ],
          op: "SELECT company_name AS name FROM shippers",
          opLang: "sql",
          output: { type: "table", columns: ["name"], rows: [["Speedy Express"], ["United Package"], ["Federal Shipping"]], tone: "result" },
          caption: "FROM picks the table, SELECT picks the column and AS renames it in the output. Same rows as the executed example below.",
        },
        {
          type: "example",
          example: {
            title: "Pick one column and rename it",
            lang: "sql",
            setup: "CREATE TABLE shippers (shipper_id int PRIMARY KEY, company_name text, phone text);\nINSERT INTO shippers VALUES (1, 'Speedy Express', '(503) 555-9831'), (2, 'United Package', '(503) 555-3199'), (3, 'Federal Shipping', '(503) 555-9931');",
            code: "SELECT company_name AS name\nFROM shippers\nORDER BY shipper_id;",
            run: "pglite",
            output: { kind: "table", columns: ["name"], rows: [["Speedy Express"], ["United Package"], ["Federal Shipping"]] },
            walkthrough: [
              { lines: [1, 1], md: "One output column, `company_name`, shown under the new name `name`." },
              { lines: [2, 2], md: "The rows come from `shippers` (3 rows, copied from the site's Northwind data)." },
              { lines: [3, 3], md: "`ORDER BY` added so the row order is fixed; the lesson's queries do not need it to be valid." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "SELECT column1, column2 AS alias, expression AS alias\nFROM table_name;",
          annotations: [
            { line: 1, note: "Columns separated by **commas**; `AS alias` renames an output column; an expression computes a new one." },
            { line: 2, note: "`FROM` names the table the rows come from." },
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "SELECT *", md: "Every column. Handy for exploring; avoid it in real queries.", tone: "warning" },
            { term: "AS", md: "New name for a column in the output. The keyword is optional but clearer.", tone: "definition" },
            { term: "Expression", md: "Computes a new column: `unit_price * 1.1`, `first_name || ' ' || last_name`.", tone: "definition" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**All columns of a small table:**" },
        { type: "code", lang: "sql", code: "SELECT * FROM shippers;", annotations: [{ line: 1, note: "`*` = all 3 columns (`shipper_id`, `company_name`, `phone`) of all 3 rows: the input table drawn in section 1." }] },
        { type: "prose", md: "**Pick columns and rename them:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name AS name, unit_price AS price\nFROM products;",
          annotations: [{ line: 1, note: "Two of the 10 `products` columns; the output headers become `name` and `price`." }],
        },
        { type: "prose", md: "**Computed column:** value of stock on hand per product." },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name,\n       unit_price,\n       units_in_stock,\n       unit_price * units_in_stock AS stock_value\nFROM products;",
          annotations: [{ line: 4, note: "A new column computed **per row** from two others, named with `AS`." }],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["product_name", "unit_price", "units_in_stock"], rows: [["Chai", "18.00", 21], ["Chang", "19.00", 22], ["Aniseed Syrup", "10.00", 23]], caption: "products: 3 of 77 rows" },
          ],
          op: "unit_price * units_in_stock AS stock_value",
          opLang: "sql",
          output: { type: "table", columns: ["product_name", "unit_price", "units_in_stock", "stock_value"], rows: [["Chai", "18.00", 21, "378.00"], ["Chang", "19.00", 22, "418.00"], ["Aniseed Syrup", "10.00", 23, "230.00"]], highlightCols: [3], tone: "result" },
          caption: "Re-run on this site's Northwind data in PGlite (first 3 rows by `product_id`): 18.00 × 21 = 378.00. The full result has 77 rows, one per product.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "4",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Missing comma", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT product_name unit_price" }] },
          right: { title: "Two columns", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT product_name, unit_price" }] },
          verdict: "No error: without the comma, `unit_price` becomes an **alias** for `product_name`. One column comes back, headed `unit_price`, full of product names.",
        },
        {
          type: "example",
          example: {
            title: "The silent alias: no comma, no error",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, unit_price numeric(10,2));\nINSERT INTO products VALUES ('Chai', 18.00), ('Chang', 19.00);",
            code: "SELECT product_name unit_price\nFROM products;",
            run: "pglite",
            output: { kind: "table", columns: ["unit_price"], rows: [["Chai"], ["Chang"]] },
            walkthrough: [{ lines: [1, 1], md: "Parsed as `product_name AS unit_price`: the header says price, the cells hold names." }],
          },
        },
        {
          type: "compare",
          left: { title: "Double quotes", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE company_name = \"Speedy Express\"" }] },
          right: { title: "Single quotes", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE company_name = 'Speedy Express'" }] },
          verdict: "In PostgreSQL `\"x\"` is an **identifier** (a column or table name); strings use single quotes. PGlite answers the left form with `column \"Speedy Express\" does not exist`.",
        },
        { type: "callout", tone: "warning", title: "No fixed order", md: "Rows do **not** come back in a guaranteed order. Without `ORDER BY` the order is not guaranteed, even if it looks stable today." },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's three practice prompts, each with its solution as printed in the lesson. Try them in the lesson's editor at [/learn/select-basics](/learn/select-basics) first." },
        { type: "steps", items: [{ title: "1. Company name and phone of every shipper." }] },
        { type: "code", lang: "sql", code: "SELECT company_name, phone FROM shippers;", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "2. Every employee's first name, last name and title." }] },
        { type: "code", lang: "sql", code: "SELECT first_name, last_name, title FROM employees;", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "3. product_name and full_price_x10 = unit_price × 10." }] },
        { type: "code", lang: "sql", code: "SELECT product_name, unit_price * 10 AS full_price_x10 FROM products;", caption: "Solution (from the lesson)" },
      ],
    },
  ],
  takeaways: [
    "`SELECT` columns `FROM` a table returns a result set: a table of rows.",
    "Separate columns with commas; a missing comma silently turns the next name into an alias.",
    "`AS` renames an output column; expressions such as `unit_price * units_in_stock` compute new ones.",
    "`SELECT *` is for exploring; name the columns in real queries.",
    "Strings take single quotes; double quotes mean an identifier in PostgreSQL.",
    "No `ORDER BY`, no guaranteed row order.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
