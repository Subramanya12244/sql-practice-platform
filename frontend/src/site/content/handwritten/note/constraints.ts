import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/advanced-sql/constraints.md (/notes/constraints). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:constraints",
  sourceHash: "ef04f99d91af",
  title: "Constraints: let the database reject bad data",
  summary: "NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY, CHECK and PostgreSQL's EXCLUDE: what each rule enforces, why CHECK lets NULL through, how many NULLs UNIQUE allows, exclusion constraints for overlapping periods, and NOT VALID then VALIDATE for large tables.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS1", notes: [
    "Content: passed. Converter corrections verified in PGlite 0.5.10 (PG 18.6): `ALTER TABLE t ADD CONSTRAINT t_a_nn NOT NULL a NOT VALID` succeeds on a table holding a NULL, stores contype `n` with convalidated = false, rejects a new NULL, and VALIDATE fails with `column \"a\" of relation \"t\" contains null values`; NOT NULL constraints are listed as contype `n` (walkthrough says the printed legend lists only p, f, c, u); the syntax template's undeclared `cost` column is captioned. Checks: side-by-side read of content/notes/advanced-sql/constraints.md; all 9 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; sample rows are real Northwind values; gate handwrittenNotes -t note:constraints passed (all PGlite outputs re-run); walkthrough and annotation line refs counted against the code.",
    "Visual: diagram specs read: CHECK flow (TRUE/NULL pass, FALSE aborts) and NOT VALID state machine follow the real behaviour; exclusion timeline values match the runs. Static: 0 broken/long/crowded. PDF (re-run): 16 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so pixel-level rendering is unverified.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: rules that every client obeys",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Constraint", md: "A **rule on a column or table that every row must satisfy**. Application checks get bypassed by scripts, imports and bugs; a constraint makes the database itself reject bad data, for every client, always." },
        {
          type: "mindmap",
          center: "Constraints",
          branches: [
            { label: "NOT NULL", tone: "definition", children: ["value required"] },
            { label: "UNIQUE", tone: "definition", children: ["no duplicate values"] },
            { label: "PRIMARY KEY", tone: "definition", children: ["UNIQUE + NOT NULL", "one per table"] },
            { label: "FOREIGN KEY", tone: "definition", children: ["value exists in parent"] },
            { label: "CHECK", tone: "definition", children: ["expression not FALSE"] },
            { label: "EXCLUDE", tone: "advanced", children: ["PostgreSQL only", "no two rows conflict"] },
            { label: "DEFAULT", tone: "graphite", children: ["not a constraint", "declared alongside"] },
          ],
          caption: "Standard SQL defines the first five. `DEFAULT` sits next to them in a column definition but is not a constraint. PostgreSQL adds `EXCLUDE`.",
        },
        {
          type: "bullets", style: "check",
          items: [
            "**Data quality** guaranteed at the source.",
            "Constraints **document intent** in the schema.",
            "The **planner can use them**: unique indexes, `NOT NULL`, join removal.",
            "Interview staples: `UNIQUE` vs `PRIMARY KEY`, NULLs in `UNIQUE`, `CHECK` limitations.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: checked on every write",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "CHECK passes on TRUE or NULL",
            desc: "A new or changed row reaches a CHECK constraint. The expression is evaluated. TRUE passes. NULL (unknown) also passes. Only FALSE makes the statement abort.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "row", label: "new or changed row", sub: "INSERT / UPDATE", shape: "pill" },
              { id: "expr", label: "CHECK (expr)", shape: "diamond", tone: "definition" },
              { id: "t", label: "TRUE", sub: "row passes", tone: "result" },
              { id: "n", label: "NULL (unknown)", sub: "row passes too", tone: "highlight" },
              { id: "f", label: "FALSE", sub: "statement aborts", tone: "warning" },
            ],
            edges: [
              { from: "row", to: "expr" },
              { from: "expr", to: "t" },
              { from: "expr", to: "n" },
              { from: "expr", to: "f" },
            ],
          },
        },
        {
          type: "bullets", style: "arrow",
          items: [
            "Checked on every `INSERT`/`UPDATE`, and on `DELETE` for referenced foreign keys. A **violation aborts the statement**.",
            "`UNIQUE` and `PRIMARY KEY` are **backed by unique B-tree indexes**.",
            "Added later with `ALTER TABLE ... ADD CONSTRAINT`: existing rows are validated unless `NOT VALID` is used (CHECK and FK; PostgreSQL 18 also accepts it for `NOT NULL`).",
            "`UNIQUE`, `PRIMARY KEY`, FK and `EXCLUDE` can be **`DEFERRABLE`**: checked at commit instead of per statement.",
          ],
        },
        { type: "margin", tone: "warning", md: "The source says `NOT VALID` is for CHECK and FK only. PostgreSQL 18 (the PGlite version here) also runs `ADD CONSTRAINT ... NOT NULL col NOT VALID`; verified, it stores the constraint with `convalidated = false`." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: column rules, table rules, ALTER",
      kicker: "3",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TABLE t (
  id     integer PRIMARY KEY,
  email  text NOT NULL UNIQUE,
  price  numeric CHECK (price >= 0),
  status text DEFAULT 'new',
  parent integer REFERENCES t(id) ON DELETE SET NULL,
  CONSTRAINT price_vs_cost CHECK (price >= cost)
);

ALTER TABLE t ADD CONSTRAINT name CHECK (...) [NOT VALID];
ALTER TABLE t VALIDATE CONSTRAINT name;
ALTER TABLE t DROP CONSTRAINT name;`,
          caption: "The syntax template, as printed. It is a pattern, not runnable: line 7 refers to a `cost` column the template does not declare, and `(...)` stands for any expression.",
          annotations: [
            { line: 2, note: "Primary key: unique + not null." },
            { line: 3, note: "Two column rules on one column.", tone: "definition" },
            { line: 4, note: "Column `CHECK`: NULL price still passes." },
            { line: 5, note: "`DEFAULT` fills a value; it is not a rule." },
            { line: 6, note: "Self-referencing FK; deleting the parent sets `parent` to NULL." },
            { line: 7, note: "**Named** table-level CHECK across two columns.", tone: "result" },
            { line: 10, note: "Add later; `NOT VALID` skips the scan of existing rows." },
            { line: 11, note: "Scan existing rows later." },
            { line: 12, note: "Drop by name: a reason to name constraints." },
          ],
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple examples: read the catalog, add a CHECK",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "List the constraints on products",
            lang: "sql",
            setup: `CREATE TABLE categories (category_id integer PRIMARY KEY, category_name text NOT NULL);
CREATE TABLE products (
  product_id   integer PRIMARY KEY,
  product_name text NOT NULL UNIQUE,
  category_id  integer REFERENCES categories (category_id),
  unit_price   numeric CHECK (unit_price >= 0)
);`,
            code: `SELECT conname, contype, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'products'::regclass
ORDER BY contype, conname;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["conname", "contype", "definition"],
              rows: [
                ["products_unit_price_check", "c", "CHECK ((unit_price >= (0)::numeric))"],
                ["products_category_id_fkey", "f", "FOREIGN KEY (category_id) REFERENCES categories(category_id)"],
                ["products_product_id_not_null", "n", "NOT NULL product_id"],
                ["products_product_name_not_null", "n", "NOT NULL product_name"],
                ["products_pkey", "p", "PRIMARY KEY (product_id)"],
                ["products_product_name_key", "u", "UNIQUE (product_name)"],
              ],
            },
            walkthrough: [
              { lines: [1, 1], md: "`pg_get_constraintdef` turns each catalog row back into readable SQL." },
              { lines: [3, 3], md: "`'products'::regclass` resolves the table name to its object id." },
              { lines: [4, 4], md: "Grouped by type: `c` check, `f` foreign, `p` primary, `u` unique. On PostgreSQL 18 `NOT NULL` also appears, as `n`; the printed legend lists only p, f, c, u." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Add a CHECK and confirm it exists",
            lang: "sql",
            setup: `CREATE TABLE products (product_id integer PRIMARY KEY, unit_price numeric);
INSERT INTO products VALUES (1, 18), (2, 19), (3, 10);`,
            code: `ALTER TABLE products ADD CONSTRAINT chk_price_nonneg CHECK (unit_price >= 0);
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint WHERE conname = 'chk_price_nonneg';`,
            run: "pglite",
            output: { kind: "table", columns: ["conname", "pg_get_constraintdef"], rows: [["chk_price_nonneg", "CHECK ((unit_price >= (0)::numeric))"]] },
            walkthrough: [
              { lines: [1, 1], md: "Every existing row is checked now; one negative price would make this `ALTER` fail." },
              { lines: [2, 3], md: "The name you chose is what errors and migrations will show." },
            ],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: backfill, then lock it down",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Add a column, backfill, then NOT NULL + CHECK",
            lang: "sql",
            setup: `CREATE TABLE products (product_id integer PRIMARY KEY, product_name text, units_in_stock integer, reorder_level integer);
INSERT INTO products VALUES
  (1, 'Chai', 39, 10), (2, 'Chang', 17, 25), (3, 'Aniseed Syrup', 13, 25),
  (4, 'Chef Anton''s Gumbo Mix', 0, 0), (5, 'Tofu', 35, 0);`,
            code: `ALTER TABLE products ADD COLUMN stock_status text;
UPDATE products SET stock_status = CASE
  WHEN units_in_stock = 0 THEN 'out'
  WHEN units_in_stock < reorder_level THEN 'low'
  ELSE 'ok' END;
ALTER TABLE products ALTER COLUMN stock_status SET NOT NULL;
ALTER TABLE products ADD CONSTRAINT chk_stock_status CHECK (stock_status IN ('out', 'low', 'ok'));
SELECT stock_status, COUNT(*) FROM products GROUP BY stock_status ORDER BY stock_status;`,
            run: "pglite",
            output: { kind: "table", columns: ["stock_status", "count"], rows: [["low", "2"], ["ok", "2"], ["out", "1"]] },
            walkthrough: [
              { lines: [1, 1], md: "The new column starts NULL in every row." },
              { lines: [2, 5], md: "Backfill first: every row gets one of three values." },
              { lines: [6, 6], md: "Only now can `SET NOT NULL` succeed." },
              { lines: [7, 7], md: "Restrict the column to the allowed values." },
              { lines: [8, 8], md: "Check the distribution of the new column." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["product_name", "units_in_stock", "reorder_level"], rows: [["Chai", 39, 10], ["Chang", 17, 25], ["Aniseed Syrup", 13, 25], ["Chef Anton's Gumbo Mix", 0, 0], ["Tofu", 35, 0]] }],
          op: "UPDATE ... SET stock_status = CASE ... END",
          opLang: "sql",
          output: { type: "table", columns: ["product_name", "stock_status"], rows: [["Chai", "ok"], ["Chang", "low"], ["Aniseed Syrup", "low"], ["Chef Anton's Gumbo Mix", "out"], ["Tofu", "ok"]], highlightCols: [1] },
          caption: "The backfill row by row, on the sample data above (verified with a PGlite run of the same `UPDATE`). Zero stock wins over the reorder test because `CASE` stops at the first TRUE branch.",
        },
        {
          type: "example",
          example: {
            title: "Find duplicates before adding UNIQUE",
            lang: "sql",
            setup: `CREATE TABLE customers (customer_id text PRIMARY KEY, city text, country text);
INSERT INTO customers VALUES
  ('ALFKI', 'Berlin', 'Germany'), ('ANATR', 'México D.F.', 'Mexico'),
  ('ANTON', 'México D.F.', 'Mexico'), ('AROUT', 'London', 'UK'),
  ('BSBEV', 'London', 'UK'), ('CONSH', 'London', 'UK'), ('BLAUS', 'Mannheim', 'Germany');`,
            code: `SELECT city, country, COUNT(*) AS n
FROM customers
GROUP BY city, country
HAVING COUNT(*) > 1
ORDER BY n DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["city", "country", "n"], rows: [["London", "UK", "3"], ["México D.F.", "Mexico", "2"]] },
            walkthrough: [
              { lines: [3, 4], md: "One group per (city, country); keep groups with more than one row." },
              { lines: [5, 5], md: "Worst offenders first. Any row here means `ADD CONSTRAINT ... UNIQUE (city, country)` would fail." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-nulls",
      heading: "Advanced: NULLs in UNIQUE",
      kicker: "6",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "UNIQUE allows multiple NULLs by default",
            lang: "sql",
            setup: `DISCARD TEMP;  -- start without leftover temp tables`,
            code: `CREATE TEMP TABLE emails (email text UNIQUE);
INSERT INTO emails VALUES ('a@x.com'), (NULL), (NULL);
SELECT * FROM emails;`,
            run: "pglite",
            output: { kind: "table", columns: ["email"], rows: [["a@x.com"], [null], [null]] },
            walkthrough: [
              { lines: [2, 2], md: "Two NULLs go in without error: NULL is not equal to NULL, so they are not duplicates." },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: `CREATE TABLE emails (alt text, UNIQUE NULLS NOT DISTINCT (alt));`,
          caption: "PostgreSQL 15+: treat NULLs as equal, so a second NULL is rejected. As printed.",
        },
        {
          type: "example",
          example: {
            title: "Default UNIQUE vs NULLS NOT DISTINCT",
            lang: "sql",
            setup: `CREATE TABLE attempts (tbl text, outcome text);`,
            code: `CREATE TABLE emails_default (alt text UNIQUE);
CREATE TABLE emails_nnd (alt text, UNIQUE NULLS NOT DISTINCT (alt));
INSERT INTO emails_default VALUES (NULL), (NULL);
INSERT INTO attempts VALUES ('emails_default', 'two NULLs accepted');
INSERT INTO emails_nnd VALUES (NULL);
DO $$
BEGIN
  INSERT INTO emails_nnd VALUES (NULL);
EXCEPTION WHEN unique_violation THEN
  INSERT INTO attempts VALUES ('emails_nnd', 'second NULL rejected');
END $$;
SELECT * FROM attempts;`,
            run: "pglite",
            output: { kind: "table", columns: ["tbl", "outcome"], rows: [["emails_default", "two NULLs accepted"], ["emails_nnd", "second NULL rejected"]] },
            walkthrough: [
              { lines: [1, 2], md: "Same column, two flavours of `UNIQUE`." },
              { lines: [3, 3], md: "Default: two NULLs are fine." },
              { lines: [6, 11], md: "The second NULL raises `unique_violation`; the block catches it and logs the outcome instead of failing the script." },
            ],
          },
        },
        {
          type: "comparison",
          title: "How many NULLs can a UNIQUE column hold?",
          rowHeader: "Engine",
          columns: [{ title: "NULLs allowed" }],
          rows: [
            { label: "PostgreSQL / standard", cells: ["Any number (NULLs are not equal)"] },
            { label: "PostgreSQL 15+ `NULLS NOT DISTINCT`", cells: ["One"] },
            { label: "SQL Server", cells: ["One"] },
          ],
        },
      ],
    },
    {
      id: "advanced-exclusion",
      heading: "Advanced: no overlapping periods",
      kicker: "7",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Exclusion constraint on promotion periods",
            lang: "sql",
            setup: `DISCARD TEMP;  -- start without leftover temp tables`,
            code: `CREATE TEMP TABLE promo_periods (
  name text,
  valid daterange,
  EXCLUDE USING gist (valid WITH &&)
);
INSERT INTO promo_periods VALUES
  ('spring', '[1997-03-01,1997-06-01)'), ('summer', '[1997-06-01,1997-09-01)')
RETURNING *;`,
            run: "pglite",
            output: { kind: "table", columns: ["name", "valid"], rows: [["spring", "[1997-03-01,1997-06-01)"], ["summer", "[1997-06-01,1997-09-01)"]] },
            walkthrough: [
              { lines: [3, 3], md: "`daterange`: `[` includes the start, `)` excludes the end." },
              { lines: [4, 4], md: "No two rows may have ranges where `&&` (overlaps) is true. GiST index behind it." },
              { lines: [6, 8], md: "Spring ends exactly where summer starts, so they do not overlap and both go in." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Touching ranges pass, overlaps fail",
            desc: "Spring covers 1 March to 1 June 1997, end excluded. Summer covers 1 June to 1 September. They touch but do not overlap, so both are stored. A third range from 1 May to 1 July overlaps both and is rejected by the exclusion constraint.",
            provenance: "real",
            nodes: [
              { id: "s", label: "spring", sub: "[03-01, 06-01)", tone: "result" },
              { id: "u", label: "summer", sub: "[06-01, 09-01)", tone: "result" },
              { id: "o", label: "overlap", sub: "[05-01, 07-01)", tone: "warning" },
            ],
            edges: [
              { from: "s", to: "u", label: "touch at 06-01: OK" },
              { from: "o", to: "s", label: "overlaps", tone: "warning", style: "dashed" },
              { from: "o", to: "u", label: "overlaps", tone: "warning", style: "dashed" },
            ],
            caption: "Dates in 1997. Ranges and outcomes from the two PGlite runs in this section.",
          },
        },
        {
          type: "example",
          example: {
            title: "The overlapping insert is rejected",
            lang: "sql",
            setup: `CREATE TABLE promo (name text, valid daterange, EXCLUDE USING gist (valid WITH &&));
INSERT INTO promo VALUES ('spring','[1997-03-01,1997-06-01)'),('summer','[1997-06-01,1997-09-01)');
CREATE TABLE attempts(outcome text);`,
            code: `DO $$ BEGIN INSERT INTO promo VALUES ('overlap','[1997-05-01,1997-07-01)'); EXCEPTION WHEN exclusion_violation THEN INSERT INTO attempts VALUES (SQLERRM); END $$;
SELECT * FROM attempts;`,
            run: "pglite",
            output: { kind: "table", columns: ["outcome"], rows: [["conflicting key value violates exclusion constraint \"promo_valid_excl\""]] },
            walkthrough: [
              { lines: [1, 1], md: "Try the overlapping range and capture the error text instead of aborting." },
              { lines: [2, 2], md: "The conflicting-key error the source describes." },
            ],
          },
        },
        { type: "margin", tone: "advanced", md: "Per-product rules such as `EXCLUDE USING gist (product_id WITH =, valid WITH &&)` also need the **`btree_gist`** extension for the `=` part." },
      ],
    },
    {
      id: "advanced-not-valid",
      heading: "Advanced: NOT VALID, then VALIDATE",
      kicker: "8",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "Add now, validate later",
            desc: "ADD CONSTRAINT with NOT VALID stores the rule without scanning existing rows; convalidated is false and new or changed rows are checked at once. VALIDATE CONSTRAINT later scans the old rows under a lighter lock; if they all pass, convalidated becomes true. If an old row breaks the rule, VALIDATE fails and the constraint stays not validated.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "add", label: "ADD ... NOT VALID", sub: "no scan of old rows", shape: "pill" },
              { id: "nv", label: "convalidated = false", sub: "new rows checked", tone: "highlight" },
              { id: "val", label: "VALIDATE CONSTRAINT", sub: "scans, lighter lock", tone: "definition" },
              { id: "ok", label: "convalidated = true", tone: "result" },
              { id: "bad", label: "VALIDATE fails", sub: "an old row breaks it", tone: "warning" },
            ],
            edges: [
              { from: "add", to: "nv" },
              { from: "nv", to: "val" },
              { from: "val", to: "ok", label: "all rows pass" },
              { from: "val", to: "bad", label: "a row fails" },
              { from: "bad", to: "nv", label: "fix rows, retry", style: "dashed" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Ship date after order date, on a live table",
            lang: "sql",
            setup: `CREATE TABLE orders (order_id integer PRIMARY KEY, order_date date, shipped_date date);
INSERT INTO orders VALUES
  (10248, '1996-07-04', '1996-07-16'), (10249, '1996-07-05', '1996-07-10'),
  (11008, '1998-04-08', NULL);`,
            code: `ALTER TABLE orders ADD CONSTRAINT chk_ship_after_order
  CHECK (shipped_date IS NULL OR shipped_date >= order_date) NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT chk_ship_after_order;
SELECT conname, convalidated FROM pg_constraint WHERE conname = 'chk_ship_after_order';`,
            run: "pglite",
            output: { kind: "table", columns: ["conname", "convalidated"], rows: [["chk_ship_after_order", "true"]] },
            walkthrough: [
              { lines: [1, 2], md: "`shipped_date IS NULL OR ...`: unshipped orders are allowed explicitly. Added without scanning old rows." },
              { lines: [3, 3], md: "Scan the existing rows now; all three pass." },
              { lines: [4, 4], md: "`convalidated` is now true." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "What NOT VALID does and does not check",
            lang: "sql",
            setup: `CREATE TABLE orders (order_id integer PRIMARY KEY, order_date date, shipped_date date);
INSERT INTO orders VALUES (1, '1996-07-04', '1996-07-01');
CREATE TABLE attempts (step text, outcome text);`,
            code: `ALTER TABLE orders ADD CONSTRAINT chk_ship_after_order
  CHECK (shipped_date IS NULL OR shipped_date >= order_date) NOT VALID;
INSERT INTO attempts
  SELECT 'after ADD ... NOT VALID', 'convalidated = ' || convalidated
  FROM pg_constraint WHERE conname = 'chk_ship_after_order';
DO $$
BEGIN
  INSERT INTO orders VALUES (2, '1996-07-05', '1996-07-01');
EXCEPTION WHEN check_violation THEN
  INSERT INTO attempts VALUES ('new bad row', 'rejected');
END $$;
DO $$
BEGIN
  ALTER TABLE orders VALIDATE CONSTRAINT chk_ship_after_order;
EXCEPTION WHEN check_violation THEN
  INSERT INTO attempts VALUES ('VALIDATE with old bad row', 'fails');
END $$;
SELECT * FROM attempts;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["step", "outcome"],
              rows: [["after ADD ... NOT VALID", "convalidated = false"], ["new bad row", "rejected"], ["VALIDATE with old bad row", "fails"]],
            },
            walkthrough: [
              { lines: [1, 2], md: "The table already holds a bad row (shipped before ordered), yet the `ADD` succeeds." },
              { lines: [6, 11], md: "A **new** bad row is rejected straight away." },
              { lines: [12, 17], md: "`VALIDATE` finds the old bad row and fails; fix the data first." },
            ],
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world scenarios and PostgreSQL specifics",
      kicker: "9",
      layout: "two-col",
      covers: ["Real-world scenarios", "PostgreSQL specifics"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "`CHECK (quantity > 0)`, `CHECK (discount BETWEEN 0 AND 1)` on order lines.",
            "`UNIQUE (lower(email))` via a **unique expression index**.",
            "Exclusion constraints for **room bookings** and **price validity periods**.",
            "`NOT VALID` + `VALIDATE` to add rules to large live tables with less locking.",
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "`CHECK` cannot reference **other rows or tables** (no subqueries). Use triggers or FKs for that.",
            "`UNIQUE NULLS NOT DISTINCT` is PostgreSQL 15+.",
            "`EXCLUDE USING gist` is PostgreSQL-only.",
            "Unique constraints are checked **per row** by default, not at statement end; `DEFERRABLE` changes that.",
            "SQL Server allows only one NULL in a `UNIQUE` column; PostgreSQL and the standard allow many.",
            "MySQL ignored `CHECK` before 8.0.16.",
          ],
        },
      ],
    },
    {
      id: "visual",
      heading: "All six at a glance",
      kicker: "10",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "comparison",
          title: "Constraint cheat grid",
          rowHeader: "Constraint",
          columns: [{ title: "Rule" }, { title: "NULL allowed?" }, { title: "Creates index?" }],
          rows: [
            { label: "NOT NULL", cells: ["value required", "no", "no"] },
            { label: "UNIQUE", cells: ["no duplicate values", "yes (many, by default)", "yes"] },
            { label: "PRIMARY KEY", cells: ["UNIQUE + NOT NULL, one per table", "no", "yes"] },
            { label: "FOREIGN KEY", cells: ["value exists in parent", "yes", "no (index it yourself)"], verdict: "neutral" },
            { label: "CHECK", cells: ["expression not FALSE", "yes (NULL passes)", "no"] },
            { label: "EXCLUDE", cells: ["no two rows conflict by operators", "depends", "yes (GiST/B-tree)"] },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "11",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "NULL slips through", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "price numeric CHECK (price > 0)" }, { type: "prose", md: "A NULL price makes the expression unknown, which **passes**." }] },
          right: { title: "Required and positive", tone: "result", blocks: [{ type: "code", lang: "sql", code: "price numeric NOT NULL CHECK (price > 0)" }, { type: "prose", md: "`NOT NULL` closes the gap that `CHECK` leaves." }] },
        },
        {
          type: "example",
          example: {
            title: "CHECK (price > 0): NULL accepted, -5 rejected",
            lang: "sql",
            setup: `CREATE TABLE products (id int PRIMARY KEY, price numeric CHECK (price > 0));
CREATE TABLE attempts (attempt text, outcome text);`,
            code: `DO $$
BEGIN
  INSERT INTO products VALUES (1, NULL);
  INSERT INTO attempts VALUES ('price NULL', 'accepted');
  BEGIN
    INSERT INTO products VALUES (2, -5);
    INSERT INTO attempts VALUES ('price -5', 'accepted');
  EXCEPTION WHEN check_violation THEN
    INSERT INTO attempts VALUES ('price -5', SQLERRM);
  END;
END $$;
SELECT * FROM attempts;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["attempt", "outcome"],
              rows: [["price NULL", "accepted"], ["price -5", "new row for relation \"products\" violates check constraint \"products_price_check\""]],
            },
            walkthrough: [
              { lines: [3, 4], md: "NULL price: the CHECK is unknown, so the row is stored." },
              { lines: [5, 10], md: "-5 makes the CHECK FALSE: `check_violation`, caught and logged." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Forgetting that `CHECK (price > 0)` lets `NULL` through; add `NOT NULL` too.",
            "Adding `UNIQUE` on **dirty data** without de-duplicating first.",
            "Relying **only on app validation**.",
            "**Unnamed constraints**: auto-generated names (like `products_price_check` above) make errors and migrations harder to read.",
            "Expecting `CHECK` with a **subquery** to work.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "12",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Constraint checks are **cheap** compared with fixing bad data.",
            "`UNIQUE`/PK indexes **speed lookups** too.",
            "FK checks need an index on the **referenced** key (guaranteed) and benefit from one on the **referencing** column for deletes/updates of the parent.",
            "Validating a constraint on a big table **scans it**; use `NOT VALID` then `VALIDATE` (lighter lock).",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "13",
      covers: [
        "Interview questions",
        "UNIQUE vs PRIMARY KEY?",
        "Does a CHECK constraint reject NULL?",
        "How many NULLs can a UNIQUE column hold?",
        "How do you add a constraint to a huge table safely?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "UNIQUE vs PRIMARY KEY?", md: "Both reject duplicates and create a unique index. A primary key also implies `NOT NULL`, and a table has **at most one**. A table can have many `UNIQUE` constraints, which allow NULLs." },
            { title: "Does a CHECK constraint reject NULL?", md: "No. `CHECK` fails only when the expression is **FALSE**. NULL makes it unknown, which passes. Add `NOT NULL` to forbid NULLs." },
            { title: "How many NULLs can a UNIQUE column hold?", md: "In PostgreSQL and standard SQL, **any number**, because NULLs are not equal. PostgreSQL 15+ offers `NULLS NOT DISTINCT` to allow only one. SQL Server allows one." },
            { title: "How do you add a constraint to a huge table safely?", md: "Add it `NOT VALID` (new rows checked immediately, no full scan), then `VALIDATE CONSTRAINT` later with a weaker lock." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY, CHECK (+ PostgreSQL EXCLUDE).",
    "CHECK passes on NULL.",
    "UNIQUE allows many NULLs unless `NULLS NOT DISTINCT`.",
    "PK = UNIQUE + NOT NULL, one per table.",
    "Name your constraints.",
    "`NOT VALID` then `VALIDATE` for large tables.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
