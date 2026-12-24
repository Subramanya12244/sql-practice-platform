import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d057.md (Daily day 57). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d057",
  sourceHash: "f408fee2d104",
  title: "Day 57: Indexes",
  summary: "An index is a separate sorted structure with row pointers; PostgreSQL's default B-tree serves equality, ranges, prefix LIKE and ORDER BY, a composite index works from its leftmost column, selectivity decides whether an index pays off (the planner rightly scans tiny tables sequentially), and every index makes writes slower.",
  author: "TC07",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC07", notes: ["Content: passed. Read side by side with d057.md in full. All printed fences (sql-syntax, sql run, output) found verbatim in the note (d054 Example 5 and d055 Example 2 outputs as dataframes with identical values); every ##/### heading in covers; nothing omitted. The note's own pglite examples pass the gate (94 tests for d050-d057). Revision solutions (run \"none\") re-run by HTC07 in a fresh PGlite 0.5.10 (PostgreSQL 18.6) on public/data/northwind.sql: pasted/summarised output matches. Verified: revision plan `Index Scan Backward using idx_orders_country_date` with both conditions; with only idx_orders_customer the Example 6 query plans Sort + Index Scan (lesson's claim holds); ship_via = 2 returns 33 rows; orders has 3 pages. The PG 18 index use for order_date alone is labelled as not a leftmost-prefix lookup, which is accurate.", "Visual (text evidence only): static check 0 broken, 0 label lines over 24, 0 crowded diagrams; PDF 11 pages, no missing heading or code line, no out-of-page text, overlaps or blank pages. Walkthrough ranges and annotation lines checked by script and by hand: no overlap, no blank start or end, the last statement is covered. Diagram edge directions, labels, tones and table/dataframe headers checked against the code and outputs. Selectivity diagram edges run from more to less selective; 'One INSERT, every index' shows 3 of 10 indexes with '... index 10'.", "Limitation: the lead's DOM scan JSON (qa/tn/daily-common-07-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast and console errors at 390/1280 px are unverified. No screenshot taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Explain what a B-tree index is and what it speeds up: lookups, ranges and sorted output.",
          "Create single-column and composite indexes, and say which queries a composite index can serve (the leftmost-prefix rule).",
          "Judge an index by its selectivity and decide when an index helps and when the planner correctly ignores it.",
          "Describe the write cost of indexes and why you do not index every column.",
        ] },
      ],
    },
    {
      id: "problem-and-btree",
      heading: "The problem an index solves, and the B-tree",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "The problem an index solves", "The B-tree"],
      blocks: [
        {
          type: "compare",
          left: { title: "Sequential scan", tone: "warning", blocks: [{ type: "prose", md: "Read **every** row of `orders` and test each one. Fine for 100 rows, painful for 100 million." }] },
          right: { title: "Index", tone: "result", blocks: [{ type: "prose", md: "A separate, **sorted** structure of column values with pointers to the table rows. Like a book's index: look up \"inflation\" in the sorted list, jump to the pages." }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A B-tree lookup",
            desc: "A B-tree keeps values sorted in pages arranged as a tree. The root page points to a few levels of internal pages; the bottom level, the leaves, holds the sorted values with row pointers, and the leaves are linked to each other. A lookup walks from the root down to one leaf, a handful of page reads even for millions of rows, because each page holds hundreds of entries. The row pointer then leads to the table row. Following the linked leaves serves ranges and sorted output.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "root", label: "root page", tone: "definition" },
              { id: "inner", label: "internal pages", sub: "a few levels" },
              { id: "leaf1", label: "leaf: sorted values", sub: "+ row pointers", tone: "result" },
              { id: "leaf2", label: "next leaf", sub: "linked, sorted" },
              { id: "row", label: "table row", shape: "db" },
            ],
            edges: [
              { from: "root", to: "inner", label: "walk down" },
              { from: "inner", to: "leaf1" },
              { from: "leaf1", to: "leaf2", label: "ranges, ORDER BY", style: "dashed" },
              { from: "leaf1", to: "row", label: "row pointer" },
            ],
            caption: "B-tree = **balanced** tree, PostgreSQL's default index type. Supports `=`, `<`, `<=`, `>`, `>=`, `BETWEEN`, ranges (`order_date >= '1998-01-01'`), prefix matches (`LIKE 'Ger%'`) and `ORDER BY` without a separate sort. Hash, GIN and others are outside today's scope.",
          },
        },
      ],
    },
    {
      id: "indexes-you-have",
      heading: "Indexes you already have",
      kicker: "3",
      covers: ["Indexes you already have"],
      blocks: [
        { type: "bullets", style: "arrow", items: [
          "A `PRIMARY KEY` or `UNIQUE` constraint creates a **unique index** automatically: `orders_pkey`.",
          "Foreign key columns are **not** indexed automatically in PostgreSQL. The Northwind schema creates `idx_orders_customer` and `idx_orders_employee` itself, so joins and deletes on those columns avoid a sequential scan (Example 1).",
        ] },
      ],
    },
    {
      id: "composite-indexes",
      heading: "Composite indexes and the leftmost prefix",
      kicker: "4",
      layout: "wide",
      covers: ["Composite indexes and the leftmost prefix"],
      blocks: [
        { type: "code", lang: "sql", code: "CREATE INDEX ON orders (customer_id, order_date)", caption: "Sorted by the first column, then by the second inside equal first values: a phone book by last name, then first name." },
        {
          type: "dataframe",
          name: "entry order of (customer_id, order_date)",
          columns: ["customer_id", "order_date", "order_id"],
          rows: [["ALFKI", "2024-01-10", 3], ["ALFKI", "2024-03-01", 1], ["BERGS", "2024-02-20", 4], ["BONAP", "2024-01-15", 2]],
          highlight: { rows: [0, 1], tone: "result" },
          caption: "The four rows of the examples below in the index's order (a PGlite `ORDER BY customer_id, order_date` of that table). One customer's entries sit together, already in date order. Dates alone are scattered across customers.",
        },
        { type: "comparison", title: "What (customer_id, order_date) can serve", columns: [{ title: "Served?" }], rows: [
          { label: "`customer_id = ...`", cells: ["yes: leftmost prefix"], verdict: "good" },
          { label: "`customer_id = ... AND order_date ...`", cells: ["yes"], verdict: "good" },
          { label: "one customer `ORDER BY order_date`", cells: ["yes, rows come out sorted: no `Sort` step"], verdict: "good" },
          { label: "`order_date` alone", cells: ["not efficiently: no leftmost prefix"], verdict: "bad" },
        ], note: "Put the column you filter with **equality first**, the range or sort column after it." },
        {
          type: "example",
          example: {
            title: "Equality on the first column, sorted by the second",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id TEXT, order_date DATE);\nINSERT INTO orders VALUES (1, 'ALFKI', '2024-03-01'), (2, 'BONAP', '2024-01-15'), (3, 'ALFKI', '2024-01-10'), (4, 'BERGS', '2024-02-20');\nCREATE INDEX idx_cust_date ON orders (customer_id, order_date);",
            code: "SET LOCAL enable_seqscan = off;\nEXPLAIN (COSTS OFF)\nSELECT order_id, order_date FROM orders WHERE customer_id = 'ALFKI' ORDER BY order_date;",
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Index Scan using idx_cust_date on orders"], ["  Index Cond: (customer_id = 'ALFKI'::text)"]] },
            walkthrough: [
              { lines: [1, 1], md: "Demonstration only: a 4-row table would otherwise be scanned." },
              { lines: [2, 3], md: "One `Index Scan`, no `Sort` node: the index returns ALFKI's rows already in date order." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The second column alone, forced",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id TEXT, order_date DATE);\nINSERT INTO orders VALUES (1, 'ALFKI', '2024-03-01'), (2, 'BONAP', '2024-01-15'), (3, 'ALFKI', '2024-01-10'), (4, 'BERGS', '2024-02-20');\nCREATE INDEX idx_cust_date ON orders (customer_id, order_date);",
            code: "SET LOCAL enable_seqscan = off;\nEXPLAIN (COSTS OFF)\nSELECT order_id FROM orders WHERE order_date = DATE '2024-01-15';",
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["Index Scan using idx_cust_date on orders"], ["  Index Cond: (order_date = '2024-01-15'::date)"]] },
            walkthrough: [
              { lines: [1, 3], md: "With sequential scans switched off, PostgreSQL 18 (PGlite) still plans an `Index Scan` with only `order_date` as the condition. That is not a leftmost-prefix lookup: with no `customer_id` the scan cannot jump to one range and must look under every customer value. On a large table with many customers it is far slower than an index that starts with `order_date`." },
            ],
          },
        },
      ],
    },
    {
      id: "selectivity",
      heading: "Selectivity",
      kicker: "5",
      layout: "wide",
      covers: ["Selectivity"],
      blocks: [
        { type: "callout", tone: "definition", title: "Selectivity", md: "How **few** rows a condition returns, as a share of the table. 1 row in 100 million: highly selective, the index pays off. A third of the rows: reading the index and then jumping to a third of the table row by row costs more than a straight scan." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Distinct values in orders (100 rows)",
            desc: "Counts of distinct values from Example 2, from most to least selective: order_id has 100 distinct values, customer_id 89, ship_country 21, ship_via 3. ship_via = 2 returns 33 rows, about a third of the table, so it is a poor index target. order_id is perfectly selective.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "oid", label: "order_id", sub: "100 distinct", tone: "result" },
              { id: "cid", label: "customer_id", sub: "89 distinct", tone: "result" },
              { id: "sc", label: "ship_country", sub: "21 distinct" },
              { id: "sv", label: "ship_via", sub: "3 distinct", tone: "warning" },
            ],
            edges: [
              { from: "oid", to: "cid", label: "less selective" },
              { from: "cid", to: "sc", label: "less selective" },
              { from: "sc", to: "sv", label: "less selective" },
            ],
            caption: "From Example 2's printed output. `ship_via = 2` returns 33 rows (checked in PGlite). Few distinct values (a status flag, a boolean) usually make a poor plain B-tree index.",
          },
        },
      ],
    },
    {
      id: "planner-and-write-cost",
      heading: "When the planner ignores your index; the write cost",
      kicker: "6",
      layout: "wide",
      covers: ["When the planner ignores your index", "The write cost"],
      blocks: [
        { type: "prose", md: "The **query planner** estimates the cost of each way to run a query and picks the cheapest. On a tiny table a sequential scan reads a page or two (`orders` is 3 pages) and beats any index, so `Seq Scan` with a suitable index present is **correct**, not a bug." },
        { type: "callout", tone: "warning", title: "A demonstration switch", md: "`SET LOCAL enable_seqscan = off` discourages sequential scans for the **current transaction only**. A demonstration tool for the examples: never use it to fix a production query, because it forces the planner away from what it believes is faster. Day 58 teaches how to read plans." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One INSERT, every index",
            desc: "Every INSERT writes the table row and adds an entry to every index on the table. A table with ten indexes writes eleven structures per insert. DELETE marks index entries dead, and an UPDATE of an indexed column changes entries too.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ins", label: "INSERT one row", tone: "warning" },
              { id: "tbl", label: "table", shape: "db" },
              { id: "i1", label: "index 1", sub: "new entry" },
              { id: "i2", label: "index 2", sub: "new entry" },
              { id: "in", label: "... index 10", sub: "new entry" },
            ],
            edges: [
              { from: "ins", to: "tbl" },
              { from: "ins", to: "i1" },
              { from: "ins", to: "i2" },
              { from: "ins", to: "in" },
            ],
            caption: "Indexes also use disk space and memory and slow maintenance such as vacuuming. Rule of thumb: index the columns queries **filter, join and sort** by, check the index is used, drop indexes no query needs.",
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "7",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconceptions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "\"An index always makes queries faster; more is better.\" It helps only queries whose conditions match it, may be ignored on small or unselective cases, and always slows writes.",
            "\"Used whenever the column is in `WHERE`.\" A function on the column (`lower(ship_country) = 'germany'`) usually prevents a plain index; day 59 explains the fix.",
          ] }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Slow queries on growing tables are the most common performance problem in analytics and applications. First check: do the filter and join columns have a suitable index?" }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "CREATE [UNIQUE] INDEX [IF NOT EXISTS] index_name\nON table_name (column_1 [, column_2 ...]);\n\nDROP INDEX index_name;", caption: "`UNIQUE` also forbids duplicate values. A composite index lists columns in the order of its sort." },
        { type: "code", lang: "sql", code: "SET LOCAL enable_seqscan = off;     -- demonstration only, current transaction\nEXPLAIN (COSTS OFF) SELECT ...;     -- show the chosen plan without cost numbers" },
        { type: "comparison", title: "Terms of the day", columns: [{ title: "Meaning" }], rows: [
          { label: "B-tree", cells: ["default sorted index; `=`, ranges, `ORDER BY`, prefix `LIKE`"] },
          { label: "Composite index", cells: ["several columns, usable from the leftmost column"] },
          { label: "Unique index", cells: ["also enforces uniqueness (made by `PRIMARY KEY` and `UNIQUE`)"] },
          { label: "`Seq Scan`", cells: ["plan node that reads the whole table"] },
          { label: "`Index Scan`", cells: ["plan node that walks an index and fetches the matching rows"] },
          { label: "`pg_indexes`", cells: ["system view listing indexes: `indexname`, `indexdef`"] },
        ] },
      ],
    },
    {
      id: "examples-1-3",
      heading: "Examples 1 to 3: list indexes, measure selectivity, a key lookup",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: the indexes of a table", "Example 2: measuring selectivity", "Example 3: a lookup by primary key can use its index"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT indexname, indexdef\nFROM pg_indexes\nWHERE tablename = 'orders'\nORDER BY indexname;", caption: "Example 1: `indexdef` is the statement that would recreate each index." },
        { type: "code", lang: "text", code: "indexname | indexdef\nidx_orders_customer | CREATE INDEX idx_orders_customer ON public.orders USING btree (customer_id)\nidx_orders_employee | CREATE INDEX idx_orders_employee ON public.orders USING btree (employee_id)\norders_pkey | CREATE UNIQUE INDEX orders_pkey ON public.orders USING btree (order_id)", caption: "Output shown in the lesson (re-run on PGlite with the course's Northwind: identical)." },
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS total_rows,\n       COUNT(DISTINCT order_id) AS order_ids,\n       COUNT(DISTINCT customer_id) AS customers,\n       COUNT(DISTINCT ship_country) AS countries,\n       COUNT(DISTINCT ship_via) AS shippers\nFROM orders;", caption: "Example 2: distinct values against the row count." },
        { type: "code", lang: "text", code: "total_rows | order_ids | customers | countries | shippers\n100 | 100 | 89 | 21 | 3", caption: "Output shown in the lesson (re-run: identical). Unique; close to unique; about five rows per country; three values." },
        { type: "code", lang: "sql", code: "SET LOCAL enable_seqscan = off;\nEXPLAIN (COSTS OFF)\nSELECT * FROM orders WHERE order_id = 10250;", caption: "Example 3: at most one row. `EXPLAIN (COSTS OFF)` prints the plan without cost numbers, which vary between versions.", annotations: [
          { line: 1, note: "the plan would depend on statistics otherwise" },
        ] },
        { type: "code", lang: "text", code: "QUERY PLAN\nIndex Scan using orders_pkey on orders\n  Index Cond: (order_id = 10250)", caption: "Output shown in the lesson (re-run: identical). The lesson notes plan details may differ from PostgreSQL 16; `Index Scan` and `Seq Scan` are stable node names." },
      ],
    },
    {
      id: "examples-4-6",
      heading: "Examples 4 to 6: ignored index, forced index, composite index",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 4: an index the planner does not use on a tiny table", "Example 5: forcing the index to see what it would do", "Example 6: a composite index serves filter and sort"],
      blocks: [
        { type: "code", lang: "sql", code: "CREATE INDEX idx_orders_ship_country ON orders (ship_country);\nEXPLAIN (COSTS OFF)\nSELECT order_id FROM orders WHERE ship_country = 'Germany';", caption: "Example 4: run in a transaction that is rolled back, so the index does not stay." },
        { type: "code", lang: "text", code: "QUERY PLAN\nSeq Scan on orders\n  Filter: ((ship_country)::text = 'Germany'::text)", caption: "Output shown in the lesson (re-run: identical). 100 rows in 3 pages: the planner correctly scans." },
        { type: "code", lang: "sql", code: "CREATE INDEX idx_orders_ship_country ON orders (ship_country);\nSET LOCAL enable_seqscan = off;\nEXPLAIN (COSTS OFF)\nSELECT order_id FROM orders WHERE ship_country = 'Germany';", caption: "Example 5: only to learn how a plan would look. In real tuning, fix the index or the query.", annotations: [
          { line: 2, note: "demonstration only" },
        ] },
        { type: "code", lang: "text", code: "QUERY PLAN\nIndex Scan using idx_orders_ship_country on orders\n  Index Cond: ((ship_country)::text = 'Germany'::text)", caption: "Output shown in the lesson (re-run: identical). `Filter` became `Index Cond`." },
        { type: "code", lang: "sql", code: "CREATE INDEX idx_orders_customer_date ON orders (customer_id, order_date);\nSET LOCAL enable_seqscan = off;\nEXPLAIN (COSTS OFF)\nSELECT order_id FROM orders WHERE customer_id = 'ALFKI' ORDER BY order_date;", caption: "Example 6: equality column first, sort column second.", annotations: [
          { line: 1, note: "equality first, sort second" },
          { line: 4, note: "no Sort node needed" },
        ] },
        { type: "code", lang: "text", code: "QUERY PLAN\nIndex Scan using idx_orders_customer_date on orders\n  Index Cond: ((customer_id)::text = 'ALFKI'::text)", caption: "Output shown in the lesson (re-run: identical). With only the single-column index the plan would need a `Sort` step." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Indexes at work", columns: [{ title: "Pattern" }, { title: "Use" }], rows: [
          { label: "Lookups and joins", cells: ["Example 3", "every primary-key lookup and foreign-key join: a full scan becomes a few page reads on big tables"] },
          { label: "Reports that filter and sort", cells: ["Example 6", "\"latest orders of one customer\" without sorting a large result"] },
          { label: "Data quality", cells: ["unique index", "rejects duplicates of business keys (email, invoice number); day 55 finds existing ones"] },
          { label: "What not to index", cells: ["Example 2", "`ship_via`: three values, unselective; useless indexes only slow loads"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "12",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Indexing every column \"to be safe\".",
            "Composite index in the wrong order: leading column not in the filter.",
            "Indexing a status or flag column.",
            "\"The planner is wrong\" on a tiny table.",
            "Leaving `enable_seqscan = off` set in a session.",
            "`lower(col)` or `col + 0` in `WHERE` on a plainly indexed column.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Index what queries filter, join and sort by.",
            "Equality column first.",
            "Check selectivity first.",
            "A sequential scan is correct there.",
            "Use it in one transaction, `SET LOCAL`.",
            "Keep the column bare (day 59).",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Syntax", md: "`CREATE INDEX name ON table (col1, col2)`" },
          { term: "Leftmost prefix", md: "an index on (a, b) serves `a` and `a, b`, not `b` alone" },
          { term: "Selectivity", md: "distinct values divided by rows: high is good" },
          { term: "Cost", md: "reads faster, writes slower" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 58 preview",
      kicker: "13",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Judge four columns", md: "Which of `order_id`, `ship_country`, `ship_via`, `customer_id` deserve an index, from distinct counts?" },
          { title: "Composite index", md: "For \"orders of one `ship_country` since a given `order_date`, newest first\"." },
          { title: "Show it used", md: "`EXPLAIN (COSTS OFF)` with `SET LOCAL enable_seqscan = off`: an `Index Scan` on your index." },
          { title: "Explain the order", md: "Why `(ship_country, order_date)` and not the other way round?" },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "CREATE INDEX idx_orders_country_date ON orders (ship_country, order_date);\nSET LOCAL enable_seqscan = off;\nEXPLAIN (COSTS OFF)\nSELECT order_id, order_date FROM orders\nWHERE ship_country = 'Germany' AND order_date >= DATE '1997-01-01'\nORDER BY order_date DESC;",
            run: "none",
            output: { kind: "text", text: "QUERY PLAN\nIndex Scan Backward using idx_orders_country_date on orders\n  Index Cond: (((ship_country)::text = 'Germany'::text) AND (order_date >= '1997-01-01'::date))" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Pasted from a PGlite run against the course's Northwind copy. Distinct counts there: order_id 100 and customer_id 89 (selective, already indexed), ship_country 21 (moderate), ship_via 3 (not worth a plain index).",
            walkthrough: [
              { lines: [1, 1], md: "Equality column `ship_country` first, range and sort column `order_date` second: one country's entries sit together in date order." },
              { lines: [2, 6], md: "\"Newest first\" reads that range backwards: `Index Scan Backward`, no `Sort`. Reversed, `(order_date, ship_country)` would scatter one country across all dates." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 58 (execution plans)", md: "Run `EXPLAIN (COSTS OFF) SELECT * FROM orders o JOIN customers c ON c.customer_id = o.customer_id;` and look at the node names in the result." },
      ],
    },
  ],
  takeaways: [
    "An index is a sorted structure with row pointers; the default B-tree serves equality, ranges and sorted output.",
    "A composite index works from its leftmost column; put equality columns before range or sort columns.",
    "Selectivity decides the benefit: few matching rows, good index; a third of the table, not.",
    "Small tables are scanned sequentially even when an index exists; that is correct.",
    "Every index slows `INSERT`, `UPDATE` and `DELETE` and uses space.",
    "`SET LOCAL enable_seqscan = off` is for demonstration, never for production tuning.",
  ],
});
