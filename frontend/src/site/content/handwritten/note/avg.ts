import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data: Northwind rows (real column names and values, fewer of them). */
const NW = `CREATE TABLE products (product_id integer PRIMARY KEY, product_name text NOT NULL, unit_price numeric(10,2));
CREATE TABLE shippers (shipper_id integer PRIMARY KEY, company_name text NOT NULL);
CREATE TABLE orders (order_id integer PRIMARY KEY, customer_id varchar(10), order_date date, shipped_date date,
  ship_via integer REFERENCES shippers, freight numeric(10,2));
CREATE TABLE order_details (order_id integer REFERENCES orders, product_id integer REFERENCES products,
  unit_price numeric(10,2) NOT NULL, quantity integer NOT NULL, discount real NOT NULL DEFAULT 0,
  PRIMARY KEY (order_id, product_id));
INSERT INTO products VALUES (1, 'Chai', 18.00), (2, 'Chang', 19.00), (3, 'Aniseed Syrup', 10.00),
  (9, 'Mishi Kobe Niku', 97.00), (18, 'Carnarvon Tigers', 62.50), (38, 'Côte de Blaye', 263.50), (75, 'Rhönbräu Klosterbier', 7.75);
INSERT INTO shippers VALUES (1, 'Speedy Express'), (2, 'United Package'), (3, 'Federal Shipping');
INSERT INTO orders VALUES
  (10248, 'VINET', '1996-07-04', '1996-07-16', 3, 32.38), (10249, 'TOMSP', '1996-07-05', '1996-07-10', 1, 11.61),
  (10250, 'HANAR', '1996-07-08', '1996-07-12', 2, 65.83), (10251, 'VICTE', '1996-07-08', '1996-07-15', 1, 41.34),
  (10252, 'SUPRD', '1996-07-09', '1996-07-11', 2, 51.30), (10253, 'HANAR', '1996-07-10', '1996-07-16', 2, 58.17),
  (11008, 'ERNSH', '1998-04-08', NULL, 3, 79.46);
INSERT INTO order_details VALUES (10248, 1, 14.40, 12, 0), (10248, 75, 6.20, 10, 0), (10249, 9, 77.60, 9, 0),
  (10250, 18, 50.00, 10, 0), (10250, 2, 15.20, 35, 0.15), (10251, 3, 8.00, 6, 0.05), (10252, 38, 210.80, 15, 0.05),
  (10253, 1, 14.40, 20, 0), (10253, 2, 15.20, 42, 0), (11008, 75, 7.75, 21, 0);`;

