import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data: Northwind-shaped tables (real column names) with generated rows; two of Northwind's own indexes included. */
const NW = `CREATE TABLE customers (customer_id varchar(10) PRIMARY KEY, company_name text NOT NULL);
CREATE TABLE products (product_id integer PRIMARY KEY, product_name text NOT NULL);
CREATE TABLE orders (order_id integer PRIMARY KEY, customer_id varchar(10) REFERENCES customers,
  order_date date, shipped_date date);
CREATE TABLE order_details (order_id integer REFERENCES orders, product_id integer REFERENCES products,
  unit_price numeric(10,2), quantity integer, PRIMARY KEY (order_id, product_id));
CREATE INDEX idx_orders_customer ON orders (customer_id);
CREATE INDEX idx_order_details_product ON order_details (product_id);
INSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste'), ('ANATR', 'Ana Trujillo Emparedados'),
  ('ANTON', 'Antonio Moreno Taqueria'), ('HANAR', 'Hanari Carnes'), ('QUICK', 'QUICK-Stop');
INSERT INTO products SELECT g, 'product ' || g FROM generate_series(1, 20) g;
-- 100 orders, one a week from July 1996; every 10th one unshipped
INSERT INTO orders
SELECT 10247 + g, (ARRAY['ALFKI','ANATR','ANTON','HANAR','QUICK'])[1 + g % 5],
       DATE '1996-07-04' + g * 7,
       CASE WHEN g % 10 = 0 THEN NULL ELSE DATE '1996-07-04' + g * 7 + 5 END
FROM generate_series(1, 100) g;
-- three lines per order
INSERT INTO order_details
SELECT o.order_id, 1 + (o.order_id + k) % 20, 10 + k, 1 + k * 5
FROM orders o, generate_series(0, 2) k;`;

/** A Northwind-sized order_details (2,155 lines) for the covering-index and size examples. */
const OD_BIG = `CREATE TABLE order_details (order_id integer, product_id integer, unit_price numeric(10,2), quantity integer,
  discount real, PRIMARY KEY (order_id, product_id));
CREATE INDEX idx_order_details_product ON order_details (product_id);
-- 2,155 order lines, the size of the classic Northwind order_details (this site's copy has 250)
INSERT INTO order_details
SELECT 10248 + g / 3, 1 + g % 77, 10 + g % 40, 1 + g % 30, 0
FROM generate_series(0, 2154) g;`;

