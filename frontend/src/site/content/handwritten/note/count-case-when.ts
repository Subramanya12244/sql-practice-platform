import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Ten sample orders: 3 unshipped, 1 without an employee, 6 to Germany and 4 to France. */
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

const PRODUCTS_SETUP = `CREATE TABLE products (product_id int, category_id int, unit_price numeric);
INSERT INTO products VALUES
  (1, 1, 18.00), (2, 1, 19.00), (3, 1, 46.00), (4, 1, 263.50),
  (5, 2, 10.00), (6, 2, 22.00), (7, 2, 21.35),
  (8, 3, 9.20),  (9, 3, 81.00);`;

const SAMPLE_NOTE = "Run in PGlite on the 10-order sample above, not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/aggregations/count-case-when.md (/notes/count-case-when). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:count-case-when",
  sourceHash: "0c2071d140ad",
  title: "COUNT(CASE WHEN): count only the rows that match",
  summary: "COUNT skips NULLs and a CASE without ELSE returns NULL when its condition is false, so COUNT(CASE WHEN cond THEN 1 END) counts matching rows: the portable way to get several conditional counts in one query.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. Converter's correction of the garbled 'SUM ... NULL on zero rows' sentence verified: no input rows gives COUNT 0 / SUM NULL, rows with no match give 0 / 0 (labelled callout + executed example). Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: COUNT ignores NULL",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "COUNT(CASE WHEN cond THEN 1 END)",
          md: "`COUNT(expr)` counts **non-NULL** values. A `CASE` **without `ELSE`** returns **NULL** when the condition is false. Together they count the rows where `cond` is true.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What COUNT sees for each row",
            desc: "Each row goes through the CASE. If the row matches, CASE returns 1 and COUNT counts it. If not, CASE returns NULL (there is no ELSE) and COUNT skips it.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "row", label: "row" },
              { id: "case", label: "cond true?", sub: "CASE WHEN … END", shape: "diamond", tone: "definition" },
              { id: "one", label: "1", sub: "non-NULL" },
              { id: "nul", label: "NULL", sub: "no ELSE", tone: "warning" },
              { id: "cnt", label: "counted", tone: "result" },
              { id: "skip", label: "skipped by COUNT", tone: "warning" },
            ],
            edges: [
              { from: "row", to: "case" },
              { from: "case", to: "one", label: "yes" },
              { from: "case", to: "nul", label: "no" },
              { from: "one", to: "cnt" },
              { from: "nul", to: "skip" },
            ],
          },
        },
        {
          type: "margin",
          tone: "highlight",
          md: "**Why it matters:** it works in **every major database**, and interviewers use it to test whether you know how `COUNT` treats NULL.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works, row by row",
      kicker: "2",
      covers: ["How it works", "Visual explanation"],
      blocks: [
        {
          type: "table",
          columns: ["Row matches?", "CASE … THEN 1 END", "Counted by COUNT?"],
          rows: [["yes", "1", "yes"], ["no", "NULL", "no"]],
          caption: "The printed note's truth table.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["shipped_date"], rows: [["1997-01-05"], [null], [null], ["1997-02-11"]] }],
          op: "CASE WHEN shipped_date IS NULL THEN 1 END",
          opLang: "sql",
          output: { type: "table", columns: ["CASE result"], rows: [[null], [1], [1], [null]], highlightRows: [1, 2], tone: "result" },
          caption: "`COUNT` of the right-hand column is **2**: only the two 1s are non-NULL. Values as printed in the note's visual explanation.",
        },
        {
          type: "code",
          lang: "text",
          code: `shipped_date   CASE WHEN shipped_date IS NULL THEN 1 END
1997-01-05     NULL
NULL           1        ──COUNT──▶ 2
NULL           1
1997-02-11     NULL`,
          caption: "The printed visual explanation.",
        },
        {
          type: "callout",
          tone: "warning",
          title: "COUNT vs SUM on zero rows (corrected)",
          md: "`SUM(CASE WHEN cond THEN 1 ELSE 0 END)` gives the same number as `COUNT(CASE WHEN cond THEN 1 END)` whenever the input has rows: **0** when none match. Only when there are **no input rows at all** does `SUM` return **NULL** while `COUNT` returns **0**. The run below shows both cases. The printed sentence on this point is garbled; this is the verified behaviour.",
        },
        {
          type: "example",
          example: {
            title: "No rows at all vs rows that do not match",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT 'no rows at all' AS input,
       COUNT(CASE WHEN freight > 1000 THEN 1 END)        AS count_case,
       SUM(CASE WHEN freight > 1000 THEN 1 ELSE 0 END)   AS sum_case
FROM orders
WHERE order_id > 100
UNION ALL
SELECT 'rows, none match',
       COUNT(CASE WHEN freight > 1000 THEN 1 END),
       SUM(CASE WHEN freight > 1000 THEN 1 ELSE 0 END)
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["input", "count_case", "sum_case"], rows: [["no rows at all", "0", null], ["rows, none match", "0", "0"]] },
            walkthrough: [
              { lines: [1, 5], md: "`WHERE order_id > 100` leaves no rows: `COUNT` still says 0, `SUM` has nothing to add and returns NULL." },
              { lines: [7, 10], md: "All 10 rows are there but none matches: `ELSE 0` gives `SUM` ten zeros, so it returns 0." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: two equivalent counts",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT COUNT(CASE WHEN condition THEN 1 END)          AS matching_rows,
       SUM(CASE WHEN condition THEN 1 ELSE 0 END)     AS matching_rows_alt
FROM table_name;`,
          annotations: [
            { line: 1, note: "No `ELSE`: non-matching rows become NULL and are not counted." },
            { line: 2, note: "`ELSE 0` is needed here: `SUM` adds the 1s and the 0s." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Simple and intermediate examples",
      kicker: "4",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Shipped and unshipped orders",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT COUNT(*)                                          AS total,
       COUNT(CASE WHEN shipped_date IS NOT NULL THEN 1 END) AS shipped,
       COUNT(CASE WHEN shipped_date IS NULL THEN 1 END)     AS unshipped
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["total", "shipped", "unshipped"], rows: [["10", "7", "3"]] },
            walkthrough: [
              { lines: [1, 1], md: "`COUNT(*)` counts every row." },
              { lines: [2, 3], md: "Two opposite conditions: 7 + 3 = 10." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT COUNT(CASE WHEN unit_price > 50 THEN 1 END) AS over_50,
       COUNT(CASE WHEN unit_price <= 50 THEN 1 END) AS up_to_50
FROM products;`,
          caption: "Expensive products (printed example, Northwind).",
        },
        {
          type: "example",
          example: {
            title: "Late shipments per employee",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT employee_id,
       COUNT(*)                                                AS orders,
       COUNT(CASE WHEN shipped_date > required_date THEN 1 END) AS late
FROM orders
WHERE employee_id IS NOT NULL
GROUP BY employee_id
ORDER BY late DESC, employee_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "orders", "late"], rows: [["2", "3", "2"], ["1", "3", "1"], ["3", "3", "0"]] },
            walkthrough: [
              { lines: [3, 3], md: "An unshipped order compares as NULL, so `CASE` gives NULL and it is not late." },
              { lines: [5, 5], md: "Order 8 has no employee and is removed before grouping." },
              { lines: [7, 7], md: "Sort by the conditional count itself." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Distinct customers per year",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT COUNT(DISTINCT CASE WHEN EXTRACT(YEAR FROM order_date) = 1997 THEN customer_id END) AS customers_1997,
       COUNT(DISTINCT CASE WHEN EXTRACT(YEAR FROM order_date) = 1998 THEN customer_id END) AS customers_1998
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["customers_1997", "customers_1998"], rows: [["3", "2"]] },
            walkthrough: [
              { lines: [1, 2], md: "`CASE` returns the **customer id** or NULL; `DISTINCT` counts each id once. QUICK has four 1998 orders but counts as 1." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: percentages and bands",
      kicker: "5",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Percentage of heavy shipments per country",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT ship_country,
       COUNT(*) AS orders,
       ROUND(100.0 * COUNT(CASE WHEN freight > 50 THEN 1 END) / COUNT(*), 1) AS pct_heavy
FROM orders
GROUP BY ship_country
HAVING COUNT(*) >= 5
ORDER BY pct_heavy DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["ship_country", "orders", "pct_heavy"], rows: [["Germany", "6", "50.0"]] },
            walkthrough: [
              { lines: [3, 3], md: "`100.0` makes the division numeric: 3 heavy of 6 is 50.0." },
              { lines: [6, 6], md: "France has only 4 orders and is filtered out as a group." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Price bands per category, one row each",
            lang: "sql",
            setup: PRODUCTS_SETUP,
            code: `SELECT category_id,
       COUNT(CASE WHEN unit_price < 20 THEN 1 END)                 AS cheap,
       COUNT(CASE WHEN unit_price >= 20 AND unit_price < 50 THEN 1 END) AS mid,
       COUNT(CASE WHEN unit_price >= 50 THEN 1 END)                AS premium
FROM products
GROUP BY category_id
ORDER BY category_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "cheap", "mid", "premium"], rows: [["1", "2", "1", "1"], ["2", "1", "2", "0"], ["3", "1", "0", "1"]] },
            walkthrough: [
              { lines: [2, 4], md: "Three **non-overlapping** ranges, so each product lands in exactly one column." },
            ],
            outputNote: "Run in PGlite on a 9-product sample, not on Northwind: the printed note shows no output for this query.",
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
          type: "comparison",
          title: "Three ways to count matches",
          rowHeader: "Form",
          columns: [{ title: "Works in" }, { title: "Note" }],
          rows: [
            { label: "COUNT(CASE WHEN c THEN 1 END)", cells: ["Every major database", "Portable; no `ELSE`"] },
            { label: "SUM(CASE WHEN c THEN 1 ELSE 0 END)", cells: ["Every major database", "Same count; needs `ELSE 0`"] },
            { label: "COUNT(*) FILTER (WHERE c)", cells: ["PostgreSQL", "Clearer; see the FILTER clause note"] },
          ],
          note: "A boolean can be counted directly: `COUNT(*) FILTER (WHERE discontinued)` or `SUM(discontinued::int)`. `COUNT` always returns `bigint` and **never NULL**.",
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Support:** open vs closed tickets per agent.",
            "**E-commerce:** orders with and without a discount.",
            "**Data quality:** rows with missing values per column.",
          ],
        },
        { type: "prose", md: "Related: [FILTER clause](/notes/filter-clause) · [Conditional aggregation](/notes/conditional-aggregation)" },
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
          type: "example",
          example: {
            title: "ELSE 0, THEN 0 and integer division",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT COUNT(CASE WHEN freight > 50 THEN 1 ELSE 0 END)           AS else_0,
       COUNT(CASE WHEN freight > 50 THEN 0 END)                  AS then_0,
       COUNT(CASE WHEN freight > 50 THEN 1 END) / COUNT(*)       AS int_ratio,
       ROUND(100.0 * COUNT(CASE WHEN freight > 50 THEN 1 END) / COUNT(*), 1) AS pct
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["else_0", "then_0", "int_ratio", "pct"], rows: [["10", "5", "0", "50.0"]] },
            walkthrough: [
              { lines: [1, 1], md: "**Wrong:** `ELSE 0` makes every row non-NULL, so it counts all 10." },
              { lines: [2, 2], md: "`THEN 0` still counts the 5 matches (0 is non-NULL) but confuses readers: use 1." },
              { lines: [3, 3], md: "**Wrong:** bigint / bigint is integer division: 5 / 10 = 0." },
              { lines: [4, 4], md: "**Right:** multiply by `100.0` first." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Overlapping `WHEN` ranges across columns: each `CASE` column is **independent**, so a row can be counted in **two** columns.",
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
            "All counts come from **one scan**.",
            "`COUNT(DISTINCT CASE ...)` needs a **sort or hash per column**: that is the expensive part.",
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
        "How do you count rows that meet a condition?",
        "What does COUNT(CASE WHEN x > 5 THEN 1 ELSE 0 END) return?",
        "How do you count distinct customers who ordered in 1997?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How do you count rows that meet a condition?", md: "`COUNT(CASE WHEN cond THEN 1 END)` or `SUM(CASE WHEN cond THEN 1 ELSE 0 END)`. In PostgreSQL also `COUNT(*) FILTER (WHERE cond)`." },
            { title: "What does COUNT(CASE WHEN x > 5 THEN 1 ELSE 0 END) return?", md: "The **total number of rows**: `COUNT` counts the zeros as non-NULL values." },
            { title: "How do you count distinct customers who ordered in 1997?", md: "`COUNT(DISTINCT CASE WHEN EXTRACT(YEAR FROM order_date) = 1997 THEN customer_id END)`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`COUNT` ignores NULL; that is the trick.",
    "`COUNT(CASE WHEN c THEN 1 END)` = matching rows.",
    "Never add `ELSE 0` inside `COUNT`.",
    "`SUM(CASE ... 1 ELSE 0)` is the equivalent.",
    "`COUNT(DISTINCT CASE ... THEN col END)` for distinct conditional counts.",
    "Multiply by `100.0` for percentages.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
