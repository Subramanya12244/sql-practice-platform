import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data: Northwind-shaped tables (real column names) with generated rows, analysed so plans are stable. */
const NW = `CREATE TABLE customers (customer_id varchar(10) PRIMARY KEY, company_name text NOT NULL, country text);
CREATE TABLE products (product_id integer PRIMARY KEY, product_name text NOT NULL, category_id integer);
CREATE TABLE orders (order_id integer PRIMARY KEY, customer_id varchar(10) REFERENCES customers, order_date date);
CREATE TABLE order_details (order_id integer REFERENCES orders, product_id integer REFERENCES products,
  unit_price numeric(10,2) NOT NULL, quantity integer NOT NULL, discount real NOT NULL DEFAULT 0,
  PRIMARY KEY (order_id, product_id));
CREATE INDEX idx_orders_customer ON orders (customer_id);
INSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste', 'Germany'), ('ANATR', 'Ana Trujillo Emparedados', 'Mexico'),
  ('ANTON', 'Antonio Moreno Taqueria', 'Mexico'), ('BONAP', 'Bon app''', 'France'), ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Spain');
INSERT INTO products SELECT g, 'product ' || g, 1 + g % 8 FROM generate_series(1, 77) g;
-- 200 orders from four customers (FISSA never orders), July 1996 to mid 1998
INSERT INTO orders
SELECT 10247 + g, (ARRAY['ALFKI','ANATR','ANTON','BONAP'])[1 + g % 4], DATE '1996-07-04' + g * 4
FROM generate_series(1, 200) g;
-- three lines per order
INSERT INTO order_details
SELECT o.order_id, 1 + (o.order_id * 7 + k * 13) % 77, 10 + (o.order_id + k) % 30, 1 + (o.order_id + k) % 20,
       CASE WHEN k = 2 THEN 0.05 ELSE 0 END
FROM orders o, generate_series(0, 2) k;
ANALYZE;`;

const NW_DATE_IDX = `${NW}
CREATE INDEX idx_orders_order_date ON orders (order_date);
ANALYZE orders;`;

