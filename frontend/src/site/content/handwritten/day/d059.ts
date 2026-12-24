import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d059.md (Daily day 59). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d059",
  sourceHash: "f2b28bc43e49",
  title: "Day 59: Query optimisation: sargable predicates, fewer columns, safer subqueries",
  summary: "Optimise by measuring: read the plan, change one thing, measure again and prove the answer is unchanged; compare the bare column with constants so an index can be used (or add an expression index), list only the columns you need to allow index-only scans, prefer NULL-safe NOT EXISTS (an anti join) to NOT IN, and remember that the planner, not the written order, decides when inner-join filters run.",
  author: "TC08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX4", notes: ["lead: fixed NOT IN plan cell (usually a hashed subplan) per HTC08 [minor].", "Content: changes requested, one [minor] defect. Read side by side with d059.md in full: all 14 source fences verbatim, every ##/### heading covered. HTC08 re-ran in PGlite 0.5.10 on public/data/northwind.sql (each block in BEGIN..ROLLBACK): Examples 1 to 6 identical (Example 1 prints Disabled: true on this engine; 33 | 33; Example 4 Index Only Scan, and SELECT * on the same setup gives a plain Index Scan using idx_orders_customer_date). Converter claims confirmed: the NOT IN form plans as Seq Scan on customers with Filter NOT (ANY ... hashed SubPlan 1), and both forms return FISSA and PARIS (orders.customer_id has 0 NULLs). Sheet's own pglite examples re-run: expression index (Index Scan using people_lower_name_idx; Seq Scan + Filter with only a plain name index), one NULL empties NOT IN (0 | 2), WHERE vs ON on a LEFT JOIN (1 vs 3), BETWEEN on a timestamp (2 vs 3): identical. Revision solution (run none): 9 | 9 and Index Scan using orders_order_date_idx with the shown Index Cond, matches. Walkthrough ranges valid.", "[minor] subqueries / comparison 'Subquery forms and their plans', row `NOT IN (SELECT ...)`, cell 1 (Planned as) | \"`Seq Scan` with a hashed subplan in the filter; cannot become a join\" | \"usually a hashed subplan in the filter of a `Seq Scan`; the planner cannot turn it into a join\". Why: d059.md:27 says NOT IN is 'usually planned as a hashed subplan'; PostgreSQL uses a plain (non-hashed) SubPlan when the subquery result is not expected to fit in memory, so the unqualified cell states the plan more generally than the source supports.", "Visual (text evidence only): passed. Static JSON: 4 drawn, 0 broken, 0 long label lines, 0 crowded. PDF JSON: 14 pages, 16 sections, 0 missing headings, 0 missing code lines, 0 out-of-page, 0 overlaps, 0 blank. Diagram specs read: the optimisation loop's 'no: a bug' edge returns to 'change one thing'; sargable diagram edges agree with labels; Example 6 diagram puts the Germany filter on the scan below the Nested Loop as in the plan. Tones match content.", "Limitation: the lead's DOM scan JSON (qa/tn/daily-common-08-visual-desktop.json and -visual-mobile.json) did not exist when this review ended, so overflow, clipping, contrast and console errors at 390 and 1280 px were not checked. No screenshots.", "HX4 re-check: passed. Diff vs pre-fix copy: only the NOT IN plan cell and review. New cell equals the reviewer's right text and the source ('usually planned as a hashed subplan'). Re-ran EXPLAIN on public/data/northwind.sql in PGlite 0.5.10 (PostgreSQL 18.6): Seq Scan on customers c, Filter: NOT (ANY ... (hashed SubPlan 1).col1), so the Northwind plan still matches. Gates: handwrittenNotes day:d059 pass; dl-fix-8 static and PDF clean (0 broken/long/crowded; 0 missing/out-of-page/overlap/blank); DOM dl-fix-8 desktop 1280 and mobile 390 overflow 0, no clipped or overlapping SVG, light and dark."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Write **sargable** predicates, conditions that let the database use an index, and rewrite non-sargable ones.",
          "Avoid `SELECT *`: name only the columns you need, which also allows index-only scans.",
          "Rewrite subqueries (`NOT IN` to `NOT EXISTS`, `IN` to a join) and explain why the answers can differ.",
          "Explain that the written order of joins and filters is not the execution order; filter early where it reduces work.",
          "Measure a change with plans and row counts instead of guessing.",
        ] },
      ],
    },
    {
      id: "measure",
      heading: "Optimise by measuring, not by superstition",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Optimise by measuring, not by superstition"],
      blocks: [
        { type: "prose", md: "A query is slow for a reason you can find: it reads too many rows, sorts too much, joins poorly, or returns more data than needed." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The optimisation loop",
            desc: "Measure the current behaviour with the plan from day 58. Change one thing. Measure again. Check that the result is unchanged; if it changed, the rewrite is a bug and you go back. If it is unchanged and does less work, keep it.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "m1", label: "measure", sub: "plan, rows (day 58)", tone: "definition" },
              { id: "ch", label: "change one thing", sub: "a single rewrite" },
              { id: "m2", label: "measure again", sub: "plan, actual rows", tone: "definition" },
              { id: "ck", label: "same answer?", sub: "COUNT(*), SUM(key)", shape: "diamond", tone: "warning" },
              { id: "keep", label: "keep it", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "m1", to: "ch" },
              { from: "ch", to: "m2" },
              { from: "m2", to: "ck" },
              { from: "ck", to: "keep", label: "yes" },
              { from: "ck", to: "ch", label: "no: a bug", style: "dashed", tone: "warning" },
            ],
            caption: "A faster query that returns different rows is a bug.",
          },
        },
      ],
    },
    {
      id: "sargable",
      heading: "Sargable predicates",
      kicker: "3",
      layout: "wide",
      covers: ["Sargable predicates"],
      blocks: [
        { type: "callout", tone: "definition", title: "Sargable (Search ARGument ABLE)", md: "A condition the engine can answer with an index. A B-tree index (day 57) is sorted by the **raw column value**, so it answers \"column = constant\" or \"column between two constants\". Wrap the column in a function or expression and the sorted order is useless: the engine computes it for **every row**, a `Seq Scan` with a `Filter`." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where the computation sits",
            desc: "When the condition is a function of the column, such as EXTRACT of the year, PostgreSQL must compute it for every row, so it reads the whole table with a filter. When the column is bare and the constants carry the computation, as in a half-open date range, the sorted index can jump straight to the matching range through an Index Cond.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "f", label: "f(col) = x", sub: "function on column", tone: "warning" },
              { id: "seq", label: "Seq Scan + Filter", sub: "f() on every row", shape: "db", tone: "warning" },
              { id: "b", label: "col >= a AND col < b", sub: "bare column", tone: "result" },
              { id: "idx", label: "Index Cond", sub: "jump to the range", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "f", to: "seq", label: "index unusable" },
              { from: "b", to: "idx", label: "index usable" },
            ],
          },
        },
        { type: "comparison", title: "Non-sargable and the rewrite", columns: [{ title: "Non-sargable" }, { title: "Sargable" }], rows: [
          { label: "year", cells: ["`EXTRACT(YEAR FROM order_date) = 1997`", "`order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01'`"], verdict: "good" },
          { label: "arithmetic", cells: ["`price * 1.2 > 100`", "`price > 100 / 1.2`"], verdict: "good" },
          { label: "date shift", cells: ["`order_date + 30 > CURRENT_DATE`", "move the 30 days to the constant side"] },
          { label: "case", cells: ["`lower(name) = 'ana'`", "an **expression index** on `lower(name)`, then the same condition"] },
          { label: "wildcard", cells: ["`LIKE '%market%'`: no plain B-tree", "`LIKE 'Mar%'` can use one in some configurations"] },
        ], note: "Use half-open ranges (`>= start AND < next_start`), not `BETWEEN` with an end-of-day time, so no rows are lost at the boundary." },
        {
          type: "example",
          example: {
            title: "An expression index makes lower(name) sargable",
            lang: "sql",
            setup: "CREATE TABLE people (id integer PRIMARY KEY, name text);\nINSERT INTO people SELECT g, 'Name' || g FROM generate_series(1, 5000) AS g;\nCREATE INDEX people_lower_name_idx ON people (lower(name));\nANALYZE people;",
            code: "EXPLAIN (COSTS OFF)\nSELECT id FROM people WHERE lower(name) = 'name42';",
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Index Scan using people_lower_name_idx on people"], ["  Index Cond: (lower(name) = 'name42'::text)"]] },
            walkthrough: [
              { lines: [1, 2], md: "The index stores `lower(name)`, so the function condition becomes an `Index Cond`. In a separate PGlite run with only a plain index on `name`, the same query gave `Seq Scan on people` with `Filter: (lower(name) = 'name42'::text)`." },
            ],
          },
        },
      ],
    },
    {
      id: "select-star",
      heading: "Avoid SELECT *",
      kicker: "4",
      layout: "two-col",
      covers: ["Avoid SELECT *"],
      blocks: [
        {
          type: "compare",
          left: { title: "SELECT *", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Every column, including wide text you do not use: more data to the client.",
            "More memory in sorts and hash tables.",
            "Fragile: a column added or reordered can break a downstream job.",
            "Blocks an **index-only scan**: the table must be visited.",
          ] }] },
          right: { title: "Named columns", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Only what the query needs.",
            "If an index holds every needed column, the database answers from the index alone (Example 4).",
            "Keep `SELECT *` for quick exploration only.",
          ] }] },
        },
      ],
    },
    {
      id: "subqueries",
      heading: "Rewriting subqueries",
      kicker: "5",
      layout: "wide",
      covers: ["Rewriting subqueries"],
      blocks: [
        { type: "comparison", title: "Subquery forms and their plans", columns: [{ title: "Planned as" }, { title: "NULL in the subquery" }], rows: [
          { label: "`NOT IN (SELECT ...)`", cells: ["usually a hashed subplan in the filter of a `Seq Scan`; the planner cannot turn it into a join", "condition unknown for every row: **no rows** (day 48)"], verdict: "bad" },
          { label: "`NOT EXISTS (...)`", cells: ["**anti join** (Example 5)", "no trap: correct"], verdict: "good" },
          { label: "`IN (SELECT ...)`, `EXISTS`", cells: ["**semi join**", "no trap"] },
          { label: "correlated subquery in `SELECT`", cells: ["runs once per outer row", "often replaceable by a join to a pre-aggregated table"] },
        ], note: "Modern planners convert many forms for you: check the plan before and after. Rewrites to `NOT EXISTS` are about **correctness first**." },
        {
          type: "example",
          example: {
            title: "One NULL empties NOT IN",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text PRIMARY KEY);\nCREATE TABLE orders (order_id integer PRIMARY KEY, customer_id text);\nINSERT INTO customers VALUES ('ANA'), ('BO'), ('CY');\nINSERT INTO orders VALUES (1, 'ANA'), (2, 'ANA'), (3, NULL);",
            code: "SELECT\n  (SELECT COUNT(*) FROM customers AS c\n   WHERE c.customer_id NOT IN (SELECT o.customer_id FROM orders AS o)) AS not_in_rows,\n  (SELECT COUNT(*) FROM customers AS c\n   WHERE NOT EXISTS (SELECT 1 FROM orders AS o\n                     WHERE o.customer_id = c.customer_id)) AS not_exists_rows;",
            run: "pglite",
            output: { kind: "table", columns: ["not_in_rows", "not_exists_rows"], rows: [[0, 2]] },
            walkthrough: [
              { lines: [2, 3], md: "Order 3 has a NULL customer: `'BO' NOT IN ('ANA', 'ANA', NULL)` is unknown, never true. No customer is returned." },
              { lines: [4, 6], md: "`NOT EXISTS` only asks whether a matching row exists: BO and CY have none, so 2." },
            ],
          },
        },
      ],
    },
    {
      id: "join-filter-order",
      heading: "Join and filter order",
      kicker: "6",
      layout: "wide",
      covers: ["Join and filter order"],
      blocks: [
        { type: "callout", tone: "definition", title: "Written order is not execution order", md: "The planner may reorder **inner** joins and applies each `WHERE` condition at the earliest place, usually the scan of its table, before the join (Example 6). Moving a condition into a \"filter first\" subquery normally changes nothing for inner joins." },
        { type: "comparison", title: "Two cases where placement matters", columns: [{ title: "What happens" }, { title: "Do this" }], rows: [
          { label: "Outer join", cells: ["a `WHERE` condition on the nullable side turns a `LEFT JOIN` into an inner join", "put it in `ON` to keep the preserved rows"] },
          { label: "Aggregation", cells: ["joining a large table first, then `GROUP BY`, can do much more work", "aggregate in a subquery first, then join, when there are few groups"] },
        ] },
        {
          type: "example",
          example: {
            title: "WHERE versus ON on the nullable side of a LEFT JOIN",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text PRIMARY KEY);\nCREATE TABLE orders (order_id integer PRIMARY KEY, customer_id text, freight numeric);\nINSERT INTO customers VALUES ('ANA'), ('BO'), ('CY');\nINSERT INTO orders VALUES (1, 'ANA', 120), (2, 'ANA', 10), (3, 'BO', 5);",
            code: "SELECT 'in WHERE' AS condition_in, COUNT(*) AS customer_rows\nFROM customers AS c LEFT JOIN orders AS o ON o.customer_id = c.customer_id\nWHERE o.freight > 100\nUNION ALL\nSELECT 'in ON', COUNT(*)\nFROM customers AS c LEFT JOIN orders AS o\n  ON o.customer_id = c.customer_id AND o.freight > 100;",
            run: "pglite",
            output: { kind: "table", columns: ["condition_in", "customer_rows"], rows: [["in WHERE", 1], ["in ON", 3]] },
            walkthrough: [
              { lines: [1, 3], md: "`WHERE o.freight > 100` is false for the small orders (10 and 5) and unknown for CY's NULL-extended row: only ANA's big order survives. An inner join in disguise." },
              { lines: [5, 7], md: "In `ON`, the condition only decides which orders match: all 3 customers stay, BO and CY with NULL order columns." },
            ],
          },
        },
      ],
    },
    {
      id: "measuring",
      heading: "Measuring changes",
      kicker: "7",
      layout: "two-col",
      covers: ["Measuring changes"],
      blocks: [
        { type: "steps", items: [
          { title: "Compare plans", md: "Node types, `Filter` and `Index Cond` lines." },
          { title: "Compare rows", md: "With `EXPLAIN (ANALYZE ...)`: `actual rows` and `Rows Removed by Filter`. Reading 100 rows to discard 67 means the scan was not selective." },
          { title: "Verify the answer", md: "`COUNT(*)` or a checksum such as `SUM` of a key column, before and after (Example 3)." },
          { title: "Time carefully", md: "One timing proves nothing: caches and other load change it. On real data volumes, time repeated runs." },
        ] },
        { type: "callout", tone: "tip", title: "Why this lesson prints no times", md: "Plans and counts are stable; timings are not." },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "8",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Believed", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Moving a condition, or a subquery instead of a join, \"makes it faster\" by itself: the planner decides on cost, so plans are often identical.",
            "`NOT IN` and `NOT EXISTS` are interchangeable: they differ when NULL is present.",
          ] }] },
          right: { title: "What really changes plans", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Sargable conditions and the right indexes.",
            "Fewer columns, and fewer rows early.",
            "On millions of rows, a function on the column versus a plain range is scanning everything versus reading a few pages: optimisation is not doing unneeded work.",
          ] }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "-- non-sargable           -- sargable rewrite\nWHERE EXTRACT(YEAR FROM d) = 1997        WHERE d >= DATE '1997-01-01' AND d < DATE '1998-01-01'\nWHERE lower(name) = 'ana'                 CREATE INDEX ON t (lower(name));  -- then same condition\nWHERE price * 1.2 > 100                   WHERE price > 100 / 1.2", caption: "Left column: the problem; right column: the fix." },
        { type: "code", lang: "sql", code: "-- NOT IN to NOT EXISTS\nSELECT ... FROM a WHERE NOT EXISTS (SELECT 1 FROM b WHERE b.key = a.key);" },
        { type: "table", columns: ["Technique", "Effect"], rows: [
          ["Compare the bare column with constants", "Allows index use"],
          ["Expression index `ON t (lower(col))`", "Makes a function condition sargable"],
          ["List needed columns", "Less data, possible index-only scan"],
          ["`NOT EXISTS` instead of `NOT IN`", "NULL-safe, anti join plan"],
          ["Half-open date range", "Index-friendly and boundary-safe"],
          ["`EXPLAIN (ANALYZE ...)` rows", "Compare actual rows and rows removed"],
        ] },
      ],
    },
    {
      id: "examples-1-3",
      heading: "Examples 1 to 3: the function, the rewrite, the proof",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: a function on the column blocks the index", "Example 2: the sargable rewrite", "Example 3: prove that the rewrite keeps the answer"],
      blocks: [
        { type: "code", lang: "sql", code: "CREATE INDEX idx_orders_date ON orders (order_date);\nSET LOCAL enable_seqscan = off;\nEXPLAIN (COSTS OFF)\nSELECT order_id FROM orders WHERE EXTRACT(YEAR FROM order_date) = 1997;", caption: "Example 1", annotations: [
          { line: 1, note: "index on the raw date" },
          { line: 2, note: "seq scans off for the demo (`SET LOCAL`, day 57)" },
        ] },
        { type: "code", lang: "text", code: "QUERY PLAN\nSeq Scan on orders\n  Disabled: true\n  Filter: (EXTRACT(year FROM order_date) = '1997'::numeric)", caption: "Output shown in the lesson. Even when forbidden, the index cannot be used.", annotations: [
          { line: 3, note: "newer PostgreSQL: the disabled scan was still chosen" },
          { line: 4, note: "the function runs on every row" },
        ] },
        { type: "code", lang: "sql", code: "CREATE INDEX idx_orders_date ON orders (order_date);\nSET LOCAL enable_seqscan = off;\nEXPLAIN (COSTS OFF)\nSELECT order_id\nFROM orders\nWHERE order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01';", caption: "Example 2: half-open range on the bare column." },
        { type: "code", lang: "text", code: "QUERY PLAN\nIndex Scan using idx_orders_date on orders\n  Index Cond: ((order_date >= '1997-01-01'::date) AND (order_date < '1998-01-01'::date))", caption: "Output shown in the lesson: the condition is now an `Index Cond`." },
        { type: "code", lang: "sql", code: "SELECT (SELECT COUNT(*) FROM orders WHERE EXTRACT(YEAR FROM order_date) = 1997) AS with_function,\n       (SELECT COUNT(*) FROM orders\n        WHERE order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01') AS with_range;", caption: "Example 3: one query returns both counts." },
        { type: "code", lang: "text", code: "with_function | with_range\n33 | 33", caption: "Output shown in the lesson: same answer, so the rewrite is safe." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["form", "plan node", "count"], rows: [["EXTRACT(YEAR ...) = 1997", "Seq Scan + Filter", 33]] }],
          op: "move the computation to the constants",
          opLang: "text",
          output: { type: "table", columns: ["form", "plan node", "count"], rows: [["d >= 1997-01-01 AND d < 1998-01-01", "Index Scan", 33]], highlightCols: [1] },
          caption: "Examples 1 to 3 in one picture: the plan changes, the answer does not.",
        },
      ],
    },
    {
      id: "examples-4-6",
      heading: "Examples 4 to 6: index-only scan, anti join, pushed-down filter",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 4: naming columns allows an index-only scan", "Example 5: NOT EXISTS is planned as an anti join", "Example 6: a filter written after the join is applied at the scan"],
      blocks: [
        { type: "code", lang: "sql", code: "CREATE INDEX idx_orders_customer_date ON orders (customer_id, order_date);\nSET LOCAL enable_seqscan = off;\nEXPLAIN (COSTS OFF)\nSELECT customer_id, order_date FROM orders WHERE customer_id = 'ALFKI';", caption: "Example 4", annotations: [
          { line: 1, note: "composite index holds both columns" },
          { line: 4, note: "needs only those two columns" },
        ] },
        { type: "code", lang: "text", code: "QUERY PLAN\nIndex Only Scan using idx_orders_customer_date on orders\n  Index Cond: (customer_id = 'ALFKI'::text)", caption: "Output shown in the lesson. With `SELECT *` on the same setup the node is a plain `Index Scan` that visits the table (re-run in PGlite here)." },
        { type: "code", lang: "sql", code: "EXPLAIN (COSTS OFF)\nSELECT c.customer_id\nFROM customers AS c\nWHERE NOT EXISTS (SELECT 1 FROM orders AS o WHERE o.customer_id = c.customer_id);", caption: "Example 5: customers with no orders." },
        { type: "code", lang: "text", code: "QUERY PLAN\nHash Anti Join\n  Hash Cond: ((c.customer_id)::text = (o.customer_id)::text)\n  ->  Seq Scan on customers c\n  ->  Hash\n        ->  Seq Scan on orders o", caption: "Output shown in the lesson. An anti join keeps the **unmatched** rows. Both forms return the same two customers here (`orders.customer_id` has no NULLs); only `NOT EXISTS` stays correct if that changes." },
        { type: "code", lang: "sql", code: "EXPLAIN (COSTS OFF)\nSELECT o.order_id, c.company_name\nFROM orders AS o\nJOIN customers AS c ON c.customer_id = o.customer_id\nWHERE o.ship_country = 'Germany';", caption: "Example 6: `WHERE` written after the join." },
        { type: "code", lang: "text", code: "QUERY PLAN\nNested Loop\n  ->  Seq Scan on orders o\n        Filter: ((ship_country)::text = 'Germany'::text)\n  ->  Index Scan using customers_pkey on customers c\n        Index Cond: ((customer_id)::text = (o.customer_id)::text)", caption: "Output shown in the lesson.", annotations: [
          { line: 4, note: "the filter sits on the scan, **below** the join" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Example 6: written vs run",
            desc: "In the text the WHERE condition comes after the JOIN. In the plan the Germany filter is applied at the Seq Scan of orders first; only the surviving orders reach the Nested Loop, which looks up each customer through customers_pkey.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "scan", label: "Seq Scan orders o", sub: "Filter: Germany", shape: "db", tone: "highlight" },
              { id: "nl", label: "Nested Loop", tone: "definition" },
              { id: "ix", label: "Index Scan", sub: "customers_pkey", shape: "db" },
              { id: "out", label: "order_id, company_name", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "scan", to: "nl", label: "German orders" },
              { from: "ix", to: "nl", label: "one customer each" },
              { from: "nl", to: "out" },
            ],
            caption: "Hand-moving the filter into a subquery gains nothing for an inner join.",
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Optimisation at work", columns: [{ title: "Problem" }, { title: "Fix" }], rows: [
          { label: "Date filters in reports", cells: ["`EXTRACT` or `date_trunc` on the column", "half-open ranges (Examples 1, 2): the most common analytics optimisation, no schema change"] },
          { label: "Case-insensitive lookups", cells: ["`lower(email)` on a plain index: non-sargable", "an expression index on `lower(email)`; application queries unchanged"] },
          { label: "Narrow pipeline queries", cells: ["ETL jobs pulling every column", "select needed columns: less data, index-only scans (Example 4), safe when a column is added"] },
          { label: "Safe anti-joins", cells: ["\"customers who never ordered\"", "`NOT EXISTS` (Example 5): NULL-safe and efficient, the standard data-quality form"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "13",
      layout: "wide",
      covers: ["Daily review", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Common mistakes", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Wrapping an indexed column in `EXTRACT`, `lower`, `CAST` or arithmetic in `WHERE`.",
            "`BETWEEN '1997-01-01' AND '1997-12-31'` on a timestamp: loses the last day after midnight.",
            "`NOT IN (SELECT ...)` on a nullable column: empty result.",
            "Rewriting without checking that the row count is unchanged.",
            "Judging a query by a single timing.",
            "A `WHERE` condition on the nullable side of a `LEFT JOIN`.",
          ] }] },
          right: { title: "Instead", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Bare column against constants, or an expression index.",
            "`>= start AND < next_start`.",
            "`NOT EXISTS`.",
            "Compare `COUNT(*)` or `SUM(key)` before and after.",
            "Plans, actual rows, repeated timings.",
            "Put it in `ON`.",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "BETWEEN on a timestamp loses the last day",
            lang: "sql",
            setup: "CREATE TABLE events (id integer, happened_at timestamp);\nINSERT INTO events VALUES (1, '1997-03-10 09:00'), (2, '1997-12-31 00:00'), (3, '1997-12-31 18:30'), (4, '1998-01-01 00:00');",
            code: "SELECT\n  (SELECT COUNT(*) FROM events\n   WHERE happened_at BETWEEN '1997-01-01' AND '1997-12-31') AS with_between,\n  (SELECT COUNT(*) FROM events\n   WHERE happened_at >= '1997-01-01' AND happened_at < '1998-01-01') AS half_open;",
            run: "pglite",
            output: { kind: "table", columns: ["with_between", "half_open"], rows: [[2, 3]] },
            walkthrough: [
              { lines: [2, 3], md: "`'1997-12-31'` means midnight: the 18:30 event of that day is lost." },
              { lines: [4, 5], md: "The half-open range keeps all three 1997 events and excludes 1998." },
            ],
          },
        },
        { type: "glossary", items: [
          { term: "Sargable", md: "`col >= a AND col < b`; not sargable: `f(col) = x`" },
          { term: "Expression index", md: "`CREATE INDEX ON t (lower(col))`" },
          { term: "Anti join", md: "`NOT EXISTS`; list columns, not `*`" },
          { term: "Measure", md: "plan, `actual rows`, `Rows Removed by Filter`, and an answer check" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 60 preview",
      kicker: "14",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Rewrite", md: "`SELECT order_id FROM orders WHERE EXTRACT(MONTH FROM order_date) = 4 AND EXTRACT(YEAR FROM order_date) = 1996` as a sargable query for April 1996." },
          { title: "Prove", md: "One query that returns both counts." },
          { title: "Show", md: "`EXPLAIN (COSTS OFF)` after `CREATE INDEX` on `order_date` and `SET LOCAL enable_seqscan = off`: the rewrite uses the index." },
          { title: "Check", md: "Both counts equal `SELECT COUNT(*) FROM orders WHERE order_date >= DATE '1996-04-01' AND order_date < DATE '1996-05-01'`; the plan shows an `Index Cond` on `order_date`." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1) both counts\nSELECT\n  (SELECT COUNT(*) FROM orders\n   WHERE EXTRACT(MONTH FROM order_date) = 4\n     AND EXTRACT(YEAR FROM order_date) = 1996) AS with_function,\n  (SELECT COUNT(*) FROM orders\n   WHERE order_date >= DATE '1996-04-01'\n     AND order_date < DATE '1996-05-01') AS with_range;\n\n-- (2) the plan of the rewrite\nCREATE INDEX ON orders (order_date);\nSET LOCAL enable_seqscan = off;\nEXPLAIN (COSTS OFF)\nSELECT order_id FROM orders\nWHERE order_date >= DATE '1996-04-01' AND order_date < DATE '1996-05-01';",
            run: "none",
            output: { kind: "text", text: "(1) with_function | with_range\n    9 | 9\n(2) Index Scan using orders_order_date_idx on orders\n      Index Cond: ((order_date >= '1996-04-01'::date) AND (order_date < '1996-05-01'::date))" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Output of a PGlite run of these statements against the course's Northwind copy, inside a transaction that was rolled back (`SET LOCAL` needs one).",
            walkthrough: [
              { lines: [2, 8], md: "Both counts in one row: equal, so the rewrite is safe." },
              { lines: [11, 15], md: "Bare column against two constants: an `Index Cond` on `order_date`." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 60 (checkpoint)", md: "Transactions with `BEGIN`, `COMMIT` and `ROLLBACK`, ACID, views and materialised views, and a timed SQL checkpoint. Think: what should happen to a bank transfer if the system crashes after taking money from one account and before adding it to the other?" },
      ],
    },
  ],
  takeaways: [
    "Sargable conditions compare the bare column with constants; a function or expression on the column blocks a plain index.",
    "Fix non-sargable conditions: move the computation to the constant, use half-open ranges, or add an expression index.",
    "List only the columns you need: less data and possible index-only scans.",
    "`NOT EXISTS` is NULL-safe and planned as an anti join; `NOT IN` is not NULL-safe.",
    "The planner reorders inner joins and pushes filters down: the written order is not the execution order.",
    "Measure with plans, actual rows and counts, and verify the answer did not change.",
  ],
  omitted: [
    { heading: "Key takeaways", reason: "Carried over as the takeaways (quick revision) card at the end of the sheet." },
  ],
});
