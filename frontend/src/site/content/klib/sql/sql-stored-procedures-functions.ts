import { defineConceptNote } from "../../../lib/klib/types";

const ORDER_LINES = `CREATE TABLE order_lines (order_id int NOT NULL, product text NOT NULL, quantity int NOT NULL, unit_price numeric(8,2) NOT NULL);
INSERT INTO order_lines VALUES
  (1, 'pen', 10, 1.50), (1, 'notebook', 2, 4.00), (2, 'stapler', 1, 12.00), (3, 'pen', 4, 1.50);`;

/** Gap note (C1): A audit §6 SQL rank ★9. No existing CREATE FUNCTION / PROCEDURE teaching. */
export default defineConceptNote({
  version: 1,
  id: "sql-stored-procedures-functions",
  subject: "sql",
  category: "Advanced SQL",
  title: "Stored functions and procedures (PL/pgSQL)",
  difficulty: "Intermediate",
  summary: "PostgreSQL functions return a value or a table and are called inside queries; procedures are invoked with CALL, return no value except through INOUT parameters, and may COMMIT or ROLLBACK in their body.",
  keywords: ["create function", "create procedure", "plpgsql", "call", "stored procedure", "user-defined function", "returns table", "volatility", "raise exception", "transaction control"],
  tags: ["functions", "procedures", "plpgsql", "server-side-logic"],
  estMinutes: 20,
  topics: ["sql-stored-procedures-and-functions"],
  prerequisites: ["note:transactions", "note:views", "note:group-by"],
  related: ["klib:sql-triggers", "note:transactions", "note:views", "note:etl-change-data-capture", "klib:sql-locks-concurrency"],
  status: "published",
  covers: {
    tags: ["dml-ddl"],
    learningTopics: ["sql:dml-ddl"],
    notes: ["transactions", "views"],
  },

  learn: [
    "How to write SQL-language and PL/pgSQL functions, including set-returning functions (`RETURNS TABLE`).",
    "How procedures differ from functions: `CALL`, no return value, and transaction control (`COMMIT`/`ROLLBACK`).",
    "How to validate input with `RAISE EXCEPTION` and handle errors with an `EXCEPTION` block.",
    "What the volatility labels `IMMUTABLE`, `STABLE` and `VOLATILE` promise to the planner.",
  ],
  definition:
    "A **function** (`CREATE FUNCTION`) is named server-side code that takes arguments and returns a scalar, a row, a set of rows or `void`; it is called inside an SQL expression such as `SELECT f(x)` or `FROM f(x)`. A **procedure** (`CREATE PROCEDURE`, PostgreSQL 11+) is invoked as its own statement with `CALL`, returns results only through `INOUT`/`OUT` parameters, and, when called outside an explicit transaction block, may commit or roll back transactions inside its body. Both can be written in `LANGUAGE sql` or in **PL/pgSQL**, PostgreSQL's procedural language with variables, `IF`, loops and exception handling.",
  why:
    "Some logic belongs next to the data: a business rule every application must apply the same way (an order total, a discount limit), a reusable report that takes parameters, or a maintenance job that processes millions of rows in committed batches. Putting it in the database gives one definition, avoids sending rows back and forth to the application, and lets a batch job keep its progress if it fails half-way.",
  analogy:
    "A function is a calculator button you can press in the middle of a formula; a procedure is a checklist you run as its own task, and it can sign off (commit) each page as it goes.",
  howItWorks: [
    {
      heading: "Function vs procedure",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Function" }, { title: "Procedure" }],
          rows: [
            { label: "Created with", cells: ["`CREATE FUNCTION … RETURNS type`", "`CREATE PROCEDURE …` (no RETURNS)"] },
            { label: "Invoked by", cells: ["Inside a query: `SELECT f(1)`, `FROM f(1)`, `WHERE f(x) > 0`", "Its own statement: `CALL p(1)`"] },
            { label: "Returns", cells: ["A value, a row, `SETOF` / `TABLE` rows, or `void`", "Nothing, except values of `INOUT`/`OUT` parameters (one result row)"] },
            { label: "COMMIT / ROLLBACK in body", cells: ["Never: it runs inside the caller's statement", "Allowed when CALL is not inside an explicit transaction block"], verdict: "neutral" },
            { label: "Volatility label", cells: ["`IMMUTABLE` / `STABLE` / `VOLATILE` (default)", "Not applicable"] },
            { label: "Typical use", cells: ["Calculations, lookups, parameterized reports, trigger functions", "Batch jobs, multi-step maintenance with intermediate commits"] },
          ],
        },
      ],
    },
    {
      heading: "Anatomy of a PL/pgSQL body",
      blocks: [
        { type: "steps", items: [
          { title: "`AS $$ … $$`", md: "The body is a string literal; dollar quoting avoids escaping single quotes inside it." },
          { title: "`DECLARE`", md: "Local variables with types, e.g. `discounted numeric;`." },
          { title: "`BEGIN … END`", md: "Statements: assignments (`:=`), `IF`, `LOOP`/`FOR`/`WHILE`, embedded SQL, `RETURN`." },
          { title: "`EXCEPTION WHEN … THEN`", md: "Optional handler. Entering a block with an EXCEPTION clause sets a savepoint; on error the block's changes are rolled back and the handler runs." },
        ] },
      ],
    },
    {
      heading: "Volatility tells the planner what it may assume",
      blocks: [
        { type: "bullets", items: [
          "`IMMUTABLE`: same arguments always give the same result and nothing is read from tables (e.g. arithmetic). Can be used in index expressions and pre-evaluated.",
          "`STABLE`: does not modify the database and returns the same result within one statement for the same arguments (reads tables). Can be used in index scans.",
          "`VOLATILE` (default): may change data or return different results on every call (`random()`, inserts). Evaluated for every row.",
        ] },
        { type: "callout", tone: "warning", title: "Do not over-promise", md: "Marking a table-reading function `IMMUTABLE` can give stale or wrong results, because the planner may evaluate it once or store it in an index." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "A procedure committing work in batches",
        desc: "CALL starts the procedure; each loop iteration updates up to batch_size rows, logs the batch and commits; the loop exits when no rows are left and the INOUT value is returned.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "call", label: "CALL process_in_batches(3)", shape: "pill" },
          { id: "update", label: "UPDATE next 3 unprocessed rows", tone: "definition" },
          { id: "check", label: "rows updated = 0 ?", shape: "diamond" },
          { id: "log", label: "log batch, batches := batches + 1", tone: "definition" },
          { id: "commit", label: "COMMIT", sub: "work so far is durable", tone: "result" },
          { id: "ret", label: "return INOUT batches", tone: "result", shape: "pill" },
        ],
        edges: [
          { from: "call", to: "update" },
          { from: "update", to: "check" },
          { from: "check", to: "log", label: "no" },
          { from: "log", to: "commit" },
          { from: "commit", to: "update", label: "next batch", style: "dashed" },
          { from: "check", to: "ret", label: "yes" },
        ],
        steps: [
          { label: "1. CALL runs the procedure as its own statement", show: ["call"] },
          { label: "2. Process one batch", show: ["update", "check"] },
          { label: "3. Log it and COMMIT: a later failure cannot undo this batch", show: ["log", "commit"] },
          { label: "4. Repeat until a batch updates nothing, then return the INOUT value", show: ["ret"] },
        ],
      },
    },
  ],
  syntax: {
    lang: "sql",
    template: "CREATE [OR REPLACE] FUNCTION {name}({args})\nRETURNS {returns}\nLANGUAGE {lang}\n{volatility}\nAS $$\n  {body}\n$$;",
    parts: [
      { key: "name", label: "name", md: "Functions can be overloaded: the same name with different argument types is a different function." },
      { key: "args", label: "arguments", md: "`name type [DEFAULT value]`, optionally `IN`, `OUT`, `INOUT`, `VARIADIC`." },
      { key: "returns", label: "RETURNS", md: "`numeric`, `void`, `SETOF orders`, or `TABLE (col type, …)`. Procedures have no RETURNS clause.", tone: "definition" },
      { key: "lang", label: "LANGUAGE", md: "`sql` (one or more SQL statements; the last one's result is returned) or `plpgsql`." },
      { key: "volatility", label: "volatility", md: "`IMMUTABLE`, `STABLE` or `VOLATILE` (default).", optional: true, tone: "advanced" },
      { key: "body", label: "body", md: "Dollar-quoted source. PL/pgSQL: `DECLARE … BEGIN … EXCEPTION … END;`." },
    ],
  },
  examples: [
    {
      title: "SQL-language function used inside a query",
      lang: "sql",
      setup: ORDER_LINES,
      code: `CREATE FUNCTION order_total(p_order_id int)
RETURNS numeric
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(SUM(quantity * unit_price), 0)
  FROM order_lines
  WHERE order_id = p_order_id;
$$;

SELECT o.order_id, order_total(o.order_id) AS total
FROM (VALUES (1), (2), (3), (4)) AS o(order_id)
ORDER BY o.order_id;`,
      run: "pglite",
      output: { kind: "table", columns: ["order_id", "total"], rows: [["1", "23.00"], ["2", "12.00"], ["3", "6.00"], ["4", "0"]] },
      walkthrough: [
        { lines: [1, 2], md: "One integer argument, one numeric result. The `p_` prefix keeps the parameter name distinct from the column `order_id`." },
        { lines: [3, 4], md: "`LANGUAGE sql`: the body is plain SQL. `STABLE` because it reads a table but does not modify anything." },
        { lines: [6, 8], md: "Order 1 is 10 × 1.50 + 2 × 4.00 = 23.00. `COALESCE` turns the NULL sum of a missing order into 0." },
        { lines: [11, 13], md: "The function is called once per row like a built-in. Order 4 has no lines and returns 0 (the integer literal, so no decimals are shown)." },
      ],
    },
    {
      title: "PL/pgSQL validation with RAISE and an EXCEPTION handler",
      lang: "sql",
      code: `CREATE FUNCTION apply_discount(price numeric, pct numeric)
RETURNS numeric
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  discounted numeric;
BEGIN
  IF pct < 0 OR pct > 100 THEN
    RAISE EXCEPTION 'discount must be between 0 and 100, got %', pct
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  discounted := round(price * (1 - pct / 100), 2);
  RETURN discounted;
END;
$$;

CREATE FUNCTION try_discount(price numeric, pct numeric)
RETURNS text
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN apply_discount(price, pct)::text;
EXCEPTION
  WHEN invalid_parameter_value THEN
    RETURN 'rejected: ' || SQLERRM;
END;
$$;

SELECT pct, try_discount(80.00, pct) AS result
FROM (VALUES (10), (25), (150)) AS t(pct)
ORDER BY pct;`,
      run: "pglite",
      output: { kind: "table", columns: ["pct", "result"], rows: [["10", "72.00"], ["25", "60.00"], ["150", "rejected: discount must be between 0 and 100, got 150"]] },
      walkthrough: [
        { lines: [3, 4], md: "PL/pgSQL body; `IMMUTABLE` is honest here because the result depends only on the arguments." },
        { lines: [6, 7], md: "`DECLARE` introduces a local variable." },
        { lines: [9, 12], md: "Input check. `RAISE EXCEPTION` aborts the call; `%` is replaced by `pct`; `USING ERRCODE` sets SQLSTATE 22023 so callers can catch it by name." },
        { lines: [13, 14], md: "`:=` assigns; 80.00 × 0.90 = 72.00." },
        { lines: [22, 27], md: "`try_discount` wraps the call. The `EXCEPTION` clause catches only `invalid_parameter_value`; `SQLERRM` holds the message text." },
        { lines: [30, 32], md: "10% and 25% succeed; 150% is rejected and the handler returns the message instead of failing the whole query." },
      ],
    },
    {
      title: "Set-returning function with RETURNS TABLE",
      lang: "sql",
      setup: ORDER_LINES,
      code: `CREATE FUNCTION product_sales(min_qty int DEFAULT 1)
RETURNS TABLE (product text, units bigint, revenue numeric)
LANGUAGE sql
STABLE
AS $$
  SELECT ol.product, SUM(ol.quantity), SUM(ol.quantity * ol.unit_price)
  FROM order_lines AS ol
  GROUP BY ol.product
  HAVING SUM(ol.quantity) >= min_qty
$$;

SELECT * FROM product_sales(2) ORDER BY revenue DESC;`,
      run: "pglite",
      output: { kind: "table", columns: ["product", "units", "revenue"], rows: [["pen", "14", "21.00"], ["notebook", "2", "8.00"]] },
      walkthrough: [
        { lines: [1, 2], md: "`RETURNS TABLE` declares the output columns; `DEFAULT 1` makes the argument optional." },
        { lines: [6, 9], md: "A grouped query becomes the function's rows. `SUM(int)` is `bigint`, matching the declared `units` type." },
        { lines: [12, 12], md: "Called in `FROM` like a parameterized view. The stapler (1 unit) is below `min_qty = 2` and is filtered out." },
      ],
    },
    {
      title: "Procedure that commits each batch (CALL)",
      lang: "sql",
      setup: `CREATE TABLE events (event_id int PRIMARY KEY, processed boolean NOT NULL DEFAULT false);
INSERT INTO events (event_id) SELECT g FROM generate_series(1, 7) AS g;
CREATE TABLE batch_log (batch_no int, rows_done int);

CREATE PROCEDURE process_in_batches(batch_size int, INOUT batches int DEFAULT 0)
LANGUAGE plpgsql
AS $$
DECLARE
  done int;
BEGIN
  LOOP
    UPDATE events SET processed = true
    WHERE event_id IN (SELECT event_id FROM events
                       WHERE NOT processed ORDER BY event_id LIMIT batch_size);
    GET DIAGNOSTICS done = ROW_COUNT;
    EXIT WHEN done = 0;
    batches := batches + 1;
    INSERT INTO batch_log VALUES (batches, done);
    COMMIT;
  END LOOP;
END;
$$;`,
      code: `CALL process_in_batches(3);`,
      run: "pglite",
      output: { kind: "table", columns: ["batches"], rows: [["3"]] },
      walkthrough: [
        { lines: [1, 1], md: "The procedure is defined in the sample data above (PGlite runs a multi-statement script as one implicit transaction, where a COMMIT inside a procedure is not allowed, so it is created first). Each loop pass updates up to 3 unprocessed events, logs the batch and `COMMIT`s. Seven events give batches of 3, 3 and 1; the fourth pass updates 0 rows and exits. The only result of `CALL` is the `INOUT` parameter: `batches = 3`." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Calling a procedure with SELECT",
      wrong: { lang: "sql", code: "SELECT process_in_batches(3);" },
      right: { lang: "sql", code: "CALL process_in_batches(3);" },
      why: "PostgreSQL reports *process_in_batches(integer) is a procedure* with the hint to use CALL. Functions are called in expressions; procedures only with CALL.",
    },
    {
      title: "COMMIT inside a function",
      wrong: { lang: "sql", code: "CREATE FUNCTION f() RETURNS void LANGUAGE plpgsql AS $$\nBEGIN\n  INSERT INTO t VALUES (1);\n  COMMIT;\nEND $$;" },
      right: { md: "Use a procedure and `CALL` it outside an explicit `BEGIN … COMMIT` block, or let the caller commit." },
      why: "A function runs inside the caller's statement, so it cannot end the transaction; `SELECT f()` fails with *invalid transaction termination*. The same error occurs when a procedure that commits is called inside `BEGIN … COMMIT`.",
    },
    {
      title: "Mislabelled volatility",
      wrong: { lang: "sql", code: "CREATE FUNCTION current_price(id int) RETURNS numeric\nLANGUAGE sql IMMUTABLE AS $$\n  SELECT price FROM products WHERE product_id = id\n$$;" },
      right: { lang: "sql", code: "CREATE FUNCTION current_price(id int) RETURNS numeric\nLANGUAGE sql STABLE AS $$\n  SELECT price FROM products WHERE product_id = id\n$$;" },
      why: "A function that reads a table can return different values after the table changes, so it is at most `STABLE`. `IMMUTABLE` lets the planner pre-compute or index the result, which can then be stale.",
    },
    {
      title: "Parameter names that shadow columns",
      wrong: { md: "A PL/pgSQL parameter named `order_id` used in `WHERE order_id = order_id`." },
      right: { md: "Prefix parameters (`p_order_id`) or qualify them with the function name (`order_total.order_id`)." },
      why: "PL/pgSQL raises *column reference \"order_id\" is ambiguous* when a variable and a column share a name; in an SQL function the column silently wins.",
    },
  ],
  whenToUse: [
    "A calculation or rule that every client must apply identically (functions).",
    "A parameterized, reusable result set (`RETURNS TABLE`), when a view cannot take arguments.",
    "Trigger logic: trigger functions are functions returning `trigger`.",
    "Long batch jobs that should commit progress in chunks (procedures with COMMIT).",
  ],
  whenNotToUse: [
    "Application workflow that needs external calls, files or rich testing: keep it in the application.",
    "A single query reused in a few places: a view or CTE is simpler and fully visible to the planner.",
    "Row-by-row loops over large tables when one set-based UPDATE/INSERT … SELECT would do the same work.",
  ],
  interview: [
    { q: "What is the difference between a function and a procedure in PostgreSQL?", a: "A function returns a value (scalar, row, set or void) and is called inside an SQL expression; it cannot commit. A procedure is invoked with CALL, returns data only through INOUT/OUT parameters, and may COMMIT/ROLLBACK in its body when the CALL is not inside an explicit transaction block.", level: "Beginner" },
    { q: "What do IMMUTABLE, STABLE and VOLATILE mean?", a: "IMMUTABLE: depends only on its arguments, never reads tables. STABLE: no data changes and a consistent result within one statement (may read tables). VOLATILE (default): may change data or return a different value per call. The planner uses them to decide whether calls can be pre-evaluated, used in indexes or must run per row.", level: "Intermediate" },
    { q: "How do you raise and handle errors in PL/pgSQL?", a: "`RAISE EXCEPTION 'message %', value USING ERRCODE = '…'` aborts with a SQLSTATE. A `BEGIN … EXCEPTION WHEN condition THEN … END` block catches it; the block's changes are rolled back to an implicit savepoint before the handler runs. `SQLERRM` and `SQLSTATE` give the message and code.", level: "Intermediate" },
    { q: "When would you choose a procedure over a single UPDATE?", a: "When the work is too large for one transaction: processing in committed batches limits lock duration and WAL/undo per transaction, and a failure keeps the batches already committed. For moderate volumes a single set-based UPDATE is simpler and atomic.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "note:transactions", label: "Theory note: transactions", href: "/notes/transactions" },
    { entryId: "note:views", label: "Theory note: views and materialized views", href: "/notes/views" },
    { entryId: "note:etl-change-data-capture", label: "Theory note: change data capture (trigger function example)", href: "/notes/etl-change-data-capture" },
    { entryId: "day:d060", label: "Daily lesson: transactions, views and SQL checkpoint", href: "/daily/day/60" },
  ],
  practice: [
    { kind: "sql-question", ref: "q186-update-prices-using-a-join-with-from", href: "/questions/q186-update-prices-using-a-join-with-from", label: "Q186 UPDATE … FROM (set-based logic a procedure would wrap)" },
    { kind: "sql-question", ref: "q188-upsert-customers-with-on-conflict", href: "/questions/q188-upsert-customers-with-on-conflict", label: "Q188 Upsert with ON CONFLICT" },
    { kind: "daily", ref: "d060", href: "/daily/day/60", label: "Daily day 60: transactions and views" },
  ],
  revision: [
    "Function: `RETURNS …`, called in a query, never commits.",
    "Procedure: `CALL`, INOUT/OUT for results, may COMMIT/ROLLBACK (not inside BEGIN … COMMIT).",
    "PL/pgSQL: DECLARE · BEGIN · EXCEPTION WHEN · END; body in `$$ … $$`.",
    "`RAISE EXCEPTION … USING ERRCODE`; catch with `EXCEPTION WHEN name THEN`.",
    "Volatility: IMMUTABLE ⊂ STABLE ⊂ VOLATILE (default). Never over-promise.",
    "`RETURNS TABLE` = parameterized view, used in FROM.",
  ],
  keyTerms: [
    { term: "PL/pgSQL", md: "PostgreSQL's built-in procedural language: variables, control flow, exception handling." },
    { term: "Dollar quoting", md: "`$$ … $$` string literal used for function bodies." },
    { term: "INOUT parameter", md: "A parameter passed in and returned; the way a procedure returns values." },
    { term: "Volatility", md: "IMMUTABLE / STABLE / VOLATILE promise about side effects and result stability." },
  ],
  references: [
    "PostgreSQL 18 documentation: CREATE FUNCTION, CREATE PROCEDURE, CALL",
    "PostgreSQL 18 documentation: PL/pgSQL (chapter 41), Transaction Management (41.8)",
    "PostgreSQL 18 documentation: Function Volatility Categories (36.7)",
  ],
});