/** Handwritten counterpart of content/notes/advanced-sql/indexes.md (/notes/indexes). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:indexes",
  sourceHash: "1f50a1ad3a14",
  title: "Indexes: jump straight to the rows",
  summary: "What an index is, how a B-tree serves equality, ranges and sorting, the leftmost-prefix rule for composite indexes, partial, expression and covering (INCLUDE) indexes, reading EXPLAIN to see whether the planner used one, and why a sequential scan on a small table is correct.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX3", notes: ["lead: fixed HTS1 [minor] 1 (skip-scan example retitled 'Wrong order: the whole index is scanned' and walkthrough replaced with the reviewer's exact text) and [minor] 2 (OD_BIG comment now says the site's copy has 250). Please re-check.", 
    "Content: changes requested, 2 [minor] defects. Everything else verified: all 9 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:indexes passed (all PGlite outputs and pinned plans re-run); walkthrough and annotation line refs counted; Northwind's own idx_orders_customer / idx_order_details_product exist in frontend/public/data/northwind.sql:106,108; every plan carries the renderer's 'Verified output · PGlite (PostgreSQL 18)' tag and the text ties plans to the sample (100 orders, 'in this run').",
    "1. [minor] section `mistakes` / example 'Wrong order, PostgreSQL 18 skip scan' (indexes.ts:494, walkthrough :506) | title 'Wrong order, PostgreSQL 18 skip scan'; walkthrough 'PostgreSQL 18 can **skip** through the leading `order_date` values, so the index is usable, but it walks every date group. On PostgreSQL 16 this was not an option. Put the equality column first.' | title 'Wrong order: the whole index is scanned'; walkthrough 'With seq scans disabled the planner still uses the index, but `customer_id` is not the leading column, so it reads the whole index: `EXPLAIN ANALYZE` on this data shows `Index Searches: 1`, no skip scan, because every order has its own date. PostgreSQL 16 can do this full-index scan too; PostgreSQL 18 skip scan helps only when the leading column has few distinct values. Put the equality column first.' Evidence: PGlite 0.5.10 `EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF)` of the same setup gives `Index Scan using idx_orders_date_cust ... Index Searches: 1`; PostgreSQL docs (11.3, all versions) allow a B-tree condition on a non-leading column by scanning the entire index, so 'not an option' on 16 is wrong.",
    "2. [minor] OD_BIG setup comment (indexes.ts:30) | `-- 2,155 order lines, the size of Northwind's order_details` | `-- 2,155 order lines, the size of the classic Northwind order_details (this site's copy has 250)`. The site's northwind.sql loads 250 order_details rows (PGlite count), and the source and walkthroughs call the site's data 'Northwind'.",
    "Visual: passed. Diagram specs read (planner choice flow captioned as typical, B-tree root-to-leaf flow matches the printed sketch and the ALFKI query). Static: 0 broken/long/crowded. PDF (re-run): 20 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so long plan lines in output tables at 390 px are unverified at pixel level.",
    "HX3 re-check: content passed. Diff vs pre-fix copy shows only the fix lines and the review block changed. indexes example retitled \"Wrong order: the whole index is scanned\", walkthrough is the exact replacement with no \"not an option on 16\"; OD_BIG comment says the site's copy has 250. Re-ran the example on the note's own NW data in PGlite 0.5.10 (PostgreSQL 18.6): EXPLAIN ANALYZE shows Index Scan using idx_orders_date_cust, Index Searches: 1, rows=20, so the walkthrough claim holds. qa/tn/sql-note-01-fix-static.json and -fix-pdf.json clean (0 broken/long/crowded; 0 missing/outOfPage/overlaps/blank); DOM unchanged by text-only edits (qa/tn/sql-note-01-visual-*.json bad []). Gate handwrittenNotes.test.ts -t note:(indexes|primary-foreign-keys|string-functions|temporary-tables): 100 passed.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a sorted lookup structure",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Index", md: "A **separate data structure that maps column values to row locations**. Without one, finding one customer's orders means reading every order; with one, the database jumps straight to the matching rows. Not part of standard SQL: `CREATE INDEX` is a universal vendor extension." },
        {
          type: "mindmap",
          center: "PostgreSQL index types",
          branches: [
            { label: "B-tree", tone: "definition", children: ["the default", "=, ranges, sort, prefix"] },
            { label: "Hash" },
            { label: "GIN", tone: "advanced", children: ["jsonb", "full-text tsvector"] },
            { label: "GiST" },
            { label: "SP-GiST" },
            { label: "BRIN", tone: "advanced", children: ["huge append-only time series"] },
          ],
        },
        {
          type: "compare",
          left: { title: "Gains", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Turns **full scans into lookups** on large tables.", "Supports **joins on foreign keys**, `ORDER BY ... LIMIT`, and **uniqueness**."] }] },
          right: { title: "Costs", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Every index **slows** `INSERT`/`UPDATE`/`DELETE`.", "Every index **uses disk**."] }] },
          verdict: "Interviewers ask: composite column order, why an index was not used, covering indexes.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: sorted keys and a planner",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "A **B-tree keeps keys sorted**, so it serves `=`, `<`, `>`, `BETWEEN`, `IN`, `IS NULL`, prefix `LIKE` (with suitable collation/opclass) and `ORDER BY`.",
            "A composite index `(a, b)` is sorted by `a` then `b`: it helps filters on `a` or `a AND b`, **rarely on `b` alone**.",
            "`PRIMARY KEY` and `UNIQUE` create B-tree indexes automatically. **Foreign keys do not.**",
          ],
        },
        {
          type: "comparison",
          title: "Which filters can use an index on (a, b)?",
          rowHeader: "WHERE ...",
          columns: [{ title: "Index use" }],
          rows: [
            { label: "`a = ?`", cells: ["yes: leftmost prefix"], verdict: "good" },
            { label: "`a = ? AND b = ?`", cells: ["yes: both columns"], verdict: "good" },
            { label: "`a = ? ORDER BY b`", cells: ["yes: rows already in `b` order within `a`"], verdict: "good" },
            { label: "`b = ?` alone", cells: ["rarely (PostgreSQL 18 skip scan, see Common mistakes)"], verdict: "bad" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The planner picks a scan",
            desc: "The planner reads table statistics and estimates the cost of each access path: Seq Scan, Index Scan, Index Only Scan and Bitmap Heap Scan. It runs the cheapest. On small tables a Seq Scan is usually cheapest.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "query + statistics", shape: "pill" },
              { id: "pl", label: "planner", sub: "estimates costs", shape: "diamond", tone: "definition" },
              { id: "seq", label: "Seq Scan", sub: "small table / many rows", tone: "highlight" },
              { id: "idx", label: "Index Scan", sub: "few rows" },
              { id: "ios", label: "Index Only Scan", sub: "index has all columns", tone: "result" },
              { id: "bmp", label: "Bitmap Heap Scan", sub: "medium row counts" },
            ],
            edges: [
              { from: "q", to: "pl" },
              { from: "pl", to: "seq" },
              { from: "pl", to: "idx" },
              { from: "pl", to: "ios" },
              { from: "pl", to: "bmp" },
            ],
            caption: "The `sub` lines are typical situations, not hard rules: the choice is always by estimated cost.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: CREATE INDEX and its options",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE [UNIQUE] INDEX [CONCURRENTLY] [IF NOT EXISTS] idx_name
  ON table_name [USING btree | hash | gin | gist | brin] (col [DESC] [NULLS LAST], ...)
  [INCLUDE (extra_col, ...)]
  [WHERE predicate];

DROP INDEX [CONCURRENTLY] idx_name;`,
          caption: "As printed. Square brackets mark optional parts.",
          annotations: [
            { line: 1, note: "`CONCURRENTLY`: no write lock, but not inside a transaction block.", tone: "warning" },
            { line: 2, note: "Method (B-tree by default), key columns, per-column sort order." },
            { line: 3, note: "**Covering** payload: stored, not searchable.", tone: "definition" },
            { line: 4, note: "**Partial** index: only rows matching the predicate." },
          ],
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple examples: list, create, EXPLAIN",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "List the indexes that exist",
            lang: "sql",
            setup: NW,
            code: `SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["tablename", "indexname", "indexdef"],
              rows: [
                ["customers", "customers_pkey", "CREATE UNIQUE INDEX customers_pkey ON public.customers USING btree (customer_id)"],
                ["order_details", "idx_order_details_product", "CREATE INDEX idx_order_details_product ON public.order_details USING btree (product_id)"],
                ["order_details", "order_details_pkey", "CREATE UNIQUE INDEX order_details_pkey ON public.order_details USING btree (order_id, product_id)"],
                ["orders", "idx_orders_customer", "CREATE INDEX idx_orders_customer ON public.orders USING btree (customer_id)"],
                ["orders", "orders_pkey", "CREATE UNIQUE INDEX orders_pkey ON public.orders USING btree (order_id)"],
                ["products", "products_pkey", "CREATE UNIQUE INDEX products_pkey ON public.products USING btree (product_id)"],
              ],
            },
            walkthrough: [
              { lines: [1, 3], md: "`pg_indexes` shows each index as the `CREATE` statement that would rebuild it." },
              { lines: [4, 4], md: "Every `_pkey` came from a `PRIMARY KEY`. The FK columns are indexed only because the sample data (like Northwind) creates `idx_...` indexes explicitly." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Index on order_date: does the planner use it?",
            lang: "sql",
            setup: NW,
            code: `CREATE INDEX idx_orders_order_date ON orders (order_date);
ANALYZE orders;
EXPLAIN SELECT * FROM orders WHERE order_date >= DATE '1998-05-01';`,
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Seq Scan on orders  (cost=0.00..2.25 rows=6 width=18)"], ["  Filter: (order_date >= '1998-05-01'::date)"]] },
            walkthrough: [
              { lines: [2, 2], md: "Fresh statistics for the planner." },
              { lines: [3, 3], md: "`EXPLAIN` shows the plan without running the query. With **100 orders** a sequential scan wins, even with the index: correct behaviour." },
            ],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: composite and partial indexes",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Latest order per customer: (customer_id, order_date DESC)",
            lang: "sql",
            setup: NW,
            code: `CREATE INDEX idx_orders_cust_date ON orders (customer_id, order_date DESC);
SET LOCAL enable_seqscan = off;   -- only to demonstrate on a tiny table
EXPLAIN
SELECT order_id, order_date FROM orders
WHERE customer_id = 'ALFKI'
ORDER BY order_date DESC
LIMIT 1;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [["Limit  (cost=0.14..8.16 rows=1 width=8)"], ["  ->  Index Scan using idx_orders_cust_date on orders  (cost=0.14..8.16 rows=1 width=8)"], ["        Index Cond: ((customer_id)::text = 'ALFKI'::text)"]],
            },
            walkthrough: [
              { lines: [1, 1], md: "**Equality column first, sort column second.**" },
              { lines: [2, 2], md: "Discourage seq scans so the tiny table still shows the index path." },
              { lines: [5, 7], md: "No Sort node in the plan: the index already returns ALFKI's rows newest first, and `LIMIT 1` takes the first." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "`SET LOCAL` lasts only to the end of the transaction. Here the example runs as one batch, which is one implicit transaction. Typed alone in an autocommit session it only prints a warning and changes nothing. **Never disable seq scans in production.**" },
        {
          type: "example",
          example: {
            title: "Partial index for unshipped orders",
            lang: "sql",
            setup: NW,
            code: `CREATE INDEX idx_orders_unshipped ON orders (order_date) WHERE shipped_date IS NULL;
SELECT indexname, indexdef FROM pg_indexes WHERE indexname = 'idx_orders_unshipped';`,
            run: "pglite",
            output: { kind: "table", columns: ["indexname", "indexdef"], rows: [["idx_orders_unshipped", "CREATE INDEX idx_orders_unshipped ON public.orders USING btree (order_date) WHERE (shipped_date IS NULL)"]] },
            walkthrough: [
              { lines: [1, 1], md: "Only the **hot subset** (10 of 100 sample orders) is indexed: small and cheap to maintain. A query must repeat `shipped_date IS NULL` to use it." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-examples",
      heading: "Advanced: expression, covering, size",
      kicker: "6",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Expression index on LOWER(company_name)",
            lang: "sql",
            setup: NW,
            code: `CREATE INDEX idx_customers_lower_name ON customers (LOWER(company_name));
ANALYZE customers;
SET LOCAL enable_seqscan = off;
EXPLAIN SELECT customer_id FROM customers WHERE LOWER(company_name) = 'alfreds futterkiste';`,
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Index Scan using idx_customers_lower_name on customers  (cost=0.13..8.15 rows=1 width=6)"], ["  Index Cond: (lower(company_name) = 'alfreds futterkiste'::text)"]] },
            walkthrough: [
              { lines: [1, 1], md: "The index stores `lower(company_name)`, not the raw column." },
              { lines: [4, 4], md: "The filter uses **exactly the same expression**, so the index matches." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Covering index with INCLUDE",
            lang: "sql",
            setup: OD_BIG,
            code: `CREATE INDEX idx_od_product_cover ON order_details (product_id) INCLUDE (quantity, unit_price);
ANALYZE order_details;
SET LOCAL enable_seqscan = off;
EXPLAIN SELECT product_id, SUM(quantity) FROM order_details WHERE product_id = 11 GROUP BY product_id;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [
                ["GroupAggregate  (cost=4.50..18.93 rows=1 width=12)"],
                ["  ->  Bitmap Heap Scan on order_details  (cost=4.50..18.85 rows=28 width=8)"],
                ["        Recheck Cond: (product_id = 11)"],
                ["        ->  Bitmap Index Scan on idx_od_product_cover  (cost=0.00..4.49 rows=28 width=0)"],
                ["              Index Cond: (product_id = 11)"],
              ],
            },
            walkthrough: [
              { lines: [1, 1], md: "Key `product_id`; payload `quantity, unit_price` rides along in the leaves." },
              { lines: [4, 4], md: "The planner picks the covering index, but as a **bitmap scan that still reads the heap**: the freshly loaded table has no visibility map yet." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Index Only Scan needs VACUUM", md: "An Index Only Scan skips the heap only for pages the **visibility map** marks all-visible, and `VACUUM` maintains that map. `VACUUM` cannot run inside a transaction block, so it is not part of this runnable example; that is why the plan above still visits the table. The source says the planner *may* show an Index Only Scan here; in this run it did not." },
        {
          type: "example",
          example: {
            title: "Index size versus table size",
            lang: "sql",
            setup: OD_BIG,
            code: `SELECT relname,
       pg_size_pretty(pg_relation_size(oid)) AS size
FROM pg_class
WHERE relname IN ('order_details', 'order_details_pkey', 'idx_order_details_product')
ORDER BY relname;`,
            run: "pglite",
            output: { kind: "table", columns: ["relname", "size"], rows: [["idx_order_details_product", "40 kB"], ["order_details", "112 kB"], ["order_details_pkey", "64 kB"]] },
            walkthrough: [
              { lines: [2, 2], md: "`pg_relation_size` works for tables and indexes alike: both are relations in `pg_class`." },
              { lines: [4, 4], md: "Two indexes together take 104 kB next to a 112 kB table: indexes are not free." },
            ],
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
            "Index **every foreign key column** used in joins or cascaded deletes.",
            "`(customer_id, created_at DESC)` for **latest N per customer** APIs.",
            "**Partial** indexes on `status = 'pending'` queues.",
            "**GIN** on `jsonb` or full-text `tsvector` columns; **BRIN** on huge append-only time-series tables.",
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "`CREATE INDEX CONCURRENTLY` avoids blocking writes but cannot run inside a transaction block.",
            "Index Only Scans depend on the **visibility map**, maintained by `VACUUM`.",
            "Multicolumn B-tree can sometimes skip leading columns only with PostgreSQL 18's **skip scan**; do not rely on it in 16.",
            "Unused indexes show `idx_scan = 0` in `pg_stat_user_indexes`.",
          ],
        },
        {
          type: "comparison",
          title: "Clustered index or heap?",
          columns: [{ title: "PostgreSQL" }, { title: "SQL Server, MySQL InnoDB" }],
          rows: [
            { label: "Table storage", cells: ["a **heap**; every index is secondary", "rows **clustered by primary key**"] },
            { label: "`CLUSTER`", cells: ["reorders a table **once**; not maintained", "not needed: order is kept"] },
          ],
        },
      ],
    },
    {
      id: "visual",
      heading: "Visual: one B-tree lookup",
      kicker: "8",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "code", lang: "text",
          code: `B-tree on orders(customer_id, order_date DESC)

            [ ANTON | HANAR | QUICK ]
           /        |        |       \\
   [ALFKI..]   [ANTON..]  [HANAR..]  [QUICK..]
   ALFKI 1997-08-08 -> row       <- WHERE customer_id='ALFKI'
   ALFKI 1996-01-01 -> row          ORDER BY order_date DESC LIMIT 1
   ANATR 1998-09-09 -> row          = first matching leaf entry, stop
   ANATR 1997-02-02 -> row`,
          caption: "As printed. Leaf dates are illustrative.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Root to first matching leaf",
            desc: "The root holds separator keys ANTON, HANAR and QUICK. ALFKI sorts before ANTON, so the search goes to the leftmost leaf. Within ALFKI the entries are in order_date descending order, so the first ALFKI entry is the latest order; LIMIT 1 stops there.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "root", label: "ANTON | HANAR | QUICK", sub: "root: separators", tone: "definition" },
              { id: "l1", label: "[ALFKI..]", sub: "ALFKI < ANTON", tone: "result" },
              { id: "l2", label: "[ANTON..]" },
              { id: "l3", label: "[HANAR..]" },
              { id: "l4", label: "[QUICK..]" },
              { id: "hit", label: "ALFKI, newest date", sub: "first entry: stop", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "root", to: "l1", tone: "result" },
              { from: "root", to: "l2", style: "dotted" },
              { from: "root", to: "l3", style: "dotted" },
              { from: "root", to: "l4", style: "dotted" },
              { from: "l1", to: "hit", label: "LIMIT 1" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The query the tree answers",
            lang: "sql",
            setup: NW,
            code: `SELECT customer_id, order_date, order_id FROM orders WHERE customer_id = 'ALFKI' ORDER BY order_date DESC LIMIT 1;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "order_date", "order_id"], rows: [["ALFKI", "1998-06-04", "10347"]] },
            walkthrough: [{ lines: [1, 1], md: "The newest ALFKI order in the sample data: the first leaf entry for ALFKI in an index sorted `(customer_id, order_date DESC)`." }],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "9",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Indexing every column **just in case**: slower writes, more storage, no gain.",
            "**Wrong composite order**: `(order_date, customer_id)` does not help `WHERE customer_id = ?` well.",
            "**Wrapping the column** in a function or cast (`WHERE order_date::text LIKE '1997%'`).",
            "Expecting an index on a **tiny table** or a **low-selectivity** filter to be used.",
            "Forgetting that **foreign keys are not indexed** automatically in PostgreSQL.",
          ],
        },
        {
          type: "compare",
          left: {
            title: "Cast hides the column",
            tone: "warning",
            blocks: [
              { type: "code", lang: "sql", code: "WHERE order_date::text LIKE '1997%'" },
              { type: "prose", md: "Even with seq scans disabled the plan stays a **Seq Scan** (`Disabled: true`): the index on `order_date` cannot match." },
            ],
          },
          right: {
            title: "Range on the raw column",
            tone: "result",
            blocks: [
              { type: "code", lang: "sql", code: "WHERE order_date >= '1997-01-01' AND order_date < '1998-01-01'" },
              { type: "prose", md: "**Index Scan** using `idx_orders_order_date`." },
            ],
          },
          verdict: "Both plans come from the PGlite runs below.",
        },
        {
          type: "example",
          example: {
            title: "Plan with the cast",
            lang: "sql",
            setup: NW,
            code: `CREATE INDEX idx_orders_order_date ON orders (order_date);
ANALYZE orders;
SET LOCAL enable_seqscan = off;
EXPLAIN SELECT order_id FROM orders WHERE order_date::text LIKE '1997%';`,
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Seq Scan on orders  (cost=0.00..2.75 rows=1 width=4)"], ["  Disabled: true"], ["  Filter: ((order_date)::text ~~ '1997%'::text)"]] },
            walkthrough: [{ lines: [4, 4], md: "`order_date::text` is a different expression from `order_date`, so no index path exists; PostgreSQL 18 marks the forced scan `Disabled: true`." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Plan with the half-open range",
            lang: "sql",
            setup: NW,
            code: `CREATE INDEX idx_orders_order_date ON orders (order_date);
ANALYZE orders;
SET LOCAL enable_seqscan = off;
EXPLAIN SELECT order_id FROM orders WHERE order_date >= '1997-01-01' AND order_date < '1998-01-01';`,
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Index Scan using idx_orders_order_date on orders  (cost=0.14..13.20 rows=53 width=4)"], ["  Index Cond: ((order_date >= '1997-01-01'::date) AND (order_date < '1998-01-01'::date))"]] },
            walkthrough: [{ lines: [4, 4], md: "Both bounds become an `Index Cond` on the raw column." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Wrong order: the whole index is scanned",
            lang: "sql",
            setup: NW,
            code: `CREATE INDEX idx_orders_date_cust ON orders (order_date, customer_id);
DROP INDEX idx_orders_customer;
ANALYZE orders;
SET LOCAL enable_seqscan = off;
EXPLAIN SELECT order_id FROM orders WHERE customer_id = 'ALFKI';`,
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Index Scan using idx_orders_date_cust on orders  (cost=0.14..13.09 rows=20 width=4)"], ["  Index Cond: ((customer_id)::text = 'ALFKI'::text)"]] },
            walkthrough: [
              { lines: [1, 2], md: "Only an index with `customer_id` in **second** place is left." },
              { lines: [5, 5], md: "With seq scans disabled the planner still uses the index, but `customer_id` is not the leading column, so it reads the whole index: `EXPLAIN ANALYZE` on this data shows `Index Searches: 1`, no skip scan, because every order has its own date. PostgreSQL 16 can do this full-index scan too; PostgreSQL 18 skip scan helps only when the leading column has few distinct values. Put the equality column first." },
            ],
          },
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "10",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Rule of thumb: **equality columns first, then range/sort columns**.",
            "**Selectivity** matters; returning a large fraction of a table favours a Seq Scan.",
            "Each index adds **write amplification** and can block HOT updates.",
            "Check usage with `pg_stat_user_indexes` and plans with `EXPLAIN (ANALYZE, BUFFERS)`.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "11",
      covers: [
        "Interview questions",
        "Why would PostgreSQL ignore an index?",
        "How do you choose the order of columns in a composite index?",
        "What is a covering index?",
        "Clustered vs non-clustered?",
        "Does a foreign key create an index?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why would PostgreSQL ignore an index?", md: "The table is **small**, the filter matches **many rows**, statistics are **stale**, the column is **wrapped in a function or cast**, **types mismatch**, or the composite index's **leading column is not filtered**." },
            { title: "How do you choose the order of columns in a composite index?", md: "Equality-filtered columns first, then the range or `ORDER BY` column. The index supports any **leftmost prefix**." },
            { title: "What is a covering index?", md: "An index that contains **every column the query needs**, so the table heap need not be read. In PostgreSQL use `INCLUDE` for non-key payload columns." },
            { title: "Clustered vs non-clustered?", md: "A clustered index stores table rows in index order (SQL Server, MySQL InnoDB). PostgreSQL tables are **heaps**; all indexes are secondary." },
            { title: "Does a foreign key create an index?", md: "**Not in PostgreSQL.** The referenced side needs a unique index; the referencing column should usually be indexed by you." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "B-tree default: equality, range, sort, prefix.",
    "Composite = leftmost prefix rule.",
    "Partial, expression and `INCLUDE` indexes are precise tools.",
    "PK/UNIQUE auto-index; FK does not.",
    "Indexes cost writes and space.",
    "Small tables: Seq Scan is normal.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
