import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Six made-up products: a tie at 40 and one NULL price. Third highest distinct price = 30. */
const PRODUCTS = `DROP TABLE IF EXISTS nh_products CASCADE;
CREATE TABLE nh_products (product_id int PRIMARY KEY, product_name text, unit_price numeric(8,2));
INSERT INTO nh_products VALUES
  (1, 'Caviar', 50), (2, 'Saffron', 40), (3, 'Truffle', 40),
  (4, 'Vanilla', 30), (5, 'Honey', 20), (6, 'Mystery box', NULL);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/nth-highest.md (/patterns/nth-highest). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:nth-highest",
  sourceHash: "a5c4da7ae751",
  title: "Nth highest value",
  summary: "Return the Nth highest distinct value with DENSE_RANK() OVER (ORDER BY x DESC) filtered to rank N in an outer query, or with DISTINCT ... OFFSET N-1, or a correlated count; ties, NULL ordering and the N-1 offset decide which answer is right.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP3", notes: ["Content: passed. Re-run: rank 3 = employee 2, 16311.83 (6 32276.55, 4 22617.81, 2 16311.83, 9 14310.56: no ties); 100 orders, 1 with NULL employee_id; OFFSET 2 and correlated count both 97.00; top prices 263.50, 123.79, 97.00; 0 of 77 prices NULL. ROW_NUMBER/RANK/DENSE_RANK on a tie, NULLS FIRST, OFFSET off by one and N too large are shown on sample data.", "Visual: passed. Clause-order flow and the dataframe read from the executed output.", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: the Nth distinct value",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Nth highest value",
          md: "Return the **Nth highest distinct value** of a column, for any N. Northwind has no salary column, so the examples use **employee revenue** (sum of order lines per employee) and `products.unit_price`. Here **N = 3**.",
        },
        {
          type: "bullets",
          style: "check",
          items: ["**\"Nth highest salary\"** interview questions.", "The **3rd best** month, product or employee by a metric.", "**Leaderboards** where ties share a position."],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [RANK vs DENSE_RANK on product prices](/questions/q148-rank-vs-dense-rank-product-prices), [Top 3 products by revenue per category](/questions/q149-top-3-products-by-revenue-per-category), [Highest-revenue product per category](/questions/q14-highest-revenue-product-per-category).",
            "Notes: [DENSE_RANK](/notes/dense-rank), [RANK](/notes/rank), [LIMIT / OFFSET](/notes/limit-offset), [Correlated subqueries](/notes/correlated-subqueries). Patterns: [Second highest](/patterns/second-highest), [Top N per group](/patterns/top-n-per-group).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: DENSE_RANK, then filter outside",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `WITH emp_revenue AS (
  SELECT o.employee_id,
         ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  WHERE o.employee_id IS NOT NULL
  GROUP BY o.employee_id
),
ranked AS (
  SELECT employee_id, revenue,
         DENSE_RANK() OVER (ORDER BY revenue DESC) AS rnk
  FROM emp_revenue
)
SELECT employee_id, revenue
FROM ranked
WHERE rnk = 3;`,
          caption: "Printed solution: third highest employee revenue.",
          annotations: [
            { line: 6, note: "Skips the one order with no employee (1 of 100 on this site)." },
            { line: 11, note: "Ties share a rank; ranks have no gaps." },
            { line: 16, note: "Filter in the **outer** query: windows run after `WHERE`." },
          ],
        },
        {
          type: "table",
          columns: ["employee_id", "revenue"],
          rows: [["2", "16311.83"]],
          tone: "result",
          caption: `${NW} Ranks 1 to 3 are employees 6 (32276.55), 4 (22617.82) and 2 (16311.83); no ties on this data.`,
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why rank N is filtered outside",
            desc: "Inside one SELECT, PostgreSQL runs FROM and WHERE, then GROUP BY, then window functions such as DENSE_RANK, then ORDER BY and LIMIT. A WHERE clause cannot see a rank that is computed later, so the rank is computed in a CTE or subquery and the outer query filters on it.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM / WHERE", sub: "rows, no ranks yet" },
              { id: "grp", label: "GROUP BY", sub: "revenue per employee" },
              { id: "win", label: "DENSE_RANK()", sub: "rank per value", tone: "highlight" },
              { id: "outer", label: "outer WHERE", sub: "rnk = 3", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "from", to: "grp" },
              { from: "grp", to: "win" },
              { from: "win", to: "outer", label: "CTE / subquery" },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: three numbering functions on tied data",
      kicker: "3",
      covers: ["How it works", "Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. Sum per employee", md: "`emp_revenue` sums line revenue per employee and skips the order with no employee." },
            { title: "2. Rank", md: "`ranked` sorts employees by revenue, highest first, and assigns **dense** ranks: 1, 2, 3, … with ties sharing a number and no gaps." },
            { title: "3. Keep rank 3", md: "The outer query keeps `rnk = 3`: the 3rd distinct value." },
            { title: "4. Ties", md: "Two employees tied at rank 3 would **both** be returned." },
          ],
        },
        {
          type: "example",
          example: {
            title: "ROW_NUMBER, RANK and DENSE_RANK with a tie and a NULL",
            lang: "sql",
            setup: PRODUCTS,
            code: `SELECT product_name, unit_price,
       ROW_NUMBER() OVER (ORDER BY unit_price DESC NULLS LAST, product_id) AS row_num,
       RANK()       OVER (ORDER BY unit_price DESC NULLS LAST) AS rnk,
       DENSE_RANK() OVER (ORDER BY unit_price DESC NULLS LAST) AS dense_rnk,
       DENSE_RANK() OVER (ORDER BY unit_price DESC) AS dense_nulls_first
