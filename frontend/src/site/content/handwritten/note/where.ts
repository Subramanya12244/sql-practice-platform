import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/fundamentals/where.md (/notes/where). Converter TS3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:where",
  sourceHash: "59ff67edd590",
  title: "WHERE: keep the rows that are TRUE",
  summary: "How WHERE filters individual rows before grouping, why FALSE and NULL are both dropped, how to write equality, ranges, lists, patterns, NULL checks and half-open date ranges, and how to keep filters index-friendly.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS3", notes: ["Content: passed. Side-by-side read of the 174-line source; all 9 printed fences verbatim (incl. the sql-syntax half-open range). All 4 NW tables re-run by me on the full northwind.sql and identical: unit_price > 50 (7 rows, Côte de Blaye 263.50 to Manjimup Dried Apples 53.00); first 60 days (9 orders from 1996-01-01; the two date ties, 10248/10332 and 10260/10344, follow PGlite's order since the printed query has no tie-breaker); 8 late shipments, days_late 9 down to 1 (matches the 8 late orders in note:logical-operators); top 5 above the average price. The printed two-row Visual explanation is re-run as a gate-checked example (IS NULL vs = NULL). The LEFT JOIN filtered-in-WHERE example (1 vs 3 rows), typed-literal/regex example are gate-checked. Annotations (syntax line 3; date range lines 1-2; line 4 of the 60-day query; line 4 of ILIKE, line 3 of IS NULL, line 4 of late shipments, line 3 of the subquery) all match. Flow and timeline diagrams correct. PostgreSQL specifics, 5 Common mistakes, Performance, 4 interview answers present.","Visual: passed. Text evidence only: static JSON (3 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (9 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Limitation: SVG label wrapping not screenshot-confirmed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: only TRUE survives",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`WHERE condition` evaluates a boolean expression **for each row** from `FROM`. Rows where it is `TRUE` are kept. Rows where it is `FALSE` **or `NULL`** are discarded.",
        },
        {
          type: "example",
          example: {
            title: "The printed two-row table, re-run",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id text, shipped_date date);\nINSERT INTO orders VALUES ('A', '2025-01-03'), ('B', NULL);",
            code: "SELECT order_id, shipped_date,\n       shipped_date IS NULL AS is_null_test,\n       shipped_date = NULL  AS eq_null_test\nFROM orders\nORDER BY order_id;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "`IS NULL` is true only for B: `WHERE shipped_date IS NULL` keeps B." },
              { lines: [3, 3], md: "`= NULL` is NULL for **every** row, so `WHERE shipped_date = NULL` keeps nothing." },
            ],
            output: {
              kind: "table",
              columns: ["order_id", "shipped_date", "is_null_test", "eq_null_test"],
              rows: [["A", "2025-01-03", "false", null], ["B", null, "true", null]],
            },
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", caption: "orders", columns: ["order_id", "shipped_date"], rows: [["A", "2025-01-03"], ["B", null]] }],
          op: "WHERE shipped_date IS NULL",
          opLang: "sql",
          output: { type: "table", caption: "kept: B only", columns: ["order_id", "shipped_date"], rows: [["B", null]] },
          caption: "Re-run in PGlite on the printed two rows.",
        },
        { type: "prose", md: "`WHERE` is the main tool for **narrowing data** before it is aggregated, sorted or returned." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: rows, before groups",
      kicker: "2",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "WHERE filters rows, HAVING groups",
            desc: "FROM and JOIN produce rows. WHERE filters those individual rows. GROUP BY then forms groups, and HAVING filters the groups. Because WHERE runs before grouping and before SELECT, it cannot use aggregates or select aliases.",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM / JOIN", sub: "rows" },
              { id: "where", label: "WHERE", sub: "one row at a time", tone: "definition" },
              { id: "group", label: "GROUP BY", sub: "forms groups" },
              { id: "having", label: "HAVING", sub: "filters groups" },
            ],
            edges: [{ from: "from", to: "where" }, { from: "where", to: "group" }, { from: "group", to: "having" }],
            notes: [{ target: "where", md: "No `SUM()` and no `SELECT` aliases here.", tone: "warning" }],
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "Correct filtering is the difference between a right and a wrong answer. Interviewers check **NULL handling**, **date ranges** and **`WHERE` versus `HAVING`**.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT columns\nFROM table_name\nWHERE condition [AND | OR condition ...];",
          caption: "As printed.",
          annotations: [{ line: 3, note: "Combine conditions with `AND` / `OR`; parenthesise when mixing." }],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples: equality and comparison",
      kicker: "3",
      layout: "two-col",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT company_name, city\nFROM customers\nWHERE country = 'France';",
          caption: "Equality. As printed.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > 50\nORDER BY unit_price DESC;",
          caption: "Numeric comparison. As printed.",
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["product_name", "unit_price"],
          rows: [
            ["Côte de Blaye", "263.50"],
            ["Thüringer Rostbratwurst", "123.79"],
            ["Mishi Kobe Niku", "97.00"],
            ["Sir Rodney's Marmalade", "81.00"],
            ["Carnarvon Tigers", "62.50"],
            ["Raclette Courdavault", "55.00"],
            ["Manjimup Dried Apples", "53.00"],
          ],
        },
      ],
    },
    {
      id: "ranges",
      heading: "Ranges, lists, patterns and NULL checks",
      kicker: "4",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "WHERE order_date >= DATE '2025-01-01'\n  AND order_date <  DATE '2025-02-01'",
          caption: "A half-open date range for one month, as printed.",
          annotations: [
            { line: 1, note: "Includes the first day from midnight." },
            { line: 2, note: "**Excludes** the next month's first instant.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "timeline",
            title: "Half-open range for January",
            desc: "A half-open range includes its start, 2025-01-01 at midnight, and every instant up to but not including 2025-02-01 at midnight. An order on 31 January at 18:30 is inside; one on 1 February at midnight is outside.",
            direction: "right",
            nodes: [
              { id: "start", label: "Jan 1 00:00", sub: ">= start: in", tone: "result" },
              { id: "late", label: "Jan 31 18:30", sub: "in", tone: "result" },
              { id: "end", label: "Feb 1 00:00", sub: "< end: out", tone: "warning" },
            ],
            edges: [{ from: "start", to: "late" }, { from: "late", to: "end" }],
            caption: "`BETWEEN '2025-01-01' AND '2025-01-31'` would miss the 18:30 order on the 31st.",
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id, order_date\nFROM orders\nWHERE order_date >= (SELECT MIN(order_date) FROM orders)\n  AND order_date <  (SELECT MIN(order_date) FROM orders) + 60\nORDER BY order_date;",
          caption: "The runnable version: the first 60 days of order history, whatever years the data covers. As printed.",
          annotations: [{ line: 4, note: "Date + integer = a date 60 days later; `<` keeps the range half-open." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["order_id", "order_date"],
          rows: [
            ["10248", "1996-01-01"],
            ["10332", "1996-01-01"],
            ["10308", "1996-01-05"],
            ["10284", "1996-01-09"],
            ["10260", "1996-01-13"],
            ["10344", "1996-01-13"],
            ["10320", "1996-01-17"],
            ["10296", "1996-01-21"],
            ["10272", "1996-01-25"],
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT company_name, country\nFROM customers\nWHERE country IN ('Spain', 'Italy', 'Portugal')\n  AND company_name ILIKE '%a%';",
          caption: "A list plus a case-insensitive pattern. As printed.",
          annotations: [{ line: 4, note: "Names containing \"a\" or \"A\"." }],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id, order_date, required_date\nFROM orders\nWHERE shipped_date IS NULL\nORDER BY order_date;",
          caption: "NULL check: orders not yet shipped. As printed.",
          annotations: [{ line: 3, note: "`IS NULL`, never `= NULL`.", tone: "result" }],
        },
      ],
    },
    {
      id: "advanced",
      heading: "Comparing columns and subquery results",
      kicker: "5",
      layout: "two-col",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id,\n       shipped_date - required_date AS days_late\nFROM orders\nWHERE shipped_date > required_date\nORDER BY days_late DESC;",
          caption: "Compare two columns of the same row: late shipments. As printed.",
          annotations: [{ line: 4, note: "Both columns come from the same row." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["order_id", "days_late"],
          rows: [["10340", "9"], ["10285", "8"], ["10329", "7"], ["10274", "6"], ["10263", "4"], ["10307", "3"], ["10252", "2"], ["10296", "1"]],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > (SELECT AVG(unit_price) FROM products)\nORDER BY unit_price DESC\nLIMIT 5;",
          caption: "Filter on a subquery result. As printed.",
          annotations: [{ line: 3, note: "The subquery returns one number: the average price." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["product_name", "unit_price"],
          rows: [
            ["Côte de Blaye", "263.50"],
            ["Thüringer Rostbratwurst", "123.79"],
            ["Mishi Kobe Niku", "97.00"],
            ["Sir Rodney's Marmalade", "81.00"],
            ["Carnarvon Tigers", "62.50"],
          ],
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
            title: "Typed date literals and regex matches",
            lang: "sql",
            code: "SELECT DATE '2025-01-01' = '2025-01-01'::date AS same_date,\n       'Spain' ~ '^S'                         AS regex_match,\n       'spain' ~ '^S'                         AS regex_case_sensitive,\n       'spain' ~* '^S'                        AS regex_case_insensitive;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "`DATE '...'` and `'...'::date` give the same typed value." },
              { lines: [2, 4], md: "`~` is a case-sensitive regex match; `~*` ignores case." },
            ],
            output: {
              kind: "table",
              columns: ["same_date", "regex_match", "regex_case_sensitive", "regex_case_insensitive"],
              rows: [["true", "true", "false", "true"]],
            },
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Reporting periods: `order_date >= start AND order_date < end`.",
            "Operational queues: `shipped_date IS NULL`.",
            "Search boxes: `ILIKE '%term%'` (PostgreSQL-specific).",
            "Safe updates and deletes: always test the `WHERE` with a `SELECT` first.",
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
          type: "example",
          example: {
            title: "A LEFT JOIN filtered in WHERE becomes an inner join",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text);\nCREATE TABLE orders (order_id int, customer_id text, freight numeric(10,2));\nINSERT INTO customers VALUES ('ALFKI'), ('ANATR'), ('FISSA');\nINSERT INTO orders VALUES (1, 'ALFKI', 30.00), (2, 'ANATR', 5.00);",
            code: "SELECT 'filter in WHERE' AS variant, COUNT(*) AS row_count\nFROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.freight > 20\nUNION ALL\nSELECT 'filter in ON', COUNT(*)\nFROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id AND o.freight > 20;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 3], md: "`WHERE o.freight > 20` is NULL for customers without a matching order, so they are dropped: only ALFKI is left." },
              { lines: [5, 6], md: "In `ON`, the filter only decides which orders match; all three customers stay." },
            ],
            output: { kind: "table", columns: ["variant", "row_count"], rows: [["filter in WHERE", "1"], ["filter in ON", "3"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "`WHERE col = NULL`: always NULL, returns no rows.",
            "`WHERE SUM(x) > 10`: aggregates belong in `HAVING`.",
            "`BETWEEN` on timestamps misses times after midnight on the last day.",
            "Mixing `AND`/`OR` without parentheses.",
          ],
        },
        {
          type: "compare",
          left: { title: "Hides the column", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE EXTRACT(YEAR FROM order_date) = 2025" }] },
          right: {
            title: "Index-friendly range",
            tone: "result",
            blocks: [{ type: "code", lang: "sql", code: "WHERE order_date >= DATE '2025-01-01' AND order_date < DATE '2026-01-01'" }],
          },
          verdict: "`column op constant` can use a B-tree index; a function around the column usually prevents it. A leading wildcard (`LIKE '%x'`) cannot use a plain B-tree index either.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "What is the difference between WHERE and HAVING?",
        "Why does WHERE col = NULL return nothing?",
        "How do you filter one calendar month correctly?",
        "Is WHERE evaluated before or after JOIN?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "WHERE versus HAVING?",
              md: "`WHERE` filters **rows before grouping** and cannot use aggregates. `HAVING` filters **groups after aggregation**.",
            },
            {
              title: "Why does WHERE col = NULL return nothing?",
              md: "Any comparison with NULL yields NULL (unknown), and `WHERE` keeps only TRUE rows. Use `IS NULL`.",
            },
            {
              title: "Filter one calendar month?",
              md: "A half-open range: `col >= '2025-01-01' AND col < '2025-02-01'`. Works for dates and timestamps and can use an index.",
            },
            {
              title: "WHERE before or after JOIN?",
              md: "Logically **after** `FROM`/`JOIN`. The planner may push filters down, but the result is the same for inner joins.",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`WHERE` keeps rows where the condition is TRUE; FALSE and NULL are dropped.",
    "Use `IS NULL` / `IS NOT NULL` for NULLs.",
    "No aggregates or `SELECT` aliases in `WHERE`.",
    "Prefer half-open date ranges.",
    "Keep the column bare to allow index use.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
