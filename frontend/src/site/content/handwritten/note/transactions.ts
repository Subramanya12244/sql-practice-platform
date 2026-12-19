import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data: a slice of Northwind with its real DDL (frontend/public/data/northwind.sql), fewer columns and rows. */
const NW = `CREATE TABLE categories (category_id integer PRIMARY KEY, category_name text NOT NULL);
CREATE TABLE products (product_id SERIAL PRIMARY KEY, product_name varchar(100) NOT NULL,
  category_id integer REFERENCES categories(category_id), unit_price numeric(10,2) DEFAULT 0, units_in_stock integer DEFAULT 0);
CREATE TABLE shippers (shipper_id SERIAL PRIMARY KEY, company_name varchar(100) NOT NULL);
CREATE TABLE orders (order_id SERIAL PRIMARY KEY, customer_id varchar(10), employee_id integer,
  order_date date, ship_via integer REFERENCES shippers(shipper_id));
CREATE TABLE order_details (order_id integer NOT NULL REFERENCES orders(order_id),
  product_id integer NOT NULL REFERENCES products(product_id), unit_price numeric(10,2) NOT NULL DEFAULT 0,
  quantity integer NOT NULL DEFAULT 1, discount real NOT NULL DEFAULT 0, PRIMARY KEY (order_id, product_id));
INSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');
INSERT INTO products (product_id, product_name, category_id, unit_price, units_in_stock) VALUES
  (1, 'Chai', 1, 18.00, 39), (2, 'Chang', 1, 19.00, 17), (3, 'Aniseed Syrup', 2, 10.00, 13),
  (4, 'Chef Anton''s Cajun Seasoning', 2, 22.00, 53);
INSERT INTO shippers (company_name) VALUES ('Speedy Express'), ('United Package'), ('Federal Shipping');
INSERT INTO orders (order_id, customer_id, employee_id, order_date, ship_via) VALUES (11077, 'RATTC', 1, '1998-05-06', 2);
SELECT setval('orders_order_id_seq', 11077);`;

/** Like the site's runner: the example runs inside an open transaction (rolled back before the next example). */
const IN_TX = `${NW}
BEGIN;  -- the example runs inside this transaction, as on the site`;