FROM nh_products
ORDER BY unit_price DESC NULLS LAST, product_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "row_num", "rnk", "dense_rnk", "dense_nulls_first"], rows: [["Caviar", "50.00", "1", "1", "1", "2"], ["Saffron", "40.00", "2", "2", "2", "3"], ["Truffle", "40.00", "3", "2", "2", "3"], ["Vanilla", "30.00", "4", "4", "3", "4"], ["Honey", "20.00", "5", "5", "4", "5"], ["Mystery box", null, "6", "6", "5", "1"]] },
            walkthrough: [
              { lines: [2, 2], md: "`ROW_NUMBER` = 3 is Truffle at **40**: a tied row, not the 3rd value." },
              { lines: [3, 3], md: "`RANK` jumps 2, 2, **4**: no row has rank 3." },
              { lines: [4, 4], md: "`DENSE_RANK` = 3 is Vanilla at **30**: the 3rd distinct value." },
              { lines: [5, 5], md: "Without `NULLS LAST`, `DESC` puts the NULL **first**, so rank 3 becomes 40." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "dataframe",
          name: "rank 3 by function",
          columns: ["function", "row(s) at 3", "value"],
          rows: [["ROW_NUMBER", "Truffle", "40.00"], ["RANK", "none", "-"], ["DENSE_RANK", "Vanilla", "30.00"], ["DENSE_RANK, NULLs first", "Saffron, Truffle", "40.00"]],
          highlight: { rows: [2], tone: "result" },
          caption: "Read from the executed output above: only DENSE_RANK with NULLS LAST gives the 3rd distinct price.",
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: OFFSET and a correlated count",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT DISTINCT unit_price
FROM products
ORDER BY unit_price DESC
LIMIT 1 OFFSET 2;`,
          caption: "Printed: `OFFSET N-1` over distinct values.",
          annotations: [{ line: 4, note: "Skip N-1 = 2 distinct values, take the next one." }],
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT DISTINCT p.unit_price
FROM products p
WHERE (SELECT COUNT(DISTINCT p2.unit_price)
       FROM products p2
       WHERE p2.unit_price > p.unit_price) = 2;`,
          caption: "Printed: correlated count, portable and without window functions. A value is Nth highest when exactly N-1 distinct values are larger.",
          annotations: [{ line: 5, note: "Runs once per outer row: O(n²)." }],
        },
        {
          type: "table",
          columns: ["query", "unit_price"],
          rows: [["OFFSET 2", "97.00"], ["correlated count = 2", "97.00"]],
          tone: "result",
          caption: `${NW} Top prices are 263.50, 123.79, 97.00; Northwind has no NULL or tied prices at the top.`,
        },
        {
          type: "example",
          example: {
            title: "OFFSET and the correlated count on tied and NULL prices",
            lang: "sql",
            setup: PRODUCTS,
            code: `SELECT 'OFFSET 2, NULLs first' AS method, (SELECT DISTINCT unit_price FROM nh_products ORDER BY unit_price DESC LIMIT 1 OFFSET 2) AS third_highest
UNION ALL
SELECT 'OFFSET 2, NULLS LAST', (SELECT DISTINCT unit_price FROM nh_products ORDER BY unit_price DESC NULLS LAST LIMIT 1 OFFSET 2)
UNION ALL
SELECT 'OFFSET 3 (off by one)', (SELECT DISTINCT unit_price FROM nh_products ORDER BY unit_price DESC NULLS LAST LIMIT 1 OFFSET 3)
UNION ALL
SELECT 'correlated count = 2', (SELECT DISTINCT p.unit_price FROM nh_products p WHERE (SELECT COUNT(DISTINCT p2.unit_price) FROM nh_products p2 WHERE p2.unit_price > p.unit_price) = 2)
UNION ALL
SELECT 'OFFSET 9 (N too large)', (SELECT DISTINCT unit_price FROM nh_products ORDER BY unit_price DESC NULLS LAST LIMIT 1 OFFSET 9);`,
            run: "pglite",
            output: { kind: "table", columns: ["method", "third_highest"], rows: [["OFFSET 2, NULLs first", "40.00"], ["OFFSET 2, NULLS LAST", "30.00"], ["OFFSET 3 (off by one)", "20.00"], ["correlated count = 2", "30.00"], ["OFFSET 9 (N too large)", null]] },
            walkthrough: [
              { lines: [1, 1], md: "Distinct prices sorted `DESC`: NULL, 50, 40, … so OFFSET 2 lands on **40**." },
              { lines: [3, 3], md: "With `NULLS LAST`: 50, 40, **30**." },
              { lines: [5, 5], md: "`OFFSET N` instead of `N-1` returns the 4th value." },
              { lines: [7, 7], md: "The count ignores NULL (`COUNT(DISTINCT)` and `>` both skip it): **30**." },
              { lines: [9, 9], md: "Too large an N: the bare query returns **no row**; wrapped in a scalar subquery here it shows as NULL." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "comparison",
          title: "Which one when",
          rowHeader: "Method",
          columns: [{ title: "Strength" }, { title: "Limit" }],
          rows: [
            { label: "DENSE_RANK = N", cells: ["Details for **every tied row**; extends to per-group", "Sorts all rows"], verdict: "good" },
            { label: "DISTINCT … OFFSET N-1", cells: ["Shortest; fast with an index", "Literal or parameter N; **no row** when N is too large"], verdict: "neutral" },
            { label: "Correlated count", cells: ["Portable, no window functions", "O(n²): small tables only"], verdict: "bad" },
          ],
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
          type: "compare",
          left: {
            title: "Window in WHERE",
            tone: "warning",
            blocks: [
              { type: "code", lang: "sql", code: "WHERE DENSE_RANK() OVER (ORDER BY revenue DESC) = 3" },
              { type: "prose", md: "PostgreSQL: `window functions are not allowed in WHERE` (checked in PGlite)." },
            ],
          },
          right: {
            title: "Rank inside, filter outside",
            tone: "result",
            blocks: [{ type: "code", lang: "sql", code: "SELECT ... FROM ranked WHERE rnk = 3" }, { type: "prose", md: "Compute the rank in a CTE or subquery, as in the solution." }],
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Window function in `WHERE`** of the same query: not allowed.",
            "**`ROW_NUMBER` instead of `DENSE_RANK`:** ties get different numbers, so the Nth row is not the Nth value.",
            "**`OFFSET N` instead of `OFFSET N-1`.**",
            "**NULLs first** (added): `ORDER BY … DESC` puts NULLs first in PostgreSQL. Add `NULLS LAST` or filter them out.",
            "**`RANK` = N** (added): after a tie, rank N may not exist.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "6",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "**Window version:** sorts all rows once.",
            "**`OFFSET`** with an index on the column reads only the first N index entries.",
            "**Avoid the correlated count** on large tables.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`DENSE_RANK() OVER (ORDER BY x DESC)` then `WHERE rnk = N` in an **outer** query.",
    "`ROW_NUMBER` counts rows, `RANK` leaves gaps, `DENSE_RANK` counts distinct values.",
    "`DISTINCT … ORDER BY x DESC LIMIT 1 OFFSET N-1`: shortest, no row if N is too large.",
    "`DESC` sorts NULLs first in PostgreSQL: add `NULLS LAST`.",
    "Correlated count: portable but O(n²).",
  ],
});
