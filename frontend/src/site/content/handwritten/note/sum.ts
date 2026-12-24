import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Northwind column types, except `discount`, which stays `real` here to show float results (the site's is numeric(4,2)); three orders with 3, 1 and 2 lines; product 9 never ordered. */
const SETUP = `CREATE TABLE products (product_id int, product_name text, units_in_stock int);
CREATE TABLE orders (order_id int, freight numeric(10, 2));
CREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10, 2), quantity int, discount real);
INSERT INTO products VALUES (1, 'Chai', 39), (2, 'Chang', 17), (9, 'Mishi Kobe Niku', 29), (11, 'Queso Cabrales', 22), (17, 'Alice Mutton', 0);
INSERT INTO orders VALUES (10248, 32.38), (10249, 11.61), (10250, 65.83);
INSERT INTO order_details VALUES
  (10248, 11, 14.00, 12, 0),    (10248, 1, 14.40, 10, 0),     (10248, 2, 15.20, 5, 0),
  (10249, 11, 16.80, 20, 0.05),
  (10250, 17, 31.20, 15, 0.15), (10250, 1, 14.40, 35, 0.15);`;

const SAMPLE_NOTE = "Run in PGlite on the small sample above (Northwind column types, made-up rows), not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/aggregations/sum.md (/notes/sum). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:sum",
  sourceHash: "dbc67fa86c2a",
  title: "SUM: totals that skip NULLs",
  summary: "SUM adds the non-NULL values of a group and returns NULL for empty or all-NULL input, so reports need COALESCE; in Northwind it computes revenue from order_details, where one-to-many joins and double-precision ROUND are the classic traps.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. `function round(double precision, integer) does not exist` re-run; site order_details.discount is REAL (northwind.sql:100), so the double-precision claim holds. Diagram provenance real matches the executed 109.82 / 240.41. Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: add the non-NULL values",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters", "How it works", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "SUM(expr)",
          md: "Returns the sum of all **non-NULL** values of `expr` in a group. If **every value is NULL**, or there are **no rows**, it returns **NULL**. In Northwind it computes revenue, quantity sold and freight.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["quantity"], rows: [[10], [null], [5], [20]], highlightRows: [1], tone: "warning" }],
          op: "SUM(quantity)",
          opLang: "sql",
          output: { type: "table", columns: ["total"], rows: [["35"]], tone: "result" },
          caption: "10 + 5 + 20 = 35: the NULL is **skipped**, not treated as 0. Real output of the example below.",
        },
        {
          type: "code",
          lang: "text",
          code: `quantity: 10, NULL, 5, 20
SUM      = 10 + 5 + 20 = 35   (NULL skipped)
no rows  -> SUM = NULL        -> COALESCE(SUM, 0) = 0`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "example",
          example: {
            title: "NULL skipped; no rows gives NULL; COALESCE gives 0",
            lang: "sql",
            setup: `CREATE TABLE t (quantity int);
INSERT INTO t VALUES (10), (NULL), (5), (20);`,
            code: `SELECT SUM(quantity)                                 AS total,
       (SELECT SUM(quantity) FROM t WHERE false)    AS no_rows,
       COALESCE((SELECT SUM(quantity) FROM t WHERE false), 0) AS no_rows_0
FROM t;`,
            run: "pglite",
            output: { kind: "table", columns: ["total", "no_rows", "no_rows_0"], rows: [["35", null, "0"]] },
            walkthrough: [
              { lines: [1, 1], md: "Four rows, one NULL: the sum of the other three." },
              { lines: [2, 2], md: "`WHERE false` leaves no rows: `SUM` returns NULL." },
              { lines: [3, 3], md: "`COALESCE(…, 0)` turns that NULL into 0." },
            ],
            outputNote: "Run in PGlite on the printed visual's four values.",
          },
        },
        {
          type: "margin",
          tone: "highlight",
          md: "**Why it matters:** revenue reports, top-N customers and category totals are the most common interview queries. All use `SUM(unit_price * quantity * (1 - discount))`.",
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
          code: `SELECT SUM(expression) FROM table_name;
SELECT group_col, SUM(expression) FROM table_name GROUP BY group_col;
SELECT COALESCE(SUM(expression), 0) FROM table_name;`,
          annotations: [
            { line: 2, note: "One total per group." },
            { line: 3, note: "Zero instead of NULL when nothing is summed." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Simple and intermediate examples",
      kicker: "3",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT SUM(freight) AS total_freight FROM orders;", caption: "Total freight across all orders (printed example)." },
        { type: "code", lang: "sql", code: "SELECT SUM(units_in_stock) AS units FROM products;", caption: "Total units in stock (printed example)." },
        {
          type: "example",
          example: {
            title: "Revenue per product, at the price of sale",
            lang: "sql",
            setup: SETUP,
            code: `SELECT p.product_name,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue
FROM order_details od
JOIN products p ON p.product_id = od.product_id
GROUP BY p.product_name
ORDER BY revenue DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "revenue"], rows: [["Chai", "572.40"], ["Queso Cabrales", "487.20"], ["Alice Mutton", "397.80"], ["Chang", "76.00"]] },
            walkthrough: [
              { lines: [2, 2], md: "`od.unit_price` is the **sale-time** price. The expression is `double precision` (because `discount` is `real` in this note's sample table; Northwind's own is `numeric(4,2)`), so cast to `numeric` before `ROUND(x, 2)`." },
              { lines: [3, 4], md: "Revenue lives in `order_details`; `products` only adds the name." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT c.category_name,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue
FROM order_details od
JOIN products p   ON p.product_id = od.product_id
JOIN categories c ON c.category_id = p.category_id
GROUP BY c.category_name
ORDER BY revenue DESC;`,
          caption: "Revenue per category (printed example, Northwind): one more join, same revenue expression.",
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: zero-fill and the double-counting trap",
      kicker: "4",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Quantity sold, including never-ordered products",
            lang: "sql",
            setup: SETUP,
            code: `SELECT p.product_id,
       SUM(od.quantity)              AS raw_sum,
       COALESCE(SUM(od.quantity), 0) AS quantity_sold
FROM products p
LEFT JOIN order_details od ON od.product_id = p.product_id
WHERE p.product_id IN (9, 17, 1)
GROUP BY p.product_id
ORDER BY p.product_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "raw_sum", "quantity_sold"], rows: [["1", "45", "45"], ["9", null, "0"], ["17", "15", "15"]] },
            walkthrough: [
              { lines: [5, 5], md: "Product 9 has no order lines: the `LEFT JOIN` gives it one row with NULL `quantity`." },
              { lines: [2, 3], md: "`SUM` of only NULL is NULL; `COALESCE` turns it into 0." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why freight is inflated after a join",
            desc: "The orders table has three rows whose freight sums to 109.82. Joining order_details repeats each order once per line item, giving six rows. Summing freight over the joined rows adds each order's freight once per line, giving 240.41.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "ord", label: "orders", sub: "3 rows", shape: "db" },
              { id: "ok", label: "SUM(freight)", sub: "109.82", tone: "result" },
              { id: "join", label: "JOIN order_details", sub: "6 rows: 3 + 1 + 2" },
              { id: "bad", label: "SUM(o.freight)", sub: "240.41", tone: "warning" },
            ],
            edges: [
              { from: "ord", to: "ok", label: "one row per order" },
              { from: "ord", to: "join", label: "one-to-many" },
              { from: "join", to: "bad", label: "freight repeated" },
            ],
            caption: "Totals are the real output of the next example.",
          },
        },
        {
          type: "example",
          example: {
            title: "Double counting: summing an order column after joining lines",
            lang: "sql",
            setup: SETUP,
            code: `SELECT
  (SELECT SUM(freight) FROM orders) AS correct_freight,
  (SELECT SUM(o.freight)
   FROM orders o JOIN order_details od ON od.order_id = o.order_id) AS inflated_freight;`,
            run: "pglite",
            output: { kind: "table", columns: ["correct_freight", "inflated_freight"], rows: [["109.82", "240.41"]] },
            walkthrough: [
              { lines: [2, 2], md: "Order level: each freight counted once." },
              { lines: [3, 4], md: "Line level: order 10248 has 3 lines, so its freight is added 3 times. Aggregate at the order level first." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics: result types and ROUND",
      kicker: "5",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "example",
          example: {
            title: "What type does SUM return?",
            lang: "sql",
            setup: SETUP,
            code: `SELECT pg_typeof(SUM(od.quantity))                                     AS sum_int,
       pg_typeof(SUM(od.unit_price))                                   AS sum_numeric,
       pg_typeof(SUM(od.discount))                                     AS sum_real,
       pg_typeof(SUM(od.unit_price * od.quantity * (1 - od.discount))) AS revenue_type
FROM order_details od;`,
            run: "pglite",
            output: { kind: "table", columns: ["sum_int", "sum_numeric", "sum_real", "revenue_type"], rows: [["bigint", "numeric", "real", "double precision"]] },
            walkthrough: [
              { lines: [1, 3], md: "`integer` gives `bigint`, `numeric` gives `numeric`, `real` gives `real`." },
              { lines: [4, 4], md: "In this sample table `discount` is `real`, so the revenue expression becomes `double precision`. (Northwind's own `discount` is `numeric(4,2)`, which keeps the expression `numeric`.)" },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "Cast before ROUND(x, 2)",
          md: "PostgreSQL has **no two-argument `ROUND` for `double precision`**: `ROUND(SUM(...), 2)` on the revenue expression fails with `function round(double precision, integer) does not exist` (checked in PGlite). Write `ROUND(SUM(...)::numeric, 2)`.",
        },
        {
          type: "example",
          example: {
            title: "Percent of total: SUM(x) / SUM(SUM(x)) OVER ()",
            lang: "sql",
            setup: SETUP,
            code: `SELECT od.order_id,
       SUM(od.quantity) AS units,
       ROUND(100.0 * SUM(od.quantity) / SUM(SUM(od.quantity)) OVER (), 1) AS pct_of_total
FROM order_details od
GROUP BY od.order_id
ORDER BY od.order_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "units", "pct_of_total"], rows: [["10248", "27", "27.8"], ["10249", "20", "20.6"], ["10250", "50", "51.5"]] },
            walkthrough: [
              { lines: [3, 3], md: "The inner `SUM` is per order; the window `SUM(...) OVER ()` adds those group totals across all rows (97)." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Revenue** by customer, employee, shipper or month.",
            "**Percent of total**: `SUM(x) / SUM(SUM(x)) OVER ()` (run above).",
            "**Conditional totals**: `SUM(CASE WHEN ... THEN amount END)`.",
            "`SUM(DISTINCT x)` is allowed but **rarely what you want**.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "6",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong price", tone: "warning", blocks: [{ type: "prose", md: "`products.unit_price`: the **current** price." }] },
          right: { title: "Right price", tone: "result", blocks: [{ type: "prose", md: "`order_details.unit_price`: the price **at sale**." }] },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Forgetting **`COALESCE`** after a `LEFT JOIN`.",
            "Summing an **order-level column after joining a detail table**.",
            "Calling **`ROUND(double precision, 2)`** in PostgreSQL: it errors.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "7",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "`SUM` is a **single pass**; cost is dominated by scanning and joining.",
            "**Pre-aggregate detail rows** in a CTE or subquery before joining to wide dimension tables.",
            "`numeric` sums are **slower** than integer or float sums but **exact**.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "What does SUM return when all values are NULL?",
        "Does SUM treat NULL as zero?",
        "Why can SUM after a join give an inflated total?",
        "How do you compute revenue in Northwind?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does SUM return when all values are NULL?", md: "**NULL**. Use `COALESCE(SUM(x), 0)` to get 0." },
            { title: "Does SUM treat NULL as zero?", md: "**No**, it skips NULLs. The result matches treating them as 0 only when **at least one value is non-NULL**." },
            { title: "Why can SUM after a join give an inflated total?", md: "A **one-to-many join repeats parent rows**; summing a parent column counts it once per child row." },
            { title: "How do you compute revenue in Northwind?", md: "`SUM(od.unit_price * od.quantity * (1 - od.discount))` from `order_details`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`SUM` skips NULLs.",
    "Empty or all-NULL input returns NULL.",
    "Use `COALESCE(SUM(x), 0)` for zero-filled reports.",
    "Revenue uses the sale-time price in `order_details`.",
    "Watch one-to-many joins for double counting.",
    "Cast to `numeric` before `ROUND(x, 2)` in PostgreSQL.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
