import { defineConceptNote } from "../../../lib/klib/types";

/** Gap note (C1): A audit §6 SQL rank 3 (sql-triggers). Existing trigger use: note etl-change-data-capture, Daily e127. */
export default defineConceptNote({
  version: 1,
  id: "sql-triggers",
  subject: "sql",
  category: "Advanced SQL",
  title: "Triggers: BEFORE, AFTER, row and statement level",
  difficulty: "Advanced",
  summary: "A trigger makes PostgreSQL run a trigger function automatically when rows are inserted, updated, deleted or truncated, before or after the change, once per row or once per statement.",
  keywords: ["trigger", "create trigger", "trigger function", "before trigger", "after trigger", "for each row", "for each statement", "new old", "tg_op", "audit trigger", "transition table"],
  tags: ["triggers", "plpgsql", "auditing", "data-integrity"],
  estMinutes: 18,
  topics: ["sql-stored-procedures-and-functions"],
  prerequisites: ["klib:sql-stored-procedures-functions", "note:transactions", "note:constraints"],
  related: ["note:etl-change-data-capture", "note:constraints", "klib:sql-locks-concurrency", "note:dwh-slowly-changing-dimensions"],
  status: "published",
  covers: {
    tags: ["dml-ddl"],
    learningTopics: ["sql:dml-ddl"],
    notes: ["etl-change-data-capture", "constraints"],
  },

  learn: [
    "How a trigger function (`RETURNS trigger`) and a `CREATE TRIGGER` statement work together.",
    "What `BEFORE` vs `AFTER` and `FOR EACH ROW` vs `FOR EACH STATEMENT` change.",
    "How to use `NEW`, `OLD` and `TG_OP` to normalize data and write an audit log.",
    "The costs and pitfalls: hidden logic, per-row overhead, recursion and ordering.",
  ],
  definition:
    "A **trigger** binds a **trigger function** (a function declared `RETURNS trigger`, usually PL/pgSQL) to a table and an event (`INSERT`, `UPDATE [OF columns]`, `DELETE`, `TRUNCATE`). It fires `BEFORE` or `AFTER` the event (or `INSTEAD OF` it, on views), either once for **each row** affected or once per **statement**. Inside a row trigger, `NEW` is the proposed row (INSERT/UPDATE) and `OLD` the previous row (UPDATE/DELETE).",
  why:
    "Some rules must hold no matter which application, script or person writes to the table: keep an audit trail of price changes, normalize emails before they are stored, maintain an `updated_at` column, or capture changes for downstream pipelines. A trigger runs inside the same transaction as the change, so the side effect commits or rolls back together with it.",
  analogy:
    "A motion-sensor light: nobody presses a switch; entering the room (the INSERT) turns it on automatically, every time, for everyone.",
  howItWorks: [
    {
      heading: "Two pieces: the function and the binding",
      blocks: [
        { type: "steps", items: [
          { title: "Trigger function", md: "`CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ … $$;` It takes no declared arguments; it reads `NEW`, `OLD`, `TG_OP`, `TG_TABLE_NAME` and friends." },
          { title: "Trigger", md: "`CREATE TRIGGER name {BEFORE|AFTER} {events} ON table FOR EACH {ROW|STATEMENT} [WHEN (condition)] EXECUTE FUNCTION f();`" },
        ] },
      ],
    },
    {
      heading: "Timing and level",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "BEFORE" }, { title: "AFTER" }],
          rows: [
            { label: "Row level: return value", cells: ["Return `NEW` (possibly modified) to proceed, or `NULL` to skip this row silently", "Ignored; return `NULL` or `NEW`"] },
            { label: "Can change the row?", cells: ["Yes, assign to `NEW.col`", "No, the row is already written"] },
            { label: "Sees constraints checked?", cells: ["Runs before constraint checks", "Runs after the row passed them"] },
            { label: "Typical use", cells: ["Normalize, default, validate", "Audit, propagate to other tables, notify"] },
          ],
          note: "Statement-level triggers fire once even if zero rows change. AFTER triggers can declare `REFERENCING NEW TABLE / OLD TABLE` transition tables to see all changed rows at once.",
        },
        { type: "callout", tone: "definition", title: "Order of firing", md: "Triggers of the same kind on the same table fire in **alphabetical order of trigger name**. AFTER ROW events are queued and run at the end of the statement, before AFTER STATEMENT triggers." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Where triggers fire around an UPDATE",
        desc: "BEFORE STATEMENT, then for each row BEFORE ROW, the row write and constraint checks, then queued AFTER ROW triggers, then AFTER STATEMENT, all inside the same transaction.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "stmt", label: "UPDATE stock SET …", shape: "pill" },
          { id: "bs", label: "BEFORE STATEMENT", sub: "once", tone: "advanced" },
          { id: "br", label: "BEFORE ROW", sub: "per row: may change NEW or skip", tone: "definition" },
          { id: "write", label: "write row + check constraints", shape: "db" },
          { id: "ar", label: "AFTER ROW", sub: "queued, run at end of statement", tone: "definition" },
          { id: "as", label: "AFTER STATEMENT", sub: "once; transition tables", tone: "advanced" },
          { id: "tx", label: "COMMIT or ROLLBACK", sub: "trigger effects included", tone: "result" },
        ],
        edges: [
          { from: "stmt", to: "bs" },
          { from: "bs", to: "br" },
          { from: "br", to: "write", label: "NEW" },
          { from: "write", to: "br", label: "next row", style: "dashed" },
          { from: "write", to: "ar" },
          { from: "ar", to: "as" },
          { from: "as", to: "tx" },
        ],
        steps: [
          { label: "1. The statement starts; BEFORE STATEMENT triggers fire once", show: ["stmt", "bs"] },
          { label: "2. For each row: BEFORE ROW can rewrite or skip it, then the row is written", show: ["br", "write"] },
          { label: "3. At the end of the statement, queued AFTER ROW triggers run", show: ["ar"] },
          { label: "4. AFTER STATEMENT fires once; everything commits or rolls back together", show: ["as", "tx"] },
        ],
      },
    },
  ],
  syntax: {
    lang: "sql",
    template: "CREATE TRIGGER {name}\n{timing} {events} ON {table}\n[REFERENCING {transition}]\nFOR EACH {level}\n[WHEN ({condition})]\nEXECUTE FUNCTION {function}();",
    parts: [
      { key: "name", label: "name", md: "Unique per table; also decides firing order (alphabetical)." },
      { key: "timing", label: "timing", md: "`BEFORE`, `AFTER`, or `INSTEAD OF` (views only).", tone: "definition" },
      { key: "events", label: "events", md: "`INSERT`, `UPDATE [OF col, …]`, `DELETE`, `TRUNCATE`, joined with `OR`." },
      { key: "table", label: "table", md: "Table (or view for INSTEAD OF)." },
      { key: "transition", label: "transition tables", md: "`NEW TABLE AS n` / `OLD TABLE AS o` for AFTER triggers.", optional: true, tone: "advanced" },
      { key: "level", label: "level", md: "`ROW` (per affected row) or `STATEMENT` (default, once per statement)." },
      { key: "condition", label: "WHEN", md: "Skip the call cheaply, e.g. `WHEN (OLD.price IS DISTINCT FROM NEW.price)`.", optional: true },
      { key: "function", label: "function", md: "A function `RETURNS trigger`." },
    ],
  },
  examples: [
    {
      title: "BEFORE ROW trigger that normalizes input",
      lang: "sql",
      setup: `CREATE TABLE customers (customer_id int PRIMARY KEY, email text NOT NULL, name text NOT NULL);`,
      code: `CREATE FUNCTION normalize_customer() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.email := lower(trim(NEW.email));
  NEW.name  := initcap(trim(NEW.name));
  RETURN NEW;
END;
$$;

CREATE TRIGGER customers_normalize
BEFORE INSERT OR UPDATE ON customers
FOR EACH ROW EXECUTE FUNCTION normalize_customer();

INSERT INTO customers VALUES (1, '  Asha@Example.COM ', 'asha rao'), (2, 'BEN@example.com', '  ben  ');
UPDATE customers SET email = 'Ben.K@Example.com' WHERE customer_id = 2;
SELECT * FROM customers ORDER BY customer_id;`,
      run: "pglite",
      output: { kind: "table", columns: ["customer_id", "email", "name"], rows: [["1", "asha@example.com", "Asha Rao"], ["2", "ben.k@example.com", "Ben"]] },
      walkthrough: [
        { lines: [1, 2], md: "A trigger function takes no declared arguments and returns `trigger`." },
        { lines: [4, 5], md: "Assigning to `NEW` changes the row that will be stored." },
        { lines: [6, 6], md: "Returning `NEW` lets the write proceed; returning `NULL` would skip the row without an error." },
        { lines: [10, 12], md: "Bound to INSERT and UPDATE, once per row, before the write." },
        { lines: [14, 16], md: "Both the insert and the later update are cleaned, whatever the client sent." },
      ],
    },
    {
      title: "AFTER ROW audit trigger with OLD, NEW and TG_OP",
      lang: "sql",
      setup: `CREATE TABLE products (product_id int PRIMARY KEY, name text NOT NULL, price numeric(8,2) NOT NULL);
INSERT INTO products VALUES (1, 'pen', 1.50), (2, 'notebook', 4.00), (3, 'stapler', 12.00);
CREATE TABLE price_audit (audit_id int GENERATED ALWAYS AS IDENTITY, product_id int, operation text, old_price numeric(8,2), new_price numeric(8,2));`,
      code: `CREATE FUNCTION audit_price() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO price_audit (product_id, operation, old_price, new_price)
    VALUES (OLD.product_id, TG_OP, OLD.price, NULL);
    RETURN OLD;
  END IF;
  INSERT INTO price_audit (product_id, operation, old_price, new_price)
  VALUES (NEW.product_id, TG_OP, OLD.price, NEW.price);
  RETURN NEW;
END;
$$;

CREATE TRIGGER products_price_audit
AFTER UPDATE OF price OR DELETE ON products
FOR EACH ROW
EXECUTE FUNCTION audit_price();

UPDATE products SET price = price * 1.10 WHERE price < 5;
UPDATE products SET name = 'Stapler XL' WHERE product_id = 3;
DELETE FROM products WHERE product_id = 2;
SELECT audit_id, product_id, operation, old_price, new_price FROM price_audit ORDER BY audit_id;`,
      run: "pglite",
      output: { kind: "table", columns: ["audit_id", "product_id", "operation", "old_price", "new_price"], rows: [["1", "1", "UPDATE", "1.50", "1.65"], ["2", "2", "UPDATE", "4.00", "4.40"], ["3", "2", "DELETE", "4.40", null]] },
      walkthrough: [
        { lines: [4, 8], md: "`TG_OP` is `'INSERT'`, `'UPDATE'`, `'DELETE'` or `'TRUNCATE'`. For DELETE there is no `NEW`, so only `OLD` is logged." },
        { lines: [9, 11], md: "For UPDATE both rows are available: the old and new price go into the audit table." },
        { lines: [15, 18], md: "`UPDATE OF price` fires only when `price` is in the UPDATE's SET list; DELETE is also watched." },
        { lines: [20, 20], md: "Two products under 5.00 get 10% more: two audit rows." },
        { lines: [21, 21], md: "Renaming the stapler does not set `price`, so the trigger does not fire." },
        { lines: [22, 23], md: "The delete is logged with the price it had at that moment (4.40)." },
      ],
    },
    {
      title: "Row-level vs statement-level with a transition table",
      lang: "sql",
      setup: `CREATE TABLE stock (sku text PRIMARY KEY, qty int NOT NULL);
INSERT INTO stock VALUES ('A', 5), ('B', 8), ('C', 2);
CREATE TABLE trigger_log (fired text, rows_seen int);`,
      code: `CREATE FUNCTION log_row() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO trigger_log VALUES ('row: ' || NEW.sku, 1);
  RETURN NEW;
END $$;

CREATE FUNCTION log_statement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO trigger_log SELECT 'statement', count(*) FROM changed;
  RETURN NULL;
END $$;

CREATE TRIGGER stock_each_row AFTER UPDATE ON stock
  FOR EACH ROW EXECUTE FUNCTION log_row();
CREATE TRIGGER stock_each_statement AFTER UPDATE ON stock
  REFERENCING NEW TABLE AS changed
  FOR EACH STATEMENT EXECUTE FUNCTION log_statement();

UPDATE stock SET qty = qty + 10;
SELECT fired, rows_seen FROM trigger_log ORDER BY fired;`,
      run: "pglite",
      output: { kind: "table", columns: ["fired", "rows_seen"], rows: [["row: A", "1"], ["row: B", "1"], ["row: C", "1"], ["statement", "3"]] },
      walkthrough: [
        { lines: [1, 5], md: "The row-level function logs one entry per affected row." },
        { lines: [7, 11], md: "The statement-level function reads the transition table `changed`, which holds every new row version of the statement." },
        { lines: [13, 17], md: "`REFERENCING NEW TABLE AS changed` is only allowed on AFTER triggers." },
        { lines: [19, 20], md: "One UPDATE of 3 rows: the row trigger fires 3 times, the statement trigger once and sees 3 rows. For bulk changes the statement form does one insert instead of one per row." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Returning NULL from a BEFORE ROW trigger by accident",
      wrong: { lang: "sql", code: "BEGIN\n  NEW.email := lower(NEW.email);\n  RETURN NULL;\nEND;" },
      right: { lang: "sql", code: "BEGIN\n  NEW.email := lower(NEW.email);\n  RETURN NEW;\nEND;" },
      why: "In a BEFORE ROW trigger, `NULL` means *skip this row*: the INSERT reports success with 0 rows and nothing is stored.",
    },
    {
      title: "Updating the same table from an AFTER trigger on it",
      wrong: { md: "An AFTER UPDATE trigger on `orders` that runs `UPDATE orders SET updated_at = now() WHERE id = NEW.id`." },
      right: { md: "Set the column in a BEFORE ROW trigger: `NEW.updated_at := now(); RETURN NEW;`." },
      why: "The inner UPDATE fires the trigger again, recursing until the stack depth limit is hit, and writes every row twice. BEFORE triggers modify the row in place.",
    },
    {
      title: "Hiding business logic in triggers",
      wrong: { md: "Chains of triggers that update other tables, which fire their own triggers." },
      right: { md: "Keep triggers small and declarative (normalize, audit, `updated_at`); prefer constraints for rules, and document every trigger." },
      why: "Triggers are invisible in the statement that causes them, so behaviour, performance (per-row work) and failures become hard to trace. A CHECK or foreign key is cheaper and explicit.",
    },
  ],
  whenToUse: [
    "Audit trails and change capture that must happen for every writer.",
    "Derived or housekeeping columns (`updated_at`, normalized text) set in BEFORE ROW triggers.",
    "Cross-row or cross-table rules that a CHECK or foreign key cannot express.",
    "INSTEAD OF triggers to make a complex view updatable.",
  ],
  whenNotToUse: [
    "Simple validation: use NOT NULL, CHECK, UNIQUE or FOREIGN KEY constraints.",
    "Heavy work or external calls on every row: use a queue table processed asynchronously (or logical replication for CDC).",
    "Logic the application team needs to see and test in code reviews of the calling code.",
  ],
  interview: [
    { q: "BEFORE vs AFTER trigger: when do you use each?", a: "BEFORE ROW triggers can modify `NEW` or skip the row, so they normalize, default and validate. AFTER triggers see the final row (constraints passed) and are used for audit logs and changes to other tables.", level: "Intermediate" },
    { q: "What is the difference between FOR EACH ROW and FOR EACH STATEMENT?", a: "A row trigger runs once per affected row with NEW/OLD available. A statement trigger runs once per statement, even if zero rows changed; with AFTER and REFERENCING it can read all changed rows from transition tables.", level: "Intermediate" },
    { q: "Do trigger changes survive if the statement fails?", a: "No. Triggers run in the same transaction as the triggering statement, so an error anywhere rolls back the change and every trigger effect together.", level: "Beginner" },
    { q: "In what order do multiple triggers fire?", a: "Within the same timing, event and level, alphabetically by trigger name. AFTER ROW triggers are queued and fire at the end of the statement, before AFTER STATEMENT triggers.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "note:etl-change-data-capture", label: "Theory note: change data capture (trigger-based CDC)", href: "/notes/etl-change-data-capture" },
    { entryId: "note:constraints", label: "Theory note: constraints (prefer these for simple rules)", href: "/notes/constraints" },
    { entryId: "day:e127", label: "Daily lesson (engineer path): change data capture", href: "/daily/engineer/day/127" },
  ],
  practice: [
    { kind: "sql-question", ref: "q191-add-column-and-check-constraint-to-products", href: "/questions/q191-add-column-and-check-constraint-to-products", label: "Q191 Add a column and CHECK constraint (constraint vs trigger)" },
    { kind: "sql-question", ref: "q185-raise-prices-for-one-supplier", href: "/questions/q185-raise-prices-for-one-supplier", label: "Q185 Raise prices with RETURNING (what an audit trigger would log)" },
    { kind: "daily", ref: "e127", href: "/daily/engineer/day/127", label: "Daily (engineer) day 127: change data capture" },
  ],
  revision: [
    "Trigger = trigger function (`RETURNS trigger`) + `CREATE TRIGGER` binding.",
    "BEFORE ROW: change NEW, return NEW (NULL skips the row). AFTER: audit, other tables.",
    "ROW = per affected row; STATEMENT = once, even for 0 rows; transition tables on AFTER.",
    "NEW (INSERT/UPDATE), OLD (UPDATE/DELETE), TG_OP names the event.",
    "Same transaction as the change; alphabetical firing order.",
    "Prefer constraints for simple rules; keep triggers small.",
  ],
  keyTerms: [
    { term: "Trigger function", md: "A function declared `RETURNS trigger`, executed by one or more triggers." },
    { term: "Transition table", md: "A statement-level view of all OLD or NEW rows, declared with `REFERENCING`." },
    { term: "TG_OP", md: "Special PL/pgSQL variable naming the operation that fired the trigger." },
  ],
  references: ["PostgreSQL 18 documentation: CREATE TRIGGER", "PostgreSQL 18 documentation: Triggers (chapter 37) and Trigger Functions in PL/pgSQL (41.10)"],
});