/** Handwritten counterpart of content/notes/advanced-sql/transactions.md (/notes/transactions). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:transactions",
  sourceHash: "d96383763dfa",
  title: "Transactions: all or nothing",
  summary: "ACID, BEGIN/COMMIT/ROLLBACK and savepoints, the aborted-transaction state after an error, MVCC row versions, data-modifying CTEs for atomic multi-table writes, FOR UPDATE and atomic check-and-update against lost updates, transactional TRUNCATE, and PostgreSQL's isolation levels.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS1", notes: [
    "Content: passed. Converter correction verified in PGlite 0.5.10: `SAVEPOINT s;` alone fails with `SAVEPOINT can only be used in transaction blocks`; the margin says so and the setups end with `BEGIN;` to match the site runner, which really wraps runs in BEGIN ... ROLLBACK (frontend/src/site/lib/sqlRunner.ts:262,278). Arithmetic checked: 18 x 1.10 and 19 x 1.10 average 20.35, category 2 stays 16.00; 39 - 10 = 29; 39 < 50 gives zero rows. The MVCC values are labelled illustrative, as printed, and the FOR UPDATE walkthrough says the second session is not shown. Checks: side-by-side read of content/notes/advanced-sql/transactions.md; all 8 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:transactions passed (all PGlite outputs re-run); walkthrough and annotation line refs counted.",
    "Visual: diagram specs read: lifecycle state machine (error -> aborted -> ROLLBACK or ROLLBACK TO SAVEPOINT) matches PostgreSQL; savepoint timeline values match the run; MVCC sequence messages and returns follow the printed sketch. Static: 0 broken/long/crowded. PDF (re-run): 14 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so pixel-level rendering is unverified.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: one unit of work",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Transaction", md: "A **sequence of statements executed as one unit**. Placing an order touches several rows and tables: either all changes happen or none. Transactions give that guarantee and control what concurrent sessions see." },
        {
          type: "glossary",
          items: [
            { term: "Atomicity", md: "All or nothing.", tag: "A" },
            { term: "Consistency", md: "Constraints hold before and after.", tag: "C" },
            { term: "Isolation", md: "Concurrent transactions do not see each other's partial work (to the degree of the isolation level).", tag: "I" },
            { term: "Durability", md: "Once committed, changes survive a crash (**WAL** in PostgreSQL).", tag: "D" },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "Prevents **half-applied** business operations.",
            "Concurrency bugs (lost updates, double booking) are **isolation problems**.",
            "Interviewers ask about ACID, isolation levels, anomalies, deadlocks and MVCC.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: lifecycle, errors, MVCC",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "A transaction's lifecycle",
            desc: "BEGIN starts an active transaction. COMMIT makes its changes permanent; ROLLBACK discards them. If a statement fails, PostgreSQL puts the transaction in the aborted state: every further statement fails until ROLLBACK, or ROLLBACK TO SAVEPOINT, which returns to the active state.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "b", label: "BEGIN", shape: "pill" },
              { id: "act", label: "active", sub: "statements run", tone: "definition" },
              { id: "ab", label: "aborted", sub: "every statement fails", tone: "warning" },
              { id: "c", label: "COMMIT", sub: "changes permanent", tone: "result", shape: "pill" },
              { id: "r", label: "ROLLBACK", sub: "changes discarded", shape: "pill" },
            ],
            edges: [
              { from: "b", to: "act" },
              { from: "act", to: "c" },
              { from: "act", to: "r" },
              { from: "act", to: "ab", label: "an error" },
              { from: "ab", to: "r" },
              { from: "ab", to: "act", label: "ROLLBACK TO SAVEPOINT", style: "dashed" },
            ],
            caption: "Without `BEGIN`, each statement is its own transaction (autocommit).",
          },
        },
        {
          type: "bullets", style: "arrow",
          items: [
            "`SAVEPOINT name` marks a point; `ROLLBACK TO SAVEPOINT name` undoes back to it **without abandoning** the transaction.",
            "**MVCC**: an `UPDATE` writes a **new row version**; readers keep seeing the version valid for their snapshot.",
            "**Readers do not block writers and writers do not block readers.** Two writers on the same row do block each other.",
          ],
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
          code: `BEGIN [ISOLATION LEVEL { READ COMMITTED | REPEATABLE READ | SERIALIZABLE }];
  ...statements...
  SAVEPOINT sp1;
  ...
  ROLLBACK TO SAVEPOINT sp1;
COMMIT;   -- or ROLLBACK;

SELECT ... FOR UPDATE [NOWAIT | SKIP LOCKED];`,
          caption: "As printed.",
          annotations: [
            { line: 1, note: "Optional isolation level for this transaction." },
            { line: 3, note: "Mark a point to return to." },
            { line: 5, note: "Undo back to it; the transaction continues.", tone: "definition" },
            { line: 6, note: "End: keep everything, or discard everything." },
            { line: 8, note: "Lock the selected rows; `NOWAIT` errors instead of waiting, `SKIP LOCKED` skips locked rows.", tone: "advanced" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Isolation level of the current transaction",
            lang: "sql",
            setup: `BEGIN ISOLATION LEVEL REPEATABLE READ;`,
            code: `SELECT current_setting('transaction_isolation') AS inside, current_setting('default_transaction_isolation') AS default_level;`,
            run: "pglite",
            output: { kind: "table", columns: ["inside", "default_level"], rows: [["repeatable read", "read committed"]] },
            walkthrough: [{ lines: [1, 1], md: "The transaction asked for Repeatable Read; the default for new transactions stays **Read Committed**." }],
          },
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple example: you see your own changes",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Inside the transaction",
            lang: "sql",
            setup: IN_TX,
            code: `UPDATE products SET units_in_stock = units_in_stock - 5 WHERE product_id = 1;
SELECT product_id, product_name, units_in_stock FROM products WHERE product_id = 1;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "product_name", "units_in_stock"], rows: [["1", "Chai", "34"]] },
            walkthrough: [
              { lines: [1, 1], md: "39 in stock before; the update is not yet committed." },
              { lines: [2, 2], md: "Your own session already sees 34. Other sessions still see 39 until you commit; on the site the example's transaction is rolled back afterwards." },
            ],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: one-statement atomicity, savepoints",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Order and lines in one statement",
            lang: "sql",
            setup: IN_TX,
            code: `WITH new_order AS (
  INSERT INTO orders (customer_id, employee_id, order_date, ship_via)
  VALUES ('ALFKI', 1, DATE '1998-12-31', 1)
  RETURNING order_id
), lines AS (
  INSERT INTO order_details (order_id, product_id, unit_price, quantity)
  SELECT n.order_id, p.product_id, p.unit_price, 2
  FROM new_order n CROSS JOIN products p
  WHERE p.product_id IN (1, 2)
  RETURNING order_id, product_id, quantity
)
SELECT * FROM lines;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "product_id", "quantity"], rows: [["11078", "1", "2"], ["11078", "2", "2"]] },
            walkthrough: [
              { lines: [1, 4], md: "Insert the order; `RETURNING` hands its generated id to the next step." },
              { lines: [5, 10], md: "Insert two lines using that id, copying the current price." },
              { lines: [12, 12], md: "One statement: if any part fails, **nothing** is inserted." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Savepoint: undo part, keep the rest",
            desc: "Raise category 1 prices by 10 percent. Set savepoint before_cat2. Double category 2 prices. Roll back to the savepoint: the doubling is undone, the 10 percent raise stays. The final query shows category 1 at average 20.35 and category 2 unchanged at 16.00.",
            provenance: "real",
            nodes: [
              { id: "u1", label: "cat 1 × 1.10", tone: "result" },
              { id: "sp", label: "SAVEPOINT", sub: "before_cat2", tone: "definition" },
              { id: "u2", label: "cat 2 × 2", tone: "warning" },
              { id: "rb", label: "ROLLBACK TO", sub: "before_cat2" },
              { id: "q", label: "cat 1 avg 20.35", sub: "cat 2 avg 16.00", tone: "result" },
            ],
            edges: [
              { from: "u1", to: "sp" },
              { from: "sp", to: "u2" },
              { from: "u2", to: "rb" },
              { from: "rb", to: "q" },
            ],
            caption: "Averages from the run below: cat 1 was 18 and 19, cat 2 was 10 and 22.",
          },
        },
        {
          type: "example",
          example: {
            title: "Savepoint in action",
            lang: "sql",
            setup: IN_TX,
            code: `UPDATE products SET unit_price = unit_price * 1.10 WHERE category_id = 1;
SAVEPOINT before_cat2;
UPDATE products SET unit_price = unit_price * 2 WHERE category_id = 2;
ROLLBACK TO SAVEPOINT before_cat2;
SELECT category_id, ROUND(AVG(unit_price), 2) AS avg_price
FROM products WHERE category_id IN (1, 2)
GROUP BY category_id ORDER BY category_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "avg_price"], rows: [["1", "20.35"], ["2", "16.00"]] },
            walkthrough: [
              { lines: [1, 2], md: "Keep this change; mark the point after it." },
              { lines: [3, 4], md: "Try a change, then undo only that." },
              { lines: [5, 7], md: "Category 1: 19.80 and 20.90, average 20.35. Category 2 unchanged: 10 and 22, average 16.00." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "`SAVEPOINT` needs an explicit transaction: run alone, PostgreSQL answers `SAVEPOINT can only be used in transaction blocks` (verified). The site's runner and this sheet supply the `BEGIN`." },
      ],
    },
    {
      id: "advanced-examples",
      heading: "Advanced: locks, atomic updates, TRUNCATE",
      kicker: "6",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Lock the row you are about to change",
            lang: "sql",
            setup: IN_TX,
            code: `SELECT product_id, units_in_stock
FROM products
WHERE product_id = 1
FOR UPDATE;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "units_in_stock"], rows: [["1", "39"]] },
            walkthrough: [{ lines: [4, 4], md: "The row is now locked until this transaction ends. A second session running the same statement **waits** (not shown: PGlite runs a single session)." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Check and update in one statement",
            lang: "sql",
            setup: IN_TX,
            code: `UPDATE products
SET units_in_stock = units_in_stock - 10
WHERE product_id = 1 AND units_in_stock >= 10
RETURNING product_id, units_in_stock;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "units_in_stock"], rows: [["1", "29"]] },
            walkthrough: [{ lines: [3, 3], md: "The stock check is part of the `UPDATE`, so no other session can change the row between check and write: 39 becomes 29." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Not enough stock: no row, no change",
            lang: "sql",
            setup: IN_TX,
            code: `UPDATE products
SET units_in_stock = units_in_stock - 50
WHERE product_id = 1 AND units_in_stock >= 50
RETURNING product_id, units_in_stock;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "units_in_stock"], rows: [] },
            walkthrough: [{ lines: [3, 3], md: "39 < 50: the `WHERE` matches nothing, so nothing changes and `RETURNING` gives zero rows. The application reads that as \"not enough stock\"." }],
          },
        },
        {
          type: "example",
          example: {
            title: "TRUNCATE rolled back",
            lang: "sql",
            setup: `DISCARD TEMP;  -- start without leftover temp tables
${IN_TX}`,
            code: `CREATE TEMP TABLE t AS SELECT * FROM shippers;
SAVEPOINT s;
TRUNCATE t;
ROLLBACK TO SAVEPOINT s;
SELECT COUNT(*) AS rows_back FROM t;`,
            run: "pglite",
            output: { kind: "table", columns: ["rows_back"], rows: [["3"]] },
            walkthrough: [{ lines: [3, 5], md: "`TRUNCATE` empties the table, the rollback restores all 3 shippers: TRUNCATE is **transactional** in PostgreSQL (unlike MySQL or Oracle, where it commits implicitly)." }],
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
            "**Order placement**: insert order, insert lines, decrement stock.",
            "**Money transfer**: debit and credit in one transaction.",
            "**Job queues**: `SELECT ... FOR UPDATE SKIP LOCKED LIMIT 1` so workers do not grab the same job.",
            "**Batch imports** with savepoints to skip bad rows.",
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "Default isolation is **Read Committed**: each statement sees data committed before it started.",
            "`READ UNCOMMITTED` is accepted but behaves as Read Committed: **no dirty reads**, ever.",
            "**Repeatable Read** is snapshot isolation: one snapshot for the whole transaction; it also prevents phantoms. Concurrent updates of the same row fail with a serialization error.",
            "**Serializable** uses SSI and may abort with SQLSTATE `40001`; the application must **retry**.",
            "**DDL is transactional**: `CREATE TABLE`, `ALTER TABLE`, `TRUNCATE` can be rolled back. MySQL and Oracle commit implicitly on DDL.",
            "Old row versions are cleaned by `VACUUM`; **long-running transactions** prevent cleanup and cause bloat.",
            "**Deadlocks** are detected automatically (`deadlock_timeout`) and one transaction is aborted.",
          ],
        },
      ],
    },
    {
      id: "visual",
      heading: "Visual: isolation levels and MVCC",
      kicker: "8",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "comparison",
          title: "Isolation levels: the standard and PostgreSQL",
          rowHeader: "Isolation level (standard)",
          columns: [{ title: "Dirty read" }, { title: "Non-repeatable read" }, { title: "Phantom" }, { title: "PostgreSQL behaviour" }],
          rows: [
            { label: "Read Uncommitted", cells: ["possible", "possible", "possible", "same as Read Committed"] },
            { label: "Read Committed", cells: ["no", "possible", "possible", "default"] },
            { label: "Repeatable Read", cells: ["no", "no", "possible", "no phantoms (snapshot)"] },
            { label: "Serializable", cells: ["no", "no", "no", "SSI, may raise 40001"] },
          ],
        },
        {
          type: "code", lang: "text",
          code: `MVCC, products row 1
T1: BEGIN; UPDATE stock=16  -> new version v2 (uncommitted)
T2: SELECT stock            -> still sees v1 = 21   (no blocking)
T1: COMMIT
T2: SELECT stock            -> Read Committed: 16 ; Repeatable Read: 21`,
          caption: "As printed. The stock values are illustrative.",
        },
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "Two sessions, two row versions",
            desc: "T1 begins and updates stock to 16, creating version v2, not yet committed. T2 reads and still sees v1 with 21, without blocking. T1 commits. T2 reads again: under Read Committed it now sees 16; under Repeatable Read it keeps its snapshot and still sees 21.",
            provenance: "conceptual",
            lanes: [
              { id: "t1", label: "T1" },
              { id: "row", label: "products row 1" },
              { id: "t2", label: "T2" },
            ],
            nodes: [
              { id: "t1", label: "T1", sub: "writer", lane: "t1", shape: "actor" },
              { id: "row", label: "row 1", sub: "v1 = 21", lane: "row", shape: "db" },
              { id: "t2", label: "T2", sub: "reader", lane: "t2", shape: "actor" },
            ],
            edges: [
              { id: "e1", from: "t1", to: "row", label: "UPDATE: v2 = 16", kind: "message" },
              { id: "e2", from: "t2", to: "row", label: "SELECT", kind: "message" },
              { id: "e3", from: "row", to: "t2", label: "v1 = 21, no wait", kind: "return" },
              { id: "e4", from: "t1", to: "row", label: "COMMIT", kind: "message", tone: "result" },
              { id: "e5", from: "t2", to: "row", label: "SELECT again", kind: "message" },
              { id: "e6", from: "row", to: "t2", label: "RC: 16 · RR: 21", kind: "return", tone: "definition" },
            ],
            caption: "RC = Read Committed (new snapshot per statement); RR = Repeatable Read (one snapshot per transaction). Values illustrative, as in the printed sketch.",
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
          type: "compare",
          left: { title: "Lost update", tone: "warning", blocks: [{ type: "bullets", style: "number", items: ["App: `SELECT` stock (39)", "App computes 39 - 10", "App: `UPDATE ... SET stock = 29`", "Another session did the same: one decrement is lost"] }] },
          right: { title: "Atomic", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SET units_in_stock = units_in_stock - 10" }, { type: "prose", md: "The database reads and writes the row in one step (see section 6)." }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Read-modify-write in the application **without locks**: lost updates.",
            "Leaving transactions open (**idle in transaction**): holds locks, blocks `VACUUM`.",
            "**Not retrying** on serialization failures under Serializable.",
            "Assuming `TRUNCATE` or DDL can be rolled back **in every database**.",
            "Taking locks in **different orders** in different code paths: deadlocks.",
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
          type: "bullets", style: "check",
          items: [
            "Keep transactions **short**; no user interaction or network calls inside them.",
            "**Batch** many small inserts in one transaction to avoid per-commit fsync costs.",
            "Higher isolation means **more retries/aborts** under contention.",
            "`SKIP LOCKED` scales queue workers without blocking.",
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
        "What does ACID stand for?",
        "What is PostgreSQL's default isolation level and what can go wrong?",
        "What is MVCC?",
        "How do you prevent a lost update?",
        "Can you roll back a TRUNCATE?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does ACID stand for?", md: "**A**tomicity, **C**onsistency, **I**solation, **D**urability: all-or-nothing, constraints preserved, controlled visibility between concurrent transactions, and committed data survives crashes." },
            { title: "What is PostgreSQL's default isolation level and what can go wrong?", md: "**Read Committed.** Each statement gets a fresh snapshot, so two reads in one transaction can differ (non-repeatable reads, phantoms), and naive read-then-write logic can lose updates." },
            { title: "What is MVCC?", md: "Multi-Version Concurrency Control: writers create **new row versions** instead of overwriting, so readers see a consistent snapshot without locking. Old versions are removed later by `VACUUM`." },
            { title: "How do you prevent a lost update?", md: "An **atomic** `UPDATE ... SET x = x - n WHERE ...`, a lock with `SELECT ... FOR UPDATE`, **optimistic locking** with a version column, or Repeatable Read/Serializable with retries." },
            { title: "Can you roll back a TRUNCATE?", md: "In PostgreSQL, **yes**: DDL and `TRUNCATE` are transactional. In MySQL and Oracle it commits implicitly." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`BEGIN` / `COMMIT` / `ROLLBACK`, `SAVEPOINT` for partial undo.",
    "ACID; WAL gives durability.",
    "PostgreSQL default: Read Committed; no dirty reads at any level.",
    "Repeatable Read = snapshot; Serializable = SSI + retries.",
    "MVCC: readers and writers do not block each other.",
    "DDL and `TRUNCATE` are transactional in PostgreSQL.",
    "Error aborts the whole transaction until rollback.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
