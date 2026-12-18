import { defineHandwrittenNote } from "../../../lib/dual/types";

const SHIP_SETUP =
  "CREATE TABLE shippers (shipper_id serial PRIMARY KEY, company_name text NOT NULL, phone text);\nINSERT INTO shippers (company_name, phone) VALUES ('Speedy Express', '(503) 555-9831'), ('United Package', '(503) 555-3199'), ('Federal Shipping', '(503) 555-9931');";
const CAT_SETUP =
  "CREATE TABLE categories (category_id int PRIMARY KEY, category_name text, description text);\nINSERT INTO categories VALUES (1, 'Beverages', 'Soft drinks, coffees, teas, beers, and ales'), (2, 'Condiments', 'Sweet and savory sauces');";

/** Handwritten counterpart of content/lessons/15-modifying-data.md (/learn/modifying-data). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:modifying-data",
  sourceHash: "26d8890afb5f",
  title: "INSERT, UPDATE, DELETE, upsert and RETURNING",
  summary: "Data-modifying statements change rows; in PostgreSQL each can end with RETURNING to hand the affected rows back as a result set, ON CONFLICT turns an insert into an upsert, and DML can even run inside a CTE.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL2", notes: ["Content: passed. sourceHash matches; read side by side with lessons/15-modifying-data.md in full; all 8 printed fences verbatim (3 examples also run unchanged as pglite examples); DML-in-CTE line kept as a margin. PGlite gate re-ran 6 examples: match. Re-run on site Northwind (each in a rolled-back transaction): Speedy Freight gets shipper_id 4; Beverages +10% returns 12 rows (Chai 19.80); category upsert returns `Drinks of all kinds`; ALFKI delete error text matches; exercise 2 returns 12 rows, Chai 18.90; exercise 3 deletes 20; exercise 4 upsert works (shipper_id is serial with a PK); the ON CONFLICT and duplicate-key error texts match.", "Visual: passed. Shared preview (port 4500), e2e/dual-qa-hl2.spec.ts at 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 overflow, switcher once, all figures drawn, 0 clipped or overlapping SVG text, 0 contrast failures, one h1, no heading skips; screenshots sampled. PDF (src/test/dualQaPdfHL2.test.ts): every section heading present, no text off the page, no blank pages, no overlaps; 8 pages."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "DML + RETURNING", md: "Data-modifying statements **change rows**. In PostgreSQL every one of them can end with **`RETURNING`**, which hands back the **affected rows as a result set**. The lesson's exercises run inside a transaction that is rolled back, so nothing is saved; every example here runs on its own small sample tables." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What a data-modifying statement does",
            desc: "INSERT adds new rows; UPDATE and DELETE first pick the rows matching WHERE (all rows if there is no WHERE). The change is applied to the table, and RETURNING lists exactly the rows that were inserted, updated (new values) or deleted.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "stmt", label: "INSERT / UPDATE / DELETE", tone: "definition" },
              { id: "where", label: "WHERE picks rows", sub: "none → every row", shape: "diamond", tone: "warning" },
              { id: "table", label: "table changed", shape: "db" },
              { id: "ret", label: "RETURNING", sub: "affected rows", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "stmt", to: "where", label: "UPDATE, DELETE" },
              { id: "e2", from: "stmt", to: "table", label: "INSERT", style: "dashed" },
              { id: "e3", from: "where", to: "table", label: "change" },
              { id: "e4", from: "table", to: "ret", label: "result set" },
            ],
            steps: [
              { label: "UPDATE and DELETE select their target rows first", show: ["stmt", "where", "e1"] },
              { label: "INSERT goes straight to the table", show: ["table", "e2", "e3"] },
              { label: "RETURNING shows what changed", show: ["ret", "e4"] },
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
          code: "INSERT INTO t (col1, col2) VALUES (v1, v2), (v3, v4) RETURNING *;\nINSERT INTO t (cols) SELECT ... ;\nUPDATE t SET col = expr WHERE condition RETURNING *;\nDELETE FROM t WHERE condition RETURNING *;\nINSERT INTO t (...) VALUES (...)\nON CONFLICT (key) DO UPDATE SET col = EXCLUDED.col;   -- upsert\nON CONFLICT (key) DO NOTHING;",
          annotations: [
            { line: 1, note: "Several rows in one statement." },
            { line: 2, note: "Insert the result of a query." },
            { line: 6, note: "`EXCLUDED` = the row you tried to insert. On a key clash, update the existing row instead." },
            { line: 7, note: "Or silently skip the clashing row." },
          ],
        },
        {
          type: "comparison",
          title: "Upsert: what ON CONFLICT does on a clash",
          columns: [{ title: "No row with that key" }, { title: "Key already exists", tone: "advanced" }],
          rows: [
            { label: "`DO UPDATE SET ...`", cells: ["inserts the new row", "updates the existing row with `EXCLUDED` values"] },
            { label: "`DO NOTHING`", cells: ["inserts the new row", "skips it, no error"] },
            { label: "no `ON CONFLICT`", cells: ["inserts the new row", "fails: duplicate key"], verdict: "bad" },
          ],
        },
        { type: "margin", tone: "advanced", md: "DML can also live inside a CTE: `WITH u AS (UPDATE ... RETURNING *) SELECT ... FROM u;`" },
      ],
    },
    {
      id: "examples",
      heading: "Examples on sample tables",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "Each of the lesson's three examples runs unchanged below, on a small table shaped like Northwind's." },
        {
          type: "example",
          example: {
            title: "Insert a shipper and get its generated id",
            lang: "sql",
            setup: SHIP_SETUP,
            code: "INSERT INTO shippers (company_name, phone)\nVALUES ('Speedy Freight', '(503) 555-0199')\nRETURNING shipper_id, company_name;",
            run: "pglite",
            output: { kind: "table", columns: ["shipper_id", "company_name"], rows: [["4", "Speedy Freight"]] },
            walkthrough: [
              { lines: [1, 1], md: "`shipper_id` is not listed, so its `serial` default supplies the next number." },
              { lines: [3, 3], md: "`RETURNING` hands back the generated id (4) without a second query. The site's Northwind gives 4 too (re-run)." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Raise Beverages prices by 10%",
            lang: "sql",
            setup: CAT_SETUP + "\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int REFERENCES categories, unit_price numeric(10,2));\nINSERT INTO products VALUES (1, 'Chai', 1, 18.00), (2, 'Chang', 1, 19.00), (3, 'Aniseed Syrup', 2, 10.00), (24, 'Guaraná Fantástica', 1, 4.50);",
            code: "UPDATE products\nSET unit_price = ROUND(unit_price * 1.10, 2)\nWHERE category_id = (SELECT category_id FROM categories WHERE category_name = 'Beverages')\nRETURNING product_name, unit_price;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price"], rows: [["Chai", "19.80"], ["Chang", "20.90"], ["Guaraná Fantástica", "4.95"]] },
            walkthrough: [
              { lines: [3, 3], md: "A scalar subquery finds Beverages' id, so only those rows change; Aniseed Syrup (Condiments) is untouched." },
              { lines: [4, 4], md: "`RETURNING` shows the **new** prices. On the site's Northwind the same statement returns 12 rows (re-run)." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["category_id", "description"], rows: [["1", "Soft drinks, coffees, teas, beers, and ales"], ["2", "Sweet and savory sauces"]], caption: "categories before" }],
          op: "INSERT (1, ...) ON CONFLICT (category_id) DO UPDATE",
          opLang: "sql",
          output: { type: "table", columns: ["category_id", "description"], rows: [["1", "Drinks of all kinds"], ["2", "Sweet and savory sauces"]], highlightRows: [0], tone: "result" },
          caption: "Id 1 already exists, so the insert becomes an update of its description. The new row comes from the executed example below; row 2 is unchanged.",
        },
        {
          type: "example",
          example: {
            title: "Upsert a category by id",
            lang: "sql",
            setup: CAT_SETUP,
            code: "INSERT INTO categories (category_id, category_name, description)\nVALUES (1, 'Beverages', 'Drinks of all kinds')\nON CONFLICT (category_id) DO UPDATE SET description = EXCLUDED.description\nRETURNING *;",
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "category_name", "description"], rows: [["1", "Beverages", "Drinks of all kinds"]] },
            walkthrough: [{ lines: [3, 3], md: "`category_id` is the primary key, so the clash is detected and the existing row takes `EXCLUDED.description`." }],
          },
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
          type: "example",
          example: {
            title: "UPDATE without WHERE hits every row",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int, unit_price numeric(10,2), category_id int);\nINSERT INTO products VALUES (1, 18.00, 1), (2, 19.00, 1), (3, 10.00, 2);",
            code: "WITH u AS (\n    UPDATE products SET unit_price = unit_price * 2\n    RETURNING product_id\n)\nSELECT COUNT(*) AS rows_changed FROM u;",
            run: "pglite",
            output: { kind: "table", columns: ["rows_changed"], rows: [["3"]] },
            walkthrough: [
              { lines: [2, 2], md: "No `WHERE`: all 3 rows doubled. Run the `WHERE` as a `SELECT` first to see which rows it picks." },
              { lines: [1, 5], md: "Also shows DML inside a CTE: `RETURNING` feeds the outer `SELECT`." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Parent first: fails", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "DELETE FROM customers WHERE customer_id = 'ALFKI';" }] },
          right: { title: "Children first", tone: "result", blocks: [{ type: "code", lang: "sql", code: "DELETE FROM orders WHERE customer_id = 'ALFKI'; -- then customers" }] },
          verdict: "A customer with orders is referenced by a foreign key. PGlite on Northwind: `update or delete on table \"customers\" violates foreign key constraint \"orders_customer_id_fkey\" on table \"orders\"`. Delete children first, or use `ON DELETE CASCADE` deliberately.",
        },
        {
          type: "example",
          example: {
            title: "Children first, then the parent",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text PRIMARY KEY, company_name text);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text REFERENCES customers);\nINSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste'), ('BONAP', 'Bon app''');\nINSERT INTO orders VALUES (10248, 'ALFKI'), (10339, 'ALFKI'), (10250, 'BONAP');",
            code: "DELETE FROM orders WHERE customer_id = 'ALFKI';\nDELETE FROM customers WHERE customer_id = 'ALFKI';\nSELECT (SELECT COUNT(*) FROM customers) AS customers_left,\n       (SELECT COUNT(*) FROM orders) AS orders_left;",
            run: "pglite",
            output: { kind: "table", columns: ["customers_left", "orders_left"], rows: [["1", "1"]] },
            walkthrough: [{ lines: [1, 2], md: "ALFKI's two orders go first; then nothing references ALFKI and it can be deleted. BONAP and its order remain." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Explicit ids do not advance a SERIAL's sequence",
            lang: "sql",
            setup: "CREATE TABLE shippers (shipper_id serial PRIMARY KEY, company_name text NOT NULL);",
            code: "INSERT INTO shippers (shipper_id, company_name) VALUES (1, 'Speedy Express'), (2, 'United Package');\nSELECT (SELECT MAX(shipper_id) FROM shippers) AS max_id,\n       nextval('shippers_shipper_id_seq') AS next_default_id;",
            run: "pglite",
            output: { kind: "table", columns: ["max_id", "next_default_id"], rows: [["2", "1"]] },
            walkthrough: [
              { lines: [1, 1], md: "Ids 1 and 2 were typed in, so the sequence was never used." },
              { lines: [3, 3], md: "The next default id would be 1: a later plain `INSERT` fails with `duplicate key value violates unique constraint \"shippers_pkey\"` (PGlite). Fix: `SELECT setval('shippers_shipper_id_seq', (SELECT MAX(shipper_id) FROM shippers));`." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "No unique key", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "CREATE TABLE t (name text, qty int);" }] },
          right: { title: "Unique key", tone: "result", blocks: [{ type: "code", lang: "sql", code: "CREATE TABLE t (name text PRIMARY KEY, qty int);" }] },
          verdict: "`ON CONFLICT (name)` needs a unique index or constraint on `name`. On the left table PGlite answers `there is no unique or exclusion constraint matching the ON CONFLICT specification`.",
        },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's four practice prompts, each with its solution as printed in the lesson. In the lesson's editor at [/learn/modifying-data](/learn/modifying-data) they run in a rolled-back transaction, so nothing is saved." },
        { type: "steps", items: [{ title: "1. Insert shipper 'Northwind Express' and return it." }] },
        { type: "code", lang: "sql", code: "INSERT INTO shippers (company_name, phone) VALUES ('Northwind Express', '(555) 010-0000') RETURNING company_name, phone;", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "2. +5% on category 1 prices, return the new prices." }] },
        { type: "code", lang: "sql", code: "WITH u AS (UPDATE products SET unit_price = ROUND(unit_price * 1.05, 2) WHERE category_id = 1 RETURNING product_id, product_name, unit_price) SELECT * FROM u ORDER BY product_id;", caption: "Solution (from the lesson). The CTE lets the returned rows be sorted. Re-run on Northwind: 12 rows, Chai 18.90." },
        { type: "steps", items: [{ title: "3. Delete order lines with quantity under 5, count them." }] },
        { type: "code", lang: "sql", code: "WITH d AS (DELETE FROM order_details WHERE quantity < 5 RETURNING *) SELECT COUNT(*) AS deleted FROM d;", caption: "Solution (from the lesson). Re-run on Northwind: 20." },
        { type: "steps", items: [{ title: "4. Upsert shipper 1 as 'Speedy Express Ltd'." }] },
        { type: "code", lang: "sql", code: "INSERT INTO shippers (shipper_id, company_name, phone) VALUES (1, 'Speedy Express Ltd', '(503) 555-9831') ON CONFLICT (shipper_id) DO UPDATE SET company_name = EXCLUDED.company_name RETURNING shipper_id, company_name;", caption: "Solution (from the lesson)" },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [Products never ordered](/questions/q29-products-never-ordered), [Unshipped orders older than 30 days](/questions/q163-unshipped-orders-older-than-30-days).",
            "**Next:** [Transactions](/learn/transactions) (making several changes all-or-nothing), [DDL and constraints](/learn/ddl-constraints) (the keys that `ON CONFLICT` and foreign keys rely on).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`INSERT`, `UPDATE`, `DELETE` change rows; `RETURNING` hands back the affected rows.",
    "Upsert: `INSERT ... ON CONFLICT (key) DO UPDATE SET col = EXCLUDED.col` (or `DO NOTHING`); the key needs a unique constraint.",
    "No `WHERE` = every row: test the `WHERE` as a `SELECT` first.",
    "Delete children before parents, or use `ON DELETE CASCADE` on purpose.",
    "Explicit ids leave a `SERIAL` sequence behind: `setval` it.",
    "`WITH u AS (UPDATE ... RETURNING *) SELECT ... FROM u` runs DML inside a CTE.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 5, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 7, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
