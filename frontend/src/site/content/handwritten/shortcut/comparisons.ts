import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten quick-reference version of content/shortcuts/comparisons.md (/shortcuts/comparisons). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "shortcut:comparisons",
  sourceHash: "667499f150f6",
  title: "SQL comparisons, side by side",
  summary: "The ten SQL differences interviewers ask about, drawn as side-by-side grids: WHERE vs HAVING, UNION vs UNION ALL, the three ranking functions, JOIN vs EXISTS, IN vs EXISTS, CTE vs subquery, DELETE vs TRUNCATE vs DROP, the COUNT forms, NULL vs zero and ROWS vs RANGE frames.",
  author: "E2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H3r", notes: ["Content: read comparisons.md (10 ## headings, 10 SQL blocks) and the sheet side by side; sourceHash matches; every heading has its own section; every comparison table matches the printed table cell for cell; all 10 SQL blocks verbatim; 4 pglite examples re-run in PGlite and match exactly (JOIN 4 vs EXISTS 2, TRUNCATE rolled back = 3 rows, AVG 15 vs 10, ROWS 1/3/5/8 vs RANGE 1/5/5/8); the printed claims were checked on frontend/public/data/northwind.sql in PGlite: orders.employee_id has exactly 1 NULL, NOT IN gives 0 and NOT EXISTS gives 1, shippers has ids 1-3 so the DELETE/TRUNCATE script ends with shipper 2 only; flow diagrams (WHERE before GROUP BY before HAVING, JOIN 3 rows vs EXISTS 1, NOT IN three-valued logic, CTE read twice) are correct; annotation line refs correct; illustrative transforms are labelled.", "Visual (H3r): preview build dist-site-h3r, e2e/dual-qa-h3r.spec.ts at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no horizontal overflow, format switcher present, one h1 and no skipped heading levels, every diagram SVG non-empty, no clipped or overlapping SVG text, axe colour contrast clean. Mobile-dark screenshots of every figure read (docs/dual-format/qa/screens/H3r/). Rule 9 checked: edge directions, node meanings and walkthrough/annotation line refs match the code. PDF (src/test/dualQaPdfH3.test.ts, h3-pdf.json): renders, every heading present, nothing outside the page, no blank page."] },
  sections: [
    {
      id: "where-vs-having",
      heading: "WHERE vs HAVING",
      kicker: "1",
      tone: "definition",
      layout: "wide",
      covers: ["WHERE vs HAVING"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "WHERE", tone: "definition" }, { title: "HAVING", tone: "warning" }],
          rows: [
            { label: "Filters", cells: ["individual rows", "groups"] },
            { label: "Runs", cells: ["before `GROUP BY`", "after `GROUP BY`"] },
            { label: "Aggregates allowed", cells: ["no", "yes"] },
            { label: "Typical use", cells: ["`country = 'USA'`", "`COUNT(*) > 2`"] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "WHERE trims rows before grouping; HAVING trims groups after",
            desc: "Orders flow from FROM through WHERE freight > 10, are grouped by customer_id, counted, filtered by HAVING COUNT(*) >= 2, and sorted.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM orders", shape: "db" },
              { id: "where", label: "WHERE freight > 10", sub: "rows", tone: "definition" },
              { id: "group", label: "GROUP BY customer_id", sub: "COUNT(*)" },
              { id: "having", label: "HAVING COUNT(*) >= 2", sub: "groups", tone: "warning" },
              { id: "order", label: "ORDER BY orders DESC", tone: "result" },
            ],
            edges: [
              { from: "from", to: "where" },
              { from: "where", to: "group", label: "fewer rows: cheaper" },
              { from: "group", to: "having" },
              { from: "having", to: "order" },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "SELECT customer_id, COUNT(*) AS orders\nFROM orders\nWHERE freight > 10\nGROUP BY customer_id\nHAVING COUNT(*) >= 2\nORDER BY orders DESC;",
          annotations: [
            { line: 3, note: "Row condition: before grouping." },
            { line: 5, note: "Group condition: after counting." },
          ],
        },
        { type: "margin", tone: "result", md: "Put row conditions in `WHERE`: it reduces the rows before grouping, which is cheaper." },
      ],
    },
    {
      id: "union-vs-union-all",
      heading: "UNION vs UNION ALL",
      kicker: "2",
      tone: "result",
      layout: "wide",
      covers: ["UNION vs UNION ALL"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "UNION" }, { title: "UNION ALL" }],
          rows: [
            { label: "Duplicates", cells: ["removed", "kept"] },
            { label: "Cost", cells: ["extra sort or hash", "none"] },
            { label: "Use when", cells: ["you need distinct rows", "sources are disjoint, or duplicates matter"] },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customers.country"], rows: [["UK"], ["Germany"]] },
            { type: "table", columns: ["suppliers.country"], rows: [["UK"], ["Japan"]] },
          ],
          op: "UNION (UNION ALL would keep both UKs: 4 rows)",
          opLang: "text",
          output: { type: "table", columns: ["country"], rows: [["UK"], ["Germany"], ["Japan"]] },
          caption: "Illustrative rows (not the Northwind data, not executed). UNION de-duplicates, which is the extra sort or hash.",
        },
        {
          type: "code", lang: "sql",
          code: "SELECT 'union' AS kind, COUNT(*) FROM (SELECT country FROM customers UNION SELECT country FROM suppliers) a\nUNION ALL\nSELECT 'union all', COUNT(*) FROM (SELECT country FROM customers UNION ALL SELECT country FROM suppliers) b;",
          caption: "Counts both on Northwind in one query. Not executed for this sheet.",
          annotations: [{ line: 2, note: "UNION ALL here only stacks the two result rows." }],
        },
      ],
    },
    {
      id: "ranking",
      heading: "RANK vs DENSE_RANK vs ROW_NUMBER",
      kicker: "3",
      tone: "advanced",
      layout: "wide",
      covers: ["RANK vs DENSE_RANK vs ROW_NUMBER"],
      blocks: [
        {
          type: "dataframe",
          name: "ORDER BY value DESC",
          columns: ["Values", "ROW_NUMBER", "RANK", "DENSE_RANK"],
          rows: [[100, 1, 1, 1], [100, 2, 1, 1], [90, 3, 3, 2]],
          highlight: { cells: [[2, 2], [2, 3]], tone: "warning" },
          caption: "The printed sheet's table. Row 3: RANK jumps to 3 (gap), DENSE_RANK goes to 2 (no gap).",
        },
        {
          type: "bullets",
          items: [
            "`ROW_NUMBER`: always unique, ties broken arbitrarily unless you add a tie-breaker.",
            "`RANK`: ties share a rank, then gaps.",
            "`DENSE_RANK`: ties share a rank, no gaps. Use it for \"Nth highest value\".",
          ],
        },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name, unit_price,\n       ROW_NUMBER() OVER w AS row_number,\n       RANK()       OVER w AS rank,\n       DENSE_RANK() OVER w AS dense_rank\nFROM products\nWINDOW w AS (ORDER BY unit_price DESC)\nLIMIT 10;",
          annotations: [{ line: 6, note: "One named window shared by all three functions." }],
        },
      ],
    },
    {
      id: "join-vs-exists",
      heading: "JOIN vs EXISTS",
      kicker: "4",
      layout: "wide",
      covers: ["JOIN vs EXISTS"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "JOIN" }, { title: "EXISTS" }],
          rows: [
            { label: "Returns columns from the other table", cells: ["yes", "no"] },
            { label: "Duplicates outer rows when several matches exist", cells: ["yes", "no"] },
            { label: "Stops at first match", cells: ["no", "yes"] },
            { label: "Best for", cells: ["combining data", "\"has at least one\" filters"] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One customer, three orders: JOIN gives 3 rows, EXISTS gives 1",
            desc: "A JOIN pairs the customer with each matching order, producing one row per order. EXISTS only asks whether any order matches and returns the customer once.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "c", label: "Ann", sub: "1 customer", shape: "db" },
              { id: "join", label: "JOIN orders", sub: "Ann+10, Ann+11, Ann+12", tone: "warning" },
              { id: "ex", label: "WHERE EXISTS", sub: "Ann (stops at first match)", tone: "result" },
            ],
            edges: [
              { from: "c", to: "join", label: "3 rows" },
              { from: "c", to: "ex", label: "1 row" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The printed query on a 3-customer, 4-order table",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id int, name text);\nCREATE TABLE orders (order_id int, customer_id int);\nINSERT INTO customers VALUES (1, 'Ann'), (2, 'Bob'), (3, 'Cy');\nINSERT INTO orders VALUES (10, 1), (11, 1), (12, 1), (13, 2);",
            code: "SELECT\n  (SELECT COUNT(*) FROM customers c JOIN orders o ON o.customer_id = c.customer_id) AS join_rows,\n  (SELECT COUNT(*) FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)) AS exists_rows;",
            run: "pglite",
            output: { kind: "table", columns: ["join_rows", "exists_rows"], rows: [["4", "2"]] },
            walkthrough: [
              { lines: [2, 2], md: "The join returns **one row per order**: 4." },
              { lines: [3, 3], md: "`EXISTS` returns **one row per customer** with an order: Ann and Bob, 2. On Northwind the printed sheet runs the same query against the full tables." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "Adding `DISTINCT` to a join to fix duplicates usually means you wanted `EXISTS`." },
      ],
    },
    {
      id: "in-vs-exists",
      heading: "IN vs EXISTS",
      kicker: "5",
      tone: "warning",
      covers: ["IN vs EXISTS"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "IN (subquery)" }, { title: "EXISTS" }],
          rows: [
            { label: "Compares", cells: ["a value against a list", "whether a correlated row exists"] },
            { label: "NULLs in the list", cells: ["`NOT IN` returns no rows", "`NOT EXISTS` is NULL-safe"], verdict: "bad" },
            { label: "Multi-column match", cells: ["`(a, b) IN (SELECT …)`", "any condition"] },
            { label: "Performance in PostgreSQL", cells: ["`IN` and `EXISTS` both become semi-joins", "same"] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why one NULL empties NOT IN",
            desc: "x NOT IN (1, 2, NULL) means x <> 1 AND x <> 2 AND x <> NULL. The last test is unknown, so the whole condition is never true.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "9 NOT IN (1, 2, NULL)", tone: "warning" },
              { id: "x", label: "9 <> 1 AND 9 <> 2 AND 9 <> NULL", sub: "true AND true AND unknown" },
              { id: "r", label: "unknown: row dropped", tone: "warning", shape: "pill" },
            ],
            edges: [{ from: "q", to: "x" }, { from: "x", to: "r" }],
          },
        },
        {
          type: "code", lang: "sql",
          code: "SELECT\n  (SELECT COUNT(*) FROM employees WHERE employee_id NOT IN (SELECT employee_id FROM orders)) AS not_in_rows,\n  (SELECT COUNT(*) FROM employees e WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.employee_id = e.employee_id)) AS not_exists_rows;",
          caption: "Northwind query, not executed for this sheet.",
        },
        { type: "callout", tone: "warning", title: "As printed", md: "`orders.employee_id` contains one NULL, so `NOT IN` returns 0 rows whatever the data. `NOT EXISTS` gives the true answer." },
      ],
    },
    {
      id: "cte-vs-subquery",
      heading: "CTE vs subquery",
      kicker: "6",
      tone: "result",
      covers: ["CTE vs subquery"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "CTE (`WITH`)" }, { title: "Subquery" }],
          rows: [
            { label: "Readability", cells: ["named steps, top to bottom", "nested, inside out"] },
            { label: "Reuse in one query", cells: ["reference several times", "repeat the text"] },
            { label: "Recursion", cells: ["`WITH RECURSIVE`", "not possible"] },
            { label: "Performance in PostgreSQL 12+", cells: ["inlined unless referenced twice or `MATERIALIZED`", "inlined"] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One CTE, read twice",
            desc: "customer_orders counts orders per customer. The main query reads it once for the rows and once inside the scalar subquery that finds the maximum count.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "o", label: "orders", shape: "db" },
              { id: "co", label: "customer_orders", sub: "COUNT(*) per customer", tone: "definition" },
              { id: "max", label: "(SELECT MAX(n) ...)", sub: "second reference" },
              { id: "main", label: "WHERE n = max", tone: "result" },
            ],
            edges: [
              { from: "o", to: "co" },
              { from: "co", to: "main", label: "rows" },
              { from: "co", to: "max", label: "reused" },
              { from: "max", to: "main" },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "WITH customer_orders AS (\n  SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id\n)\nSELECT * FROM customer_orders\nWHERE n = (SELECT MAX(n) FROM customer_orders);",
          annotations: [{ line: 5, note: "Referenced twice: materialized once in PostgreSQL 12+." }],
        },
        { type: "margin", tone: "advanced", md: "Before PostgreSQL 12 every CTE was materialized, which could block optimizations." },
      ],
    },
    {
      id: "delete-truncate-drop",
      heading: "DELETE vs TRUNCATE vs DROP",
      kicker: "7",
      tone: "warning",
      layout: "wide",
      covers: ["DELETE vs TRUNCATE vs DROP"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "DELETE" }, { title: "TRUNCATE" }, { title: "DROP" }],
          rows: [
            { label: "Removes", cells: ["chosen rows (`WHERE`)", "all rows", "the table itself"] },
            { label: "Structure kept", cells: ["yes", "yes", "no"] },
            { label: "Row triggers fire", cells: ["yes", "no", "no"] },
            { label: "Speed on large tables", cells: ["slow (row by row)", "fast", "fast"] },
            { label: "Rollback in PostgreSQL", cells: ["yes", "yes, inside a transaction", "yes, inside a transaction"] },
            { label: "Resets identity", cells: ["no", "with `RESTART IDENTITY`", "n/a"] },
          ],
        },
        {
          type: "code", lang: "sql",
          code: "CREATE TEMP TABLE scratch AS SELECT * FROM shippers;\nDELETE FROM scratch WHERE shipper_id = 1;\nTRUNCATE scratch;\nINSERT INTO scratch SELECT * FROM shippers WHERE shipper_id = 2;\nSELECT * FROM scratch;",
          caption: "Northwind script, not executed for this sheet: the last SELECT shows only shipper 2.",
          annotations: [
            { line: 2, note: "DELETE: one chosen row." },
            { line: 3, note: "TRUNCATE: all rows, table kept." },
            { line: 4, note: "So the table can be refilled." },
          ],
        },
        {
          type: "example",
          example: {
            title: "TRUNCATE is transactional in PostgreSQL",
            lang: "sql",
            setup: "CREATE TABLE scratch (shipper_id int, company_name text);\nINSERT INTO scratch VALUES (1, 'Speedy'), (2, 'United'), (3, 'Federal');",
            code: "BEGIN;\nTRUNCATE scratch;\nROLLBACK;\nSELECT COUNT(*) AS rows_after_rollback FROM scratch;",
            run: "pglite",
            output: { kind: "table", columns: ["rows_after_rollback"], rows: [["3"]] },
            walkthrough: [{ lines: [1, 4], md: "The TRUNCATE is undone by ROLLBACK: all 3 rows are back. Many other databases commit DDL implicitly." }],
          },
        },
      ],
    },
    {
      id: "count-forms",
      heading: "COUNT(*) vs COUNT(column)",
      kicker: "8",
      covers: ["COUNT(*) vs COUNT(column)"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "COUNT(*)" }, { title: "COUNT(col)" }, { title: "COUNT(DISTINCT col)" }],
          rows: [{ label: "Counts", cells: ["rows", "non-NULL values", "distinct non-NULL values"] }],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "shipped_date", "customer_id"], rows: [[1, "2024-01-05", "A"], [2, null, "A"], [3, "2024-01-09", "B"]] }],
          op: "COUNT(*), COUNT(shipped_date), COUNT(DISTINCT customer_id)",
          opLang: "sql",
          output: { type: "table", columns: ["all_orders", "shipped", "customers"], rows: [[3, 2, 2]] },
          caption: "Illustrative rows (not executed); the counting rules are exact.",
        },
        {
          type: "code", lang: "sql",
          code: "SELECT COUNT(*) AS all_orders,\n       COUNT(shipped_date) AS shipped,\n       COUNT(employee_id) AS with_employee,\n       COUNT(DISTINCT customer_id) AS customers\nFROM orders;",
        },
        { type: "margin", tone: "warning", md: "After a `LEFT JOIN`, count a column from the right table so unmatched rows count as 0." },
      ],
    },
    {
      id: "null-vs-zero",
      heading: "NULL vs zero",
      kicker: "9",
      tone: "warning",
      covers: ["NULL vs zero"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "NULL" }, { title: "0" }],
          rows: [
            { label: "Meaning", cells: ["unknown or missing", "a known value"] },
            { label: "`= NULL` / `= 0`", cells: ["never true (use `IS NULL`)", "normal comparison"] },
            { label: "In `SUM`/`AVG`", cells: ["ignored", "included"] },
            { label: "Arithmetic", cells: ["`NULL + 1` is NULL", "`0 + 1` is 1"] },
          ],
        },
        {
          type: "example",
          example: {
            title: "The printed query, run: AVG with and without COALESCE",
            lang: "sql",
            code: "SELECT AVG(x) AS avg_ignoring_null,\n       AVG(COALESCE(x, 0)) AS avg_null_as_zero\nFROM (VALUES (10), (NULL), (20)) AS t(x);",
            run: "pglite",
            output: { kind: "table", columns: ["avg_ignoring_null", "avg_null_as_zero"], rows: [["15.0000000000000000", "10.0000000000000000"]] },
            walkthrough: [
              { lines: [1, 1], md: "NULL ignored: (10 + 20) / 2 = 15." },
              { lines: [2, 2], md: "NULL as zero: (10 + 0 + 20) / 3 = 10. The printed sheet says the same." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "Choose deliberately whether a missing value means zero." },
      ],
    },
    {
      id: "rows-vs-range",
      heading: "ROWS vs RANGE frames",
      kicker: "10",
      tone: "advanced",
      layout: "wide",
      covers: ["ROWS vs RANGE frames"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "ROWS" }, { title: "RANGE" }],
          rows: [
            { label: "Frame measured in", cells: ["physical rows", "values of the `ORDER BY` key"] },
            { label: "Ties (peers)", cells: ["split row by row", "included together"] },
            { label: "`N PRECEDING`", cells: ["N rows", "key within N (number or interval, PostgreSQL 11+)"] },
            { label: "Default with `ORDER BY`", cells: ["", "`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`"] },
          ],
        },
        {
          type: "example",
          example: {
            title: "The printed query, run: running sums over 1, 2, 2, 3",
            lang: "sql",
            code: "SELECT x,\n       SUM(x) OVER (ORDER BY x ROWS  BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS rows_sum,\n       SUM(x) OVER (ORDER BY x RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS range_sum\nFROM (VALUES (1), (2), (2), (3)) AS t(x);",
            run: "pglite",
            output: { kind: "table", columns: ["x", "rows_sum", "range_sum"], rows: [["1", "1", "1"], ["2", "3", "5"], ["2", "5", "5"], ["3", "8", "8"]] },
            walkthrough: [
              { lines: [2, 2], md: "ROWS: 1, 3, 5, 8, one row at a time." },
              { lines: [3, 3], md: "RANGE: 1, 5, 5, 8, because the two 2s are **peers** and enter the frame together." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Rule of thumb", md: "Use `ROWS` for running totals unless you want ties grouped." },
      ],
    },
  ],
  takeaways: [
    "WHERE filters rows before GROUP BY; HAVING filters groups after and may use aggregates.",
    "UNION removes duplicates (extra sort or hash); UNION ALL keeps them and is free.",
    "ROW_NUMBER is unique; RANK leaves gaps after ties; DENSE_RANK does not.",
    "JOIN returns columns and duplicates outer rows; EXISTS returns each outer row once.",
    "NOT IN with a NULL in the list returns nothing; NOT EXISTS is NULL-safe.",
    "DELETE removes chosen rows, TRUNCATE all rows, DROP the table; all roll back in PostgreSQL.",
    "COUNT(*) counts rows, COUNT(col) non-NULL values; AVG ignores NULLs, so NULL is not zero.",
    "The default frame with ORDER BY is RANGE: peers are summed together; use ROWS for running totals.",
  ],
});
