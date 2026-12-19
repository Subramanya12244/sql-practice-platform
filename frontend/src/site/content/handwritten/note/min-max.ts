import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Ten products (two tied at the top price), six customers (FISSA and PARIS never ordered), nine orders with one line each. */
const SETUP = `CREATE TABLE products (product_id int, product_name text, category_id int, unit_price numeric);
CREATE TABLE customers (customer_id text);
CREATE TABLE orders (order_id int, customer_id text, order_date date);
CREATE TABLE order_details (order_id int, unit_price numeric, quantity int, discount numeric);
INSERT INTO products VALUES
  (1, 'Chai', 1, 18.00),            (2, 'Chang', 1, 19.00),
  (3, 'Mishi Kobe Niku', 6, 97.00), (4, 'Cote de Blaye', 1, 263.50),
  (5, 'Rostbratwurst', 6, 123.79),  (6, 'Aniseed Syrup', 2, 10.00),
  (7, 'Marmalade', 3, 81.00),       (8, 'Vegie-spread', 2, 43.90),
  (9, 'Royal Caviar', 8, 263.50),   (10, 'Pavlova', 3, 17.45);
INSERT INTO customers VALUES ('ALFKI'), ('ANATR'), ('ANTON'), ('BERGS'), ('FISSA'), ('PARIS');
INSERT INTO orders VALUES
  (10643, 'ALFKI', '1997-08-25'), (10702, 'ALFKI', '1997-10-13'), (11011, 'ALFKI', '1998-04-09'),
  (10308, 'ANATR', '1996-09-18'), (10926, 'ANATR', '1998-03-04'),
  (10365, 'ANTON', '1996-11-27'), (10682, 'ANTON', '1997-09-25'),
  (10278, 'BERGS', '1996-08-12'), (10384, 'BERGS', '1996-12-16');
INSERT INTO order_details VALUES
  (10643, 100.00, 3, 0), (10702, 50.00, 2, 0), (11011, 40.00, 5, 0),
  (10308, 20.00, 5, 0),  (10926, 25.00, 4, 0),
  (10365, 150.00, 2, 0), (10682, 75.00, 4, 0),
  (10278, 90.00, 5, 0),  (10384, 10.00, 1, 0);`;

