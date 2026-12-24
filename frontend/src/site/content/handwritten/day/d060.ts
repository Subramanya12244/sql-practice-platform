import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d060.md (Daily day 60). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d060",
  sourceHash: "8516b219a599",
  title: "Day 60: Transactions, ACID, views and materialised views (SQL checkpoint)",
  summary: "A transaction makes a group of statements all-or-nothing (ACID: atomicity, consistency, isolation, durability) through BEGIN, COMMIT, ROLLBACK and SAVEPOINT; a view is a named query that runs on current data every time and stores nothing, while a materialised view stores its result, reads fast and goes stale until REFRESH MATERIALIZED VIEW; the day ends with a timed checkpoint over days 49 to 59.",
  author: "TC08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC08", notes: ["Content: passed. Read side by side with d060.md in full: all 15 source fences verbatim, every ##/### heading covered, ACID, autocommit, aborted transaction, SAVEPOINT, views, materialised views and the checkpoint all taught. HTC08 re-ran in PGlite 0.5.10 on public/data/northwind.sql (BEGIN..ROLLBACK): Examples 1, 2, 3 and 6 identical (FOLKO 12905.32 ... BONAP 4509.46; 13 | 0; Atlantis | 13; the eight top products). Examples 4 and 5 re-run with ./.venv-daily/bin/python -I (Python 3.14.6): identical. Sheet's own examples re-run: SAVEPOINT (Ada 70, Grace 80) and 'same change, two kinds of view' (3 | 2) in PGlite: identical; the aborted-transaction sequence sent one statement at a time gives exactly the quoted check-constraint and 'current transaction is aborted, commands ignored until end of transaction block' messages, then balance 100; revision Python solution (cpython) identical; revision SQL solution (run none) summary matches (8 categories, 3 products each, max rank 3). The trace is labelled an outline and its tentative 60 follows from 100 - 40. Walkthrough and annotation lines checked.", "Visual (text evidence only): passed. Static JSON: 4 drawn, 0 broken, 0 long label lines, 0 crowded. PDF JSON: 16 pages, 15 sections, 0 missing headings, 0 missing code lines, 0 out-of-page, 0 overlaps, 0 blank. Diagram specs read: transaction state edges (BEGIN, COMMIT, ROLLBACK, statement fails, ROLLBACK TO) match the source's rules; view vs materialised view diagram shows REFRESH as the only path from base tables to stored rows; tones match content.", "Limitation: the lead's DOM scan JSON (qa/tn/daily-common-08-visual-desktop.json and -visual-mobile.json) did not exist when this review ended, so overflow, clipping, contrast and console errors at 390 and 1280 px were not checked. No screenshots."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Explain the four ACID properties and why a group of statements needs to be one transaction.",
          "Write the `BEGIN`, `COMMIT` and `ROLLBACK` sequence, and show atomicity with a runnable standard-library example.",
          "Create a view and a materialised view, and explain when a materialised view is stale.",
          "Solve a timed set of window-function, CTE and optimisation questions in the SQL checkpoint.",
        ] },
      ],
    },
    {
      id: "acid",
      heading: "Transactions and ACID",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Transactions and ACID"],
      blocks: [
        { type: "callout", tone: "definition", title: "Transaction", md: "A group of statements the database treats as **one unit of work**. Bank transfer: subtract 100 from account A, add 100 to B. A failure between the two steps would make money vanish; a transaction guarantees **both or neither**." },
        { type: "comparison", title: "ACID", columns: [{ title: "Guarantee" }, { title: "How PostgreSQL provides it" }], rows: [
          { label: "**A**tomicity", cells: ["all statements take effect, or none do", "a failure in the middle undoes the earlier steps"] },
          { label: "**C**onsistency", cells: ["one valid state to another", "constraints (day 45), e.g. `CHECK (balance >= 0)`, foreign keys: a violating transaction is rejected"] },
          { label: "**I**solation", cells: ["no one sees another's half-finished work", "default `READ COMMITTED`: only data other transactions have committed"] },
          { label: "**D**urability", cells: ["after `COMMIT` returns, the change survives a crash", "written to the write-ahead log on disk first"] },
        ] },
      ],
    },
    {
      id: "begin-commit-rollback",
      heading: "BEGIN, COMMIT and ROLLBACK",
      kicker: "3",
      layout: "wide",
      covers: ["BEGIN, COMMIT and ROLLBACK"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "Life of a transaction",
            desc: "Without BEGIN each statement is its own automatic transaction, committed at once. BEGIN opens an explicit transaction whose changes only your session sees. COMMIT makes them permanent and visible; ROLLBACK throws them away. If a statement fails inside the transaction, PostgreSQL marks it aborted and refuses further statements until ROLLBACK. ROLLBACK TO SAVEPOINT returns to a marked point while the transaction stays open.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "auto", label: "autocommit", sub: "each statement alone", shape: "pill" },
              { id: "open", label: "in transaction", sub: "only you see changes", tone: "definition" },
              { id: "done", label: "committed", sub: "permanent, visible", tone: "result", shape: "pill" },
              { id: "undo", label: "rolled back", sub: "changes discarded", tone: "advanced", shape: "pill" },
              { id: "abort", label: "aborted", sub: "commands ignored", tone: "warning" },
              { id: "sp", label: "savepoint marked", sub: "SAVEPOINT name" },
            ],
            edges: [
              { from: "auto", to: "open", label: "BEGIN" },
              { from: "open", to: "sp", label: "SAVEPOINT" },
              { from: "sp", to: "open", label: "ROLLBACK TO", style: "dashed" },
              { from: "open", to: "done", label: "COMMIT" },
              { from: "open", to: "undo", label: "ROLLBACK" },
              { from: "open", to: "abort", label: "statement fails", tone: "warning" },
              { from: "abort", to: "undo", label: "ROLLBACK" },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "In this course's runner", md: "Every run is wrapped in a transaction that is always rolled back, and `BEGIN`, `COMMIT` and `ROLLBACK` are forbidden: the lesson shows them in plain code and demonstrates atomicity with Python's `sqlite3` (Examples 4, 5). The examples below on this sheet run in PGlite, where they are allowed." },
        {
          type: "example",
          example: {
            title: "SAVEPOINT: undo one step, keep the rest",
            lang: "sql",
            setup: "CREATE TABLE accounts (id integer PRIMARY KEY, owner text, balance integer CHECK (balance >= 0));\nINSERT INTO accounts VALUES (1, 'Ada', 100), (2, 'Grace', 50);",
            code: "BEGIN;\nUPDATE accounts SET balance = balance - 30 WHERE id = 1;\nUPDATE accounts SET balance = balance + 30 WHERE id = 2;\nSAVEPOINT before_bonus;\nUPDATE accounts SET balance = balance + 1000 WHERE id = 2;\nROLLBACK TO SAVEPOINT before_bonus;\nCOMMIT;\nSELECT owner, balance FROM accounts ORDER BY id;",
            run: "pglite",
            output: { kind: "table", columns: ["owner", "balance"], rows: [["Ada", 70], ["Grace", 80]] },
            walkthrough: [
              { lines: [1, 3], md: "The transfer of 30." },
              { lines: [4, 6], md: "A risky step after a savepoint, then undone back to the savepoint only." },
              { lines: [7, 8], md: "The transfer is committed; the bonus is not." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "After an error: commands ignored until ROLLBACK",
            lang: "sql",
            setup: "CREATE TABLE accounts (id integer PRIMARY KEY, balance integer CHECK (balance >= 0));\nINSERT INTO accounts VALUES (1, 100);",
            code: "BEGIN;\nUPDATE accounts SET balance = balance - 500 WHERE id = 1;\nSELECT balance FROM accounts;\nROLLBACK;\nSELECT balance FROM accounts;",
            run: "none",
            output: { kind: "text", text: "UPDATE   -> ERROR: new row for relation \"accounts\" violates check constraint \"accounts_balance_check\"\nSELECT   -> ERROR: current transaction is aborted, commands ignored until end of transaction block\nROLLBACK -> ok\nSELECT   -> balance 100" },
            outputNote: "Not run by the sheet's test, whose runner stops at the first error. Messages from a PGlite run that sent the five statements one at a time.",
            walkthrough: [
              { lines: [2, 2], md: "The `CHECK` constraint rejects a negative balance: consistency." },
              { lines: [3, 3], md: "Even a harmless `SELECT` is refused: the transaction is aborted." },
              { lines: [4, 5], md: "`ROLLBACK` ends it; the balance is unchanged." },
            ],
          },
        },
      ],
    },
    {
      id: "views",
      heading: "Views and materialised views",
      kicker: "4",
      layout: "wide",
      covers: ["Views", "Materialised views"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Stored query vs stored result",
            desc: "A plain view stores only query text: each SELECT from it runs the query on the current base tables, so it is always current. A materialised view ran the query once and stored the rows on disk; reads come from those stored rows, which go stale when the base tables change until REFRESH MATERIALIZED VIEW runs the query again and replaces them.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "gv", label: "View", tone: "definition" },
              { id: "gm", label: "Materialised view", tone: "advanced" },
            ],
            nodes: [
              { id: "base", label: "base tables", sub: "current data", shape: "db" },
              { id: "vq", label: "query text", sub: "no data stored", group: "gv", shape: "doc" },
              { id: "vr", label: "SELECT FROM view", sub: "runs it each time", group: "gv", tone: "result" },
              { id: "mrows", label: "stored rows", sub: "stale after changes", group: "gm", shape: "db", tone: "warning" },
              { id: "mr", label: "SELECT FROM matview", sub: "fast, like a table", group: "gm", tone: "result" },
            ],
            edges: [
              { from: "base", to: "vq", label: "read on every query" },
              { from: "vq", to: "vr" },
              { from: "base", to: "mrows", label: "REFRESH", style: "dashed" },
              { from: "mrows", to: "mr" },
            ],
          },
        },
        { type: "comparison", title: "Which one?", columns: [{ title: "View" }, { title: "Materialised view" }], rows: [
          { label: "stores", cells: ["the query text", "the result, on disk"] },
          { label: "freshness", cells: ["always current: base-table changes show at once", "**stale** until `REFRESH MATERIALIZED VIEW name`"] },
          { label: "read speed", cells: ["the query runs every time", "as fast as a table"] },
          { label: "use for", cells: ["naming a complex query, a stable simplified shape for analysts, hiding columns", "heavy aggregations that tolerate delay, refreshed on a schedule"] },
        ] },
        {
          type: "example",
          example: {
            title: "Same change, two kinds of view",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id integer PRIMARY KEY, ship_country text);\nINSERT INTO orders VALUES (1, 'Germany'), (2, 'Germany'), (3, 'France');",
            code: "CREATE VIEW v_germany AS\nSELECT COUNT(*) AS orders FROM orders WHERE ship_country = 'Germany';\nCREATE MATERIALIZED VIEW mv_germany AS\nSELECT COUNT(*) AS orders FROM orders WHERE ship_country = 'Germany';\n\nINSERT INTO orders VALUES (4, 'Germany');\n\nSELECT (SELECT orders FROM v_germany) AS plain_view,\n       (SELECT orders FROM mv_germany) AS materialised_view;",
            run: "pglite",
            output: { kind: "table", columns: ["plain_view", "materialised_view"], rows: [[3, 2]] },
            walkthrough: [
              { lines: [1, 4], md: "Both made when Germany has 2 orders." },
              { lines: [6, 6], md: "A third German order arrives." },
              { lines: [8, 9], md: "The view re-runs its query: 3. The materialised view still holds 2 until refreshed." },
            ],
          },
        },
      ],
    },
    {
      id: "checkpoint",
      heading: "The checkpoint",
      kicker: "5",
      covers: ["The checkpoint"],
      blocks: [
        { type: "steps", items: [
          { title: "Scope", md: "Days 49 to 59: windowed aggregates, ranking, `LAG`, running totals, `NTILE` and percentiles, recursive CTEs, deduplication, retention, indexes and plans." },
          { title: "Timer", md: "60 minutes for the independent exercises, without opening the lessons." },
          { title: "Afterwards", md: "Use the revision notes to find what to review." },
          { title: "Mastery", md: "All independent exercises solved.", tone: "result" },
        ] },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "6",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Believed", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "\"A view makes a query faster\": a plain view only saves typing; its query still runs each time, planned as part of the outer query.",
            "\"`ROLLBACK` can undo a committed transaction\": once committed, only a new statement can reverse it.",
          ] }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Loading orders, moving stock, posting payments: multi-table changes must be atomic or the data becomes inconsistent.",
            "Analytics teams publish stable, tested metric definitions as views and materialised views.",
          ] }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "7",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "BEGIN;\nUPDATE accounts SET balance = balance - 100 WHERE id = 1;\nUPDATE accounts SET balance = balance + 100 WHERE id = 2;\nCOMMIT;      -- make both changes permanent\n-- or: ROLLBACK;   -- undo both changes", caption: "Shown, not executed, in the lesson: the course runner manages the transaction itself.", annotations: [
          { line: 1, note: "only your session sees what follows" },
          { line: 4, note: "both updates, or (line 5) neither" },
        ] },
        { type: "code", lang: "sql", code: "BEGIN;\nSAVEPOINT before_risky_step;\n-- ... a statement that might fail ...\nROLLBACK TO SAVEPOINT before_risky_step;   -- undo only back to the savepoint\nCOMMIT;", caption: "Partial rollback inside one transaction." },
        { type: "code", lang: "sql", code: "CREATE [OR REPLACE] VIEW view_name AS select_query;\nDROP VIEW view_name;\n\nCREATE MATERIALIZED VIEW view_name AS select_query;\nREFRESH MATERIALIZED VIEW view_name;\nDROP MATERIALIZED VIEW view_name;" },
        { type: "table", columns: ["Item", "Meaning"], rows: [
          ["`BEGIN` / `COMMIT` / `ROLLBACK`", "Start, make permanent, undo a transaction"],
          ["`SAVEPOINT name`", "Partial rollback point inside a transaction"],
          ["ACID", "Atomicity, Consistency, Isolation, Durability"],
          ["View", "Named query, always current, stores no data"],
          ["Materialised view", "Stored result, fast to read, stale until refreshed"],
          ["`REFRESH MATERIALIZED VIEW`", "Recompute the stored result"],
        ] },
      ],
    },
    {
      id: "examples-1-3",
      heading: "Examples 1 to 3: a view, a stale materialised view, a refresh",
      kicker: "8",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: create a view and query it", "Example 2: a materialised view goes stale", "Example 3: REFRESH brings it up to date"],
      blocks: [
        { type: "code", lang: "sql", code: "CREATE VIEW customer_revenue AS\nSELECT o.customer_id,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\nFROM orders AS o\nJOIN order_details AS od ON od.order_id = o.order_id\nGROUP BY o.customer_id;\n\nSELECT customer_id, revenue\nFROM customer_revenue\nORDER BY revenue DESC, customer_id\nLIMIT 5;", caption: "Example 1: created and used in one run (the runner rolls it back, so it can run again).", annotations: [
          { line: 1, note: "stores the query, not the numbers" },
          { line: 9, note: "used like a table" },
        ] },
        { type: "code", lang: "text", code: "customer_id | revenue\nFOLKO | 12905.32\nGOURL | 9578.85\nBOLID | 8095.04\nALFKI | 4703.69\nBONAP | 4509.46", caption: "Output shown in the lesson." },
        { type: "code", lang: "sql", code: "CREATE MATERIALIZED VIEW orders_by_country AS\nSELECT ship_country, COUNT(*) AS orders\nFROM orders\nGROUP BY ship_country;\n\nUPDATE orders SET ship_country = 'Atlantis' WHERE ship_country = 'Germany';\n\nSELECT (SELECT orders FROM orders_by_country WHERE ship_country = 'Germany') AS stored_in_view,\n       (SELECT COUNT(*) FROM orders WHERE ship_country = 'Germany') AS live_in_table;", caption: "Example 2: move every German order to \"Atlantis\" after creating the view.", annotations: [
          { line: 6, note: "the base table changes" },
        ] },
        { type: "code", lang: "text", code: "stored_in_view | live_in_table\n13 | 0", caption: "Output shown in the lesson: the view is **stale**." },
        { type: "code", lang: "sql", code: "CREATE MATERIALIZED VIEW orders_by_country AS\nSELECT ship_country, COUNT(*) AS orders\nFROM orders\nGROUP BY ship_country;\n\nUPDATE orders SET ship_country = 'Atlantis' WHERE ship_country = 'Germany';\nREFRESH MATERIALIZED VIEW orders_by_country;\n\nSELECT ship_country, orders\nFROM orders_by_country\nWHERE ship_country IN ('Germany', 'Atlantis')\nORDER BY ship_country;", caption: "Example 3: the same steps plus a refresh.", annotations: [
          { line: 7, note: "runs the query again, replaces the rows" },
        ] },
        { type: "code", lang: "text", code: "ship_country | orders\nAtlantis | 13", caption: "Output shown in the lesson: no Germany row any more." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["ship_country", "orders"], rows: [["Germany", 13]], caption: "stored before the UPDATE" }],
          op: "REFRESH MATERIALIZED VIEW orders_by_country",
          opLang: "sql",
          output: { type: "table", columns: ["ship_country", "orders"], rows: [["Atlantis", 13]], highlightRows: [0] },
          caption: "The two rows of interest, from the lesson's outputs of Examples 2 and 3.",
        },
      ],
    },
    {
      id: "examples-4-5",
      heading: "Examples 4 and 5: atomicity in Python's sqlite3",
      kicker: "9",
      layout: "two-col",
      covers: ["Example 4: a transaction that commits", "Example 5: atomicity, a failed transfer is rolled back"],
      blocks: [
        { type: "callout", tone: "definition", title: "SQLite, not PostgreSQL", md: "Placeholder `?` (not `%s`), transactions start implicitly, looser column types. `with conn:` **commits** when the block ends normally and **rolls back** when it raises." },
        { type: "code", lang: "python", code: "import sqlite3\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT, balance INTEGER CHECK (balance >= 0))\")\nconn.executemany(\"INSERT INTO accounts VALUES (?, ?, ?)\", [(1, \"Ada\", 100), (2, \"Grace\", 50)])\nconn.commit()\n\ndef balances():\n    return conn.execute(\"SELECT owner, balance FROM accounts ORDER BY id\").fetchall()\n\ndef transfer(src, dst, amount):\n    with conn:  # COMMIT if the block finishes, ROLLBACK if it raises\n        conn.execute(\"UPDATE accounts SET balance = balance - ? WHERE id = ?\", (amount, src))\n        cur = conn.execute(\"UPDATE accounts SET balance = balance + ? WHERE id = ?\", (amount, dst))\n        if cur.rowcount == 0:\n            raise LookupError(\"destination account does not exist\")\n\ntransfer(1, 2, 30)\nprint(\"after transfer:\", balances())", caption: "Example 4: Ada 100, Grace 50; move 30.", annotations: [
          { line: 12, note: "the transaction boundary" },
          { line: 15, note: "no row updated: the destination is missing" },
        ] },
        { type: "code", lang: "text", code: "after transfer: [('Ada', 70), ('Grace', 80)]", caption: "Output shown in the lesson: both rows changed together." },
        { type: "code", lang: "python", code: "import sqlite3\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT, balance INTEGER CHECK (balance >= 0))\")\nconn.executemany(\"INSERT INTO accounts VALUES (?, ?, ?)\", [(1, \"Ada\", 100), (2, \"Grace\", 50)])\nconn.commit()\n\ndef transfer(src, dst, amount):\n    with conn:\n        conn.execute(\"UPDATE accounts SET balance = balance - ? WHERE id = ?\", (amount, src))\n        cur = conn.execute(\"UPDATE accounts SET balance = balance + ? WHERE id = ?\", (amount, dst))\n        if cur.rowcount == 0:\n            raise LookupError(\"destination account does not exist\")\n\ntry:\n    transfer(1, 99, 40)\nexcept LookupError as error:\n    print(\"failed:\", error)\nprint(\"balances:\", conn.execute(\"SELECT owner, balance FROM accounts ORDER BY id\").fetchall())\n\ntry:\n    transfer(1, 2, 500)   # the CHECK constraint (consistency) rejects a negative balance\nexcept Exception as error:\n    print(\"rejected:\", type(error).__name__)\nprint(\"balances:\", conn.execute(\"SELECT owner, balance FROM accounts ORDER BY id\").fetchall())", caption: "Example 5: account 99 does not exist; then a transfer too large.", annotations: [
          { line: 16, note: "debit of 40 runs, then the credit finds no row" },
          { line: 22, note: "Ada would go to -400: `CHECK` fails" },
        ] },
        { type: "code", lang: "text", code: "failed: destination account does not exist\nbalances: [('Ada', 100), ('Grace', 50)]\nrejected: IntegrityError\nbalances: [('Ada', 100), ('Grace', 50)]", caption: "Output shown in the lesson." },
        {
          type: "trace",
          code: "transfer(1, 99, 40)\n    debit Ada 40\n    credit account 99: 0 rows -> raise\n    leave with conn: -> ROLLBACK\nbalances()",
          steps: [
            { line: 2, vars: { "Ada": "60 (tentative)", "Grace": "50" }, note: "The debit has run inside the transaction." },
            { line: 3, vars: { "Ada": "60 (tentative)", "Grace": "50" }, note: "`rowcount == 0`: `LookupError` is raised." },
            { line: 4, vars: { "Ada": "100", "Grace": "50" }, note: "The exception leaves `with conn:`: rollback undoes the debit." },
            { line: 5, vars: { "Ada": "100", "Grace": "50" }, note: "As printed: `[('Ada', 100), ('Grace', 50)]`." },
          ],
          caption: "Outline (not code) of Example 5's first transfer, step by step. The tentative 60 follows from 100 - 40; the final balances are the lesson's printed output.",
        },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: a view with ranking and a join",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 6: a view that combines ranking and a join"],
      blocks: [
        { type: "code", lang: "sql", code: "CREATE VIEW ranked_products AS\nSELECT p.category_id, c.category_name, p.product_name, p.unit_price,\n       ROW_NUMBER() OVER (PARTITION BY p.category_id ORDER BY p.unit_price DESC, p.product_id) AS price_rank\nFROM products AS p\nJOIN categories AS c ON c.category_id = p.category_id;\n\nSELECT category_name, product_name, unit_price\nFROM ranked_products\nWHERE price_rank = 1\nORDER BY category_name;", caption: "The day 50 ranking pattern, stored once.", annotations: [
          { line: 3, note: "rank inside each category, dearest first" },
          { line: 9, note: "a simple filter on the view: no window code repeated" },
        ] },
        { type: "code", lang: "text", code: "category_name | product_name | unit_price\nBeverages | Côte de Blaye | 263.50\nCondiments | Vegie-spread | 43.90\nConfections | Sir Rodney's Marmalade | 81.00\nDairy Products | Raclette Courdavault | 55.00\nGrains/Cereals | Gnocchi di nonna Alice | 38.00\nMeat/Poultry | Thüringer Rostbratwurst | 123.79\nProduce | Manjimup Dried Apples | 53.00\nSeafood | Carnarvon Tigers | 62.50", caption: "Output shown in the lesson: the top product per category." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Where these tools earn their keep", columns: [{ title: "Tool" }, { title: "Why" }], rows: [
          { label: "Money, stock and orders", cells: ["one transaction (Example 5)", "debit and credit, reserve and ship, header and lines: no half-posted data"] },
          { label: "Data loads", cells: ["one transaction per day's load", "a failure leaves yesterday's consistent state, not a mix of two days"] },
          { label: "Stable business definitions", cells: ["views (Examples 1, 6)", "everyone queries one definition of \"revenue\"; change it in one place"] },
          { label: "Fast dashboards", cells: ["materialised view + nightly `REFRESH` (Examples 2, 3)", "instant reads; data up to a day old"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "12",
      layout: "wide",
      covers: ["Daily review", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Common mistakes", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Forgetting `COMMIT`: changes visible only in your session, lost when it ends.",
            "Continuing after an error: `current transaction is aborted, commands ignored until end of transaction block`.",
            "Assuming a plain view stores data or speeds queries up.",
            "Reading a materialised view and forgetting it may be stale.",
            "A multi-step change without a transaction: half-applied data after a failure.",
            "Holding a transaction open for a long time: blocks other work, delays clean-up.",
          ] }] },
          right: { title: "Instead", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "End every transaction with `COMMIT` or `ROLLBACK`.",
            "Issue `ROLLBACK`, then retry.",
            "Use a materialised view when you need stored results.",
            "Schedule `REFRESH` and show the refresh time.",
            "Wrap related steps in `BEGIN` ... `COMMIT`.",
            "Keep transactions short.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "ACID", md: "all-or-nothing, valid state, isolated from others, safe after commit" },
          { term: "Transaction", md: "`BEGIN; ...; COMMIT;` or `ROLLBACK;`" },
          { term: "Views", md: "`CREATE VIEW v AS ...`; materialised: add `REFRESH MATERIALIZED VIEW v`" },
          { term: "Checkpoint areas", md: "windows, ranking, `LAG`, frames, `NTILE`, recursion, dedupe, cohorts, indexes, plans, rewrites" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 61 preview",
      kicker: "13",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Python", md: "`sqlite3` in memory, table `stock(item TEXT PRIMARY KEY, qty INTEGER CHECK (qty >= 0))` with two items; `move(src, dst, n)` in one transaction, printing quantities after." },
          { title: "Two moves", md: "One that succeeds, one that fails because the source has too few units." },
          { title: "SQL", md: "A view of the top three products by price in each category (day 50 ranking), and a query on it." },
          { title: "Check", md: "After the failed move the quantities equal those before it; the view returns at most three rows per category." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible Python solution (try it yourself first)",
            lang: "python",
            code: "import sqlite3\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE stock (item TEXT PRIMARY KEY, qty INTEGER CHECK (qty >= 0))\")\nconn.executemany(\"INSERT INTO stock VALUES (?, ?)\", [(\"pen\", 10), (\"ink\", 3)])\nconn.commit()\n\ndef quantities():\n    return conn.execute(\"SELECT item, qty FROM stock ORDER BY item\").fetchall()\n\ndef move(src, dst, n):\n    try:\n        with conn:\n            conn.execute(\"UPDATE stock SET qty = qty - ? WHERE item = ?\", (n, src))\n            conn.execute(\"UPDATE stock SET qty = qty + ? WHERE item = ?\", (n, dst))\n    except sqlite3.IntegrityError as error:\n        print(\"failed:\", error)\n    print(quantities())\n\nmove(\"pen\", \"ink\", 4)\nmove(\"ink\", \"pen\", 20)",
            run: "cpython",
            output: { kind: "text", text: "[('ink', 7), ('pen', 6)]\nfailed: CHECK constraint failed: qty >= 0\n[('ink', 7), ('pen', 6)]" },
            walkthrough: [
              { lines: [11, 18], md: "Both updates inside `with conn:`; a `CHECK` failure rolls both back." },
              { lines: [20, 20], md: "pen 10 to 6, ink 3 to 7." },
              { lines: [21, 21], md: "ink has only 7: the debit breaks `qty >= 0`, quantities unchanged." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "One possible SQL solution",
            lang: "sql",
            code: "CREATE VIEW top3_products AS\nSELECT category_id, product_name, unit_price, price_rank\nFROM (\n  SELECT p.category_id, p.product_name, p.unit_price,\n         ROW_NUMBER() OVER (PARTITION BY p.category_id\n                            ORDER BY p.unit_price DESC, p.product_id) AS price_rank\n  FROM products AS p\n) AS ranked\nWHERE price_rank <= 3;\n\nSELECT category_id, COUNT(*) AS products, MAX(price_rank) AS max_rank\nFROM top3_products\nGROUP BY category_id\nORDER BY category_id;",
            run: "none",
            output: { kind: "text", text: "category_id | products | max_rank\n1..8        | 3        | 3   (same for all 8 categories)" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run against the course's Northwind copy, rolled back afterwards.",
            walkthrough: [
              { lines: [1, 9], md: "Rank inside each category in a subquery; keep ranks 1 to 3." },
              { lines: [11, 14], md: "The check: never more than three rows per category." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 61 (testing with pytest)", md: "`assert`, test discovery, running pytest, testing exceptions. Write a small function such as `def add(a, b): return a + b` and think how you would check by hand that it works for three different inputs." },
      ],
    },
  ],
  takeaways: [
    "A transaction is all or nothing: ACID means atomicity, consistency, isolation and durability.",
    "`BEGIN` starts, `COMMIT` makes permanent, `ROLLBACK` undoes; without `BEGIN` each statement is its own transaction.",
    "A failed statement aborts a PostgreSQL transaction until `ROLLBACK`; `SAVEPOINT` allows a partial rollback.",
    "A view is a saved query, always current, storing nothing; a materialised view stores results and needs `REFRESH`.",
    "The checkpoint tests days 49 to 59: use the results to decide what to revisit.",
  ],
  omitted: [
    { heading: "Key takeaways", reason: "Carried over as the takeaways (quick revision) card at the end of the sheet." },
  ],
});