/** Handwritten counterpart of content/notes/advanced-sql/query-optimization.md (/notes/query-optimization). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:query-optimization",
  sourceHash: "4951a8957884",
  title: "Query optimization: find where the time goes",
  summary: "Reading PostgreSQL plans with EXPLAIN and EXPLAIN ANALYZE, comparing estimated with actual rows, the plan nodes to know, sargable filters, NOT EXISTS anti-joins, aggregating before joining, DISTINCT ON for top-1 per group, keyset pagination, and a checklist of fixes in order.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS1", notes: [
    "Content: passed. Converter correction checked: the printed 'NOT EXISTS ... planned as a Hash Anti Join' is labelled; on the sample the pinned plan is a Nested Loop Anti Join with index probes and the walkthrough says Hash Anti Join is typical for larger inputs. Plans are tied to the run: every output carries the 'Verified output · PGlite (PostgreSQL 18)' tag, the first walkthrough says costs depend on data, statistics and settings ('yours will differ'), titles say 'on this data', and ANALYZE examples use SUMMARY OFF / BUFFERS OFF (BUFFERS default-on since PG 18, correct). Extra re-run in PGlite 0.5.10: the keyset example's plan is `Limit -> Index Scan using orders_pkey, Index Cond: (order_id > 10400)`, so 'the primary-key index seeks straight to it' holds. Arithmetic: ALFKI 50 of 200 orders; 600 lines -> 200 totals. Checks: side-by-side read of content/notes/advanced-sql/query-optimization.md; all 10 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:query-optimization passed; walkthrough and annotation line refs counted.",
    "Visual: diagram specs read: the plan flow's edges follow the rows from the leaves to Limit (build/probe labels correct) and match the pinned COSTS OFF plan; the measure-compare-find-fix loop is conceptual. Static: 0 broken/long/crowded. PDF (re-run): 26 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule; long plan lines in output tables at 390 px are unverified at pixel level.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: measure, then give the planner a better option",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Query optimization", md: "**Reducing a query's cost (I/O, CPU, memory) without changing its result.** PostgreSQL's **cost-based planner** chooses scan methods, join methods and join order from table statistics; `EXPLAIN` shows the chosen plan. A correct query that takes 40 seconds is still a bug." },
        {
          type: "bullets", style: "check",
          items: [
            "Slow queries **block users, hold locks and burn cloud budget**.",
            "The same answer can cost **1000x more** written badly.",
            "Senior interviews ask you to **read a plan and explain a fix**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: a four-step loop",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Measure, compare, find, fix",
            desc: "Measure with EXPLAIN (ANALYZE, BUFFERS) to get real times and row counts per node. Compare estimated with actual rows; big gaps mean bad statistics or correlated predicates. Find the expensive node. Fix it with an index, a sargable rewrite, fewer rows earlier, ANALYZE or a data-model change. Then measure again.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "m", label: "1. measure", sub: "EXPLAIN (ANALYZE, ...)", tone: "definition" },
              { id: "c", label: "2. compare rows", sub: "estimated vs actual" },
              { id: "f", label: "3. find the node", sub: "where the time goes", tone: "warning" },
              { id: "x", label: "4. fix", sub: "index, rewrite, ANALYZE", tone: "result" },
            ],
            edges: [
              { from: "m", to: "c" },
              { from: "c", to: "f" },
              { from: "f", to: "x" },
              { from: "x", to: "m", label: "re-measure", style: "dashed" },
            ],
          },
        },
        {
          type: "bullets", style: "arrow",
          items: [
            "Expensive-node suspects: a **Seq Scan on a big table with a selective filter**, a **Nested Loop over many rows**, a **Sort spilling to disk**.",
            "Fixes: **index**, **sargable rewrite**, **reduce rows earlier**, `ANALYZE`, or **rethink the data model**.",
          ],
        },
        {
          type: "mindmap",
          center: "plan nodes to know",
          branches: [
            { label: "scans", tone: "definition", children: ["Seq Scan", "Index Scan", "Index Only Scan", "Bitmap Heap Scan"] },
            { label: "joins", tone: "result", children: ["Nested Loop", "Hash Join", "Merge Join"] },
            { label: "aggregates", tone: "advanced", children: ["HashAggregate", "GroupAggregate"] },
            { label: "others", children: ["Sort", "Limit"] },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: EXPLAIN and ANALYZE",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `EXPLAIN query;                               -- estimated plan only
EXPLAIN (ANALYZE, BUFFERS) query;            -- executes it, real timings
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) query;
ANALYZE table_name;                          -- refresh statistics`,
          caption: "As printed. Two different `ANALYZE`s: the `EXPLAIN` option runs the query; the statement refreshes statistics.",
          annotations: [
            { line: 1, note: "Does **not** run the query." },
            { line: 2, note: "**Runs** it: careful with writes.", tone: "warning" },
            { line: 3, note: "Machine-readable, same information." },
            { line: 4, note: "New statistics for the planner.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple examples: an estimated plan, a real one",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Estimated plan for a join with aggregation",
            lang: "sql",
            setup: NW,
            code: `EXPLAIN
SELECT c.country, COUNT(*) AS orders
FROM customers c
JOIN orders o ON o.customer_id = c.customer_id
GROUP BY c.country;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [
                ["HashAggregate  (cost=7.08..7.12 rows=4 width=15)"],
                ["  Group Key: c.country"],
                ["  ->  Hash Join  (cost=1.11..6.08 rows=200 width=7)"],
                ["        Hash Cond: ((o.customer_id)::text = (c.customer_id)::text)"],
                ["        ->  Seq Scan on orders o  (cost=0.00..4.00 rows=200 width=6)"],
                ["        ->  Hash  (cost=1.05..1.05 rows=5 width=13)"],
                ["              ->  Seq Scan on customers c  (cost=0.00..1.05 rows=5 width=13)"],
              ],
            },
            walkthrough: [
              { lines: [3, 4], md: "Read from the most indented lines up: scan customers into a **hash**, scan orders, probe the hash per order." },
              { lines: [5, 5], md: "Top node: group the joined rows by country. `rows=4` is the estimate. Costs depend on data, statistics and settings, so yours will differ." },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: `EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF)
SELECT * FROM orders WHERE customer_id = 'ALFKI';`,
          caption: "As printed. `EXPLAIN ANALYZE` actually runs the statement; for writes, wrap it in a transaction and roll back. Its output ends with planning and execution times, which change on every run, so the executed version below turns those lines off.",
        },
        {
          type: "example",
          example: {
            title: "A real plan, without the timing lines",
            lang: "sql",
            setup: NW,
            code: `EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
SELECT * FROM orders WHERE customer_id = 'ALFKI';`,
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Seq Scan on orders (actual rows=50.00 loops=1)"], ["  Filter: ((customer_id)::text = 'ALFKI'::text)"], ["  Rows Removed by Filter: 150"]] },
            walkthrough: [
              { lines: [1, 1], md: "`SUMMARY OFF` drops the planning/execution times; `BUFFERS OFF` drops the buffer counts (on by default with `ANALYZE` since PostgreSQL 18)." },
              { lines: [2, 2], md: "ALFKI has 50 of 200 orders: a quarter of the table, so a Seq Scan is reasonable even though `customer_id` is indexed." },
            ],
          },
        },
      ],
    },
    {
      id: "intermediate-sargable",
      heading: "Intermediate: sargable filters",
      kicker: "5",
      layout: "wide",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Non-sargable: function on the column",
            lang: "sql",
            setup: NW,
            code: `SELECT COUNT(*) FROM orders WHERE EXTRACT(YEAR FROM order_date) = 1997;`,
            run: "pglite",
            output: { kind: "table", columns: ["count"], rows: [["91"]] },
            walkthrough: [{ lines: [1, 1], md: "Every row's year must be computed before comparing." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Sargable: range on the raw column",
            lang: "sql",
            setup: NW,
            code: `SELECT COUNT(*) FROM orders
WHERE order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01';`,
            run: "pglite",
            output: { kind: "table", columns: ["count"], rows: [["91"]] },
            walkthrough: [{ lines: [2, 2], md: "The column stands alone: an index on `order_date` can seek to the range. Same answer, 91 orders." }],
          },
        },
        {
          type: "example",
          example: {
            title: "What the index can do with each (plans)",
            lang: "sql",
            setup: NW_DATE_IDX,
            code: `SET LOCAL enable_seqscan = off;   -- diagnosis only: show whether an index path exists
EXPLAIN (COSTS OFF) SELECT COUNT(*) FROM orders WHERE EXTRACT(YEAR FROM order_date) = 1997;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [["Aggregate"], ["  ->  Bitmap Heap Scan on orders"], ["        Filter: (EXTRACT(year FROM order_date) = '1997'::numeric)"], ["        ->  Bitmap Index Scan on idx_orders_order_date"]],
            },
            walkthrough: [
              { lines: [2, 2], md: "Forced off the Seq Scan, the planner reads the **whole** index: there is no `Index Cond`, only a `Filter` applied to every row." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Same diagnosis, sargable form",
            lang: "sql",
            setup: NW_DATE_IDX,
            code: `SET LOCAL enable_seqscan = off;   -- diagnosis only: show whether an index path exists
EXPLAIN (COSTS OFF) SELECT COUNT(*) FROM orders
WHERE order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01';`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [
                ["Aggregate"],
                ["  ->  Bitmap Heap Scan on orders"],
                ["        Recheck Cond: ((order_date >= '1997-01-01'::date) AND (order_date < '1998-01-01'::date))"],
                ["        ->  Bitmap Index Scan on idx_orders_order_date"],
                ["              Index Cond: ((order_date >= '1997-01-01'::date) AND (order_date < '1998-01-01'::date))"],
              ],
            },
            walkthrough: [{ lines: [3, 3], md: "Now the range is an **`Index Cond`**: the index itself narrows the rows." }],
          },
        },
      ],
    },
    {
      id: "intermediate-anti-join",
      heading: "Intermediate: anti-joins with NOT EXISTS",
      kicker: "6",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Customers without orders",
            lang: "sql",
            setup: NW,
            code: `SELECT c.customer_id
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id"], rows: [["FISSA"]] },
            walkthrough: [{ lines: [3, 3], md: "Keep a customer when **no** matching order exists. NULL-safe." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Its plan on this data",
            lang: "sql",
            setup: NW,
            code: `EXPLAIN (COSTS OFF)
SELECT c.customer_id
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [["Nested Loop Anti Join"], ["  ->  Seq Scan on customers c"], ["  ->  Index Only Scan using idx_orders_customer on orders o"], ["        Index Cond: (customer_id = (c.customer_id)::text)"]],
            },
            walkthrough: [
              { lines: [4, 4], md: "An **anti join** node. The source says Hash Anti Join; that is typical for larger inputs. With 5 customers and an index on `orders.customer_id`, the planner chose a **Nested Loop Anti Join** with index probes." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "NOT IN returns nothing once a NULL appears",
            lang: "sql",
            setup: `${NW}
INSERT INTO orders VALUES (99999, NULL, '1998-05-06');`,
            code: `SELECT 'NOT EXISTS' AS method, COUNT(*) AS customers_without_orders
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)
UNION ALL
SELECT 'NOT IN', COUNT(*)
FROM customers c
WHERE c.customer_id NOT IN (SELECT o.customer_id FROM orders o);`,
            run: "pglite",
            output: { kind: "table", columns: ["method", "customers_without_orders"], rows: [["NOT EXISTS", "1"], ["NOT IN", "0"]] },
            walkthrough: [
              { lines: [5, 7], md: "One order with a NULL `customer_id` (setup) makes every `NOT IN` test unknown, so **no** customer qualifies." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-examples",
      heading: "Advanced: aggregate early, top-1 per group, estimates",
      kicker: "7",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Aggregate before joining",
            lang: "sql",
            setup: NW,
            code: `WITH line_rev AS (
  SELECT order_id, SUM(unit_price * quantity * (1 - discount)) AS revenue
  FROM order_details
  GROUP BY order_id
)
SELECT o.customer_id, ROUND(SUM(l.revenue)::numeric, 2) AS revenue
FROM orders o
JOIN line_rev l ON l.order_id = o.order_id
GROUP BY o.customer_id
ORDER BY revenue DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "revenue"], rows: [["ANTON", "42062.00"], ["BONAP", "40492.50"], ["ALFKI", "39498.00"], ["ANATR", "37832.50"]] },
            walkthrough: [
              { lines: [1, 5], md: "600 order lines shrink to 200 per-order totals **before** the join." },
              { lines: [6, 9], md: "The join now handles one row per order, then groups per customer." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Top-1 per group with DISTINCT ON",
            lang: "sql",
            setup: NW,
            code: `CREATE INDEX idx_orders_cust_date ON orders (customer_id, order_date DESC);
SELECT DISTINCT ON (customer_id) customer_id, order_id, order_date
FROM orders
ORDER BY customer_id, order_date DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "order_id", "order_date"], rows: [["ALFKI", "10447", "1998-09-12"], ["ANATR", "10444", "1998-08-31"], ["ANTON", "10445", "1998-09-04"], ["BONAP", "10446", "1998-09-08"]] },
            walkthrough: [
              { lines: [1, 1], md: "Index in exactly the `ORDER BY` order." },
              { lines: [2, 4], md: "PostgreSQL's `DISTINCT ON` keeps the **first** row per `customer_id` in that order: the latest order." },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: `EXPLAIN (ANALYZE, FORMAT JSON, TIMING OFF)
SELECT p.category_id, SUM(od.quantity)
FROM order_details od JOIN products p ON p.product_id = od.product_id
GROUP BY p.category_id;`,
          caption: "As printed: look at `\"Plan Rows\"` (estimate) vs `\"Actual Rows\"` in each node. The JSON also carries planning and execution times that change per run, so the executed version below uses text format.",
        },
        {
          type: "example",
          example: {
            title: "Estimated vs actual rows, per node",
            lang: "sql",
            setup: NW,
            code: `EXPLAIN (ANALYZE, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
SELECT p.category_id, SUM(od.quantity)
FROM order_details od JOIN products p ON p.product_id = od.product_id
GROUP BY p.category_id;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [
                ["HashAggregate  (cost=17.40..17.48 rows=8 width=12) (actual rows=8.00 loops=1)"],
                ["  Group Key: p.category_id"],
                ["  Batches: 1  Memory Usage: 32kB"],
                ["  ->  Hash Join  (cost=2.73..14.40 rows=600 width=8) (actual rows=600.00 loops=1)"],
                ["        Hash Cond: (od.product_id = p.product_id)"],
                ["        ->  Seq Scan on order_details od  (cost=0.00..10.00 rows=600 width=8) (actual rows=600.00 loops=1)"],
                ["        ->  Hash  (cost=1.77..1.77 rows=77 width=8) (actual rows=77.00 loops=1)"],
                ["              Buckets: 1024  Batches: 1  Memory Usage: 7kB"],
                ["              ->  Seq Scan on products p  (cost=0.00..1.77 rows=77 width=8) (actual rows=77.00 loops=1)"],
              ],
            },
            walkthrough: [{ lines: [1, 4], md: "Each node shows `rows=` (estimate) next to `actual rows=`. Here they match exactly (fresh `ANALYZE`); a big gap is the signal to refresh or extend statistics." }],
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world scenarios and PostgreSQL specifics",
      kicker: "8",
      layout: "two-col",
      covers: ["Real-world scenarios", "PostgreSQL specifics"],
      blocks: [
        {
          type: "comparison",
          title: "Symptom to fix",
          rowHeader: "Scenario",
          columns: [{ title: "Fix" }],
          rows: [
            { label: "Dashboard timing out after 10x growth; plan shows Seq Scan + Sort", cells: ["add a **composite index**"] },
            { label: "Report mis-sized by stale stats after a bulk load", cells: ["run `ANALYZE`"] },
            { label: "Pagination with `OFFSET 100000`", cells: ["**keyset** pagination: `WHERE id > last_id ORDER BY id LIMIT 50`"] },
            { label: "ORM N+1 queries", cells: ["replace with **one join**"] },
          ],
        },
        {
          type: "example",
          example: {
            title: "Keyset pagination: seek, do not skip",
            lang: "sql",
            setup: NW,
            code: `SELECT order_id, order_date
FROM orders
WHERE order_id > 10400
ORDER BY order_id
LIMIT 3;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "order_date"], rows: [["10401", "1998-03-12"], ["10402", "1998-03-16"], ["10403", "1998-03-20"]] },
            walkthrough: [{ lines: [3, 5], md: "10400 is the last id of the previous page. The primary-key index seeks straight to it; nothing is produced and thrown away." }],
          },
        },
        {
          type: "bullets", style: "dot",
          items: [
            "Since PostgreSQL 12, non-recursive CTEs referenced once are **inlined**; use `MATERIALIZED` / `NOT MATERIALIZED` to force either way.",
            "`pg_stat_statements` (extension) ranks queries by total time; `auto_explain` logs plans of slow queries.",
            "`work_mem` controls in-memory sorts/hashes per node; spills show as \"external merge Disk\".",
            "**No query hints**: steer with indexes, statistics (`CREATE STATISTICS`) and rewrites. `enable_seqscan` and friends are for diagnosis only.",
          ],
        },
      ],
    },
    {
      id: "visual",
      heading: "Visual: read plans bottom-up",
      kicker: "9",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "code", lang: "text",
          code: `Read plans bottom-up (innermost first):

Limit
 └─ Sort  (key: revenue DESC)
     └─ HashAggregate  (group: customer_id)
         └─ Hash Join  (o.order_id = l.order_id)
             ├─ Seq Scan on orders o
             └─ Hash
                 └─ Subquery/Aggregate over order_details

Ask at each node: estimated rows ~ actual rows?  where is the time?`,
          caption: "As printed: the plan of the \"aggregate before joining\" query.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Rows flow from the leaves up",
            desc: "order_details is scanned and aggregated per order, then hashed. orders is scanned and probes the hash in the Hash Join. The joined rows are aggregated per customer, sorted by revenue descending, and Limit keeps the first five.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "sod", label: "Seq Scan", sub: "order_details", shape: "db" },
              { id: "agg1", label: "HashAggregate", sub: "per order_id" },
              { id: "h", label: "Hash", sub: "subquery l" },
              { id: "so", label: "Seq Scan", sub: "orders o", shape: "db" },
              { id: "hj", label: "Hash Join", sub: "o.order_id = l.order_id", tone: "definition" },
              { id: "agg2", label: "HashAggregate", sub: "per customer_id" },
              { id: "sort", label: "Sort", sub: "revenue DESC" },
              { id: "lim", label: "Limit", sub: "5 rows", tone: "result" },
            ],
            edges: [
              { from: "sod", to: "agg1" },
              { from: "agg1", to: "h" },
              { from: "h", to: "hj", label: "build" },
              { from: "so", to: "hj", label: "probe" },
              { from: "hj", to: "agg2" },
              { from: "agg2", to: "sort" },
              { from: "sort", to: "lim" },
            ],
            caption: "Nodes from the PGlite plan below. Arrows follow the rows, from the innermost nodes to the top.",
          },
        },
        {
          type: "example",
          example: {
            title: "The plan behind the drawing",
            lang: "sql",
            setup: NW,
            code: `EXPLAIN (COSTS OFF)
WITH line_rev AS (
  SELECT order_id, SUM(unit_price * quantity * (1 - discount)) AS revenue
  FROM order_details
  GROUP BY order_id
)
SELECT o.customer_id, ROUND(SUM(l.revenue)::numeric, 2) AS revenue
FROM orders o
JOIN line_rev l ON l.order_id = o.order_id
GROUP BY o.customer_id
ORDER BY revenue DESC
LIMIT 5;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [
                ["Limit"],
                ["  ->  Sort"],
                ["        Sort Key: (round((sum(l.revenue))::numeric, 2)) DESC"],
                ["        ->  HashAggregate"],
                ["              Group Key: o.customer_id"],
                ["              ->  Hash Join"],
                ["                    Hash Cond: (o.order_id = l.order_id)"],
                ["                    ->  Seq Scan on orders o"],
                ["                    ->  Hash"],
                ["                          ->  Subquery Scan on l"],
                ["                                ->  HashAggregate"],
                ["                                      Group Key: order_details.order_id"],
                ["                                      ->  Seq Scan on order_details"],
              ],
            },
            walkthrough: [{ lines: [2, 6], md: "The CTE is used once, so it is inlined, then planned as a `Subquery Scan` over a `HashAggregate`: the same shape as the printed tree." }],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "10",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Optimising from `EXPLAIN` **without `ANALYZE`**, trusting estimates blindly.",
            "Running `EXPLAIN ANALYZE` on a `DELETE` **outside a transaction**: it really deletes.",
            "`SELECT *` pulling wide rows and **preventing index-only scans**.",
            "**Functions or casts** on indexed columns in `WHERE`.",
            "`OR` across different columns where a `UNION` of two indexed queries would be faster. `UNION ALL` is faster still but returns a row twice when it matches both conditions: use it only when the branches cannot overlap.",
            "Treating a plan from a **100-row table** as representative of production.",
          ],
        },
        {
          type: "compare",
          left: { title: "Deletes for real", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "EXPLAIN ANALYZE DELETE FROM orders WHERE order_id = 10248;" }] },
          right: { title: "Measured, then undone", tone: "result", blocks: [{ type: "bullets", style: "number", items: ["`BEGIN;`", "`EXPLAIN ANALYZE DELETE ...;`", "`ROLLBACK;`"] }] },
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance: the checklist, in order",
      kicker: "11",
      covers: ["Performance"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Return fewer rows and columns" },
            { title: "Make filters sargable", md: "Match indexes to `WHERE` + `ORDER BY`." },
            { title: "Keep statistics fresh", md: "`ANALYZE`; raise targets for skewed columns." },
            { title: "Prefer EXISTS / NOT EXISTS", md: "For semi- and anti-joins." },
            { title: "Pre-aggregate before joining", md: "Especially large fact tables." },
            { title: "Consider materialized views", md: "For heavy repeated reports.", tone: "advanced" },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "12",
      covers: [
        "Interview questions",
        "How do you troubleshoot a slow query?",
        "What is a sargable predicate?",
        "Hash Join vs Nested Loop vs Merge Join?",
        "Why is OFFSET pagination slow?",
        "EXISTS or IN?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How do you troubleshoot a slow query?", md: "Get the real plan with `EXPLAIN (ANALYZE, BUFFERS)`, find the most expensive node, compare estimated and actual rows, then add or fix indexes, rewrite non-sargable predicates, or refresh statistics. **Re-measure.**" },
            { title: "What is a sargable predicate?", md: "One the engine can match against an index: **column on one side, constant/parameter on the other, no function on the column**. `d >= '1997-01-01'` is sargable; `EXTRACT(YEAR FROM d) = 1997` is not." },
            { title: "Why is OFFSET pagination slow?", md: "The engine must **produce and discard** all skipped rows. Keyset pagination seeks directly with an index." },
            { title: "EXISTS or IN?", md: "For positive checks PostgreSQL often plans both as a **semi-join**. For negation prefer `NOT EXISTS`, because `NOT IN` returns no rows if the subquery yields a NULL." },
          ],
        },
        {
          type: "comparison",
          title: "Hash Join vs Nested Loop vs Merge Join?",
          rowHeader: "Join method",
          columns: [{ title: "Good when" }],
          rows: [
            { label: "Nested Loop", cells: ["small outer input, index on the inner side"] },
            { label: "Hash Join", cells: ["large unsorted equi-joins; hashes the smaller input"] },
            { label: "Merge Join", cells: ["both inputs already sorted on the key"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Measure with `EXPLAIN (ANALYZE, BUFFERS)`; plan costs vary by environment.",
    "Estimated vs actual rows reveals bad statistics.",
    "Sargable filters + matching composite indexes.",
    "`NOT EXISTS` for anti-joins.",
    "Aggregate early, select only needed columns.",
    "Keyset pagination instead of large `OFFSET`.",
    "`ANALYZE` after bulk loads.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
