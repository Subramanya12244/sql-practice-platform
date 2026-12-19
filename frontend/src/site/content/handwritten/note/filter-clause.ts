import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Ten sample orders: 3 unshipped, 3 late, 1 without an employee; customer QUICK has four 1998 orders. */
const ORDERS_SETUP = `CREATE TABLE orders (order_id int, customer_id text, employee_id int, order_date date, required_date date, shipped_date date, ship_country text, freight numeric);
INSERT INTO orders VALUES
  (1,  'ALFKI', 1,    '1997-01-02', '1997-01-30', '1997-01-05', 'Germany', 12.50),
  (2,  'ALFKI', 2,    '1997-02-10', '1997-03-10', NULL,         'Germany', 80.00),
  (3,  'BLAUS', 1,    '1997-03-15', '1997-04-12', '1997-04-20', 'Germany', 65.25),
  (4,  'BLAUS', 3,    '1998-01-08', '1998-02-05', '1998-01-10', 'Germany', 20.00),
  (5,  'QUICK', 2,    '1998-02-14', '1998-03-14', '1998-03-20', 'Germany', 140.00),
  (6,  'QUICK', 1,    '1998-03-01', '1998-03-29', NULL,         'Germany', 9.75),
  (7,  'BONAP', 3,    '1997-05-05', '1997-06-02', '1997-05-09', 'France',  55.00),
  (8,  'BONAP', NULL, '1997-06-06', '1997-07-04', '1997-06-10', 'France',  30.00),
  (9,  'QUICK', 2,    '1998-04-01', '1998-04-29', '1998-05-03', 'France',  75.00),
  (10, 'QUICK', 3,    '1998-04-20', '1998-05-18', NULL,         'France',  5.00);`;

const PRODUCTS_SETUP = `CREATE TABLE products (product_id int, product_name text, supplier_id int, category_id int, unit_price numeric, discontinued boolean);
INSERT INTO products VALUES
  (1, 'Chai',                 1,  1, 18.00,  false),
  (2, 'Chang',                1,  1, 19.00,  true),
  (3, 'Ipoh Coffee',          20, 1, 46.00,  false),
  (4, 'Cote de Blaye',        18, 1, 263.50, false),
  (5, 'Guarana Fantastica',   10, 1, 4.50,   true),
  (6, 'Aniseed Syrup',        1,  2, 10.00,  false),
  (7, 'Chef Anton Gumbo Mix', 2,  2, 21.35,  true),
  (8, 'Cranberry Sauce',      3,  2, 40.00,  false),
  (9, 'Pavlova',              7,  3, 17.45,  false);`;