const SAMPLE_NOTE = "Run in PGlite on the small sample above (made-up rows, with a deliberate tie), not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/aggregations/min-max.md (/notes/min-max). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:min-max",
  sourceHash: "446e9259f78c",
  title: "MIN and MAX: the extremes, as values",
  summary: "MIN and MAX return the smallest and largest non-NULL value of a group for numbers, dates and text; they return a value, not the row that held it, so tie-safe \"row with the max\" queries compare against a MAX subquery.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. Tie example: printed query kept verbatim as code; the executed copy adds only a labelled `ORDER BY customer_id` (walkthrough line 11, 'Added line'). Diagram provenance real matches the executed tie output (263.50, rows 4 and 9). Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: smallest and largest, NULLs ignored",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters", "How it works", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "MIN(expr) / MAX(expr)",
          md: "Return the **smallest and largest non-NULL value** in a group. With **no non-NULL values** they return **NULL**. They are the core of \"latest order\", \"highest price\" and \"top performer\" questions.",
        },
        {
          type: "comparison",
          title: "What \"smallest\" means per type",
          rowHeader: "Type",
          columns: [{ title: "Compared by" }],
          rows: [
            { label: "Numbers", cells: ["Numeric order"] },
            { label: "Dates", cells: ["Chronological order"] },
            { label: "Text", cells: ["The column's **collation** order"] },
          ],
          note: "NULLs are ignored in every case.",
        },
        {
          type: "code",
          lang: "text",
          code: `order_date values for one customer (illustrative):  2024-03-02, 2024-11-18, 2025-06-09
MIN -> 2024-03-02   MAX -> 2025-06-09
customer FISSA (no orders)  -> MAX = NULL`,
          caption: "The printed note's visual explanation (its dates are illustrative).",
        },
        {
          type: "callout",
          tone: "warning",
          title: "A value, not a row",
          md: "`MAX` does **not** tell you **which row** held the value. Section 5 shows how to get the row back.",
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
          type: "code",
          lang: "sql",
          code: `SELECT MIN(column_name), MAX(column_name) FROM table_name;
SELECT group_col, MAX(column_name) FROM table_name GROUP BY group_col;`,
          annotations: [
            { line: 1, note: "Whole table: one row." },
            { line: 2, note: "One extreme per group." },
          ],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples",
      kicker: "3",
      covers: ["Simple examples"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT MIN(unit_price) AS cheapest, MAX(unit_price) AS priciest FROM products;", caption: "Cheapest and most expensive product (printed example)." },
        { type: "code", lang: "sql", code: "SELECT MIN(order_date) AS first_order, MAX(order_date) AS last_order FROM orders;", caption: "Order date range (printed example)." },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate examples",
      kicker: "4",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Latest order per customer, never-ordered customers last",
            lang: "sql",
            setup: SETUP,
            code: `SELECT c.customer_id, MAX(o.order_date) AS last_order
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
GROUP BY c.customer_id
ORDER BY last_order DESC NULLS LAST, c.customer_id
LIMIT 5;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["customer_id", "last_order"],
              rows: [["ALFKI", "1998-04-09"], ["ANATR", "1998-03-04"], ["ANTON", "1997-09-25"], ["BERGS", "1996-12-16"], ["FISSA", null]],
            },
            walkthrough: [
              { lines: [3, 3], md: "`LEFT JOIN` keeps FISSA and PARIS; their order dates are NULL, so `MAX` returns NULL." },
              { lines: [5, 5], md: "PostgreSQL puts NULLs **first** in `DESC`; `NULLS LAST` moves them to the end." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Price range per category",
            lang: "sql",
            setup: SETUP,
            code: `SELECT category_id,
       MIN(unit_price) AS min_price,
       MAX(unit_price) AS max_price,
       MAX(unit_price) - MIN(unit_price) AS spread
FROM products
GROUP BY category_id
ORDER BY category_id;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["category_id", "min_price", "max_price", "spread"],
              rows: [["1", "18.00", "263.50", "245.50"], ["2", "10.00", "43.90", "33.90"], ["3", "17.45", "81.00", "63.55"], ["6", "97.00", "123.79", "26.79"], ["8", "263.50", "263.50", "0.00"]],
            },
            walkthrough: [
              { lines: [4, 4], md: "Aggregates can be combined in expressions: max minus min per group." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: get the row back, keep ties",
      kicker: "5",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From the max value to its rows",
            desc: "The subquery computes MAX(unit_price), which is a single value, 263.50. The outer WHERE compares every product's price with that value and keeps both tied rows. ORDER BY with LIMIT 1 would keep only one of them.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "prod", label: "products", sub: "10 rows", shape: "db" },
              { id: "max", label: "MAX(unit_price)", sub: "value: 263.50", tone: "definition" },
              { id: "where", label: "WHERE price = max", shape: "diamond" },
              { id: "rows", label: "rows 4 and 9", sub: "tie kept", tone: "result" },
              { id: "lim", label: "LIMIT 1", sub: "drops one tie", tone: "warning" },
            ],
            edges: [
              { from: "prod", to: "max" },
              { from: "max", to: "where" },
              { from: "prod", to: "where" },
              { from: "where", to: "rows" },
              { from: "prod", to: "lim", style: "dashed" },
            ],
            caption: "Values are the real output of the next example.",
          },
        },
        {
          type: "example",
          example: {
            title: "Product row(s) with the highest price",
            lang: "sql",
            setup: SETUP,
            code: `SELECT product_id, product_name, unit_price
FROM products
WHERE unit_price = (SELECT MAX(unit_price) FROM products);`,
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "product_name", "unit_price"], rows: [["4", "Cote de Blaye", "263.50"], ["9", "Royal Caviar", "263.50"]] },
            walkthrough: [
              { lines: [3, 3], md: "Compare to the `MAX` value: **both** tied rows survive. `ORDER BY unit_price DESC LIMIT 1` would return only one, and which one is not defined." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH cust AS (
  SELECT o.customer_id,
         SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY o.customer_id
)
SELECT customer_id, ROUND(revenue, 2) AS revenue
FROM cust
WHERE revenue = (SELECT MAX(revenue) FROM cust);`,
          caption: "Tie-safe top customer by revenue (printed example).",
          annotations: [
            { line: 6, note: "Revenue per customer, computed once in the CTE." },
            { line: 10, note: "The CTE is read twice: once for the max, once to find every customer that reaches it." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The same query, run with a tie at the top",
            lang: "sql",
            setup: SETUP,
            code: `WITH cust AS (
  SELECT o.customer_id,
         SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY o.customer_id
)
SELECT customer_id, ROUND(revenue, 2) AS revenue
FROM cust
WHERE revenue = (SELECT MAX(revenue) FROM cust)
ORDER BY customer_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "revenue"], rows: [["ALFKI", "600.00"], ["ANTON", "600.00"]] },
            walkthrough: [
              { lines: [10, 10], md: "ALFKI and ANTON both reach 600: both are returned." },
              { lines: [11, 11], md: "Added line (not in the printed query) so the tied rows come back in a fixed order." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Second-highest price: the max of everything below the max",
            lang: "sql",
            setup: SETUP,
            code: `SELECT MAX(unit_price) AS second_highest
FROM products
WHERE unit_price < (SELECT MAX(unit_price) FROM products);`,
            run: "pglite",
            output: { kind: "table", columns: ["second_highest"], rows: [["123.79"]] },
            walkthrough: [
              { lines: [3, 3], md: "Both 263.50 rows are excluded, so the tie does not hide the true second value." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "6",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "MAX / MIN",
            blocks: [{ type: "prose", md: "**Aggregate down rows**: one value per group." }],
          },
          right: {
            title: "GREATEST / LEAST",
            blocks: [{ type: "prose", md: "Compare **several expressions inside one row**. In PostgreSQL they **ignore NULLs**, unlike in some other databases." }],
          },
        },
        {
          type: "example",
          example: {
            title: "GREATEST skips NULL; MAX of no rows is NULL",
            lang: "sql",
            setup: SETUP,
            code: `SELECT GREATEST(3, NULL, 7)        AS greatest_skips_null,
       LEAST(3, NULL, 7)           AS least_skips_null,
       GREATEST(NULL::int, NULL)   AS all_null,
       MAX(order_date)             AS max_no_rows
FROM orders
WHERE customer_id = 'FISSA';`,
            run: "pglite",
            output: { kind: "table", columns: ["greatest_skips_null", "least_skips_null", "all_null", "max_no_rows"], rows: [["7", "3", null, null]] },
            walkthrough: [
              { lines: [1, 2], md: "The NULL argument is skipped." },
              { lines: [3, 3], md: "Only when every argument is NULL is the result NULL." },
              { lines: [4, 6], md: "FISSA has no orders: `MAX` over zero rows is NULL." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "bullets",
          style: "dot",
          items: [
            "`MIN`/`MAX` on **text** follow the column collation.",
            "PostgreSQL can answer `MIN`/`MAX` from a **B-tree index** without scanning the table.",
            "`bool_and` / `bool_or` are the **boolean** equivalents.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Churn reports:** last activity date per customer.",
            "**Cohorts:** first order month per customer.",
            "**Highest sale per employee**, with ties kept.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets",
          style: "cross",
          items: [
            "Selecting **other columns next to `MAX`** without grouping, expecting \"the row with the max\".",
            "Using **`LIMIT 1` when ties must be returned**.",
            "Forgetting **`NULLS LAST`** when sorting a `MAX` that can be NULL: in PostgreSQL NULLs sort **first** in `DESC` order.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "8",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "An **index on the column** makes ungrouped `MIN`/`MAX` nearly instant in PostgreSQL.",
            "For **\"row with max per group\"** on big tables, `DISTINCT ON` or `ROW_NUMBER()` is usually simpler than a join back to a grouped max.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "9",
      covers: [
        "Interview questions",
        "How do you get the row that has the maximum value?",
        "Do MIN and MAX ignore NULLs?",
        "How do you find the second-highest value?",
        "What is the difference between MAX and GREATEST?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How do you get the row with the maximum value?", md: "`WHERE col = (SELECT MAX(col) FROM t)`, which **keeps ties**, or rank with a window function." },
            { title: "Do MIN and MAX ignore NULLs?", md: "Yes. They return NULL only when **every value is NULL** or there are **no rows**." },
            { title: "How do you find the second-highest value?", md: "`SELECT MAX(x) FROM t WHERE x < (SELECT MAX(x) FROM t)`, or `DENSE_RANK() = 2`." },
            { title: "MAX vs GREATEST?", md: "`MAX` aggregates **down rows**. `GREATEST` compares several expressions **inside one row**." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`MIN`/`MAX` work on numbers, dates and text.",
    "NULLs are ignored.",
    "They return a value, not the row.",
    "Compare to a subquery `MAX` to keep ties.",
    "`GREATEST`/`LEAST` compare across columns.",
    "In PostgreSQL, `DESC` puts NULLs first; add `NULLS LAST`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
