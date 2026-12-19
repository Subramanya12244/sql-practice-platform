import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data: Northwind rows (real column names and values, fewer of them). */
const NW = `CREATE TABLE customers (customer_id varchar(10) PRIMARY KEY, company_name text NOT NULL, country text);
CREATE TABLE orders (order_id integer PRIMARY KEY, customer_id varchar(10) REFERENCES customers, order_date date);
CREATE TABLE order_details (order_id integer REFERENCES orders, product_id integer,
  unit_price numeric(10,2) NOT NULL, quantity integer NOT NULL, discount real NOT NULL DEFAULT 0,
  PRIMARY KEY (order_id, product_id));
CREATE TABLE shippers (shipper_id SERIAL PRIMARY KEY, company_name varchar(100) NOT NULL, phone varchar(30));
INSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste', 'Germany'), ('BLAUS', 'Blauer See Delikatessen', 'Germany'),
  ('ANATR', 'Ana Trujillo Emparedados', 'Mexico'), ('BONAP', 'Bon app''', 'France'), ('AROUT', 'Around the Horn', 'UK');
INSERT INTO orders VALUES (10248, 'BONAP', '1996-07-04'), (10249, 'ALFKI', '1996-07-05'), (10250, 'ANATR', '1996-07-08'),
  (10251, 'BLAUS', '1996-07-08'), (10252, 'AROUT', '1996-07-09'), (10253, 'BONAP', '1996-07-10');
INSERT INTO order_details VALUES (10248, 11, 14.00, 12, 0), (10248, 42, 9.80, 10, 0), (10249, 14, 18.60, 9, 0),
  (10249, 51, 42.40, 40, 0), (10250, 41, 7.70, 10, 0), (10250, 51, 42.40, 35, 0.15), (10251, 22, 16.80, 6, 0.05),
  (10252, 20, 64.80, 40, 0.05), (10253, 31, 10.00, 20, 0);
INSERT INTO shippers (company_name, phone) VALUES ('Speedy Express', '(503) 555-9831'),
  ('United Package', '(503) 555-3199'), ('Federal Shipping', '(503) 555-9931');`;

/** Every example here creates temp tables; the shared example session must start without old ones. */
const CLEAN = "DISCARD TEMP;  -- start without leftover temp tables";

