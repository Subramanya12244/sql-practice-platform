import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/joins/right-join.md (/notes/right-join). Converter TS4. */
const NWE = "DROP TABLE IF EXISTS customers, orders, products, order_details, employees CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Germany'),\n  ('ANATR', 'Ana Trujillo Emparedados', 'Mexico'),\n  ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Spain'),\n  ('PARIS', 'Paris specialites', 'France');\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, ship_via int, order_date date);\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 6, 1, '1997-08-25'),\n  (10692, 'ALFKI', 4, 2, '1997-10-03'),\n  (10308, 'ANATR', 7, 3, '1996-09-18');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric);\nINSERT INTO products VALUES\n  (1, 'Chai', 1, 18), (2, 'Chang', 1, 19), (3, 'Aniseed Syrup', 2, 10), (4, 'Ikura', 8, 31);\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric, quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18, 15, 0.25), (10643, 2, 19, 21, 0.25), (10692, 3, 10, 20, 0), (10308, 1, 18, 1, 0);\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, title text, city text, reports_to int);\nINSERT INTO employees VALUES\n  (2, 'Andrew', 'Fuller', 'Vice President, Sales', 'Tacoma', NULL),\n  (4, 'Margaret', 'Peacock', 'Sales Representative', 'Redmond', 2),\n  (5, 'Steven', 'Buchanan', 'Sales Manager', 'London', 2),\n  (6, 'Michael', 'Suyama', 'Sales Representative', 'London', 5),\n  (7, 'Robert', 'King', 'Sales Representative', 'London', 5);";
/** Northwind's nine employees and its 100 orders (order_id, employee_id), exactly as in public/data/northwind.sql. */
const EMPO = "DROP TABLE IF EXISTS orders, employees CASCADE;\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, reports_to int);\nINSERT INTO employees VALUES\n  (2, 'Andrew', 'Fuller', NULL),\n  (1, 'Nancy', 'Davolio', 2),\n  (3, 'Janet', 'Leverling', 2),\n  (4, 'Margaret', 'Peacock', 2),\n  (5, 'Steven', 'Buchanan', 2),\n  (6, 'Michael', 'Suyama', 5),\n  (7, 'Robert', 'King', 5),\n  (8, 'Laura', 'Callahan', 2),\n  (9, 'Anne', 'Dodsworth', 5);\nCREATE TABLE orders (order_id int PRIMARY KEY, employee_id int REFERENCES employees(employee_id));\nINSERT INTO orders VALUES\n  (10248, 1), (10249, 2), (10250, 3), (10251, 4), (10252, 6), (10253, 6), (10254, 7), (10255, 8),\n  (10256, 9), (10257, 1), (10258, 2), (10259, 3), (10260, 4), (10261, 6), (10262, 6), (10263, 7),\n  (10264, 8), (10265, 9), (10266, 1), (10267, 2), (10268, 3), (10269, 4), (10270, 6), (10271, 6),\n  (10272, 7), (10273, 8), (10274, 9), (10275, 1), (10276, 2), (10277, 3), (10278, 4), (10279, 6),\n  (10280, 6), (10281, 7), (10282, 8), (10283, 9), (10284, 1), (10285, 2), (10286, 3), (10287, 4),\n  (10288, 6), (10289, 6), (10290, 7), (10291, 8), (10292, 9), (10293, 1), (10294, 2), (10295, 3),\n  (10296, 4), (10297, 6), (10298, 6), (10299, 7), (10300, 8), (10301, 9), (10302, 1), (10303, 2),\n  (10304, 3), (10305, 4), (10306, 6), (10307, 6), (10308, 7), (10309, 8), (10310, 9), (10311, 1),\n  (10312, 2), (10313, 3), (10314, 4), (10315, 6), (10316, 6), (10317, 7), (10318, 8), (10319, 9),\n  (10320, 1), (10321, 2), (10322, 3), (10323, 4), (10324, 6), (10325, 6), (10326, 7), (10327, 8),\n  (10328, 9), (10329, 1), (10330, 2), (10331, 3), (10332, 4), (10333, 6), (10334, 6), (10335, 7),\n  (10336, 8), (10337, 9), (10338, 1), (10339, 2), (10340, 3), (10341, 4), (10342, 6), (10343, 6),\n  (10344, 7), (10345, 8), (10346, 9), (10347, NULL);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:right-join",
  sourceHash: "4ee90b785c62",
  title: "RIGHT JOIN: the mirror of LEFT JOIN",
  summary: "How RIGHT JOIN keeps every row of the right-hand table, why it always equals a LEFT JOIN with the tables swapped, how chained right joins preserve the last table, and why teams prefer the LEFT form.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX4", notes: ["lead: added the two sample outputNotes per HTS4 [minor].", "Content: changes-requested [minor]. EMPO verified identical to northwind.sql (100 orders, tuple-by-tuple); whole-data result Buchanan 0, Suyama 22, others 11, order 10347 NULL employee confirmed. But the two neighbouring examples run on the small NWE sample without saying so, right after an example labelled as the site's data, so a learner reads them as Northwind results (whole data: products 9 and 17 sell 0; chained revenue lowest rows FISSA, PARIS, SIMOB 10.00). Fix: (1) examples / 'Units sold per product, zero-filled' (right-join.ts:160-172) | no outputNote | outputNote: \"Run on the four sample products and order lines in the setup, not the full Northwind data (there, products 9 and 17 sell 0 units).\" (2) chained / 'Revenue per customer with chained right joins' (right-join.ts:200-212) | no outputNote | outputNote: \"Run on the four sample customers in the setup, not the full Northwind data.\"", "Visual: passed. Limitation: the EMPO 'Sample data' box is ~22 lines (100 tuples, 8 per line); DOM scan shows no overflow at 390 px, readability not screenshot-checked.", "Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only.", "HX4 re-check: passed. Diff vs pre-fix = two outputNotes only, identical to HTS4 requested text. PGlite on whole northwind.sql: only products 9 and 17 have 0 units sold; NWE setup has 4 customers, 4 products, 4 order lines, so 'four sample' wording is right. Lead fix JSONs clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: LEFT JOIN in a mirror",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`A RIGHT [OUTER] JOIN B ON condition` returns all matched pairs plus **every row of `B` with no match**, with NULLs in `A`'s columns. It equals `B LEFT JOIN A ON condition` (column order aside).",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Same rows, sides swapped",
            provenance: "conceptual",
            direction: "right",
            desc: "orders RIGHT JOIN customers keeps every customer; it returns the same rows as customers LEFT JOIN orders. In both, customers with no order get NULL order columns.",
            nodes: [
              { id: "r", label: "orders o", sub: "RIGHT JOIN customers c" },
              { id: "rows", label: "matched pairs", sub: "+ customers, o.* = NULL", tone: "result" },
              { id: "l", label: "customers c", sub: "LEFT JOIN orders o" },
            ],
            edges: [{ from: "r", to: "rows" }, { from: "l", to: "rows" }],
            caption: "The printed text picture, redrawn: both forms preserve **customers**, the table on the preserved side.",
          },
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "orders o (left)",
              columns: ["order_id", "customer_id"],
              rows: [["10643", "ALFKI"], ["10692", "ALFKI"], ["10308", "ANATR"]],
            },
            {
              type: "table",
              caption: "customers c (right)",
              columns: ["customer_id"],
              rows: [["ALFKI"], ["ANATR"], ["FISSA"], ["PARIS"]],
              highlightRows: [2, 3],
            },
          ],
          op: "o RIGHT JOIN c ON c.customer_id = o.customer_id",
          opLang: "sql",
          output: {
            type: "table",
            caption: "every customer kept",
            columns: ["customer_id", "order_id"],
            rows: [["FISSA", null], ["PARIS", null], ["ANATR", "10308"], ["ALFKI", "10643"], ["ALFKI", "10692"]],
            highlightRows: [0, 1],
          },
          caption: "The printed simple example, run in PGlite on these rows: FISSA and PARIS have no order, so `o.order_id` is NULL and sorts first (`NULLS FIRST`).",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "Why and how: read it, convert it",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Inner matches first", md: "Pairs where `ON` is TRUE." },
            {
              title: "Pad the unmatched right rows",
              md: "Each right row with no match gets one row with NULLs in the **left** table's columns.",
              tone: "definition",
            },
          ],
        },
        {
          type: "callout",
          tone: "tip",
          title: "Why it matters",
          md: "You will **read it in existing code**, and interviewers ask you to **convert** between the two forms. Most style guides prefer `LEFT JOIN`: \"keep everything from the first table\" reads naturally.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT a.col, b.col\nFROM table_a a\nRIGHT [OUTER] JOIN table_b b ON b.a_id = a.id;\n\n-- equivalent\nSELECT a.col, b.col\nFROM table_b b\nLEFT JOIN table_a a ON b.a_id = a.id;",
          caption: "Syntax, as printed, with its LEFT JOIN equivalent.",
          annotations: [
            { line: 3, note: "`b` is preserved: every `table_b` row appears." },
            { line: 7, note: "Swap the order and write `LEFT`: `b` is still preserved.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: zero-filled counts",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.customer_id, o.order_id\nFROM orders o\nRIGHT JOIN customers c ON c.customer_id = o.customer_id\nORDER BY o.order_id NULLS FIRST, c.customer_id\nLIMIT 5;",
          caption: "Every customer, with their orders if any: `customers` is the right table. Its result on sample rows is the transform in section 1.",
          annotations: [{ line: 3, note: "Right table = preserved table." }, { line: 4, note: "NULL order ids (customers without orders) first." }],
        },
        {
          type: "example",
          example: {
            title: "Order count per employee, keeping employees with no orders",
            lang: "sql",
            setup: EMPO,
            code: "SELECT e.employee_id, e.first_name || ' ' || e.last_name AS employee,\n       COUNT(o.order_id) AS orders\nFROM orders o\nRIGHT JOIN employees e ON e.employee_id = o.employee_id\nGROUP BY e.employee_id, employee\nORDER BY orders, e.employee_id;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "`COUNT(o.order_id)` ignores NULLs, so an employee with no order counts **0**." },
              { lines: [4, 4], md: "`employees` is on the right: every employee is kept." },
              { lines: [5, 5], md: "`GROUP BY ... employee` uses the output alias, which PostgreSQL allows in `GROUP BY`." },
            ],
            outputNote: "Source query as printed, run on Northwind's nine employees and 100 orders (the site's data). Steven Buchanan (employee 5) has no orders. Order 10347 has no employee, so the right join drops it.",
            output: {
              kind: "table",
              columns: ["employee_id", "employee", "orders"],
              rows: [
                ["5", "Steven Buchanan", "0"],
                ["1", "Nancy Davolio", "11"],
                ["2", "Andrew Fuller", "11"],
                ["3", "Janet Leverling", "11"],
                ["4", "Margaret Peacock", "11"],
                ["7", "Robert King", "11"],
                ["8", "Laura Callahan", "11"],
                ["9", "Anne Dodsworth", "11"],
                ["6", "Michael Suyama", "22"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Units sold per product, zero-filled",
            lang: "sql",
            setup: NWE,
            code: "SELECT p.product_id, COALESCE(SUM(od.quantity), 0) AS units_sold\nFROM order_details od\nRIGHT JOIN products p ON p.product_id = od.product_id\nGROUP BY p.product_id\nORDER BY units_sold, p.product_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "`COALESCE(SUM(...), 0)`: product 4 has no order lines, so its sum is NULL, shown as 0." },
              { lines: [3, 3], md: "`products` is the preserved right table." },
            ],
            outputNote: "Run on the four sample products and order lines in the setup, not the full Northwind data (there, products 9 and 17 sell 0 units).",
            output: { kind: "table", columns: ["product_id", "units_sold"], rows: [["4", "0"], ["1", "16"], ["3", "20"], ["2", "21"]] },
          },
        },
      ],
    },
    {
      id: "chained",
      heading: "Advanced: chained right joins",
      kicker: "4",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Each RIGHT JOIN keeps the new table",
            provenance: "conceptual",
            direction: "right",
            desc: "Start from order_details. RIGHT JOIN orders preserves every order. RIGHT JOIN customers then preserves every customer, so customers must be the last right side to keep all of them in the report.",
            nodes: [
              { id: "od", label: "order_details od" },
              { id: "o", label: "RIGHT JOIN orders o", sub: "all orders kept" },
              { id: "c", label: "RIGHT JOIN customers c", sub: "all customers kept", tone: "result" },
            ],
            edges: [{ from: "od", to: "o" }, { from: "o", to: "c" }],
            caption: "To keep all customers, `customers` must be the **last** right side.",
          },
        },
        {
          type: "example",
          example: {
            title: "Revenue per customer with chained right joins",
            lang: "sql",
            setup: NWE,
            code: "SELECT c.customer_id,\n       ROUND(COALESCE(SUM(od.unit_price * od.quantity * (1 - od.discount)), 0)::numeric, 2) AS revenue\nFROM order_details od\nRIGHT JOIN orders o    ON o.order_id = od.order_id\nRIGHT JOIN customers c ON c.customer_id = o.customer_id\nGROUP BY c.customer_id\nORDER BY revenue, c.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [4, 5], md: "Two right joins: the second keeps every customer, including FISSA and PARIS with no orders." },
              { lines: [2, 2], md: "`COALESCE(..., 0)` shows 0 revenue instead of NULL." },
            ],
            outputNote: "Run on the four sample customers in the setup, not the full Northwind data.",
            output: { kind: "table", columns: ["customer_id", "revenue"], rows: [["FISSA", "0.00"], ["PARIS", "0.00"], ["ANATR", "18.00"], ["ALFKI", "701.75"]] },
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "5",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Mixing `LEFT` and `RIGHT` joins** in one query: the preserved table becomes hard to see.",
            "**Filtering the left table in `WHERE`**: it removes the NULL-padded rows (the mirror of the left-join trap). Put it in `ON`.",
            "Assuming `RIGHT JOIN` returns something `LEFT JOIN` **cannot**.",
          ],
        },
      ],
    },
    {
      id: "in-practice",
      heading: "Real world, PostgreSQL and performance",
      kicker: "6",
      covers: ["Real-world scenarios", "PostgreSQL specifics", "Performance"],
      blocks: [
        {
          type: "comparison",
          title: "RIGHT JOIN vs the equivalent LEFT JOIN",
          rowHeader: "Aspect",
          columns: [{ title: "RIGHT JOIN" }, { title: "LEFT JOIN form", tone: "result" }],
          rows: [
            { label: "Rows returned", cells: ["All of the right table", "Same rows"] },
            { label: "Plan in PostgreSQL", cells: ["Usually a hash join with inputs swapped", "Same performance"] },
            { label: "`OUTER` keyword", cells: ["`RIGHT JOIN` = `RIGHT OUTER JOIN`", "`LEFT JOIN` = `LEFT OUTER JOIN`"] },
            {
              label: "Where you meet it",
              cells: ["Appending a \"keep all\" lookup at the end of a long chain; BI-generated code", "Most hand-written code"],
            },
          ],
          note: "Performance is identical to the equivalent `LEFT JOIN`. **Index the join keys.**",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "Can every RIGHT JOIN be rewritten as a LEFT JOIN?",
        "Why do teams avoid RIGHT JOIN?",
        "In a RIGHT JOIN, which table's columns can be NULL?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Can every RIGHT JOIN be rewritten as a LEFT JOIN?", md: "**Yes.** Swap the table order and change `RIGHT` to `LEFT`." },
            {
              title: "Why do teams avoid RIGHT JOIN?",
              md: "**Readability**: queries read top to bottom from the main table. Mixing directions confuses which rows are preserved.",
            },
            { title: "Which table's columns can be NULL?", md: "The **left** table's columns, for rows of the right table without a match." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Keeps every row of the right table.",
    "`A RIGHT JOIN B` = `B LEFT JOIN A`.",
    "Prefer `LEFT JOIN` for readability.",
    "Filters on the non-preserved side belong in `ON`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 5, reason: "Plain-text picture of the equivalence; redrawn natively as the 'Same rows, sides swapped' diagram in section 1." }],
});
