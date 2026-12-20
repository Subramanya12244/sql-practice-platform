import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Five made-up orders: January and February have orders, March has none, April has one. */
const ORDERS = `DROP TABLE IF EXISTS mr_orders CASCADE;
CREATE TABLE mr_orders (order_id int PRIMARY KEY, order_date date, ship_country text);
INSERT INTO mr_orders VALUES
  (1, '2024-01-03', 'USA'), (2, '2024-01-20', 'UK'),
  (3, '2024-02-01', 'UK'),  (4, '2024-02-14', 'USA'),
  (5, '2024-04-09', 'UK');`;
/** Five products; order lines use 1, 2 and 4, plus one line with a NULL product_id. */
const LINES = `DROP TABLE IF EXISTS mr_lines CASCADE;
DROP TABLE IF EXISTS mr_products CASCADE;
CREATE TABLE mr_products (product_id int PRIMARY KEY, product_name text);
INSERT INTO mr_products VALUES (1, 'Chai'), (2, 'Chang'), (3, 'Tofu'), (4, 'Ikura'), (5, 'Konbu');
CREATE TABLE mr_lines (order_id int, product_id int);
INSERT INTO mr_lines VALUES (10, 1), (10, 2), (11, 4), (12, 2), (13, NULL);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/missing-records.md (/patterns/missing-records). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:missing-records",
  sourceHash: "168c15dd1867",
  title: "Missing records",
  summary: "Find values that should exist but have no row: build the full list of expected values (generate_series or a reference table), then LEFT JOIN and count a right-side column, or subtract with NOT EXISTS or EXCEPT.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP3", notes: ["Content: passed. Re-run: the LIMIT 10 zero months (36 generated months, 12 with orders); NOT EXISTS 9/17 and EXCEPT 17/9, both captioned as unordered; the empty-table claim (generate_series over NULL bounds gives 0 rows). COUNT(*) vs COUNT(col), WHERE vs ON, = month vs range and NOT IN with NULL are correct on sample data.", "Visual: passed. Flow (5 nodes) and transform match the run output.", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: rows that are not there",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Missing records",
          md: "Find values that **should** exist but have **no row**: months with no orders, product ids never sold, ids missing from a sequence. A query cannot return a row that does not exist, so the trick is to **build the full list of expected values**, then **subtract the ones that exist**.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Reports that must show zero** for empty months or days.",
            "**Gaps in an id sequence.**",
            "**Catalogue items with no activity** (products never ordered).",
          ],
        },
        { type: "margin", tone: "highlight", md: "Expected list **minus** actual rows = missing rows." },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Products never ordered](/questions/q29-products-never-ordered), [join-key filter variant](/questions/q30-products-never-ordered-join-key-filter), [Products and total quantity sold](/questions/q27-products-and-total-quantity-sold), [Orders per year and month](/questions/q159-orders-per-year-and-month).",
            "Notes: [LEFT JOIN](/notes/left-join), [EXISTS / NOT EXISTS](/notes/exists-not-exists), [Date and time functions](/notes/date-time-functions), [NULL handling](/notes/null-handling).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: every month, including the empty ones",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `WITH months AS (
  SELECT generate_series(
           date_trunc('month', MIN(order_date)),
           date_trunc('month', MAX(order_date)),
           interval '1 month')::date AS month
  FROM orders
)
SELECT m.month, COUNT(o.order_id) AS orders
FROM months m
LEFT JOIN orders o
  ON date_trunc('month', o.order_date) = m.month
