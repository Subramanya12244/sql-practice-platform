import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/fundamentals/null-handling.md (/notes/null-handling). Converter TS3. */
const CO = "CREATE TABLE customers (customer_id text PRIMARY KEY);\nCREATE TABLE orders (order_id int, customer_id text, freight numeric(10,2));\nINSERT INTO customers VALUES ('ALFKI'), ('ANATR'), ('FISSA'), ('PARIS');\nINSERT INTO orders VALUES (1, 'ALFKI', 30.00), (2, 'ALFKI', 20.00), (3, 'ANATR', 10.50);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:null-handling",
  sourceHash: "6ac9c3fe7bfa",
  title: "NULL handling: the value that is not a value",
  summary: "What NULL means, how it behaves in comparisons, arithmetic, aggregates, grouping and sorting, and the tools that tame it: IS NULL, COALESCE, NULLIF, IS DISTINCT FROM and NOT EXISTS instead of NOT IN.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed HTS3 [minor] annotation: 'The only correct NULL test.' is now 'The standard NULL test: `= NULL` never matches.' (reviewer's exact text). Please re-check.", "Content: changes-requested [minor], 1 defect. syntax / code block (NULL toolkit), annotation line 1 | wrong: \"The only correct NULL test.\" | right: \"The standard NULL test: `= NULL` never matches.\" Reason: `IS NOT DISTINCT FROM NULL` is also a correct NULL test, and the note's own takeaway (\"compare NULL-safely with `IS DISTINCT FROM`\") and line 4 of the same block show it, so \"only\" is wrong. Everything else checked: side-by-side read of the 190-line source; all 8 printed fences verbatim; all 5 NW tables re-run by me on the full northwind.sql and identical: 10347 BONAP NULL; 100/85/99; six products with reorder_level 0 and NULL cover_ratio (every one of the 77 products has reorder_level 0, which the caption explains); NOT IN 0 vs NOT EXISTS 1; avg 5.65 days with 15 ignored rows. The zero-fill example carries a clear small-sample outputNote and its transform matches it; expression, aggregate and sort examples are gate-checked. NOT IN flow diagram is correct. How it works, Visual explanation, PostgreSQL specifics, 5 Common mistakes, Performance and 5 interview answers all present.","Visual: passed. Text evidence only: static JSON (3 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (11 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Limitation: the long transform op label (\"GROUP BY + COUNT(o.order_id) + COALESCE(SUM(o.freight), 0)\") wrapping at 390 px is not screenshot-confirmed; the DOM scan reports no overflow.", "HX2 re-check: line 1 annotation reads 'The standard NULL test: `= NULL` never matches.' and line 1 of the code is `col IS NULL / col IS NOT NULL`. Diff vs pre-fix: only that line and review. Vitest green; sql-note-03-fix-static/pdf.json clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: unknown, not zero",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "NULL is a **marker for an absent value**: unknown or missing. It is **not zero** and **not an empty string**. Any comparison or arithmetic with NULL yields NULL, except `IS [NOT] NULL`, `IS [NOT] DISTINCT FROM`, and a few functions such as `COALESCE` and `CONCAT`.",
        },
        {
          type: "mindmap",
          center: "NULL",
          branches: [
            { label: "Comparisons", tone: "warning", children: ["NULL = NULL is NULL", "WHERE drops it"] },
            { label: "Arithmetic", tone: "warning", children: ["1 + NULL is NULL", "'a' || NULL is NULL"] },
            { label: "Aggregates", tone: "definition", children: ["skip NULLs", "COUNT(*) counts rows", "SUM of no values is NULL"] },
            { label: "GROUP BY, DISTINCT", children: ["all NULLs: one group"] },
            { label: "Sorting", children: ["last in ASC", "first in DESC"] },
            { label: "Outer joins", tone: "advanced", children: ["create NULLs"] },
          ],
          caption: "Where NULL follows its own rules.",
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "NULLs explain many **wrong counts** and **missing rows**. Outer joins create NULLs, so this topic appears in almost every join and aggregation question.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: the printed table, re-run",
      kicker: "2",
      layout: "two-col",
      covers: ["How it works", "Visual explanation"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Expressions with NULL",
            lang: "sql",
            code: "SELECT NULL = NULL       AS null_eq_null,\n       NULL IS NULL      AS null_is_null,\n       5 + NULL          AS five_plus_null,\n       COALESCE(NULL, 0) AS coalesce_null_0,\n       NULLIF(0, 0)      AS nullif_0_0,\n       'a' || NULL       AS pipe_concat,\n       CONCAT('a', NULL) AS concat_fn;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 3], md: "Comparison and arithmetic with NULL give NULL; only `IS NULL` answers true." },
              { lines: [4, 5], md: "`COALESCE` picks the first non-NULL; `NULLIF(0, 0)` returns NULL because the two are equal." },
              { lines: [6, 7], md: "`||` propagates NULL; `CONCAT` skips it." },
            ],
            output: {
              kind: "table",
              columns: ["null_eq_null", "null_is_null", "five_plus_null", "coalesce_null_0", "nullif_0_0", "pipe_concat", "concat_fn"],
              rows: [[null, "true", null, "0", null, null, "a"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Aggregates and grouping with NULL",
            lang: "sql",
            setup: "CREATE TABLE t (v int);\nCREATE TABLE u (v int);\nINSERT INTO t VALUES (1), (NULL), (3);\nINSERT INTO u VALUES (NULL), (NULL);",
            code: "SELECT (SELECT COUNT(v) FROM t)  AS count_col_1_null_3,\n       (SELECT COUNT(*) FROM t)  AS count_star,\n       (SELECT SUM(v) FROM u)    AS sum_null_null,\n       (SELECT COUNT(*) FROM (SELECT DISTINCT v FROM u) d) AS distinct_groups;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 2], md: "`COUNT(col)` over (1, NULL, 3) is 2; `COUNT(*)` counts all 3 rows." },
              { lines: [3, 3], md: "`SUM` of zero non-NULL values is **NULL, not 0**." },
              { lines: [4, 4], md: "`DISTINCT` puts both NULLs in **one** group." },
            ],
            output: { kind: "table", columns: ["count_col_1_null_3", "count_star", "sum_null_null", "distinct_groups"], rows: [["2", "3", null, "1"]] },
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and simple examples",
      kicker: "3",
      covers: ["Syntax", "Simple examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "col IS NULL / col IS NOT NULL\nCOALESCE(a, b, c)        -- first non-NULL argument\nNULLIF(a, b)             -- NULL if a = b, else a\na IS DISTINCT FROM b     -- NULL-safe <>\nORDER BY col NULLS FIRST | NULLS LAST",
          caption: "The NULL toolkit, as printed.",
          annotations: [
            { line: 1, note: "The standard NULL test: `= NULL` never matches.", tone: "result" },
            { line: 2, note: "Defaults: first non-NULL argument." },
            { line: 3, note: "Safe division: turns a zero into NULL." },
            { line: 5, note: "Choose where NULLs sort." },
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id, customer_id, employee_id\nFROM orders\nWHERE employee_id IS NULL;",
          caption: "The one order without an employee. As printed.",
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["order_id", "customer_id", "employee_id"],
          rows: [["10347", "BONAP", null]],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id,\n       COALESCE(shipped_date::text, 'not shipped') AS shipped\nFROM orders\nORDER BY shipped_date DESC NULLS FIRST\nLIMIT 5;",
          caption: "Replace NULL for display. As printed.",
          annotations: [
            { line: 2, note: "Cast the date to text so both `COALESCE` arguments share a type." },
            { line: 4, note: "`DESC` already puts NULLs first; written out for clarity." },
          ],
        },
      ],
    },
    {
      id: "counting",
      heading: "Counting, and zero-filling after an outer join",
      kicker: "4",
      layout: "wide",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT COUNT(*)            AS all_orders,\n       COUNT(shipped_date) AS shipped_orders,\n       COUNT(employee_id)  AS orders_with_employee\nFROM orders;",
          caption: "`COUNT(*)` versus `COUNT(col)`. As printed.",
        },
        {
          type: "table",
          caption: "Re-run in PGlite on the site's Northwind data: 15 orders have no ship date and 1 has no employee.",
          columns: ["all_orders", "shipped_orders", "orders_with_employee"],
          rows: [["100", "85", "99"]],
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "After the `LEFT JOIN`: NULLs for customers with no orders",
              highlightRows: [3, 4],
              columns: ["customer_id", "order_id", "freight"],
              rows: [["ALFKI", "1", "30.00"], ["ALFKI", "2", "20.00"], ["ANATR", "3", "10.50"], ["FISSA", null, null], ["PARIS", null, null]],
            },
          ],
          op: "GROUP BY + COUNT(o.order_id) + COALESCE(SUM(o.freight), 0)",
          opLang: "sql",
          output: {
            type: "table",
            caption: "The printed query: 0, not blank",
            columns: ["customer_id", "orders", "total_freight"],
            rows: [["FISSA", "0", "0"], ["PARIS", "0", "0"], ["ANATR", "1", "10.50"], ["ALFKI", "2", "50.00"]],
          },
          caption: "Both tables re-run in PGlite on the 4-customer sample of the next example.",
        },
        {
          type: "example",
          example: {
            title: "The printed zero-fill query on a 4-customer sample",
            lang: "sql",
            setup: CO,
            code: "SELECT c.customer_id,\n       COUNT(o.order_id)              AS orders,\n       COALESCE(SUM(o.freight), 0)    AS total_freight\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.customer_id\nORDER BY orders, c.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "`COUNT(o.order_id)` skips the NULL order ids, so FISSA and PARIS get **0**. `COUNT(*)` would say 1." },
              { lines: [3, 3], md: "`SUM` over only NULLs is NULL; `COALESCE` turns it into 0." },
            ],
            outputNote: "The query is the printed one; the four customers and three orders are a small sample, not the Northwind tables.",
            output: {
              kind: "table",
              columns: ["customer_id", "orders", "total_freight"],
              rows: [["FISSA", "0", "0"], ["PARIS", "0", "0"], ["ANATR", "1", "10.50"], ["ALFKI", "2", "50.00"]],
            },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "NULLIF, the NOT IN trap and AVG",
      kicker: "5",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name,\n       units_in_stock,\n       reorder_level,\n       ROUND(units_in_stock::numeric / NULLIF(reorder_level, 0), 2) AS cover_ratio\nFROM products\nORDER BY product_id\nLIMIT 6;",
          caption: "Safe division with `NULLIF`: divide by NULL instead of zero. As printed.",
          annotations: [{ line: 4, note: "A `reorder_level` of 0 gives NULL, not a division-by-zero error.", tone: "result" }],
        },
        {
          type: "table",
          caption: "Re-run in PGlite on the site's Northwind data: these six products have `reorder_level` 0, so every ratio is NULL instead of an error, which is the case `NULLIF` exists for.",
          columns: ["product_name", "units_in_stock", "reorder_level", "cover_ratio"],
          rows: [
            ["Chai", "21", "0", null],
            ["Chang", "22", "0", null],
            ["Aniseed Syrup", "23", "0", null],
            ["Chef Anton's Cajun Seasoning", "24", "0", null],
            ["Chef Anton's Gumbo Mix", "25", "0", null],
            ["Grandma's Boysenberry Spread", "26", "0", null],
          ],
        },
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "Why NOT IN finds nothing",
            desc: "x NOT IN (a, NULL) expands to x <> a AND x <> NULL. The second comparison is NULL, so the AND is at best NULL and never TRUE. WHERE keeps no row.",
            direction: "right",
            nodes: [
              { id: "in", label: "x NOT IN (a, NULL)" },
              { id: "exp", label: "x <> a AND x <> NULL" },
              { id: "val", label: "TRUE/FALSE AND NULL", sub: "NULL or FALSE" },
              { id: "res", label: "never TRUE", sub: "no rows", tone: "warning" },
            ],
            edges: [{ from: "in", to: "exp", label: "means" }, { from: "exp", to: "val" }, { from: "val", to: "res" }],
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT\n  (SELECT COUNT(*) FROM employees e\n    WHERE e.employee_id NOT IN (SELECT employee_id FROM orders))         AS not_in_result,\n  (SELECT COUNT(*) FROM employees e\n    WHERE NOT EXISTS (SELECT 1 FROM orders o\n                      WHERE o.employee_id = e.employee_id))              AS not_exists_result;",
          caption: "The `NOT IN` trap. `orders.employee_id` contains one NULL. As printed.",
          annotations: [
            { line: 3, note: "The subquery returns a NULL, so this is never TRUE.", tone: "warning" },
            { line: 5, note: "`NOT EXISTS` tests each employee by a correlated match: NULLs do not matter.", tone: "result" },
          ],
        },
        {
          type: "table",
          caption: "Re-run in PGlite on the site's Northwind data: `NOT IN` finds 0 employees, `NOT EXISTS` finds the 1 employee with no orders.",
          columns: ["not_in_result", "not_exists_result"],
          rows: [["0", "1"]],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT ROUND(AVG(shipped_date - order_date), 2)                AS avg_days_shipped_only,\n       COUNT(*) FILTER (WHERE shipped_date IS NULL)             AS ignored_rows\nFROM orders;",
          caption: "`AVG` ignores NULLs, which may or may not be what you want. As printed.",
          annotations: [{ line: 1, note: "Date minus date is a number of days; unshipped orders give NULL and are skipped." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["avg_days_shipped_only", "ignored_rows"],
          rows: [["5.65", "15"]],
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real use",
      kicker: "6",
      layout: "two-col",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Default NULL position in a sort",
            lang: "sql",
            setup: "CREATE TABLE t (v int);\nINSERT INTO t VALUES (2), (NULL), (1);",
            code: "SELECT string_agg(COALESCE(v::text, 'NULL'), ', ' ORDER BY v)      AS asc_order,\n       string_agg(COALESCE(v::text, 'NULL'), ', ' ORDER BY v DESC) AS desc_order\nFROM t;",
            run: "pglite",
            walkthrough: [{ lines: [1, 2], md: "NULLs sort **last** in `ASC` and **first** in `DESC` by default." }],
            output: { kind: "table", columns: ["asc_order", "desc_order"], rows: [["1, 2, NULL", "NULL, 2, 1"]] },
          },
        },
        {
          type: "glossary",
          items: [
            { term: "CONCAT(), CONCAT_WS()", md: "Ignore NULLs; `||` does not." },
            { term: "UNIQUE and NULL", md: "A `UNIQUE` constraint allows **many NULLs** unless declared `NULLS NOT DISTINCT` (PostgreSQL 15+)." },
            { term: "NULL::type", md: "A typed NULL, useful in `UNION` and `CASE`." },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Optional attributes (phone, region, ship date).",
            "Reports that show 0 instead of blank for customers with no orders.",
            "Safe ratios and percentages with `NULLIF`.",
            "Change detection with `IS DISTINCT FROM`.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and performance",
      kicker: "7",
      covers: ["Common mistakes", "Performance"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Unsafe on NULLs",
            tone: "warning",
            blocks: [{ type: "code", lang: "sql", code: "WHERE e.employee_id NOT IN (SELECT employee_id FROM orders)" }],
          },
          right: {
            title: "Safe and usually faster",
            tone: "result",
            blocks: [{ type: "code", lang: "sql", code: "WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.employee_id = e.employee_id)" }],
          },
          verdict: "Prefer `NOT EXISTS` over `NOT IN` against a column that can hold NULLs.",
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "`WHERE col = NULL` or `<> NULL`.",
            "`COUNT(col)` when you meant to count rows.",
            "Forgetting `COALESCE(SUM(...), 0)` after a `LEFT JOIN`.",
            "`WHERE right_table.col = ...` after a `LEFT JOIN`: removes the NULL rows.",
          ],
        },
        {
          type: "callout",
          tone: "advanced",
          title: "Performance",
          md: "B-tree indexes **store NULLs**, so `IS NULL` can use an index. A **partial index** such as `WHERE shipped_date IS NULL` is ideal for \"open items\" queues.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "What is the difference between COUNT(*) and COUNT(column)?",
        "Why does NOT IN return no rows when the subquery has a NULL?",
        "What is the difference between COALESCE and NULLIF?",
        "How do you avoid division by zero?",
        "Does SUM over no rows return 0?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "COUNT(*) versus COUNT(column)?", md: "`COUNT(*)` counts rows. `COUNT(column)` counts rows where that column is **not NULL**." },
            {
              title: "Why does NOT IN return no rows with a NULL?",
              md: "`x NOT IN (a, NULL)` means `x <> a AND x <> NULL`; the second part is NULL, so the condition is never TRUE.",
            },
            {
              title: "COALESCE versus NULLIF?",
              md: "`COALESCE` returns the first non-NULL argument. `NULLIF(a, b)` returns NULL when `a = b`, otherwise `a`.",
            },
            { title: "How do you avoid division by zero?", md: "`x / NULLIF(y, 0)`, which returns NULL instead of raising an error." },
            { title: "Does SUM over no rows return 0?", md: "**No**, it returns NULL. Wrap it: `COALESCE(SUM(x), 0)`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "NULL is unknown; comparisons with it are NULL.",
    "Test with `IS NULL`; compare NULL-safely with `IS DISTINCT FROM`.",
    "Aggregates skip NULLs; `COUNT(*)` does not.",
    "`COALESCE` for defaults, `NULLIF` for safe division.",
    "Prefer `NOT EXISTS` over `NOT IN` for nullable columns.",
    "`LEFT JOIN` + `COALESCE(SUM(...), 0)` for zero-filled reports.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