const SAMPLE_NOTE = "Run in PGlite on the small sample above, not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/aggregations/filter-clause.md (/notes/filter-clause). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:filter-clause",
  sourceHash: "a854feca5d25",
  title: "FILTER (WHERE …): a condition for one aggregate",
  summary: "aggregate(expr) FILTER (WHERE condition) feeds only matching rows into that one aggregate while the others still see every row; it is the standard, clearer replacement for SUM(CASE WHEN ...) and works with DISTINCT, STRING_AGG, window aggregates and HAVING.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. `FILTER is not implemented for non-aggregate window functions` re-run in PGlite. Optional (not a defect): the big-idea diagram shows executed counts (10/3/5) but is marked provenance conceptual; 'real' would match the contract. Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: each aggregate gets its own gate",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters", "How it works"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "FILTER clause",
          md: "`aggregate(expr) FILTER (WHERE condition)` computes the aggregate over **only the rows of the group where `condition` is true**. Part of the **SQL:2003** standard; it replaces the `SUM(CASE WHEN ...)` idiom.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One group, three aggregates",
            desc: "All rows of a group reach every aggregate in the SELECT. A FILTER sits in front of one aggregate and lets only matching rows into it. COUNT(*) with no filter sees all ten rows; the two filtered counts see only their own rows.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "rows of the group", sub: "10 orders", shape: "db" },
              { id: "all", label: "COUNT(*)", sub: "no filter: 10", tone: "result" },
              { id: "f1", label: "FILTER", sub: "shipped_date IS NULL", shape: "diamond", tone: "definition" },
              { id: "c1", label: "COUNT(*) → 3", tone: "result" },
              { id: "f2", label: "FILTER", sub: "freight > 50", shape: "diamond", tone: "definition" },
              { id: "c2", label: "COUNT(*) → 5", tone: "result" },
            ],
            edges: [
              { from: "rows", to: "all" },
              { from: "rows", to: "f1" },
              { from: "f1", to: "c1", label: "matches only" },
              { from: "rows", to: "f2" },
              { from: "f2", to: "c2", label: "matches only" },
            ],
            caption: "Counts are the real output of the first example in section 3.",
          },
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Clear intent:** the condition sits next to the aggregate.",
            "**No `ELSE 0` vs NULL confusion.**",
            "Works with **every aggregate**: `COUNT(DISTINCT ...)`, `STRING_AGG`, `ARRAY_AGG`, window aggregates.",
            "No match: `COUNT` returns **0**, every other aggregate returns **NULL**.",
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and the three equivalent forms",
      kicker: "2",
      covers: ["Syntax", "Visual explanation"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT group_col,
       COUNT(*)            FILTER (WHERE condition_a) AS a_count,
       SUM(value)          FILTER (WHERE condition_b) AS b_total,
       AVG(value)          FILTER (WHERE condition_c) AS c_avg
FROM table_name
GROUP BY group_col;`,
          annotations: [
            { line: 2, note: "`FILTER` goes **after** the aggregate's parentheses, and `WHERE` is required inside." },
            { line: 3, note: "Each aggregate can carry a different condition." },
          ],
        },
        {
          type: "comparison",
          title: "Count late orders, three ways",
          rowHeader: "Approach",
          columns: [{ title: "Count late orders" }],
          rows: [
            { label: "FILTER", cells: ["`COUNT(*) FILTER (WHERE shipped_date > required_date)`"], verdict: "good" },
            { label: "CASE + COUNT", cells: ["`COUNT(CASE WHEN shipped_date > required_date THEN 1 END)`"], verdict: "neutral" },
            { label: "CASE + SUM", cells: ["`SUM(CASE WHEN shipped_date > required_date THEN 1 ELSE 0 END)`"], verdict: "neutral" },
          ],
          note: "The printed note's visual explanation. Same number from all three; `FILTER` is the shortest.",
        },
      ],
    },
    {
      id: "examples",
      heading: "Simple and intermediate examples",
      kicker: "3",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Total, unshipped and heavy orders in one row",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT COUNT(*)                                    AS total,
       COUNT(*) FILTER (WHERE shipped_date IS NULL) AS unshipped,
       COUNT(*) FILTER (WHERE freight > 50)         AS heavy
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["total", "unshipped", "heavy"], rows: [["10", "3", "5"]] },
            walkthrough: [
              { lines: [1, 1], md: "No filter: all 10 rows." },
              { lines: [2, 3], md: "Each filter applies to its own column only; the other columns still see all rows." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT category_id,
       COUNT(*) FILTER (WHERE discontinued)     AS discontinued,
       COUNT(*) FILTER (WHERE NOT discontinued) AS active
FROM products
GROUP BY category_id
ORDER BY category_id;`,
          caption: "Discontinued vs active per category (printed example): a boolean column is the condition itself.",
        },
        {
          type: "example",
          example: {
            title: "Shipping status per employee",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT employee_id,
       COUNT(*) FILTER (WHERE shipped_date IS NULL)            AS pending,
       COUNT(*) FILTER (WHERE shipped_date <= required_date)   AS on_time,
       COUNT(*) FILTER (WHERE shipped_date > required_date)    AS late
FROM orders
WHERE employee_id IS NOT NULL
GROUP BY employee_id
ORDER BY employee_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "pending", "on_time", "late"], rows: [["1", "1", "1", "1"], ["2", "1", "0", "2"], ["3", "1", "2", "0"]] },
            walkthrough: [
              { lines: [2, 4], md: "Three non-overlapping states: pending + on_time + late = the employee's orders. A NULL `shipped_date` fails both comparisons, so it lands only in `pending`." },
              { lines: [6, 6], md: "The query `WHERE` removes order 8 from **every** column." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT c.category_name,
       COALESCE(ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))
                FILTER (WHERE EXTRACT(YEAR FROM o.order_date) = 1997)::numeric, 2), 0) AS rev_1997,
       COALESCE(ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))
                FILTER (WHERE EXTRACT(YEAR FROM o.order_date) = 1998)::numeric, 2), 0) AS rev_1998
FROM order_details od
JOIN orders o     ON o.order_id = od.order_id
JOIN products p   ON p.product_id = od.product_id
JOIN categories c ON c.category_id = p.category_id
GROUP BY c.category_name
ORDER BY c.category_name;`,
          caption: "Category revenue pivoted by year (printed example, Northwind).",
          annotations: [
            { line: 3, note: "The filter limits the `SUM` to 1997 lines; the cast and `ROUND` apply to its result." },
            { line: 2, note: "`COALESCE(…, 0)`: a category with no sales that year shows 0, not NULL." },
          ],
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: DISTINCT, STRING_AGG, windows, HAVING",
      kicker: "4",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "FILTER with COUNT(DISTINCT) and STRING_AGG",
            lang: "sql",
            setup: PRODUCTS_SETUP,
            code: `SELECT category_id,
       COUNT(DISTINCT supplier_id) FILTER (WHERE unit_price > 30)                     AS premium_suppliers,
       STRING_AGG(product_name, ', ' ORDER BY product_name) FILTER (WHERE discontinued) AS discontinued_list