/** Handwritten counterpart of content/notes/aggregations/avg.md (/notes/avg). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:avg",
  sourceHash: "d2b1a8b0006e",
  title: "AVG: the mean, and its denominator",
  summary: "How AVG computes a mean over non-NULL values, why that differs from SUM / COUNT(*), PostgreSQL's numeric result for integer input, above-average filters with a scalar subquery, and average order value, which needs two levels of aggregation.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS1", notes: [
    "Content: passed. Side-by-side read of content/notes/aggregations/avg.md; all 8 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways. Sample-data setup uses real Northwind values (subset) and the walkthroughs say 'sample'. Added claims re-run in PGlite 0.5.10 (PG 18.6): AVG(real) and AVG(float8) return double precision, AVG(bigint) numeric, AVG(SUM(x)) gives 'aggregate function calls cannot be nested'. Gate handwrittenNotes -t note:avg passed (every PGlite output re-run); walkthrough/annotation line refs checked against the code.",
    "Visual: diagram specs read (edges follow the computation, node values match the run outputs 15/10/10 and 860.58/602.40). Static: 0 broken/long/crowded. PDF (re-run): 15 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so pixel-level rendering is unverified.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: sum of values over count of values",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "AVG(expr)", md: "Returns `SUM(expr) / COUNT(expr)` over the **non-NULL** values in a group: the arithmetic mean. With no non-NULL values it returns **NULL**." },
        {
          type: "bullets", style: "check",
          items: [
            "Classic questions: **customers above average revenue**, **average days to ship**, **average order value** (two levels of aggregation).",
            "Getting the **denominator** right (which rows, NULLs or not) is the whole point.",
          ],
        },
        {
          type: "example",
          example: {
            title: "No values, no average",
            lang: "sql",
            code: `SELECT AVG(x) AS avg_of_nothing FROM (VALUES (NULL::int)) AS t(x);`,
            run: "pglite",
            output: { kind: "table", columns: ["avg_of_nothing"], rows: [[null]] },
            walkthrough: [{ lines: [1, 1], md: "The only value is NULL, so there is nothing to average: NULL, not 0." }],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: NULLs leave the denominator",
      kicker: "2",
      layout: "wide",
      covers: ["How it works", "Visual explanation"],
      blocks: [
        {
          type: "code", lang: "text",
          code: `values: 10, 20, NULL
AVG(x)              = (10 + 20) / 2 = 15
SUM(x) / COUNT(*)   = 30 / 3        = 10
AVG(COALESCE(x, 0)) = 30 / 3        = 10`,
          caption: "The printed visual explanation.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Same values, two denominators",
            desc: "The values are 10, 20 and NULL. AVG ignores the NULL in both sum and count: 30 divided by 2 is 15. SUM divided by COUNT(*) counts the NULL row: 30 divided by 3 is 10. AVG of COALESCE(x, 0) turns the NULL into 0: also 30 divided by 3 is 10.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "v", label: "10, 20, NULL", shape: "pill", tone: "definition" },
              { id: "a", label: "15", sub: "AVG(x): 30 / 2", tone: "result" },
              { id: "s", label: "10", sub: "SUM(x) / COUNT(*)", tone: "warning" },
              { id: "c", label: "10", sub: "AVG(COALESCE(x, 0))", tone: "highlight" },
            ],
            edges: [
              { from: "v", to: "a", label: "NULL skipped" },
              { from: "v", to: "s", label: "NULL row counted" },
              { from: "v", to: "c", label: "NULL becomes 0" },
            ],
            caption: "Results from the run below.",
          },
        },
        {
          type: "example",
          example: {
            title: "The visual, executed",
            lang: "sql",
            code: `SELECT AVG(x)              AS avg_x,
       SUM(x) / COUNT(*)   AS sum_over_count_star,
       AVG(COALESCE(x, 0)) AS avg_coalesce
FROM (VALUES (10), (20), (NULL)) AS t(x);`,
            run: "pglite",
            output: { kind: "table", columns: ["avg_x", "sum_over_count_star", "avg_coalesce"], rows: [["15.0000000000000000", "10", "10.0000000000000000"]] },
            walkthrough: [
              { lines: [1, 1], md: "`AVG` of integers is `numeric`, hence the long decimals." },
              { lines: [2, 2], md: "Integer divided by integer: an integer result, and the NULL row is counted." },
              { lines: [3, 3], md: "Only use `COALESCE(x, 0)` when NULL really means zero." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `SELECT AVG(expression) FROM table_name;
SELECT group_col, AVG(expression) FROM table_name GROUP BY group_col;
SELECT AVG(COALESCE(expression, 0)) FROM table_name;   -- treat NULL as 0`,
          caption: "As printed.",
          annotations: [
            { line: 1, note: "One average for the whole table." },
            { line: 2, note: "One average per group.", tone: "definition" },
            { line: 3, note: "NULLs count as zeros and enter the denominator.", tone: "warning" },
          ],
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple examples: overall and per group",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Average product price",
            lang: "sql",
            setup: NW,
            code: `SELECT ROUND(AVG(unit_price), 2) AS avg_price FROM products;`,
            run: "pglite",
            output: { kind: "table", columns: ["avg_price"], rows: [["68.25"]] },
            walkthrough: [{ lines: [1, 1], md: "Seven sample prices sum to 477.75; divided by 7 that is 68.25." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Average freight per shipper",
            lang: "sql",
            setup: NW,
            code: `SELECT ship_via, ROUND(AVG(freight), 2) AS avg_freight
FROM orders
GROUP BY ship_via
ORDER BY ship_via;`,
            run: "pglite",
            output: { kind: "table", columns: ["ship_via", "avg_freight"], rows: [["1", "26.48"], ["2", "58.43"], ["3", "55.92"]] },
            walkthrough: [{ lines: [3, 3], md: "One mean per shipper id." }],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: days to ship, above the average",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Average days to ship per shipper",
            lang: "sql",
            setup: NW,
            code: `SELECT s.company_name,
       ROUND(AVG(o.shipped_date - o.order_date), 1) AS avg_days_to_ship
FROM orders o
JOIN shippers s ON s.shipper_id = o.ship_via
WHERE o.shipped_date IS NOT NULL
GROUP BY s.company_name
ORDER BY avg_days_to_ship;`,
            run: "pglite",
            output: { kind: "table", columns: ["company_name", "avg_days_to_ship"], rows: [["United Package", "4.0"], ["Speedy Express", "6.0"], ["Federal Shipping", "12.0"]] },
            walkthrough: [
              { lines: [2, 2], md: "`date - date` is an integer number of days; `AVG` of it is `numeric`." },
              { lines: [5, 5], md: "Unshipped orders are left out explicitly (their difference would be NULL and skipped anyway)." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Products above the overall average",
            lang: "sql",
            setup: NW,
            code: `SELECT product_name, unit_price
FROM products
WHERE unit_price > (SELECT AVG(unit_price) FROM products)
ORDER BY unit_price DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price"], rows: [["Côte de Blaye", "263.50"], ["Mishi Kobe Niku", "97.00"]] },
            walkthrough: [{ lines: [3, 3], md: "The scalar subquery computes the average (68.25) **once**; each row is compared with it." }],
          },
        },
      ],
    },
    {
      id: "advanced-examples",
      heading: "Advanced: averages of totals",
      kicker: "6",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Average order value: two levels",
            desc: "Order lines are first summed per order into order totals. AVG over those totals gives the average order value. AVG directly over the lines gives the average line value instead, a different number.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "l", label: "order lines", sub: "10 lines", shape: "db" },
              { id: "t", label: "order totals", sub: "7 orders", tone: "definition" },
              { id: "aov", label: "avg_order_value", sub: "860.58", tone: "result" },
              { id: "alv", label: "avg_line_value", sub: "602.40", tone: "warning" },
            ],
            edges: [
              { from: "l", to: "t", label: "SUM per order" },
              { from: "t", to: "aov", label: "AVG" },
              { from: "l", to: "alv", label: "AVG directly" },
            ],
            caption: "Values from the run below. The question \"average order value\" wants the upper path.",
          },
        },
        {
          type: "example",
          example: {
            title: "Average order value vs average line value",
            lang: "sql",
            setup: NW,
            code: `WITH order_totals AS (
  SELECT order_id,
         SUM(unit_price * quantity * (1 - discount))::numeric AS total
  FROM order_details
  GROUP BY order_id
)
SELECT ROUND(AVG(total), 2) AS avg_order_value,
       (SELECT ROUND(AVG(unit_price * quantity * (1 - discount))::numeric, 2)
        FROM order_details) AS avg_line_value
FROM order_totals;`,
            run: "pglite",
            output: { kind: "table", columns: ["avg_order_value", "avg_line_value"], rows: [["860.58", "602.40"]] },
            walkthrough: [
              { lines: [1, 6], md: "Level 1: one total per order." },
              { lines: [7, 7], md: "Level 2: average of the totals." },
              { lines: [8, 9], md: "For contrast: the average over raw lines." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Customers above the average customer revenue",
            lang: "sql",
            setup: NW,
            code: `WITH cust AS (
  SELECT o.customer_id,
         SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY o.customer_id
)
SELECT customer_id, ROUND(revenue, 2) AS revenue
FROM cust
WHERE revenue > (SELECT AVG(revenue) FROM cust)
ORDER BY revenue DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "revenue"], rows: [["SUPRD", "3003.90"], ["HANAR", "1878.60"]] },
            walkthrough: [
              { lines: [1, 7], md: "Revenue per customer first." },
              { lines: [10, 10], md: "Then compare each customer with the average **of those totals**." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "AVG(SUM(x)) only as a window",
            lang: "sql",
            setup: NW,
            code: `SELECT order_id,
       SUM(quantity) AS qty,
       ROUND(AVG(SUM(quantity)) OVER (), 2) AS avg_qty_per_order
FROM order_details
GROUP BY order_id
ORDER BY order_id;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_id", "qty", "avg_qty_per_order"],
              rows: [["10248", "22", "25.71"], ["10249", "9", "25.71"], ["10250", "45", "25.71"], ["10251", "6", "25.71"], ["10252", "15", "25.71"], ["10253", "62", "25.71"], ["11008", "21", "25.71"]],
            },
            walkthrough: [{ lines: [3, 3], md: "`SUM` runs per group; the window `AVG(...) OVER ()` then runs over the grouped rows. As a plain aggregate, `AVG(SUM(quantity))` is an error." }],
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world scenarios and PostgreSQL specifics",
      kicker: "7",
      layout: "two-col",
      covers: ["Real-world scenarios", "PostgreSQL specifics"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "**Average order value** (AOV) per customer or month.",
            "**Average shipping delay** per carrier.",
            "**Benchmarking**: rows above or below the group average.",
          ],
        },
        {
          type: "comparison",
          title: "Result type of AVG in PostgreSQL",
          rowHeader: "Input",
          columns: [{ title: "AVG returns" }],
          rows: [
            { label: "`integer`", cells: ["`numeric`: no integer truncation"] },
            { label: "`real` / `double precision`", cells: ["`double precision`"] },
            { label: "plain `SUM(i) / COUNT(i)`", cells: ["integer division: **truncates**"], verdict: "bad" },
          ],
        },
        {
          type: "example",
          example: {
            title: "AVG vs integer division",
            lang: "sql",
            code: `SELECT AVG(x)            AS avg_x,
       pg_typeof(AVG(x)) AS avg_type,
       SUM(x) / COUNT(x) AS int_division
FROM (VALUES (1), (2)) AS t(x);`,
            run: "pglite",
            output: { kind: "table", columns: ["avg_x", "avg_type", "int_division"], rows: [["1.5000000000000000", "numeric", "1"]] },
            walkthrough: [{ lines: [3, 3], md: "3 / 2 with integers is 1; `AVG` gives 1.5." }],
          },
        },
        { type: "margin", tone: "warning", md: "Aggregates cannot be nested directly: `AVG(SUM(x))` is an error. Use a CTE, a subquery or `AVG(SUM(x)) OVER ()`." },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "8",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Averaging **line items** when the question asks for **average order value**.",
            "Nesting `AVG(SUM(...))` in one `SELECT`.",
            "Forgetting that **NULLs are excluded from the denominator**.",
            "Writing `SUM(int) / COUNT(*)` and getting **integer division**.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "9",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "`AVG` costs the same as `SUM` **plus a counter**.",
            "For \"above average\" filters, compute the average **once** (CTE or scalar subquery), not per row.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "10",
      covers: [
        "Interview questions",
        "How does AVG handle NULLs?",
        "How do you compute average order value?",
        "Can you write AVG(SUM(x))?",
        "What type does AVG return on an integer column in PostgreSQL?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How does AVG handle NULLs?", md: "It **ignores them in both numerator and denominator**. Use `AVG(COALESCE(x, 0))` to treat them as zero." },
            { title: "How do you compute average order value?", md: "Aggregate lines to **one total per order**, then take `AVG` of those totals." },
            { title: "Can you write AVG(SUM(x))?", md: "Not in a plain `SELECT`. Aggregate in a subquery or CTE first, or use a window: `AVG(SUM(x)) OVER ()`." },
            { title: "What type does AVG return on an integer column in PostgreSQL?", md: "`numeric`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`AVG` = sum of non-NULL values / count of non-NULL values.",
    "NULLs shrink the denominator.",
    "Average of totals needs two aggregation levels.",
    "No nested aggregates; use a CTE.",
    "PostgreSQL returns `numeric` for integer input.",
    "Compare to the average with a scalar subquery or CTE.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