GROUP BY m.month
ORDER BY orders, m.month
LIMIT 10;`,
          caption: "Printed solution: every month from the first to the last order month, with its order count, zero months included.",
          annotations: [
            { line: 2, note: "One row per month between the two bounds: the **expected** list." },
            { line: 8, note: "`COUNT(o.order_id)` skips the NULL of an unmatched month, so it shows **0**." },
            { line: 10, note: "`LEFT JOIN` keeps every generated month, matched or not." },
            { line: 13, note: "Emptiest months first; `m.month` breaks ties, so the order is fixed." },
          ],
        },
        {
          type: "table",
          columns: ["month", "orders"],
          rows: [["1996-02-01", "0"], ["1996-03-01", "0"], ["1996-05-01", "0"], ["1996-06-01", "0"], ["1996-08-01", "0"], ["1996-09-01", "0"], ["1996-11-01", "0"], ["1996-12-01", "0"], ["1997-01-01", "0"], ["1997-03-01", "0"]],
          tone: "result",
          caption: `${NW} This site's orders span 1996-01 to 1998-12: 36 generated months, only 12 of them with orders, so the first 10 rows are all zero months.`,
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How the LEFT JOIN exposes empty months",
            desc: "Generate one row per expected month. LEFT JOIN the orders of that month. A month with orders gets one row per order; a month without orders gets a single row whose order columns are NULL. COUNT of an order column skips that NULL, so the empty month counts 0.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cal", label: "1. expected months", sub: "generate_series", tone: "definition" },
              { id: "lj", label: "2. LEFT JOIN orders", sub: "keeps every month", shape: "diamond" },
              { id: "hit", label: "rows per order", sub: "order_id filled", tone: "result" },
              { id: "miss", label: "one NULL row", sub: "order_id IS NULL", tone: "warning" },
              { id: "cnt", label: "3. COUNT(o.order_id)", sub: "NULL not counted", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "cal", to: "lj" },
              { from: "lj", to: "hit", label: "has orders" },
              { from: "lj", to: "miss", label: "no orders" },
              { from: "hit", to: "cnt", label: "n" },
              { from: "miss", to: "cnt", label: "0" },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works, step by step",
      kicker: "3",
      covers: ["How it works", "Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. Build the expected list", md: "The CTE finds the first and last order months and generates one date per month between them." },
            { title: "2. LEFT JOIN the real rows", md: "Each month gets its orders. A month without orders gets **one** row with NULL order columns." },
            { title: "3. Count a right-side column", md: "`GROUP BY m.month` with `COUNT(o.order_id)` gives **0** for those NULL rows." },
            { title: "4. Sort", md: "`ORDER BY orders` puts the emptiest months first." },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["month"], rows: [["2024-01-01"], ["2024-02-01"], ["2024-03-01"], ["2024-04-01"]], caption: "generated months" },
            { type: "table", columns: ["order_id", "order_date"], rows: [["1", "2024-01-03"], ["2", "2024-01-20"], ["3", "2024-02-01"], ["4", "2024-02-14"], ["5", "2024-04-09"]], caption: "mr_orders" },
          ],
          op: "LEFT JOIN ... GROUP BY m.month, COUNT(o.order_id)",
          opLang: "sql",
          output: { type: "table", columns: ["month", "orders"], rows: [["2024-01-01", "2"], ["2024-02-01", "2"], ["2024-03-01", "0"], ["2024-04-01", "1"]], highlightRows: [2], tone: "result" },
          caption: "Real output of the example below: March has no order but still appears, with 0.",
        },
        {
          type: "example",
          example: {
            title: "The printed solution on four sample months",
            lang: "sql",
            setup: ORDERS,
            code: `WITH months AS (
  SELECT generate_series(
           date_trunc('month', MIN(order_date)),
           date_trunc('month', MAX(order_date)),
           interval '1 month')::date AS month
  FROM mr_orders
)
SELECT m.month, COUNT(o.order_id) AS orders
FROM months m
LEFT JOIN mr_orders o
  ON date_trunc('month', o.order_date) = m.month
GROUP BY m.month
ORDER BY m.month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "orders"], rows: [["2024-01-01", "2"], ["2024-02-01", "2"], ["2024-03-01", "0"], ["2024-04-01", "1"]] },
            walkthrough: [
              { lines: [2, 6], md: "Bounds come from the data: January (first order) to April (last order)." },
              { lines: [10, 11], md: "March finds no order, so it keeps one row with NULL order columns." },
              { lines: [8, 8], md: "`COUNT(o.order_id)` ignores that NULL: March shows **0**." },
              { lines: [13, 13], md: "Sorted by month here, so the gap is easy to see." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "Edge cases (added)",
          md: "The bounds come from `MIN` and `MAX`, so months **before the first** or **after the last** order are never generated; pass fixed dates when the report needs a full year. On an **empty table** both bounds are NULL and `generate_series` returns **no rows** (checked in PGlite).",
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: NOT EXISTS, EXCEPT, a calendar table",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT s.id AS product_id
FROM generate_series(1, (SELECT MAX(product_id) FROM products)) AS s(id)
WHERE NOT EXISTS (
  SELECT 1 FROM order_details od WHERE od.product_id = s.id
);`,
          caption: "Printed: missing ids in a sequence (products 1 to the highest id that have no order line).",
          annotations: [
            { line: 2, note: "The numbers 1..max are the expected list." },
            { line: 3, note: "Keep a number only when **no** order line uses it." },
          ],
        },
        {
          type: "table",
          columns: ["product_id"],
          rows: [["9"], ["17"]],
          tone: "result",
          caption: `${NW} The query has no ORDER BY, so the row order is not guaranteed.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT p.product_id, p.product_name
FROM products p
EXCEPT
SELECT p.product_id, p.product_name
FROM products p
JOIN order_details od ON od.product_id = p.product_id;`,
          caption: "Printed: a real reference table instead of a generated list.",
          annotations: [{ line: 3, note: "`EXCEPT` removes every row that also appears below (and removes duplicates)." }],
        },
        {
          type: "table",
          columns: ["product_id", "product_name"],
          rows: [["17", "Alice Mutton"], ["9", "Mishi Kobe Niku"]],
          tone: "result",
          caption: `${NW} No ORDER BY: PGlite returned 17 before 9, and another run or database may not.`,
        },
        {
          type: "callout",
          tone: "tip",
          title: "Portability",
          md: "`generate_series` is **PostgreSQL-specific**. Other databases use a calendar table or a recursive CTE. A **calendar or numbers table** is the most portable choice and can be indexed.",
        },
        {
          type: "comparison",
          title: "Which method when (added)",
          rowHeader: "Method",
          columns: [{ title: "Best for" }, { title: "Watch out" }],
          rows: [
            { label: "LEFT JOIN + COUNT(col)", cells: ["Reports that list **every** expected value with a 0", "`COUNT(*)` shows 1 for empty rows"], verdict: "good" },
            { label: "NOT EXISTS", cells: ["Listing **only** the missing values", "Safe with NULL keys; correlate on the key"], verdict: "good" },
            { label: "EXCEPT", cells: ["Comparing whole rows of two queries", "Compares all columns; drops duplicates"], verdict: "neutral" },
            { label: "NOT IN (subquery)", cells: ["Short lists of non-NULL keys", "One NULL in the list returns **no rows**"], verdict: "bad" },
            { label: "Calendar table", cells: ["Portable, indexed, reused by many reports", "Must be created and kept filled"], verdict: "good" },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes, run on sample rows",
      kicker: "5",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "COUNT(*) counts the NULL-extended row",
            lang: "sql",
            setup: ORDERS,
            code: `WITH months AS (
  SELECT generate_series('2024-01-01'::date, '2024-04-01', interval '1 month')::date AS month
)
SELECT m.month,
       COUNT(*)          AS count_star,
       COUNT(o.order_id) AS count_col
FROM months m
LEFT JOIN mr_orders o ON date_trunc('month', o.order_date) = m.month
GROUP BY m.month
ORDER BY m.month;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "count_star", "count_col"], rows: [["2024-01-01", "2", "2"], ["2024-02-01", "2", "2"], ["2024-03-01", "1", "0"], ["2024-04-01", "1", "1"]] },
            walkthrough: [
              { lines: [5, 5], md: "`COUNT(*)` counts rows, and the empty March still has one (all-NULL) row: **1**." },
              { lines: [6, 6], md: "`COUNT(o.order_id)` counts non-NULL values: **0**." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Right-table filter in WHERE turns it into an inner join",
            lang: "sql",
            setup: ORDERS,
            code: `WITH months AS (
  SELECT generate_series('2024-01-01'::date, '2024-04-01', interval '1 month')::date AS month
)
SELECT 'filter in WHERE' AS variant, m.month, COUNT(o.order_id) AS usa_orders
FROM months m
LEFT JOIN mr_orders o ON date_trunc('month', o.order_date) = m.month
WHERE o.ship_country = 'USA'
GROUP BY m.month
UNION ALL
SELECT 'filter in ON', m.month, COUNT(o.order_id)
FROM months m
LEFT JOIN mr_orders o ON date_trunc('month', o.order_date) = m.month
                     AND o.ship_country = 'USA'
GROUP BY m.month
ORDER BY variant, month;`,
            run: "pglite",
            output: { kind: "table", columns: ["variant", "month", "usa_orders"], rows: [["filter in ON", "2024-01-01", "1"], ["filter in ON", "2024-02-01", "1"], ["filter in ON", "2024-03-01", "0"], ["filter in ON", "2024-04-01", "0"], ["filter in WHERE", "2024-01-01", "1"], ["filter in WHERE", "2024-02-01", "1"]] },
            walkthrough: [
              { lines: [7, 7], md: "`o.ship_country = 'USA'` is NULL on the unmatched rows, so `WHERE` drops March and April." },
              { lines: [12, 13], md: "In `ON`, the filter only limits which orders match; every month survives." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Joining on order_date = month",
            lang: "sql",
            setup: ORDERS,
            code: `WITH months AS (
  SELECT generate_series('2024-01-01'::date, '2024-04-01', interval '1 month')::date AS month
)
SELECT 'equality' AS join_on, m.month, COUNT(o.order_id) AS orders
FROM months m
LEFT JOIN mr_orders o ON o.order_date = m.month
GROUP BY m.month
UNION ALL
SELECT 'range', m.month, COUNT(o.order_id)
FROM months m
LEFT JOIN mr_orders o ON o.order_date >= m.month
                     AND o.order_date <  m.month + interval '1 month'
GROUP BY m.month
ORDER BY join_on, month;`,
            run: "pglite",
            output: { kind: "table", columns: ["join_on", "month", "orders"], rows: [["equality", "2024-01-01", "0"], ["equality", "2024-02-01", "1"], ["equality", "2024-03-01", "0"], ["equality", "2024-04-01", "0"], ["range", "2024-01-01", "2"], ["range", "2024-02-01", "2"], ["range", "2024-03-01", "0"], ["range", "2024-04-01", "1"]] },
            walkthrough: [
              { lines: [6, 6], md: "Only the order placed **on** 1 February matches its month." },
              { lines: [11, 12], md: "A half-open range catches the whole month (and can use an index, section 6)." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Edge case (added): NOT IN with a NULL in the list",
            lang: "sql",
            setup: LINES,
            code: `SELECT 'NOT EXISTS' AS method, string_agg(s.id::text, ', ' ORDER BY s.id) AS missing_ids
FROM generate_series(1, (SELECT MAX(product_id) FROM mr_products)) AS s(id)
WHERE NOT EXISTS (SELECT 1 FROM mr_lines l WHERE l.product_id = s.id)
UNION ALL
SELECT 'NOT IN', string_agg(s.id::text, ', ' ORDER BY s.id)
FROM generate_series(1, (SELECT MAX(product_id) FROM mr_products)) AS s(id)
WHERE s.id NOT IN (SELECT product_id FROM mr_lines);`,
            run: "pglite",
            output: { kind: "table", columns: ["method", "missing_ids"], rows: [["NOT EXISTS", "3, 5"], ["NOT IN", null]] },
            walkthrough: [
              { lines: [3, 3], md: "`NOT EXISTS` finds products 3 and 5." },
              { lines: [7, 7], md: "Order line 13 has a NULL `product_id`; `3 NOT IN (1, 2, 4, 2, NULL)` is unknown, so **no** id survives and `string_agg` over zero rows gives NULL." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**`COUNT(*)`** instead of `COUNT(o.order_id)`: empty months show 1.",
            "**Right-table filter in `WHERE`** (`WHERE o.ship_country = 'USA'`): removes the NULL rows. Put it in `ON`.",
            "**`order_date = month`**: only orders on the first of the month match. Truncate first, or use a range.",
            "**`NOT IN` with a NULL** (added): returns nothing. Prefer `NOT EXISTS`.",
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
          type: "compare",
          left: {
            title: "Function on the column",
            tone: "warning",
            blocks: [{ type: "code", lang: "sql", code: "ON date_trunc('month', o.order_date) = m.month" }, { type: "prose", md: "A plain index on `order_date` cannot be used." }],
          },
          right: {
            title: "Range on the raw column",
            tone: "result",
            blocks: [{ type: "code", lang: "sql", code: "ON o.order_date >= m.month AND o.order_date < m.month + interval '1 month'" }, { type: "prose", md: "An index on `order_date` can serve each month's range." }],
          },
          verdict: "Large tables: **join on a range**. A permanent **calendar table** also avoids generating the series in every query.",
        },
      ],
    },
  ],
  takeaways: [
    "A query cannot return absent rows: build the **expected list** first.",
    "`generate_series` (PostgreSQL) or a calendar / numbers table supplies it.",
    "`LEFT JOIN` + `COUNT(right_col)` shows **0**; `COUNT(*)` shows 1.",
    "Right-table filters go in `ON`, not `WHERE`.",
    "`NOT EXISTS` or `EXCEPT` list only the missing values; avoid `NOT IN` with NULLs.",
    "Join months on a **range** so an index on the date can be used.",
  ],
});
