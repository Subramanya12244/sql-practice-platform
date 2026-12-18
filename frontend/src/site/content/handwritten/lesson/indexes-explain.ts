import { defineHandwrittenNote } from "../../../lib/dual/types";

/** 20,000 generated orders for 500 customers: big enough that the planner's choice shows. */
const ORDERS_20K =
  "CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date);\nINSERT INTO orders SELECT g, 'C' || lpad((g % 500)::text, 4, '0'), DATE '1996-01-01' + (g % 900) FROM generate_series(1, 20000) g;";
const CUSTOMERS_20K =
  "CREATE TABLE customers (customer_id int PRIMARY KEY, city text);\nINSERT INTO customers SELECT g, 'City' || (g % 2000) FROM generate_series(1, 20000) g;";

/** Handwritten counterpart of content/lessons/17-indexes-explain.md (/learn/indexes-explain). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:indexes-explain",
  sourceHash: "d3ad19b335f7",
  title: "Indexes and EXPLAIN: find rows without reading them all",
  summary: "An index is a separate sorted structure that lets the database find rows without scanning the whole table; EXPLAIN shows the plan the planner chose, and EXPLAIN ANALYZE actually runs the statement and adds real timings.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL2", notes: ["Content: passed. sourceHash matches; read side by side with lessons/17-indexes-explain.md in full; all 7 printed fences verbatim; plan-node list kept as a comparison. Both source issues handled: the site plan for ALFKI is printed (Index Scan using idx_orders_customer, cost 0.14..8.16, re-run identical), and the composite-order mistake shows the Seq Scan case plus a correct PG18 skip-scan margin (re-run: with 500 customers the plan is a Bitmap Index Scan on idx_orders_customer_date). PGlite gate re-ran 9 examples: match. pg_indexes on orders = idx_orders_customer, idx_orders_employee, orders_pkey (re-run). ~40 of 20,000 and 200 unshipped are arithmetically right.", "Visual: passed. Shared preview (port 4500), e2e/dual-qa-hl2.spec.ts at 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 overflow, switcher once, all figures drawn, 0 clipped or overlapping SVG text, 0 contrast failures, one h1, no heading skips; screenshots sampled. PDF (src/test/dualQaPdfHL2.test.ts): every section heading present, no text off the page, no blank pages, no overlaps; 10 pages."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Index · EXPLAIN", md: "An **index** is a separate **sorted** structure that lets the database find rows **without scanning the whole table**. `EXPLAIN` shows the **plan** the planner chose; `EXPLAIN ANALYZE` **actually runs** the query and adds real timings." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Two ways to answer WHERE customer_id = 'C0042'",
            desc: "Without a usable index the planner reads every row of the table and filters (Seq Scan). With an index on customer_id it looks the value up in the sorted index, which points straight at the matching rows (Index Scan or Bitmap Heap Scan). The planner picks whichever it estimates is cheaper.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "WHERE customer_id = …", shape: "pill" },
              { id: "seq", label: "Seq Scan", sub: "read all 20,000 rows", tone: "warning" },
              { id: "idx", label: "index lookup", sub: "sorted keys → row pointers", tone: "definition" },
              { id: "heap", label: "fetch those rows", sub: "≈ 40 of 20,000", shape: "db" },
              { id: "out", label: "matching rows", tone: "result" },
            ],
            edges: [
              { id: "e1", from: "q", to: "seq", label: "no index", style: "dashed" },
              { id: "e2", from: "q", to: "idx", label: "index on the column" },
              { id: "e3", from: "idx", to: "heap" },
              { id: "e4", from: "seq", to: "out", label: "filter each row" },
              { id: "e5", from: "heap", to: "out" },
            ],
          },
        },
        {
              type: "example",
              example: {
                title: "Plan without an index",
                lang: "sql",
                setup: ORDERS_20K + "\nANALYZE orders;",
                code: "EXPLAIN (COSTS OFF)\nSELECT * FROM orders WHERE customer_id = 'C0042';",
                run: "pglite",
                output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Seq Scan on orders"], ["  Filter: (customer_id = 'C0042'::text)"]] },
                walkthrough: [{ lines: [1, 1], md: "`COSTS OFF` hides the cost estimates so the plan shape is easy to read." }],
              },
        },
        {
              type: "example",
              example: {
                title: "Same query after CREATE INDEX",
                lang: "sql",
                setup: ORDERS_20K + "\nCREATE INDEX idx_orders_customer ON orders (customer_id);\nANALYZE orders;",
                code: "EXPLAIN (COSTS OFF)\nSELECT * FROM orders WHERE customer_id = 'C0042';",
                run: "pglite",
                output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Bitmap Heap Scan on orders"], ["  Recheck Cond: (customer_id = 'C0042'::text)"], ["  ->  Bitmap Index Scan on idx_orders_customer"], ["        Index Cond: (customer_id = 'C0042'::text)"]] },
                walkthrough: [{ lines: [2, 2], md: "Read the plan bottom-up: the index finds the ~40 matching rows, then only their pages are read." }],
              },
        },
        { type: "callout", tone: "definition", title: "Seq Scan vs index", md: "20,000 generated orders for 500 customers (real PGlite plans). The index turns a full read into a lookup." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "CREATE INDEX idx_name ON t (col);\nCREATE INDEX idx_name ON t (col1, col2);           -- composite\nCREATE INDEX idx_name ON t (col) WHERE cond;       -- partial\nCREATE UNIQUE INDEX idx_name ON t (col);\nCREATE INDEX idx_name ON t (lower(col));           -- expression\nDROP INDEX idx_name;\n\nEXPLAIN SELECT ...;\nEXPLAIN ANALYZE SELECT ...;",
          annotations: [
            { line: 2, note: "Sorted by `col1`, then `col2` within each `col1`." },
            { line: 3, note: "Only rows matching `cond` are indexed: smaller, for a frequent filter." },
            { line: 4, note: "Also rejects duplicate values." },
            { line: 5, note: "Indexes the computed value, for `WHERE lower(col) = ...`." },
            { line: 9, note: "Runs the statement for real." },
          ],
        },
        {
          type: "comparison",
          title: "Plan nodes to know",
          columns: [{ title: "What it does" }],
          rows: [
            { label: "`Seq Scan`", cells: ["read the whole table"] },
            { label: "`Index Scan` / `Index Only Scan`", cells: ["walk the index; Only = answer from the index alone"] },
            { label: "`Bitmap Heap Scan`", cells: ["collect matches from an index, then read their pages in order"] },
            { label: "`Nested Loop`, `Hash Join`, `Merge Join`", cells: ["the three join methods"] },
            { label: "`Sort`, `HashAggregate`", cells: ["sorting; grouping with a hash table"] },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**Index used for a lookup:** Northwind already has `idx_orders_customer`." },
        {
          type: "code", lang: "sql",
          code: "EXPLAIN SELECT * FROM orders WHERE customer_id = 'ALFKI';",
          annotations: [{ line: 1, note: "Plan only: the query is not run." }],
        },
        { type: "table", columns: ["QUERY PLAN"], rows: [["Index Scan using idx_orders_customer on orders  (cost=0.14..8.16 rows=1 width=926)"], ["  Index Cond: ((customer_id)::text = 'ALFKI'::text)"]], tone: "result", caption: "Re-run on this site's Northwind in PGlite (PostgreSQL 18.6). Here the planner chose the index." },
        { type: "margin", tone: "definition", md: "On a 100-row table the planner **may** still pick a `Seq Scan`: reading a few pages is cheaper than using the index. Indexes pay off as tables grow. The choice depends on table statistics, so your plan can differ." },
        { type: "prose", md: "**Composite index matching a filter and sort:**" },
        {
          type: "code", lang: "sql",
          code: "CREATE INDEX idx_orders_customer_date ON orders (customer_id, order_date DESC);",
          annotations: [{ line: 1, note: "Within one customer, entries are already in newest-first order." }],
        },
        {
          type: "example",
          example: {
            title: "Filter on the first column, sort on the second: no Sort node",
            lang: "sql",
            setup: ORDERS_20K + "\nCREATE INDEX idx_orders_customer_date ON orders (customer_id, order_date DESC);\nANALYZE orders;",
            code: "EXPLAIN (COSTS OFF)\nSELECT * FROM orders\nWHERE customer_id = 'C0042'\nORDER BY order_date DESC\nLIMIT 5;",
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Limit"], ["  ->  Index Scan using idx_orders_customer_date on orders"], ["        Index Cond: (customer_id = 'C0042'::text)"]] },
            walkthrough: [{ lines: [3, 5], md: "The index already returns C0042's orders newest first, so the first 5 entries are the answer." }],
          },
        },
        { type: "prose", md: "**Partial index for unshipped orders:**" },
        {
          type: "code", lang: "sql",
          code: "CREATE INDEX idx_orders_unshipped ON orders (order_date) WHERE shipped_date IS NULL;",
          annotations: [{ line: 1, note: "Only unshipped rows are indexed: tiny, and used by queries that also say `shipped_date IS NULL`." }],
        },
        {
          type: "example",
          example: {
            title: "A query that matches the partial index",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int PRIMARY KEY, order_date date, shipped_date date);\nINSERT INTO orders SELECT g, DATE '1996-01-01' + (g % 900), CASE WHEN g % 100 = 0 THEN NULL ELSE DATE '1996-01-05' + (g % 900) END FROM generate_series(1, 20000) g;\nCREATE INDEX idx_orders_unshipped ON orders (order_date) WHERE shipped_date IS NULL;\nANALYZE orders;",
            code: "EXPLAIN (COSTS OFF)\nSELECT order_id FROM orders\nWHERE shipped_date IS NULL AND order_date < DATE '1996-03-01';",
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Bitmap Heap Scan on orders"], ["  Recheck Cond: ((order_date < '1996-03-01'::date) AND (shipped_date IS NULL))"], ["  ->  Bitmap Index Scan on idx_orders_unshipped"], ["        Index Cond: (order_date < '1996-03-01'::date)"]] },
            walkthrough: [{ lines: [3, 3], md: "The query repeats the index's `WHERE shipped_date IS NULL`, so the planner may use it (200 of 20,000 rows are unshipped here)." }],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "4",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
              type: "example",
              example: {
                title: "lower(city) skips idx on city",
                lang: "sql",
                setup: CUSTOMERS_20K + "\nCREATE INDEX idx_customers_city ON customers (city);\nANALYZE customers;",
                code: "EXPLAIN (COSTS OFF)\nSELECT * FROM customers WHERE lower(city) = 'city42';",
                run: "pglite",
                output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Seq Scan on customers"], ["  Filter: (lower(city) = 'city42'::text)"]] },
                walkthrough: [{ lines: [2, 2], md: "The index stores `city`, not `lower(city)`: it cannot be used." }],
              },
        },
        {
              type: "example",
              example: {
                title: "Index on lower(city)",
                lang: "sql",
                setup: CUSTOMERS_20K + "\nCREATE INDEX idx_customers_lower_city ON customers (lower(city));\nANALYZE customers;",
                code: "EXPLAIN (COSTS OFF)\nSELECT * FROM customers WHERE lower(city) = 'city42';",
                run: "pglite",
                output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Bitmap Heap Scan on customers"], ["  Recheck Cond: (lower(city) = 'city42'::text)"], ["  ->  Bitmap Index Scan on idx_customers_lower_city"], ["        Index Cond: (lower(city) = 'city42'::text)"]] },
                walkthrough: [{ lines: [2, 2], md: "Same expression as the index: used." }],
              },
        },
        { type: "callout", tone: "definition", title: "Plain vs expression index", md: "Wrapping the indexed column in a function skips a plain index; create an expression index instead (20,000 generated customers, real PGlite plans)." },
        {
          type: "example",
          example: {
            title: "Composite (a, b): WHERE b alone, with many distinct a values",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date);\nINSERT INTO orders SELECT g, 'C' || lpad(g::text, 6, '0'), DATE '1996-01-01' + (g % 900) FROM generate_series(1, 20000) g;\nCREATE INDEX idx_orders_customer_date ON orders (customer_id, order_date DESC);\nANALYZE orders;",
            code: "EXPLAIN (COSTS OFF)\nSELECT * FROM orders WHERE order_date = DATE '1997-01-01';",
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Seq Scan on orders"], ["  Filter: (order_date = '1997-01-01'::date)"]] },
            walkthrough: [{ lines: [2, 2], md: "Order matters: entries are sorted by `customer_id` first, so dates are scattered across 20,000 customers and the index does not help." }],
          },
        },
        { type: "margin", tone: "advanced", md: "PostgreSQL 18 adds **skip scan**: when the leading column has **few** distinct values, `(a, b)` can serve `WHERE b = ?`. With 500 customers instead of 20,000, PGlite used `idx_orders_customer_date` for the same query (re-run). Still, design the column order for your filters." },
        { type: "callout", tone: "warning", title: "Write cost", md: "Too many indexes slow down every `INSERT`/`UPDATE`/`DELETE`: each index must be updated too." },
        {
              type: "example",
              example: {
                title: "No transaction",
                lang: "sql",
                setup: "CREATE TABLE order_lines (order_id int, qty int);\nINSERT INTO order_lines VALUES (1, 5), (1, 2), (2, 9);",
                code: "EXPLAIN ANALYZE DELETE FROM order_lines;\nSELECT COUNT(*) AS rows_left FROM order_lines;",
                run: "pglite",
                output: { kind: "table", columns: ["rows_left"], rows: [["0"]] },
                walkthrough: [{ lines: [1, 1], md: "The plan is shown **and** the 3 rows are gone." }],
              },
        },
        {
              type: "example",
              example: {
                title: "Rolled back",
                lang: "sql",
                setup: "CREATE TABLE order_lines (order_id int, qty int);\nINSERT INTO order_lines VALUES (1, 5), (1, 2), (2, 9);",
                code: "BEGIN;\nEXPLAIN ANALYZE DELETE FROM order_lines;\nROLLBACK;\nSELECT COUNT(*) AS rows_left FROM order_lines;",
                run: "pglite",
                output: { kind: "table", columns: ["rows_left"], rows: [["3"]] },
                walkthrough: [{ lines: [3, 3], md: "Real timings were measured; the delete is undone." }],
              },
        },
        { type: "callout", tone: "warning", title: "EXPLAIN ANALYZE runs DML", md: "`EXPLAIN ANALYZE` executes the statement, including DML. Wrap it in `BEGIN ... ROLLBACK` (see [Transactions](/learn/transactions))." },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's three practice prompts, each with its solution as printed in the lesson. Try them at [/learn/indexes-explain](/learn/indexes-explain) first." },
        { type: "steps", items: [{ title: "1. Index names and definitions on orders." }] },
        { type: "code", lang: "sql", code: "SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'orders' ORDER BY indexname;", caption: "Solution (from the lesson). Re-run: idx_orders_customer, idx_orders_employee, orders_pkey." },
        { type: "steps", items: [{ title: "2. An expression index on lower(company_name)." }] },
        { type: "code", lang: "sql", code: "CREATE INDEX idx_customers_lower_name ON customers (lower(company_name)); SELECT indexname FROM pg_indexes WHERE indexname = 'idx_customers_lower_name';", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "3. The plan for ALFKI's orders." }] },
        { type: "code", lang: "sql", code: "EXPLAIN SELECT * FROM orders WHERE customer_id = 'ALFKI';", caption: "Solution (from the lesson). Output as in section 3." },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [Customers from the same country](/questions/q66-customers-from-the-same-country), [Customers from the same city](/questions/q67-customers-from-the-same-city), [Latest order per customer](/questions/q147-latest-order-per-customer).",
            "**Concept guide:** [SQL order of execution](/concepts/sql-order-of-execution).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "An index is a sorted lookup structure; it trades write cost and space for fast reads.",
    "`EXPLAIN` = the plan; `EXPLAIN ANALYZE` = runs it (wrap DML in `BEGIN ... ROLLBACK`).",
    "`Seq Scan` reads everything; small tables often prefer it.",
    "A function on the column skips a plain index: use an expression index.",
    "Composite `(a, b)`: lead with the column you filter on.",
    "Partial indexes cover a frequent `WHERE`; every extra index slows writes.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
