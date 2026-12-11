import { defineConceptNote } from "../../../lib/klib/types";

/** Gap note (C1): A audit §6 SQL rank 2. The transactions note covers isolation basics; this note adds lock modes, anomalies and deadlocks. */
export default defineConceptNote({
  version: 1,
  id: "sql-locks-concurrency",
  subject: "sql",
  category: "Advanced SQL",
  title: "Locks and concurrency: MVCC, isolation levels, deadlocks",
  difficulty: "Advanced",
  summary: "PostgreSQL lets readers and writers work at the same time with MVCC snapshots, and uses table and row locks to stop conflicting writes; isolation levels decide which anomalies can still happen, and deadlocks are detected and broken by aborting one transaction.",
  keywords: ["locks", "concurrency", "mvcc", "isolation level", "read committed", "repeatable read", "serializable", "deadlock", "select for update", "skip locked", "lost update", "write skew", "optimistic locking"],
  tags: ["transactions", "locking", "concurrency", "isolation"],
  estMinutes: 25,
  topics: ["sql-locks-and-concurrency", "sql-transactions"],
  prerequisites: ["note:transactions", "note:indexes"],
  related: ["note:transactions", "note:query-optimization", "klib:sql-stored-procedures-functions", "klib:sql-triggers", "note:etl-idempotency"],
  status: "published",
  covers: {
    tags: ["dml-ddl", "UPDATE", "xmax"],
    learningTopics: ["sql:dml-ddl"],
    notes: ["transactions"],
  },

  learn: [
    "How MVCC lets a reader see a consistent snapshot while a writer changes the same rows.",
    "Which table lock modes common statements take, and which row locks `FOR UPDATE` and friends take.",
    "The four isolation levels in PostgreSQL and the anomalies (lost update, non-repeatable read, phantom, write skew) each one prevents.",
    "How deadlocks happen, how PostgreSQL resolves them, and how to design them away (lock ordering, short transactions, retries, optimistic versions).",
  ],
  definition:
    "**Concurrency control** keeps simultaneous transactions correct. PostgreSQL uses **MVCC** (multi-version concurrency control): an UPDATE writes a new row version, and each statement or transaction reads from a **snapshot**, so plain reads never block writes and writes never block reads. Conflicting **writes** are serialized with **locks**: table-level lock modes (from `ACCESS SHARE` to `ACCESS EXCLUSIVE`) and row-level locks (`FOR UPDATE`, `FOR NO KEY UPDATE`, `FOR SHARE`, `FOR KEY SHARE`). The **isolation level** chooses how snapshots are taken and which anomalies are prevented.",
  why:
    "Two clerks selling the last item, two transfers touching the same accounts, or a job queue with several workers all go wrong without concurrency control: stock goes negative, money disappears (lost update), or two workers process the same job. Knowing what each statement locks also explains production incidents such as an `ALTER TABLE` that blocks every query, or a batch job that deadlocks with the web application.",
  analogy:
    "A library where everyone can read photocopies of a page (MVCC snapshots) while one editor holds the pen for that page (a row lock); two editors each waiting for the other's pen is a deadlock, and the librarian takes one pen away.",
  howItWorks: [
    {
      heading: "MVCC: readers do not wait for writers",
      blocks: [
        { type: "prose", md: "Every row version carries the transaction ids that created (`xmin`) and deleted or replaced it (`xmax`). A snapshot decides which versions are visible. Under **READ COMMITTED** (default) each statement takes a new snapshot; under **REPEATABLE READ** and **SERIALIZABLE** the whole transaction uses the snapshot taken at its first statement. Old versions are removed later by `VACUUM`." },
        { type: "callout", tone: "definition", title: "What still blocks", md: "Two transactions that **write the same row** conflict: the second `UPDATE`/`DELETE`/`SELECT … FOR UPDATE` waits until the first commits or rolls back. Under READ COMMITTED it then re-checks the row's new version; under REPEATABLE READ or SERIALIZABLE it fails with *could not serialize access due to concurrent update* (SQLSTATE 40001)." },
      ],
    },
    {
      heading: "Table lock modes taken by common statements",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Taken by" }, { title: "Conflicts with" }],
          rows: [
            { label: "ACCESS SHARE", cells: ["`SELECT`", "Only ACCESS EXCLUSIVE"] },
            { label: "ROW SHARE", cells: ["`SELECT … FOR UPDATE / FOR SHARE`", "EXCLUSIVE, ACCESS EXCLUSIVE"] },
            { label: "ROW EXCLUSIVE", cells: ["`INSERT`, `UPDATE`, `DELETE`, `MERGE`", "SHARE and stronger"] },
            { label: "SHARE UPDATE EXCLUSIVE", cells: ["`VACUUM`, `ANALYZE`, `CREATE INDEX CONCURRENTLY`", "Itself and stronger"] },
            { label: "SHARE", cells: ["`CREATE INDEX` (non-concurrent)", "ROW EXCLUSIVE and others: blocks writes"], verdict: "bad" },
            { label: "SHARE ROW EXCLUSIVE", cells: ["`CREATE TRIGGER`, some `ALTER TABLE` forms", "ROW EXCLUSIVE and stronger"] },
            { label: "EXCLUSIVE", cells: ["`REFRESH MATERIALIZED VIEW CONCURRENTLY`", "Everything except ACCESS SHARE"] },
            { label: "ACCESS EXCLUSIVE", cells: ["`DROP`, `TRUNCATE`, most `ALTER TABLE`, `VACUUM FULL`, plain `LOCK TABLE`", "Everything, including SELECT"], verdict: "bad" },
          ],
          note: "Row locks are stored in the row itself (not in `pg_locks`, unless someone is waiting). Normal reads and writes only take the three weakest table modes, which do not conflict with each other.",
        },
      ],
    },
    {
      heading: "Isolation levels and anomalies (PostgreSQL)",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Non-repeatable read" }, { title: "Phantom read" }, { title: "Lost update / concurrent-update conflict" }, { title: "Write skew (serialization anomaly)" }],
          rows: [
            { label: "READ UNCOMMITTED", cells: ["Possible", "Possible", "Possible", "Possible"], verdict: "neutral" },
            { label: "READ COMMITTED (default)", cells: ["Possible", "Possible", "Possible with read-then-write in the application", "Possible"], verdict: "neutral" },
            { label: "REPEATABLE READ", cells: ["Prevented", "Prevented (stronger than the standard requires)", "Prevented: second writer gets 40001", "Possible"] },
            { label: "SERIALIZABLE", cells: ["Prevented", "Prevented", "Prevented", "Prevented (SSI aborts one transaction with 40001)"], verdict: "good" },
          ],
          note: "PostgreSQL never shows dirty reads: READ UNCOMMITTED behaves like READ COMMITTED. Applications using REPEATABLE READ or SERIALIZABLE must retry transactions that fail with SQLSTATE 40001.",
        },
      ],
    },
    {
      heading: "Deadlocks",
      blocks: [
        { type: "prose", md: "A deadlock is a cycle of waits: T1 holds row A and waits for row B, while T2 holds B and waits for A. After `deadlock_timeout` (default 1s) of waiting, PostgreSQL checks for cycles and aborts one transaction with *deadlock detected* (SQLSTATE 40P01); the other continues." },
        { type: "bullets", style: "check", items: [
          "Lock rows in a consistent order (for example by primary key) in every code path.",
          "Keep transactions short; never wait for user input inside one.",
          "Lock what you will update up front with `SELECT … FOR UPDATE … ORDER BY id`.",
          "Retry the aborted transaction; it is safe because it was rolled back completely.",
        ] },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "Two transfers deadlocking on two account rows",
        desc: "Session 1 locks account 1, session 2 locks account 2, each then requests the other's row; PostgreSQL detects the cycle and aborts one of them (here session 2; which one is not guaranteed), letting the other finish.",
        provenance: "conceptual",
        lanes: [
          { id: "s1", label: "Session 1" },
          { id: "db", label: "PostgreSQL" },
          { id: "s2", label: "Session 2" },
        ],
        nodes: [
          { id: "s1a", label: "UPDATE account 1", lane: "s1" },
          { id: "s2a", label: "UPDATE account 2", lane: "s2" },
          { id: "s1b", label: "UPDATE account 2 (waits)", lane: "s1", tone: "warning" },
          { id: "s2b", label: "UPDATE account 1 (waits)", lane: "s2", tone: "warning" },
          { id: "detect", label: "cycle found after deadlock_timeout", lane: "db", tone: "advanced", shape: "diamond" },
          { id: "abort", label: "ERROR 40P01, rolled back (one victim, not guaranteed which)", lane: "s2", tone: "warning" },
          { id: "done", label: "lock granted, COMMIT", lane: "s1", tone: "result" },
        ],
        edges: [
          { from: "s1a", to: "db", label: "row lock on 1", kind: "message" },
          { from: "s2a", to: "db", label: "row lock on 2", kind: "message" },
          { from: "s1b", to: "db", label: "wants 2", kind: "message" },
          { from: "s2b", to: "db", label: "wants 1", kind: "message" },
          { from: "detect", to: "abort", label: "cancel one", kind: "return" },
          { from: "detect", to: "done", label: "release 2", kind: "return" },
        ],
        steps: [
          { label: "1. Each session locks one row", show: ["s1a", "s2a"] },
          { label: "2. Each asks for the row the other holds: both wait", show: ["s1b", "s2b"] },
          { label: "3. The deadlock detector finds the cycle", show: ["detect"] },
          { label: "4. One transaction is aborted; the other proceeds", show: ["abort", "done"] },
        ],
      },
    },
  ],
  syntax: {
    lang: "sql",
    template: "BEGIN ISOLATION LEVEL {level};\nSELECT … FROM {table} WHERE … FOR {rowlock} [{wait}];\n…\nCOMMIT;",
    parts: [
      { key: "level", label: "isolation level", md: "`READ COMMITTED` (default), `REPEATABLE READ`, `SERIALIZABLE`.", optional: true, tone: "definition" },
      { key: "table", label: "table", md: "Rows to lock for a later update." },
      { key: "rowlock", label: "row lock strength", md: "`UPDATE` (strongest), `NO KEY UPDATE` (taken by ordinary UPDATEs), `SHARE`, `KEY SHARE` (taken by foreign-key checks)." },
      { key: "wait", label: "wait policy", md: "`NOWAIT` errors immediately if locked; `SKIP LOCKED` ignores locked rows (job queues).", optional: true, tone: "advanced" },
    ],
  },
  examples: [
    {
      title: "Which table locks do SELECT, FOR UPDATE and UPDATE take?",
      lang: "sql",
      setup: `CREATE TABLE accounts (account_id int PRIMARY KEY, owner text NOT NULL, balance numeric(10,2) NOT NULL);
INSERT INTO accounts VALUES (1, 'Asha', 100.00), (2, 'Ben', 50.00);`,
      code: `BEGIN;
SELECT balance FROM accounts WHERE account_id = 1;
SELECT balance FROM accounts WHERE account_id = 1 FOR UPDATE;
UPDATE accounts SET balance = balance - 10 WHERE account_id = 2;
SELECT mode, granted
FROM pg_locks
WHERE pid = pg_backend_pid()
  AND locktype = 'relation'
  AND relation = 'accounts'::regclass
ORDER BY mode;
COMMIT;`,
      run: "pglite",
      output: { kind: "table", columns: ["mode", "granted"], rows: [["AccessShareLock", true], ["RowExclusiveLock", true], ["RowShareLock", true]] },
      walkthrough: [
        { lines: [1, 1], md: "Locks are held until the transaction ends, so we can inspect them before `COMMIT`." },
        { lines: [2, 2], md: "A plain `SELECT` takes `ACCESS SHARE` on the table." },
        { lines: [3, 3], md: "`FOR UPDATE` takes `ROW SHARE` on the table and an exclusive row lock on account 1 (row locks are stored in the row, so they do not appear in `pg_locks`)." },
        { lines: [4, 4], md: "`UPDATE` takes `ROW EXCLUSIVE`. None of these three modes conflict with each other, so other sessions can keep reading and writing **other** rows." },
        { lines: [5, 10], md: "`pg_locks` lists this session's (`pg_backend_pid()`) locks on the table. Each statement added one mode; the index `accounts_pkey` gets the same modes (filtered out here)." },
        { lines: [11, 11], md: "`COMMIT` releases all of them." },
      ],
    },
    {
      title: "Optimistic locking with a version column",
      lang: "sql",
      setup: `CREATE TABLE products (product_id int PRIMARY KEY, name text NOT NULL, stock int NOT NULL, version int NOT NULL DEFAULT 1);
INSERT INTO products VALUES (1, 'desk lamp', 10, 1);`,
      code: `-- Both clients read: stock = 10, version = 1.
-- Client A sells 3 and writes first:
UPDATE products SET stock = 10 - 3, version = version + 1
WHERE product_id = 1 AND version = 1;
-- Client B sells 2 using its stale read:
WITH attempt AS (
  UPDATE products SET stock = 10 - 2, version = version + 1
  WHERE product_id = 1 AND version = 1
  RETURNING product_id
)
SELECT (SELECT COUNT(*) FROM attempt) AS b_rows_updated,
       p.stock, p.version
FROM products AS p
WHERE p.product_id = 1;`,
      run: "pglite",
      output: { kind: "table", columns: ["b_rows_updated", "stock", "version"], rows: [["0", "7", "2"]] },
      walkthrough: [
        { lines: [1, 1], md: "Two clients read the same row and plan to write back a computed stock value: a classic **lost update** if both writes succeed (stock would end at 8, losing A's sale)." },
        { lines: [3, 4], md: "A's write includes `version = 1` in the WHERE clause and bumps the version to 2." },
        { lines: [6, 10], md: "B's write also expects version 1, which no longer exists, so it updates **0 rows**. `RETURNING` inside the CTE lets us count that." },
        { lines: [11, 14], md: "The row keeps A's result (stock 7, version 2). B's application sees 0 rows, re-reads and retries. In a single session we run the steps in order; with two real sessions the outcome is the same because the second UPDATE waits for and re-checks the first." },
      ],
    },
    {
      title: "Two sessions deadlocking (run in two psql windows)",
      lang: "sql",
      code: `-- Session 1                                  -- Session 2
BEGIN;                                         BEGIN;
UPDATE accounts SET balance = balance - 10
 WHERE account_id = 1;
                                               UPDATE accounts SET balance = balance - 5
                                                WHERE account_id = 2;
UPDATE accounts SET balance = balance + 10
 WHERE account_id = 2;   -- waits for session 2
                                               UPDATE accounts SET balance = balance + 5
                                                WHERE account_id = 1;  -- waits: cycle
-- after deadlock_timeout one session gets:
-- ERROR:  deadlock detected
-- the other session's UPDATE then completes; it can COMMIT.`,
      run: "none",
      outputNote: "Not executed: the example needs two concurrent connections and PGlite has one. The error text and SQLSTATE 40P01 are PostgreSQL's documented behaviour; which session is aborted is not guaranteed.",
      walkthrough: [
        { lines: [3, 6], md: "Each session locks a different row." },
        { lines: [7, 10], md: "Each then needs the row the other holds. Neither can proceed: a wait cycle." },
        { lines: [11, 13], md: "PostgreSQL aborts one transaction (its work is rolled back) and the other continues. The fix is to update accounts in a fixed order, e.g. lowest `account_id` first, in both code paths." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Read, compute in the application, write back",
      wrong: { md: "`SELECT stock …` → compute `stock - 3` in Python → `UPDATE products SET stock = 7 …` with no lock or version check." },
      right: { lang: "sql", code: "UPDATE products SET stock = stock - 3\nWHERE product_id = 1 AND stock >= 3;" },
      why: "Two clients can read the same value and overwrite each other (lost update) under READ COMMITTED. An atomic `UPDATE … SET stock = stock - 3`, `SELECT … FOR UPDATE`, or a version check (example 2) prevents it.",
    },
    {
      title: "Locking rows in different orders",
      wrong: { md: "Transfer code that updates the *from* account first: A→B locks A then B, B→A locks B then A." },
      right: { md: "Always lock the lower `account_id` first, e.g. `SELECT … WHERE account_id IN (a, b) ORDER BY account_id FOR UPDATE`." },
      why: "Opposite lock orders create wait cycles, i.e. deadlocks (example 3).",
    },
    {
      title: "Running DDL on a busy table without a lock timeout",
      wrong: { lang: "sql", code: "ALTER TABLE orders ADD COLUMN note text;" },
      right: { lang: "sql", code: "SET lock_timeout = '2s';\nALTER TABLE orders ADD COLUMN note text;  -- retry on timeout" },
      why: "`ALTER TABLE` needs ACCESS EXCLUSIVE. While it waits behind a long transaction, every new query on the table queues behind it, so the site stalls. A lock timeout makes it fail fast instead.",
    },
    {
      title: "Not retrying serialization failures",
      wrong: { md: "Using `SERIALIZABLE` and treating SQLSTATE 40001 as a fatal error." },
      right: { md: "Wrap the whole transaction in a retry loop for 40001 (and 40P01)." },
      why: "REPEATABLE READ and SERIALIZABLE guarantee correctness by aborting conflicting transactions; the application is expected to retry them.",
    },
  ],
  whenToUse: [
    "`SELECT … FOR UPDATE` when you must read a row, decide, then update it in the same transaction.",
    "`FOR UPDATE SKIP LOCKED` for job queues with several workers.",
    "Version columns (optimistic locking) when conflicts are rare and holding locks across user think-time is impossible.",
    "`SERIALIZABLE` for invariants across rows (\"at least one doctor on call\") that row locks do not express, with retries.",
  ],
  whenNotToUse: [
    "Explicit `LOCK TABLE` for ordinary application writes: row locks are enough and keep concurrency high.",
    "Long transactions holding locks while calling external services or waiting for a user.",
  ],
  interview: [
    { q: "What is MVCC and what does it buy you?", a: "Multi-version concurrency control: updates create new row versions and each statement or transaction reads a snapshot. Plain reads do not block writes and writes do not block reads; only conflicting writes to the same row wait for each other. The cost is dead row versions that VACUUM must clean up.", level: "Intermediate" },
    { q: "What does SELECT … FOR UPDATE do, and how is SKIP LOCKED used?", a: "It locks the selected rows against concurrent UPDATE, DELETE and FOR UPDATE until the transaction ends (other sessions can still read them). SKIP LOCKED skips rows another transaction has locked, so several workers can each claim different jobs from a queue table without blocking.", level: "Intermediate" },
    { q: "Explain the isolation levels in PostgreSQL.", a: "READ COMMITTED (default): each statement sees data committed before it started. REPEATABLE READ: one snapshot for the whole transaction, no non-repeatable or phantom reads; concurrent updates to the same row fail with 40001. SERIALIZABLE: adds Serializable Snapshot Isolation to detect anomalies such as write skew and aborts one transaction. READ UNCOMMITTED behaves as READ COMMITTED.", level: "Advanced" },
    { q: "How does PostgreSQL handle deadlocks and how do you prevent them?", a: "After waiting deadlock_timeout (1s by default) it checks for a wait cycle and aborts one transaction with SQLSTATE 40P01. Prevent them by acquiring locks in a consistent order, keeping transactions short, locking needed rows up front, and retrying aborted transactions.", level: "Advanced" },
    { q: "What is write skew?", a: "Two transactions read an overlapping set of rows, each checks an invariant, and each updates a different row, so neither conflicts at the row level but together they break the invariant (for example both on-call doctors go off call). Only SERIALIZABLE (or explicit locking of the rows read) prevents it.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "note:transactions", label: "Theory note: transactions (ACID, isolation, FOR UPDATE basics)", href: "/notes/transactions" },
    { entryId: "note:indexes", label: "Theory note: indexes (CREATE INDEX CONCURRENTLY context)", href: "/notes/indexes" },
    { entryId: "day:d060", label: "Daily lesson: transactions, views and SQL checkpoint", href: "/daily/day/60" },
  ],
  practice: [
    { kind: "sql-question", ref: "q188-upsert-customers-with-on-conflict", href: "/questions/q188-upsert-customers-with-on-conflict", label: "Q188 Upsert with ON CONFLICT (a concurrency-safe insert-or-update)" },
    { kind: "sql-question", ref: "q185-raise-prices-for-one-supplier", href: "/questions/q185-raise-prices-for-one-supplier", label: "Q185 Atomic UPDATE with an expression" },
    { kind: "python-exercise", ref: "transactional-table-savepoints", href: "/practice/python/transactional-table-savepoints", label: "Python: transactional table with savepoints" },
    { kind: "daily", ref: "d060", href: "/daily/day/60", label: "Daily day 60: transactions" },
  ],
  revision: [
    "MVCC: readers and writers do not block each other; same-row writers do.",
    "SELECT = ACCESS SHARE · FOR UPDATE = ROW SHARE · DML = ROW EXCLUSIVE · most ALTER/DROP/TRUNCATE = ACCESS EXCLUSIVE.",
    "READ COMMITTED: snapshot per statement. REPEATABLE READ: per transaction. SERIALIZABLE: + SSI.",
    "40001 = serialization failure, 40P01 = deadlock: retry the transaction.",
    "Avoid lost updates: atomic UPDATE, FOR UPDATE, or a version column.",
    "Prevent deadlocks: consistent lock order, short transactions.",
  ],
  keyTerms: [
    { term: "MVCC", md: "Multi-version concurrency control: row versions plus snapshots." },
    { term: "Snapshot", md: "The set of committed transactions whose changes a statement or transaction can see." },
    { term: "Lost update", md: "Two read-modify-write cycles overlap and one overwrites the other." },
    { term: "Write skew", md: "Concurrent transactions update different rows based on an overlapping read, breaking an invariant." },
    { term: "Deadlock", md: "A cycle of transactions each waiting for a lock another holds." },
  ],
  references: [
    "PostgreSQL 18 documentation: Concurrency Control (chapter 13): Transaction Isolation, Explicit Locking",
    "PostgreSQL 18 documentation: SELECT, The Locking Clause",
    "PostgreSQL 18 documentation: pg_locks view",
  ],
});
