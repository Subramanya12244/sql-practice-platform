import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data: a slice of Northwind with its real DDL (frontend/public/data/northwind.sql), fewer columns and rows. */
const NW = `CREATE TABLE customers (customer_id varchar(10) PRIMARY KEY, company_name varchar(100) NOT NULL);
CREATE TABLE employees (employee_id SERIAL PRIMARY KEY, last_name varchar(50) NOT NULL, first_name varchar(50) NOT NULL,
  reports_to integer REFERENCES employees(employee_id));
CREATE TABLE products (product_id SERIAL PRIMARY KEY, product_name varchar(100) NOT NULL);
CREATE TABLE orders (order_id SERIAL PRIMARY KEY, customer_id varchar(10) REFERENCES customers(customer_id),
  employee_id integer REFERENCES employees(employee_id), order_date date);
CREATE TABLE order_details (order_id integer NOT NULL REFERENCES orders(order_id),
  product_id integer NOT NULL REFERENCES products(product_id), quantity integer NOT NULL DEFAULT 1,
  PRIMARY KEY (order_id, product_id));
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_order_details_product ON order_details(product_id);
CREATE INDEX idx_employees_reports_to ON employees(reports_to);
INSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste'), ('ANATR', 'Ana Trujillo Emparedados'),
  ('FISSA', 'FISSA Fabrica Inter. Salchichas'), ('PARIS', 'Paris spécialités');
INSERT INTO employees (employee_id, last_name, first_name, reports_to) VALUES
  (2, 'Fuller', 'Andrew', NULL), (1, 'Davolio', 'Nancy', 2), (3, 'Leverling', 'Janet', 2), (5, 'Buchanan', 'Steven', 2), (6, 'Suyama', 'Michael', 5);
INSERT INTO products (product_id, product_name) VALUES (1, 'Chai'), (2, 'Chang'), (3, 'Aniseed Syrup');
INSERT INTO orders (order_id, customer_id, employee_id, order_date) VALUES
  (10643, 'ALFKI', 6, '1997-08-25'), (10692, 'ALFKI', 3, '1997-10-03'), (10308, 'ANATR', 6, '1996-09-18');
INSERT INTO order_details VALUES (10643, 1, 15), (10643, 2, 21), (10692, 3, 20), (10308, 1, 1);
SELECT setval('orders_order_id_seq', 11077);`;

const CLEAN = "DISCARD TEMP;  -- catalog-wide query: start without leftover temp tables";