/** Handwritten counterpart of content/notes/advanced-sql/temporary-tables.md (/notes/temporary-tables). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:temporary-tables",
  sourceHash: "d432a46baee2",
  title: "Temporary tables: session-private scratch space",
  summary: "Staging intermediate data in a table only your session can see: CREATE TEMP TABLE AS, the pg_temp schema and name shadowing, ON COMMIT PRESERVE ROWS, DELETE ROWS and DROP, indexing and ANALYZE, a clean-and-load workflow, and how temp tables compare with CTEs, views and materialized views.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX3", notes: ["lead: fixed HTS1 [minor] walkthrough line 9 now says the id assignment and row order are not guaranteed without ORDER BY (reviewer's exact text). Please re-check.", 
    "Content: changes requested, 1 [minor] defect. Everything else verified: converter correction re-run in PGlite 0.5.10 with separate exec calls: after `CREATE TEMP TABLE tmp_shippers_in (...) ON COMMIT DROP;` alone, the next `INSERT` fails with `relation \"tmp_shippers_in\" does not exist`, while the same statements in one batch succeed and the table is gone afterwards (to_regclass NULL); the callout states this and advises BEGIN ... COMMIT. `DISCARD TEMP` setups are the known runner workaround (lead item), not a defect. Checks: side-by-side read of content/notes/advanced-sql/temporary-tables.md; all 4 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:temporary-tables passed (all PGlite outputs re-run); walkthrough and annotation line refs counted.",
    "1. [minor] section `advanced-examples` / example 'Stage messy shippers, load the new ones', walkthrough line 9 (temporary-tables.ts:341) | 'Two new rows, ids 4 and 5 after the existing three.' | 'Two new rows, ids 4 and 5 after the existing three. `SELECT DISTINCT` has no `ORDER BY`, so which name gets which id, and the order of the returned rows, is what PGlite returned here, not guaranteed.' The printed query has no ORDER BY; the converter report says this walkthrough labels it, but it does not.",
    "Visual: passed. Diagram specs read: the ON COMMIT state diagram matches the run (2 kept, 0 rows, dropped); the stage-once flow is conceptual; the two-session architecture has no edge from B to A's pg_temp, as the caption says. Static: 0 broken/long/crowded. PDF (re-run): 13 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so the grouped `architecture` diagram's layout is unverified at pixel level.",
    "HX3 re-check: content passed. Diff vs pre-fix copy shows only the fix lines and the review block changed. walkthrough line 9 carries the no-ORDER BY caveat on id assignment and row order (exact text). qa/tn/sql-note-01-fix-static.json and -fix-pdf.json clean (0 broken/long/crowded; 0 missing/outOfPage/overlaps/blank); DOM unchanged by text-only edits (qa/tn/sql-note-01-visual-*.json bad []). Gate handwrittenNotes.test.ts -t note:(indexes|primary-foreign-keys|string-functions|temporary-tables): 100 passed.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a real table that only you can see",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Temporary table", md: "A **real table visible only to the session that created it**, dropped automatically at session end (or at commit, if requested). In PostgreSQL it lives in a per-session `pg_temp` schema. Stage, clean, join, report: several steps over the same intermediate data, without polluting the schema." },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Two sessions, separate pg_temp",
            desc: "Session A and session B both see the permanent public schema. Each session also has its own pg_temp schema; a temp table created by session A lives in A's pg_temp and is invisible to session B, which can create its own table with the same name.",
            provenance: "conceptual",
            direction: "down",
            groups: [
              { id: "ga", label: "session A", tone: "definition", style: "dashed" },
              { id: "gb", label: "session B", tone: "advanced", style: "dashed" },
            ],
            nodes: [
              { id: "a", label: "session A", shape: "actor", group: "ga" },
              { id: "ta", label: "pg_temp (A)", sub: "tmp_rev", shape: "db", group: "ga" },
              { id: "b", label: "session B", shape: "actor", group: "gb" },
              { id: "tb", label: "pg_temp (B)", sub: "its own tmp_rev", shape: "db", group: "gb" },
              { id: "pub", label: "public schema", sub: "orders, customers ...", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "a", to: "ta", label: "sees" },
              { from: "b", to: "tb", label: "sees" },
              { from: "a", to: "pub", label: "sees" },
              { from: "b", to: "pub", label: "sees" },
            ],
            caption: "No arrow from B to A's `pg_temp`: other sessions never see your temp tables.",
          },
        },
        {
          type: "bullets", style: "check",
          items: [
            "Break a huge query into **debuggable steps**.",
            "**Reuse** an expensive intermediate result many times.",
            "Add **indexes and statistics** to intermediate data, which a CTE cannot have.",
            "Common in **ETL and data-cleaning** interviews.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: lookup, lifetime, logging",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "`CREATE TEMP TABLE t AS SELECT ...`, or `CREATE TEMP TABLE t (...)` then `INSERT`.",
            "Name lookup checks **`pg_temp` first**, so a temp table can **shadow** a permanent one with the same name.",
            "Temp tables are **not WAL-logged** and are **not seen by autovacuum**; run `ANALYZE` after loading.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Where the temp table lives",
            lang: "sql",
            setup: CLEAN,
            code: `CREATE TEMP TABLE t (x int);
SELECT n.nspname LIKE 'pg_temp%' AS in_pg_temp_schema, c.relpersistence
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relname = 't';
DROP TABLE t;`,
            run: "pglite",
            output: { kind: "table", columns: ["in_pg_temp_schema", "relpersistence"], rows: [["true", "t"]] },
            walkthrough: [{ lines: [2, 4], md: "The table sits in a `pg_temp_N` schema; `relpersistence = 't'` marks it temporary (`p` would be permanent)." }],
          },
        },
        {
          type: "example",
          example: {
            title: "A temp table shadows a permanent one",
            lang: "sql",
            setup: `${CLEAN}
${NW}`,
            code: `CREATE TEMP TABLE orders (order_id integer, note text);
INSERT INTO orders VALUES (1, 'I am the temp table');
SELECT 'orders' AS name_used, COUNT(*) AS rows FROM orders
UNION ALL
SELECT 'public.orders', COUNT(*) FROM public.orders;
DROP TABLE pg_temp.orders;  -- remove the shadow again`,
            run: "pglite",
            output: { kind: "table", columns: ["name_used", "rows"], rows: [["orders", "1"], ["public.orders", "6"]] },
            walkthrough: [
              { lines: [3, 3], md: "Plain `orders` now finds the **temp** table: 1 row." },
              { lines: [5, 5], md: "Schema-qualify to reach the real table: 6 rows." },
              { lines: [6, 6], md: "Drop the temp table so later statements see the real `orders` again. It returns no rows, so the result above is the `SELECT`'s." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "What COMMIT does to each kind",
            desc: "With ON COMMIT PRESERVE ROWS, the default, rows survive the commit and the table lasts until session end. With DELETE ROWS the table survives but is emptied at each commit. With DROP the table itself is dropped at commit.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "tx", label: "rows inserted", sub: "inside a transaction", shape: "pill" },
              { id: "c", label: "COMMIT", shape: "diamond", tone: "definition" },
              { id: "p", label: "PRESERVE ROWS", sub: "2 rows kept", tone: "result" },
              { id: "d", label: "DELETE ROWS", sub: "table kept, 0 rows", tone: "highlight" },
              { id: "x", label: "DROP", sub: "table gone", tone: "warning" },
              { id: "end", label: "session end", sub: "every temp table dropped", shape: "pill" },
            ],
            edges: [
              { from: "tx", to: "c" },
              { from: "c", to: "p" },
              { from: "c", to: "d" },
              { from: "c", to: "x" },
              { from: "p", to: "end" },
              { from: "d", to: "end" },
            ],
            caption: "Outcomes from the run below.",
          },
        },
        {
          type: "example",
          example: {
            title: "The three ON COMMIT options",
            lang: "sql",
            setup: CLEAN,
            code: `BEGIN;
CREATE TEMP TABLE keep_rows (x int);                       -- PRESERVE ROWS (default)
CREATE TEMP TABLE empty_rows (x int) ON COMMIT DELETE ROWS;
CREATE TEMP TABLE gone (x int) ON COMMIT DROP;
INSERT INTO keep_rows VALUES (1), (2);
INSERT INTO empty_rows VALUES (1), (2);
INSERT INTO gone VALUES (1), (2);
COMMIT;
SELECT 'keep_rows' AS tbl, COUNT(*)::text AS after_commit FROM keep_rows
UNION ALL SELECT 'empty_rows', COUNT(*)::text FROM empty_rows
UNION ALL SELECT 'gone', CASE WHEN to_regclass('pg_temp.gone') IS NULL THEN 'dropped' ELSE 'exists' END;
DISCARD TEMP;  -- clean up`,
            run: "pglite",
            output: { kind: "table", columns: ["tbl", "after_commit"], rows: [["keep_rows", "2"], ["empty_rows", "0"], ["gone", "dropped"]] },
            walkthrough: [
              { lines: [1, 8], md: "One transaction creates and fills three temp tables, then commits." },
              { lines: [9, 11], md: "After the commit: rows kept, rows emptied, table gone (`to_regclass` returns NULL for a missing name)." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE tmp_name (
  col type, ...
) [ON COMMIT { PRESERVE ROWS | DELETE ROWS | DROP }];

CREATE TEMP TABLE tmp_name AS SELECT ...;
ANALYZE tmp_name;
DROP TABLE IF EXISTS tmp_name;`,
          caption: "As printed.",
          annotations: [
            { line: 3, note: "Lifetime option; `PRESERVE ROWS` is the default." },
            { line: 5, note: "Create and fill in one statement.", tone: "definition" },
            { line: 6, note: "Statistics: autovacuum will not do it.", tone: "warning" },
            { line: 7, note: "Drop early when finished." },
          ],
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple example: stage, then query",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Stage customer revenue",
            lang: "sql",
            setup: `${CLEAN}
${NW}`,
            code: `CREATE TEMP TABLE tmp_customer_revenue AS
SELECT o.customer_id,
       SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
FROM orders o JOIN order_details od ON od.order_id = o.order_id
GROUP BY o.customer_id;

SELECT customer_id, ROUND(revenue::numeric, 2) AS revenue
FROM tmp_customer_revenue
ORDER BY revenue DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "revenue"], rows: [["AROUT", "2462.40"], ["ALFKI", "1863.40"], ["ANATR", "1338.40"], ["BONAP", "466.00"], ["BLAUS", "95.76"]] },
            walkthrough: [
              { lines: [1, 5], md: "Step 1: compute once and keep the result as a table." },
              { lines: [7, 10], md: "Step 2: query it like any table; later steps can reuse it." },
            ],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: index, ANALYZE, reuse",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Stage once, answer many questions",
            desc: "One expensive join and aggregation fills tmp_rev. An index on country and ANALYZE prepare it. Then several queries read the small staged table instead of repeating the join.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "orders + customers", sub: "+ order_details", shape: "db" },
              { id: "tmp", label: "tmp_rev", sub: "one row per customer", tone: "definition", shape: "db" },
              { id: "prep", label: "CREATE INDEX", sub: "+ ANALYZE" },
              { id: "q1", label: "revenue by country", tone: "result" },
              { id: "q2", label: "next question", sub: "same staged data", tone: "result" },
            ],
            edges: [
              { from: "src", to: "tmp", label: "join + GROUP BY once" },
              { from: "tmp", to: "prep" },
              { from: "prep", to: "q1" },
              { from: "prep", to: "q2" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "One staged result, indexed and analysed",
            lang: "sql",
            setup: `${CLEAN}
${NW}`,
            code: `CREATE TEMP TABLE tmp_rev AS
SELECT o.customer_id, c.country,
       SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
JOIN order_details od ON od.order_id = o.order_id
GROUP BY o.customer_id, c.country;
CREATE INDEX ON tmp_rev (country);
ANALYZE tmp_rev;

SELECT country, COUNT(*) AS customers,
       ROUND(SUM(revenue)::numeric, 2) AS revenue,
       ROUND(AVG(revenue)::numeric, 2) AS avg_per_customer
FROM tmp_rev
GROUP BY country
ORDER BY revenue DESC
LIMIT 5;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["country", "customers", "revenue", "avg_per_customer"],
              rows: [["UK", "1", "2462.40", "2462.40"], ["Germany", "2", "1959.16", "979.58"], ["Mexico", "1", "1338.40", "1338.40"], ["France", "1", "466.00", "466.00"]],
            },
            walkthrough: [
              { lines: [1, 7], md: "Stage per-customer revenue with the country attached." },
              { lines: [8, 9], md: "Things a CTE cannot have: an **index** and **statistics**." },
              { lines: [11, 17], md: "First question answered from the staged table; more can follow in the same session." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-examples",
      heading: "Advanced: clean, de-duplicate, merge",
      kicker: "6",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Stage messy shippers, load the new ones",
            lang: "sql",
            setup: `${CLEAN}
${NW}`,
            code: `CREATE TEMP TABLE tmp_shippers_in (company_name text, phone text) ON COMMIT DROP;
INSERT INTO tmp_shippers_in VALUES
  ('  Fast Freight ', NULL), ('Fast Freight', NULL), ('Polar Post', NULL);

INSERT INTO shippers (company_name, phone)
SELECT DISTINCT TRIM(company_name), phone
FROM tmp_shippers_in t
WHERE NOT EXISTS (SELECT 1 FROM shippers s WHERE s.company_name = TRIM(t.company_name))
RETURNING shipper_id, company_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["shipper_id", "company_name"], rows: [["4", "Polar Post"], ["5", "Fast Freight"]] },
            walkthrough: [
              { lines: [2, 3], md: "Messy input: one name with stray spaces, one exact duplicate after trimming." },
              { lines: [6, 6], md: "`TRIM` + `DISTINCT` collapse the two Fast Freight rows into one." },
              { lines: [8, 8], md: "Skip names already in `shippers` (the three existing shippers here)." },
              { lines: [9, 9], md: "Two new rows, ids 4 and 5 after the existing three. `SELECT DISTINCT` has no `ORDER BY`, so which name gets which id, and the order of the returned rows, is what PGlite returned here, not guaranteed." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "ON COMMIT DROP needs one transaction", md: "`ON COMMIT DROP` removes the staging table as soon as the transaction commits. The example above runs as **one batch, which is one transaction**, so it works. Typed statement by statement in autocommit mode, the `CREATE` commits at once and the table is already gone: in a separate-statement PGlite check, the next `INSERT` failed with `relation \"tmp_shippers_in\" does not exist`. Wrap the workflow in `BEGIN; ... COMMIT;`." },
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
            "**ETL staging** before upserting into production tables.",
            "**Multi-step analytics scripts** where each step is checked.",
            "**Lists of IDs** to process in batches.",
            "Reports that hit the **same expensive aggregation** several times.",
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "`TEMP` and `TEMPORARY` are synonyms. Standard SQL distinguishes `GLOBAL` and `LOCAL` temporary tables; PostgreSQL accepts the keywords but ignores the difference.",
            "SQL Server uses `#tmp` (session) and `##tmp` (global) names; MySQL uses `CREATE TEMPORARY TABLE`.",
            "Temp tables are **unlogged**: fast to write, not crash-safe, not replicated.",
            "Memory for temp tables is controlled by `temp_buffers`.",
            "Creating many temp tables **bloats the system catalogs**; reuse or truncate where possible.",
          ],
        },
      ],
    },
    {
      id: "visual",
      heading: "Visual: CTE, temp table, view, materialized view",
      kicker: "8",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "comparison",
          title: "Where intermediate results can live",
          rowHeader: "Option",
          columns: [{ title: "Lifetime" }, { title: "Indexable" }, { title: "Visible to" }],
          rows: [
            { label: "CTE", cells: ["one statement", "no", "that statement"] },
            { label: "Temp table", cells: ["session (or commit)", "yes", "this session"], verdict: "good" },
            { label: "View", cells: ["permanent", "no (query only)", "everyone with grants"] },
            { label: "Materialized view", cells: ["permanent, refreshed", "yes", "everyone with grants"] },
          ],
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
            "Forgetting `ANALYZE`, so the planner **guesses row counts** badly.",
            "Expecting **another connection** (e.g. a connection pool) to see your temp table.",
            "Using a temp table when **one readable CTE** would do.",
            "**Shadowing a permanent table** by accident with the same name (see the `orders` example in section 2).",
          ],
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
          type: "compare",
          left: { title: "Worth it", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["The intermediate result is **reused**.", "It **needs an index**."] }] },
          right: { title: "Not worth it", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["**Copying large data** once: a CTE or subquery may be faster.", "Behind a **transaction-mode connection pooler**: session-scoped temp tables are unreliable."] }] },
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "11",
      covers: [
        "Interview questions",
        "Temp table vs CTE?",
        "Who can see a temp table?",
        "What does ON COMMIT DROP do?",
        "Why ANALYZE a temp table?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Temp table vs CTE?", md: "A CTE exists for **one statement** and cannot be indexed. A temp table persists for the **session**, can be indexed and analysed, and can be reused across statements." },
            { title: "Who can see a temp table?", md: "**Only the session that created it.** Other sessions can create their own with the same name." },
            { title: "What does ON COMMIT DROP do?", md: "It **drops the table when the creating transaction commits**, which is handy for one-off staging." },
            { title: "Why ANALYZE a temp table?", md: "**Autovacuum does not process temp tables**, so without `ANALYZE` the planner has no statistics for them." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Session-private, auto-dropped.",
    "`CREATE TEMP TABLE ... AS SELECT` for staging.",
    "`ON COMMIT PRESERVE | DELETE ROWS | DROP`.",
    "Index + `ANALYZE` after loading.",
    "Not WAL-logged, not seen by other sessions.",
    "Prefer CTEs for single-use steps.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
