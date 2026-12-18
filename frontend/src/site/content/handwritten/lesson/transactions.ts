import { defineHandwrittenNote } from "../../../lib/dual/types";

const STOCK_SETUP =
  "CREATE TABLE products (product_id int PRIMARY KEY, product_name text, units_in_stock int CHECK (units_in_stock >= 0));\nINSERT INTO products VALUES (1, 'Chai', 21), (2, 'Chang', 22);";

/** Handwritten counterpart of content/lessons/18-transactions.md (/learn/transactions). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:transactions",
  sourceHash: "afa0f28fd842",
  title: "Transactions: all or nothing",
  summary: "A transaction groups statements so they succeed or fail together (ACID); savepoints undo part of the work, isolation levels decide what concurrent transactions see, and FOR UPDATE locks rows you are about to change.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL2", notes: ["Content: passed. sourceHash matches; read side by side with lessons/18-transactions.md in full; ACID glossary and isolation table verbatim; all 7 printed fences verbatim (3 examples run unchanged plus printed copies). PGlite gate re-ran 6 examples: match. Re-run: aborted-transaction step texts (`duplicate key value violates unique constraint \"t_pkey\"`, `current transaction is aborted, commands ignored until end of transaction block`) and the first insert gone after ROLLBACK; READ UNCOMMITTED is reported as `read uncommitted`; site Northwind stock 21 and 22, order_details 250, default `read committed`. The lost-update sequence diagram is correct for READ COMMITTED (B's FOR UPDATE re-reads 19).", "Visual: passed. Shared preview (port 4500), e2e/dual-qa-hl2.spec.ts at 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 overflow, switcher once, all figures drawn, 0 clipped or overlapping SVG text, 0 contrast failures, one h1, no heading skips; screenshots sampled. PDF (src/test/dualQaPdfHL2.test.ts): every section heading present, no text off the page, no blank pages, no overlaps; 10 pages."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: ACID",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Transaction", md: "Groups statements so they **succeed or fail together**." },
        {
          type: "glossary",
          items: [
            { term: "Atomicity", md: "All or nothing.", tone: "definition" },
            { term: "Consistency", md: "Constraints hold.", tone: "definition" },
            { term: "Isolation", md: "Concurrent transactions do not see each other's partial work.", tone: "definition" },
            { term: "Durability", md: "Committed data survives crashes.", tone: "definition" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A transaction ends one of two ways",
            desc: "BEGIN opens the transaction. Each statement's changes are visible only inside it. COMMIT makes all of them permanent at once; ROLLBACK, or an error followed by ROLLBACK, discards all of them.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "begin", label: "BEGIN", shape: "pill" },
              { id: "work", label: "statements", sub: "changes visible only inside", tone: "definition" },
              { id: "ok", label: "all succeeded?", shape: "diamond" },
              { id: "commit", label: "COMMIT", sub: "every change kept", tone: "result" },
              { id: "rollback", label: "ROLLBACK", sub: "every change discarded", tone: "warning" },
            ],
            edges: [
              { id: "e1", from: "begin", to: "work" },
              { id: "e2", from: "work", to: "ok" },
              { id: "e3", from: "ok", to: "commit", label: "yes" },
              { id: "e4", from: "ok", to: "rollback", label: "no / changed mind" },
            ],
            steps: [
              { label: "Open the transaction", show: ["begin", "work", "e1"] },
              { label: "Decide at the end", show: ["ok", "e2"] },
              { label: "Keep everything", show: ["commit", "e3"] },
              { label: "…or nothing", show: ["rollback", "e4"] },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Atomicity: the second update fails, so the first is undone too",
            lang: "sql",
            setup: STOCK_SETUP + "\nCREATE FUNCTION try_sql(stmt text) RETURNS text LANGUAGE plpgsql AS $$\nBEGIN EXECUTE stmt; RETURN 'committed'; EXCEPTION WHEN others THEN RETURN 'rolled back: ' || SQLERRM; END $$;",
            code: "CREATE TABLE attempt AS\nSELECT try_sql('UPDATE products SET units_in_stock = units_in_stock + 30 WHERE product_id = 2;\n                UPDATE products SET units_in_stock = units_in_stock - 30 WHERE product_id = 1') AS outcome;\nSELECT (SELECT outcome FROM attempt) AS outcome,\n       string_agg(product_name || ' ' || units_in_stock, ', ' ORDER BY product_id) AS stock_after\nFROM products;",
            run: "pglite",
            output: { kind: "table", columns: ["outcome", "stock_after"], rows: [["rolled back: new row for relation \"products\" violates check constraint \"products_units_in_stock_check\"", "Chai 21, Chang 22"]] },
            walkthrough: [
              { lines: [2, 3], md: "Move 30 units from Chai (21 in stock) to Chang. The `+30` succeeds, then the `-30` breaks `CHECK (units_in_stock >= 0)`. `try_sql` (in the setup) runs both inside one PL/pgSQL exception block, which undoes them as a unit, like a transaction." },
              { lines: [4, 6], md: "Chang is back at 22: the half-done move left no trace." },
            ],
          },
        },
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
          code: "BEGIN;                         -- or START TRANSACTION\n  ...statements...\n  SAVEPOINT sp;\n  ...\n  ROLLBACK TO SAVEPOINT sp;    -- undo back to the savepoint\nCOMMIT;                        -- or ROLLBACK;\n\nBEGIN ISOLATION LEVEL REPEATABLE READ;\nSELECT ... FOR UPDATE;         -- lock rows you intend to change",
          annotations: [
            { line: 3, note: "A named point inside the transaction." },
            { line: 5, note: "Undo only the work after `sp`; the transaction stays open." },
            { line: 8, note: "Choose the isolation level as the transaction starts." },
            { line: 9, note: "Other transactions that try to change or lock these rows wait until you commit or roll back." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "ROLLBACK TO SAVEPOINT undoes part of the work",
            desc: "Inside one transaction: the UPDATE runs, SAVEPOINT before_delete marks a point, the DELETE runs, ROLLBACK TO SAVEPOINT undoes only the DELETE, and COMMIT keeps the UPDATE.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "upd", label: "UPDATE prices", tone: "result" },
              { id: "sp", label: "SAVEPOINT", sub: "before_delete", shape: "pill", tone: "definition" },
              { id: "del", label: "DELETE lines", tone: "warning" },
              { id: "back", label: "ROLLBACK TO", sub: "before_delete", tone: "warning" },
              { id: "commit", label: "COMMIT", sub: "UPDATE kept, DELETE gone", tone: "result" },
            ],
            edges: [
              { id: "e1", from: "upd", to: "sp" },
              { id: "e2", from: "sp", to: "del" },
              { id: "e3", from: "del", to: "back" },
              { id: "e4", from: "back", to: "sp", label: "rewind", style: "dashed" },
              { id: "e5", from: "back", to: "commit" },
            ],
          },
        },
      ],
    },
    {
      id: "isolation",
      heading: "Isolation levels in PostgreSQL",
      kicker: "3",
      layout: "wide",
      covers: ["Isolation levels in PostgreSQL"],
      blocks: [
        {
          type: "comparison",
          title: "What each level prevents",
          columns: [{ title: "Dirty read" }, { title: "Non-repeatable read" }, { title: "Phantom read" }, { title: "Serialization anomaly" }],
          rows: [
            { label: "`READ COMMITTED` (default)", cells: ["no", "possible", "possible", "possible"] },
            { label: "`REPEATABLE READ`", cells: ["no", "no", "no (in PostgreSQL)", "possible"] },
            { label: "`SERIALIZABLE`", cells: ["no", "no", "no", "no"], verdict: "good" },
          ],
          note: "`READ UNCOMMITTED` is accepted but behaves like `READ COMMITTED`. Under `REPEATABLE READ` and `SERIALIZABLE`, conflicting transactions may fail with a serialization error and must be retried.",
        },
        {
          type: "glossary",
          items: [
            { term: "Dirty read", md: "Seeing another transaction's uncommitted change. Never happens in PostgreSQL." },
            { term: "Non-repeatable read", md: "Reading the same row twice and getting different values because someone committed in between." },
            { term: "Phantom read", md: "Re-running a query and getting new or missing rows." },
            { term: "Serialization anomaly", md: "A result no one-at-a-time order of the transactions could have produced." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Which level is this transaction using?",
            lang: "sql",
            code: "BEGIN ISOLATION LEVEL REPEATABLE READ;\nSHOW transaction_isolation;",
            run: "pglite",
            output: { kind: "table", columns: ["transaction_isolation"], rows: [["repeatable read"]] },
            walkthrough: [{ lines: [2, 2], md: "Without the `ISOLATION LEVEL` clause it shows the default, `read committed`. `READ UNCOMMITTED` is accepted and reported as such, but behaves like read committed." }],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on sample tables",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "The lesson's three examples run unchanged below on small self-contained tables, followed by a `SELECT` to show the result." },
        {
          type: "example",
          example: {
            title: "Move stock atomically",
            lang: "sql",
            setup: STOCK_SETUP,
            code: "BEGIN;\nUPDATE products SET units_in_stock = units_in_stock - 10 WHERE product_id = 1;\nUPDATE products SET units_in_stock = units_in_stock + 10 WHERE product_id = 2;\nCOMMIT;\nSELECT product_id, product_name, units_in_stock FROM products ORDER BY product_id;",
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "product_name", "units_in_stock"], rows: [["1", "Chai", "11"], ["2", "Chang", "32"]] },
            walkthrough: [
              { lines: [1, 4], md: "Both updates become visible to others at `COMMIT`, together: nobody ever sees the 10 units missing from both products." },
              { lines: [5, 5], md: "21 − 10 = 11 and 22 + 10 = 32." },
            ],
          },
        },
        { type: "code", lang: "sql", code: "BEGIN;\nUPDATE products SET units_in_stock = units_in_stock - 10 WHERE product_id = 1;\nUPDATE products SET units_in_stock = units_in_stock + 10 WHERE product_id = 2;\nCOMMIT;", caption: "The lesson's code, as printed." },
        {
          type: "example",
          example: {
            title: "Savepoint to undo part of the work",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int PRIMARY KEY, category_id int, unit_price numeric(10,2));\nCREATE TABLE order_details (order_id int, product_id int, quantity int);\nINSERT INTO products VALUES (1, 1, 18.00), (2, 1, 19.00), (3, 2, 10.00);\nINSERT INTO order_details VALUES (10248, 1, 12), (10248, 2, 3), (10249, 3, 4);",
            code: "BEGIN;\nUPDATE products SET unit_price = unit_price * 1.1 WHERE category_id = 1;\nSAVEPOINT before_delete;\nDELETE FROM order_details WHERE quantity < 5;\nROLLBACK TO SAVEPOINT before_delete;   -- the delete is undone, the update stays\nCOMMIT;\nSELECT (SELECT string_agg(unit_price::text, ', ' ORDER BY product_id) FROM products) AS prices,\n       (SELECT COUNT(*) FROM order_details) AS order_lines;",
            run: "pglite",
            output: { kind: "table", columns: ["prices", "order_lines"], rows: [["19.80, 20.90, 10.00", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "Category 1 prices rise 10%: 18.00 → 19.80, 19.00 → 20.90." },
              { lines: [4, 5], md: "Two of the three lines are deleted, then the rollback to the savepoint brings them back: still 3." },
            ],
          },
        },
        { type: "code", lang: "sql", code: "BEGIN;\nUPDATE products SET unit_price = unit_price * 1.1 WHERE category_id = 1;\nSAVEPOINT before_delete;\nDELETE FROM order_details WHERE quantity < 5;\nROLLBACK TO SAVEPOINT before_delete;   -- the delete is undone, the update stays\nCOMMIT;", caption: "The lesson's code, as printed." },
        {
          type: "example",
          example: {
            title: "Lock a row before changing it",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int PRIMARY KEY, units_in_stock int);\nINSERT INTO products VALUES (1, 21);",
            code: "BEGIN;\nSELECT units_in_stock FROM products WHERE product_id = 1 FOR UPDATE;\nUPDATE products SET units_in_stock = units_in_stock - 1 WHERE product_id = 1;\nCOMMIT;\nSELECT units_in_stock FROM products WHERE product_id = 1;",
            run: "pglite",
            output: { kind: "table", columns: ["units_in_stock"], rows: [["20"]] },
            walkthrough: [{ lines: [2, 2], md: "`FOR UPDATE` locks the row until `COMMIT`: a second session running the same block waits here, then reads the new value. One session cannot show the wait; the diagram below draws it." }],
          },
        },
        { type: "code", lang: "sql", code: "BEGIN;\nSELECT units_in_stock FROM products WHERE product_id = 1 FOR UPDATE;\nUPDATE products SET units_in_stock = units_in_stock - 1 WHERE product_id = 1;\nCOMMIT;", caption: "The lesson's code, as printed." },
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "Read-then-write: lost update vs FOR UPDATE",
            desc: "Two sessions each sell one unit of a product with 21 in stock. First round, without a lock: both read 21 and both write 20, so one sale is lost. Second round, with SELECT ... FOR UPDATE: A locks the row and reads 20; B's locking read waits until A has written 19 and committed, then B reads 19, the current value.",
            provenance: "conceptual",
            lanes: [
              { id: "a", label: "session A" },
              { id: "db", label: "products row" },
              { id: "b", label: "session B" },
            ],
            nodes: [
              { id: "a", label: "session A", lane: "a", shape: "actor" },
              { id: "db", label: "stock = 21", lane: "db", shape: "db" },
              { id: "b", label: "session B", lane: "b", shape: "actor" },
            ],
            edges: [
              { id: "s1", from: "a", to: "db", label: "no lock: read 21", kind: "message", tone: "warning" },
              { id: "s2", from: "b", to: "db", label: "no lock: read 21", kind: "message", tone: "warning" },
              { id: "s3", from: "a", to: "db", label: "write 20, commit", kind: "message" },
              { id: "s4", from: "b", to: "db", label: "write 20: A's sale lost", kind: "message", tone: "warning" },
              { id: "s5", from: "a", to: "db", label: "FOR UPDATE: lock, read 20", kind: "message", tone: "result" },
              { id: "s6", from: "b", to: "db", label: "FOR UPDATE: waits…", kind: "async" },
              { id: "s7", from: "a", to: "db", label: "write 19, commit", kind: "message", tone: "result" },
              { id: "s8", from: "db", to: "b", label: "lock granted: read 19", kind: "return", tone: "result" },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "5",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "BEGIN", md: "Transaction open." },
            { title: "INSERT INTO t VALUES (1)", md: "OK." },
            { title: "INSERT INTO t VALUES (1)", md: "`duplicate key value violates unique constraint \"t_pkey\"`", tone: "warning" },
            { title: "SELECT 1", md: "`current transaction is aborted, commands ignored until end of transaction block`", tone: "warning" },
            { title: "ROLLBACK", md: "Only now does the session accept statements again; the first insert is gone too.", tone: "result" },
          ],
        },
        { type: "margin", tone: "warning", md: "Statement by statement in PGlite: after an error inside a transaction, PostgreSQL rejects further statements until `ROLLBACK` (or `ROLLBACK TO SAVEPOINT`)." },
        {
          type: "example",
          example: {
            title: "DDL is transactional too",
            lang: "sql",
            code: "BEGIN;\nCREATE TABLE scratch (id int);\nROLLBACK;\nSELECT to_regclass('scratch') IS NULL AS table_gone;",
            run: "pglite",
            output: { kind: "table", columns: ["table_gone"], rows: [["true"]] },
            walkthrough: [{ lines: [3, 4], md: "A rolled-back `CREATE TABLE` disappears: `to_regclass` finds no such table." }],
          },
        },
        {
          type: "comparison",
          title: "Two more traps",
          columns: [{ title: "Why it hurts", tone: "warning" }, { title: "Fix", tone: "result" }],
          rows: [
            { label: "Long-running transactions", cells: ["hold locks and block vacuum", "keep them short"] },
            { label: "Read-then-write without a lock", cells: ["concurrent updates can be lost (diagram above)", "`SELECT ... FOR UPDATE`, or a stricter isolation level"] },
          ],
        },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "6",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The practice runner already wraps your SQL in a transaction that is rolled back, so use savepoints to experiment. The lesson's three prompts, each with its solution as printed; try them at [/learn/transactions](/learn/transactions) first." },
        { type: "steps", items: [{ title: "1. Move 10 units from product 1 to product 2, return both." }] },
        { type: "code", lang: "sql", code: "UPDATE products SET units_in_stock = units_in_stock - 10 WHERE product_id = 1; UPDATE products SET units_in_stock = units_in_stock + 10 WHERE product_id = 2; SELECT product_id, units_in_stock FROM products WHERE product_id IN (1, 2) ORDER BY product_id;", caption: "Solution (from the lesson). On the site's Northwind (stock 21 and 22) this gives 11 and 32, as in section 4." },
        { type: "steps", items: [{ title: "2. Savepoint, delete all order lines, roll back, count." }] },
        { type: "code", lang: "sql", code: "SAVEPOINT sp; DELETE FROM order_details; ROLLBACK TO SAVEPOINT sp; SELECT COUNT(*) AS line_count FROM order_details;", caption: "Solution (from the lesson). Re-run on Northwind: 250, nothing was lost." },
        { type: "steps", items: [{ title: "3. The current isolation level." }] },
        { type: "code", lang: "sql", code: "SHOW transaction_isolation;", caption: "Solution (from the lesson). Default: read committed." },
        { type: "bullets", items: ["**Related SQL Practice question:** [Unshipped orders older than 30 days](/questions/q163-unshipped-orders-older-than-30-days).", "**Related lessons:** [Modifying data](/learn/modifying-data), [DDL and constraints](/learn/ddl-constraints)."] },
      ],
    },
  ],
  takeaways: [
    "`BEGIN` ... `COMMIT` keeps every change; `ROLLBACK` discards every change (ACID: all or nothing).",
    "`SAVEPOINT` + `ROLLBACK TO SAVEPOINT` undo part of the work and keep the transaction open.",
    "Default isolation is `READ COMMITTED`; stricter levels may need retries on serialization errors.",
    "After an error, the transaction accepts nothing until you roll back.",
    "Lock rows you read-then-write with `FOR UPDATE`; keep transactions short.",
    "DDL is transactional in PostgreSQL.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