FROM products
GROUP BY category_id
ORDER BY category_id;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["category_id", "premium_suppliers", "discontinued_list"],
              rows: [["1", "2", "Chang, Guarana Fantastica"], ["2", "1", "Chef Anton Gumbo Mix"], ["3", "0", null]],
            },
            walkthrough: [
              { lines: [2, 2], md: "The filter runs **before** `DISTINCT`: only suppliers of products over 30 are de-duplicated." },
              { lines: [3, 3], md: "Only discontinued names are joined, in name order. Category 3 has none: `STRING_AGG` returns NULL, `COUNT` returns 0." },
            ],
            outputNote: "Run in PGlite on a 9-product sample, not on Northwind: the printed note shows no output for this query.",
          },
        },
        {
          type: "example",
          example: {
            title: "FILTER on a window aggregate: running count of late orders",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT order_id, order_date,
       COUNT(*) FILTER (WHERE shipped_date > required_date)
         OVER (ORDER BY order_date, order_id) AS late_so_far
FROM orders
ORDER BY order_date, order_id
LIMIT 10;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_id", "order_date", "late_so_far"],
              rows: [["1", "1997-01-02", "0"], ["2", "1997-02-10", "0"], ["3", "1997-03-15", "1"], ["7", "1997-05-05", "1"], ["8", "1997-06-06", "1"], ["4", "1998-01-08", "1"], ["5", "1998-02-14", "2"], ["6", "1998-03-01", "2"], ["9", "1998-04-01", "3"], ["10", "1998-04-20", "3"]],
            },
            walkthrough: [
              { lines: [2, 3], md: "`FILTER` sits **between** the aggregate and `OVER`. The count grows only at late orders 3, 5 and 9." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "FILTER inside HAVING",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT customer_id, COUNT(*) AS orders
FROM orders
GROUP BY customer_id
HAVING COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM order_date) = 1998) >= 2
ORDER BY orders DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "orders"], rows: [["QUICK", "4"]] },
            walkthrough: [
              { lines: [4, 4], md: "Keep a customer only if it has at least two **1998** orders; the `SELECT` count still counts all its orders. BLAUS has one 1998 order and drops out." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "5",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "comparison",
          title: "Who supports FILTER",
          rowHeader: "Database",
          columns: [{ title: "FILTER (WHERE …)" }],
          rows: [
            { label: "PostgreSQL", cells: ["Yes, since 9.4"], verdict: "good" },
            { label: "SQLite", cells: ["Yes"], verdict: "good" },
            { label: "MySQL, SQL Server, Oracle", cells: ["No: syntax error; use `CASE`"], verdict: "bad" },
          ],
        },
        {
          type: "bullets",
          style: "dot",
          items: [
            "`FILTER` works only on **aggregate** functions, not on plain window functions: `ROW_NUMBER() FILTER (...)` fails with `FILTER is not implemented for non-aggregate window functions` (checked in PGlite).",
            "`FILTER` is applied **before** `DISTINCT` and `ORDER BY` inside the aggregate.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**KPI tiles:** today / this week / this month counts in one query.",
            "**Pivot reports** by year, quarter or status.",
            "**Ratios** such as on-time delivery rate per carrier.",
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
          type: "example",
          example: {
            title: "No match: COUNT gives 0, SUM gives NULL",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT COUNT(*)      FILTER (WHERE false) AS count_none,
       SUM(freight)  FILTER (WHERE false) AS sum_none,
       COALESCE(SUM(freight) FILTER (WHERE false), 0) AS sum_or_0
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["count_none", "sum_none", "sum_or_0"], rows: [["0", null, "0"]] },
            walkthrough: [
              { lines: [2, 2], md: "`SUM … FILTER` with no matching rows is **NULL**, not 0." },
              { lines: [3, 3], md: "Add `COALESCE(…, 0)` when the report needs 0." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Using `FILTER` in **MySQL or SQL Server**: syntax error.",
            "Writing `FILTER (cond)` **without `WHERE`**.",
            "Putting the condition in the **query `WHERE`**, which filters **every** aggregate.",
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
            "Same **single scan** as `CASE`; the planner treats both alike.",
            "Push conditions **shared by all aggregates** into the query `WHERE`.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "What does FILTER do?", "FILTER vs CASE inside an aggregate?", "What does SUM(x) FILTER (WHERE false) return?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does FILTER do?", md: "Limits **one** aggregate to rows that satisfy a condition; other aggregates in the same query still see every row." },
            { title: "FILTER vs CASE inside an aggregate?", md: "Same result, similar speed. `FILTER` is clearer and avoids the `ELSE 0` mistake but is **not portable** to MySQL or SQL Server." },
            { title: "What does SUM(x) FILTER (WHERE false) return?", md: "**NULL**. `COUNT(*) FILTER (WHERE false)` returns **0** (run in section 6)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`agg(expr) FILTER (WHERE cond)`.",
    "SQL standard; supported in PostgreSQL and SQLite.",
    "Works with `COUNT DISTINCT`, `STRING_AGG`, window aggregates and `HAVING`.",
    "Empty match: `COUNT` = 0, others = NULL.",
    "Use `CASE` for portability.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