/** Handwritten counterpart of content/notes/advanced-sql/primary-foreign-keys.md (/notes/primary-foreign-keys). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:primary-foreign-keys",
  sourceHash: "1db0f4ddb720",
  title: "Primary and foreign keys: how rows stay connected",
  summary: "Primary keys identify rows; foreign keys keep references valid. How the child-side check and the parent-side referential actions (NO ACTION, RESTRICT, CASCADE, SET NULL, SET DEFAULT) work, composite and self-referencing keys, reading the FK map from the catalog, and why PostgreSQL leaves FK columns for you to index.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX3", notes: ["lead: fixed HTS1 [minor] both walkthroughs (lines 6 and 8) now say tied/unsorted rows are in no guaranteed order (reviewer's exact text). Please re-check.", 
    "Content: changes requested, 1 [minor] defect (two walkthroughs). Everything else verified: converter correction re-run in PGlite 0.5.10 (`ORDER BY 1::text` returns b, c, a unchanged; the sorted variant orders by name; bare `ORDER BY 1, 2` on regclass would compare OIDs); 'ALFKI's two orders, three lines' matches the sample; FK/NO ACTION/SET NULL error texts match the runs; the unordered 'parents with no children' output is labelled; all 9 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; ER redrawn from the real DDL (ship_via -> shippers); gate handwrittenNotes -t note:primary-foreign-keys passed; walkthrough and annotation line refs counted (caption 'lines 11 and 12' correct).",
    "1. [minor] section `simple-examples` / example 'Every FK from the catalog' walkthrough line 6 (primary-foreign-keys.ts:193) and section `advanced-examples` / example 'Which FK columns lack an index?' walkthrough line 8 (:409) | ':193 ... Every row gets the same sort key, so this output is simply catalog order, not sorted by name.' and ':409 ... The second key, `1::text`, is a constant again, so ties stay in catalog order.' | ':193 ... Every row gets the same sort key, so the rows are not sorted by name: they come back in whatever order the scan produced (here, catalog order), which is not guaranteed.' and ':409 ... The second key, `1::text`, is a constant again, so tied rows are in no guaranteed order (here they came back in catalog order).' A constant sort key leaves ties unordered; the text must not present scan order as a rule.",
    "Visual: passed. Diagram specs read: child-write and parent-delete flows match the documented FK behaviour (NULL skips the check; NO ACTION default rejects); ER relations match northwind.sql. Static: 0 broken/long/crowded. PDF (re-run): 21 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so pixel-level rendering is unverified.",
    "HX3 re-check: content passed. Diff vs pre-fix copy shows only the fix lines and the review block changed. walkthroughs on lines 6 and 8 both say tied/unsorted rows are in no guaranteed order (exact text). qa/tn/sql-note-01-fix-static.json and -fix-pdf.json clean (0 broken/long/crowded; 0 missing/outOfPage/overlaps/blank); DOM unchanged by text-only edits (qa/tn/sql-note-01-visual-*.json bad []). Gate handwrittenNotes.test.ts -t note:(indexes|primary-foreign-keys|string-functions|temporary-tables): 100 passed.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: every join follows a key",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Primary key (PK)", tone: "definition", blocks: [{ type: "prose", md: "**Uniquely identifies each row.** `UNIQUE` + `NOT NULL`; a table has **at most one**." }] },
          right: { title: "Foreign key (FK)", tone: "result", blocks: [{ type: "prose", md: "A column (or columns) whose values **must exist** in a referenced table's primary key or unique column. Enforces **referential integrity**." }] },
        },
        {
          type: "er",
          tables: [
            { name: "customers", columns: [{ name: "customer_id", type: "varchar(10)", pk: true }, { name: "company_name", type: "varchar(100)", notNull: true }] },
            { name: "orders", columns: [{ name: "order_id", type: "serial", pk: true }, { name: "customer_id", type: "varchar(10)", fk: { table: "customers", column: "customer_id" } }, { name: "order_date", type: "date" }] },
          ],
          relations: [{ from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" }, label: "N : 1" }],
          caption: "`orders.customer_id` points to `customers.customer_id`: the relationship every customer-order join follows.",
        },
        {
          type: "bullets", style: "check",
          items: [
            "PKs make rows **addressable** for updates, joins and de-duplication.",
            "FKs **stop orphans**: no order for a non-existent customer.",
            "The FK graph is **the map of the schema** for anyone writing joins.",
            "Interview topics: composite keys, surrogate vs natural keys, `ON DELETE` actions, FK indexing.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: checks on both sides",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Child write: does the parent exist?",
            desc: "On insert or update of a child row, a NULL FK value skips the check. Otherwise the database looks the value up in the parent key: if found the row is stored, if not the statement fails with a foreign key violation.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "w", label: "INSERT / UPDATE child", shape: "pill" },
              { id: "n", label: "FK value NULL?", shape: "diamond" },
              { id: "lk", label: "look up parent key", tone: "definition" },
              { id: "ok", label: "row stored", tone: "result" },
              { id: "err", label: "FK violation", sub: "statement fails", tone: "warning" },
            ],
            edges: [
              { from: "w", to: "n" },
              { from: "n", to: "ok", label: "yes: not checked" },
              { from: "n", to: "lk", label: "no" },
              { from: "lk", to: "ok", label: "found" },
              { from: "lk", to: "err", label: "missing" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Parent delete: the action decides",
            desc: "When a parent row with children is deleted or its key updated, the referential action decides: NO ACTION (the default) or RESTRICT rejects the statement; CASCADE deletes or updates the children too; SET NULL or SET DEFAULT resets the child column.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "d", label: "DELETE / UPDATE parent", sub: "children exist", shape: "pill" },
              { id: "act", label: "referential action", shape: "diamond", tone: "definition" },
              { id: "rej", label: "rejected", sub: "NO ACTION / RESTRICT", tone: "warning" },
              { id: "cas", label: "children go too", sub: "CASCADE", tone: "highlight" },
              { id: "nul", label: "child column reset", sub: "SET NULL / SET DEFAULT" },
            ],
            edges: [
              { from: "d", to: "act" },
              { from: "act", to: "rej", label: "default" },
              { from: "act", to: "cas" },
              { from: "act", to: "nul" },
            ],
            caption: "`NO ACTION` is the default. A **self-referencing** FK (`employees.reports_to -> employees.employee_id`) uses the same rules and models hierarchies.",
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
          code: `CREATE TABLE parent (
  parent_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY
);
CREATE TABLE child (
  child_id  integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id integer NOT NULL
            REFERENCES parent (parent_id)
            ON DELETE CASCADE ON UPDATE NO ACTION
);
-- composite key
PRIMARY KEY (order_id, product_id)
FOREIGN KEY (a, b) REFERENCES other (a, b)`,
          caption: "As printed. Lines 11 and 12 are table-constraint clauses that go inside a `CREATE TABLE`.",
          annotations: [
            { line: 2, note: "Surrogate PK: identity integer." },
            { line: 6, note: "`NOT NULL`: every child **must** have a parent.", tone: "definition" },
            { line: 7, note: "The FK: values must exist in `parent.parent_id`." },
            { line: 8, note: "Deleting a parent deletes its children; key updates are rejected while children exist.", tone: "warning" },
            { line: 11, note: "Composite PK: the pair is unique." },
            { line: 12, note: "Composite FK: matches a composite key." },
          ],
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple examples: the FK map",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Every FK from the catalog",
            lang: "sql",
            setup: `${CLEAN}
${NW}`,
            code: `SELECT conrelid::regclass  AS child_table,
       confrelid::regclass AS parent_table,
       pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE contype = 'f'
ORDER BY 1::text, 2::text;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["child_table", "parent_table", "definition"],
              rows: [
                ["employees", "employees", "FOREIGN KEY (reports_to) REFERENCES employees(employee_id)"],
                ["orders", "customers", "FOREIGN KEY (customer_id) REFERENCES customers(customer_id)"],
                ["orders", "employees", "FOREIGN KEY (employee_id) REFERENCES employees(employee_id)"],
                ["order_details", "orders", "FOREIGN KEY (order_id) REFERENCES orders(order_id)"],
                ["order_details", "products", "FOREIGN KEY (product_id) REFERENCES products(product_id)"],
              ],
            },
            walkthrough: [
              { lines: [1, 2], md: "`conrelid` is the child table, `confrelid` the parent; `::regclass` prints their names." },
              { lines: [5, 5], md: "`f` = foreign key." },
              { lines: [6, 6], md: "Careful: `1::text` is an **expression** (the constant text `'1'`), not \"column 1\". Every row gets the same sort key, so the rows are not sorted by name: they come back in whatever order the scan produced (here, catalog order), which is not guaranteed." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The same map, really sorted by name",
            lang: "sql",
            setup: `${CLEAN}
${NW}`,
            code: `SELECT conrelid::regclass  AS child_table,
       confrelid::regclass AS parent_table
FROM pg_constraint
WHERE contype = 'f'
ORDER BY conrelid::regclass::text, confrelid::regclass::text;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["child_table", "parent_table"],
              rows: [["employees", "employees"], ["order_details", "orders"], ["order_details", "products"], ["orders", "customers"], ["orders", "employees"]],
            },
            walkthrough: [{ lines: [5, 5], md: "Sort by the names themselves. A bare `ORDER BY 1, 2` would sort by `regclass`, which compares table OIDs, not names." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Proof: ORDER BY 1::text sorts nothing",
            lang: "sql",
            code: `SELECT x FROM (VALUES ('b'), ('c'), ('a')) AS t(x) ORDER BY 1::text;`,
            run: "pglite",
            output: { kind: "table", columns: ["x"], rows: [["b"], ["c"], ["a"]] },
            walkthrough: [{ lines: [1, 1], md: "Only a bare integer literal means a column position. `1::text` is a constant, so the input order comes back unchanged." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Composite primary key of order_details",
            lang: "sql",
            setup: NW,
            code: `SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'order_details'::regclass AND contype = 'p';`,
            run: "pglite",
            output: { kind: "table", columns: ["conname", "definition"], rows: [["order_details_pkey", "PRIMARY KEY (order_id, product_id)"]] },
            walkthrough: [{ lines: [3, 3], md: "`p` = primary key. One constraint over two columns: the **pair** is the identity of an order line." }],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: orphans, childless parents, self-reference",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `INSERT INTO orders (customer_id, order_date) VALUES ('ZZZZZ', DATE '1998-01-01');
-- ERROR: insert or update on table "orders" violates foreign key constraint "orders_customer_id_fkey"`,
          caption: "As printed: shown as syntax because it errors.",
        },
        {
          type: "example",
          example: {
            title: "The orphan rejected, a NULL accepted",
            lang: "sql",
            setup: `${NW}
CREATE TABLE attempts (attempt text, outcome text);`,
            code: `DO $$
BEGIN
  INSERT INTO orders (customer_id, order_date) VALUES ('ZZZZZ', DATE '1998-01-01');
EXCEPTION WHEN foreign_key_violation THEN
  INSERT INTO attempts VALUES ('customer ZZZZZ', SQLERRM);
END $$;
DO $$
BEGIN
  INSERT INTO orders (customer_id, order_date) VALUES (NULL, DATE '1998-01-01');
  INSERT INTO attempts VALUES ('customer NULL', 'accepted: NULL FK is not checked');
END $$;
SELECT * FROM attempts;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["attempt", "outcome"],
              rows: [["customer ZZZZZ", "insert or update on table \"orders\" violates foreign key constraint \"orders_customer_id_fkey\""], ["customer NULL", "accepted: NULL FK is not checked"]],
            },
            walkthrough: [
              { lines: [1, 6], md: "The printed insert, with its error caught: the same message the source shows." },
              { lines: [7, 11], md: "`customer_id` is nullable in Northwind, so an order with **no** customer is accepted. Add `NOT NULL` if every order needs one." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Parents with no children",
            lang: "sql",
            setup: NW,
            code: `SELECT c.customer_id, c.company_name
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE o.order_id IS NULL;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "company_name"], rows: [["PARIS", "Paris spécialités"], ["FISSA", "FISSA Fabrica Inter. Salchichas"]] },
            walkthrough: [
              { lines: [3, 4], md: "Anti-join: keep customers whose join found nothing. An FK cannot enforce \"at least one child\"." },
              { lines: [1, 1], md: "No `ORDER BY`, so row order is not guaranteed; this is the order PGlite returned." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Self-referencing FK: employee and manager",
            lang: "sql",
            setup: NW,
            code: `SELECT e.employee_id, e.first_name || ' ' || e.last_name AS employee,
       m.first_name || ' ' || m.last_name AS manager
FROM employees e
LEFT JOIN employees m ON m.employee_id = e.reports_to
ORDER BY e.employee_id;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["employee_id", "employee", "manager"],
              rows: [["1", "Nancy Davolio", "Andrew Fuller"], ["2", "Andrew Fuller", null], ["3", "Janet Leverling", "Andrew Fuller"], ["5", "Steven Buchanan", "Andrew Fuller"], ["6", "Michael Suyama", "Steven Buchanan"]],
            },
            walkthrough: [
              { lines: [3, 4], md: "The same table twice: `e` the employee, `m` the manager. `LEFT JOIN` keeps the top of the tree, whose `reports_to` is NULL." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-examples",
      heading: "Advanced: CASCADE, NO ACTION, unindexed FKs",
      kicker: "6",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "ON DELETE CASCADE on temp tables",
            lang: "sql",
            setup: `DISCARD TEMP;  -- start without leftover temp tables
${NW}`,
            code: `CREATE TEMP TABLE t_orders AS SELECT order_id, customer_id FROM orders;
ALTER TABLE t_orders ADD PRIMARY KEY (order_id);
CREATE TEMP TABLE t_lines AS SELECT order_id, product_id, quantity FROM order_details;
ALTER TABLE t_lines ADD PRIMARY KEY (order_id, product_id),
  ADD FOREIGN KEY (order_id) REFERENCES t_orders (order_id) ON DELETE CASCADE;

DELETE FROM t_orders WHERE customer_id = 'ALFKI';
SELECT COUNT(*) AS remaining_alfki_lines
FROM t_lines l
WHERE l.order_id IN (SELECT order_id FROM orders WHERE customer_id = 'ALFKI');`,
            run: "pglite",
            output: { kind: "table", columns: ["remaining_alfki_lines"], rows: [["0"]] },
            walkthrough: [
              { lines: [1, 5], md: "Copies of orders and lines, linked with `ON DELETE CASCADE`." },
              { lines: [7, 7], md: "Delete ALFKI's two orders: their three lines go with them." },
              { lines: [8, 10], md: "The ids come from the untouched real `orders`; none of their lines remain." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Without CASCADE: the same delete fails",
            lang: "sql",
            setup: `${NW}
CREATE TABLE attempts (attempt text, outcome text);`,
            code: `DO $$
BEGIN
  DELETE FROM orders WHERE customer_id = 'ALFKI';
EXCEPTION WHEN foreign_key_violation THEN
  INSERT INTO attempts VALUES ('delete ALFKI orders', SQLERRM);
END $$;
SELECT * FROM attempts;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["attempt", "outcome"],
              rows: [["delete ALFKI orders", "update or delete on table \"orders\" violates foreign key constraint \"order_details_order_id_fkey\" on table \"order_details\""]],
            },
            walkthrough: [{ lines: [3, 3], md: "The real `order_details` FK has the default `NO ACTION`: children exist, so the delete is rejected." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Which FK columns lack an index?",
            lang: "sql",
            setup: `${CLEAN}
${NW}`,
            code: `SELECT c.conrelid::regclass AS table_name,
       a.attname            AS fk_column,
       EXISTS (SELECT 1 FROM pg_index i
               WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1]) AS has_index
FROM pg_constraint c
JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
WHERE c.contype = 'f'
ORDER BY has_index, 1::text;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["table_name", "fk_column", "has_index"],
              rows: [["orders", "employee_id", "false"], ["employees", "reports_to", "true"], ["orders", "customer_id", "true"], ["order_details", "order_id", "true"], ["order_details", "product_id", "true"]],
            },
            walkthrough: [
              { lines: [3, 4], md: "Is there an index whose **first** column is the FK's first column? (`indkey` counts from 0, `conkey` from 1.)" },
              { lines: [8, 8], md: "Unindexed (`false`) first. The second key, `1::text`, is a constant again, so tied rows are in no guaranteed order (here they came back in catalog order). `order_details.order_id` is covered by the composite PK, which starts with it." },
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
            "`ON DELETE CASCADE` for **owned children** (order lines), `RESTRICT` for **referenced master data** (customers, products).",
            "**Soft deletes** (`deleted_at`) instead of physical deletes when history matters.",
            "**Junction tables** with a composite PK for many-to-many (`order_details` links orders and products).",
            "**Surrogate identity keys** plus a `UNIQUE` natural key (e.g. `sku`).",
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "PostgreSQL does **not** index FK columns automatically. MySQL InnoDB does.",
            "Prefer `GENERATED ... AS IDENTITY` (standard SQL) over `SERIAL` (PostgreSQL legacy shorthand) for new tables.",
            "FKs can be `DEFERRABLE INITIALLY DEFERRED` to insert **cyclic data** in one transaction.",
            "`NOT VALID` adds an FK without checking old rows; `VALIDATE CONSTRAINT` checks later.",
            "`TRUNCATE` of a referenced table fails unless the children are truncated too or `CASCADE` is given.",
          ],
        },
        {
          type: "example",
          example: {
            title: "ON DELETE SET NULL",
            lang: "sql",
            code: `CREATE TABLE managers (id int PRIMARY KEY);
CREATE TABLE staff (id int PRIMARY KEY, manager_id int REFERENCES managers ON DELETE SET NULL);
INSERT INTO managers VALUES (1), (2);
INSERT INTO staff VALUES (10, 1), (11, 1), (12, 2);
DELETE FROM managers WHERE id = 1;
SELECT * FROM staff ORDER BY id;`,
            run: "pglite",
            output: { kind: "table", columns: ["id", "manager_id"], rows: [["10", null], ["11", null], ["12", "2"]] },
            walkthrough: [{ lines: [5, 6], md: "Manager 1 is deleted; staff 10 and 11 stay, with `manager_id` reset to NULL." }],
          },
        },
      ],
    },
    {
      id: "visual",
      heading: "Visual: Northwind's key graph",
      kicker: "8",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "code", lang: "text",
          code: `customers                orders                     order_details
+-------------+         +--------------+           +--------------------+
| customer_id |PK<--+   | order_id     |PK<----+   | order_id      PK,FK|
| company_name|     +---| customer_id  |FK     +---| product_id    PK,FK|--> products
+-------------+         | employee_id  |FK--> employees(reports_to FK -> self)
                        | ship_via     |FK--> shippers
                        +--------------+
1 customer : N orders ; 1 order : N lines ; orders N : M products via order_details`,
          caption: "As printed.",
        },
        {
          type: "er",
          columns: "keys",
          tables: [
            { name: "customers", columns: [{ name: "customer_id", type: "varchar(10)", pk: true }, { name: "company_name", type: "varchar(100)" }] },
            { name: "employees", columns: [{ name: "employee_id", type: "serial", pk: true }, { name: "reports_to", type: "integer", fk: { table: "employees", column: "employee_id" } }] },
            { name: "shippers", columns: [{ name: "shipper_id", type: "serial", pk: true }] },
            { name: "orders", columns: [{ name: "order_id", type: "serial", pk: true }, { name: "customer_id", type: "varchar(10)", fk: { table: "customers", column: "customer_id" } }, { name: "employee_id", type: "integer", fk: { table: "employees", column: "employee_id" } }, { name: "ship_via", type: "integer", fk: { table: "shippers", column: "shipper_id" } }] },
            { name: "products", columns: [{ name: "product_id", type: "serial", pk: true }] },
            { name: "order_details", columns: [{ name: "order_id", type: "integer", pk: true, fk: { table: "orders", column: "order_id" } }, { name: "product_id", type: "integer", pk: true, fk: { table: "products", column: "product_id" } }] },
          ],
          relations: [
            { from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" }, label: "N : 1" },
            { from: { table: "orders", column: "employee_id" }, to: { table: "employees", column: "employee_id" }, label: "N : 1" },
            { from: { table: "orders", column: "ship_via" }, to: { table: "shippers", column: "shipper_id" }, label: "N : 1" },
            { from: { table: "employees", column: "reports_to" }, to: { table: "employees", column: "employee_id" }, label: "self" },
            { from: { table: "order_details", column: "order_id" }, to: { table: "orders", column: "order_id" }, label: "N : 1" },
            { from: { table: "order_details", column: "product_id" }, to: { table: "products", column: "product_id" }, label: "N : 1" },
          ],
          focus: ["orders", "order_details"],
          caption: "Redrawn from Northwind's real DDL. 1 customer : N orders; 1 order : N lines; orders N : M products via `order_details`.",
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
            "**No index on FK columns**, then slow joins and parent deletes.",
            "**`CASCADE` everywhere**: one delete wipes far more than intended.",
            "**Natural keys that change** (email, company name) used as PKs.",
            "**Nullable FK** when the relationship is mandatory; add `NOT NULL`.",
            "Thinking an FK guarantees **every parent has children**.",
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
            "Joins on PK/FK are the most common join; **index both sides**.",
            "FK checks cost **one index lookup per inserted child row**.",
            "Deleting a parent **scans children** for references; without an index that is a sequential scan per row.",
            "**Narrow integer surrogate keys** keep indexes small.",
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
        "Primary key vs unique key?",
        "Surrogate or natural key?",
        "What does ON DELETE CASCADE do?",
        "Can a foreign key be NULL?",
        "Does PostgreSQL index foreign keys?",
      ],
      blocks: [
        {
          type: "comparison",
          title: "Primary key vs unique key?",
          columns: [{ title: "Primary key" }, { title: "Unique key" }],
          rows: [
            { label: "Uniqueness + index", cells: ["yes", "yes"] },
            { label: "NULLs", cells: ["never (`NOT NULL`)", "allowed"] },
            { label: "How many", cells: ["one per table: the row's identity", "many"] },
          ],
        },
        {
          type: "steps",
          items: [
            { title: "Surrogate or natural key?", md: "Surrogate keys (identity integers or UUIDs) **never change** and are compact. Natural keys carry meaning but can change. Common practice: **surrogate PK plus a `UNIQUE` constraint** on the natural key." },
            { title: "What does ON DELETE CASCADE do?", md: "Deleting a parent row **automatically deletes the child rows** that reference it. The default, `NO ACTION`, rejects the delete instead." },
            { title: "Can a foreign key be NULL?", md: "**Yes.** A NULL FK means \"no parent\" and is not checked. Add `NOT NULL` when the relationship is required." },
            { title: "Does PostgreSQL index foreign keys?", md: "**No.** Only the referenced key needs a unique index. Index the referencing column yourself." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "PK = UNIQUE + NOT NULL, one per table.",
    "FK = value must exist in parent; NULL allowed unless NOT NULL.",
    "Actions: NO ACTION (default), RESTRICT, CASCADE, SET NULL, SET DEFAULT.",
    "Composite PK for junction tables.",
    "Index FK columns yourself in PostgreSQL.",
    "Prefer IDENTITY over SERIAL for new tables.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
