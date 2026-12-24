import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d045.md (Daily day 45). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d045",
  sourceHash: "fbb174b9a073",
  title: "Day 45: CREATE TABLE, data types and constraints (checkpoint)",
  summary: "CREATE TABLE defines columns with data types (numeric for money, date for dates, text or varchar, boolean, serial ids) and constraints the database enforces on every write: PRIMARY KEY (unique and not null), REFERENCES (value must exist in the parent), NOT NULL, UNIQUE (several NULLs allowed), CHECK (only false is rejected) and DEFAULT; a violation fails the whole statement with a message naming the constraint, CREATE TABLE AS SELECT copies data and types but no constraints, and ALTER TABLE ADD COLUMN extends a table.",
  author: "TC06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX1", notes: ["lead: fixed real/double precision cell per HTC06 [minor].", "Content: changes-requested. Read side by side with d045.md in full. All 14 printed fences found verbatim in the note; every ##/### heading in covers. The note's own pglite examples re-run in fresh PGlite 0.5.10 (PostgreSQL 18): all match the stored output exactly. Verified: customers.customer_id and orders.customer_id are varchar(10) (ER blocks correct); CAST('abc' AS integer) error text; FK to a non-unique column gives `there is no unique constraint matching given keys for referenced table`; Example 2 four messages; revision solution rows Chai 5, Chang 3, Queso Cabrales 4 and both failure messages word for word. Mindmap branches follow the checkpoint list; children are a fair summary. Constraint flow diagram: every rule -> stored on pass, -> fails dashed; 7 nodes.", "Visual (text evidence only): passed. Diagram specs read for edge direction, labels and tones; annotation and walkthrough line numbers checked mechanically. dualQaPdfTn (daily-common-06): PDF renders and reads back, every heading present, 0 code lines missing, 0 out-of-page, 0 overlaps, 0 blank pages. dualQaStaticTn: 0 broken ids, 0 long labels, 0 crowded.", "[minor] data-types / comparison \"The PostgreSQL types you will use most\", row `real`, `double precision`, cell 2 | \"rounding noise: not for money\" | \"rounding noise: cast to `numeric` before `ROUND`; not for money\" (the printed type table's watch-out \"Rounding noise: cast to `numeric` before `ROUND`\" is otherwise lost)", "Limitation: the lead's DOM scan (qa/tn or qa/dl daily-common-06-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from DOM evidence. No screenshots taken (round rule).", "HX1 re-check: diff = review block plus the one cell only. Text equals HTC06's right text. PGlite on the course Northwind: ROUND(double precision, 2) and ROUND(real, 2) fail with 'function round(... , integer) does not exist'; ::numeric first gives 1.23, so the cast advice is right. gate handwrittenNotes day:d045 passed; static and PDF checks passed (dl-fix-1); DOM visual JSON dl-fix-1-visual-desktop/mobile.json was not present at check time (limitation, not blocking a content-only fix)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Create a table with `CREATE TABLE`, choosing a suitable data type for each column.",
            "Declare a primary key, a foreign key, `NOT NULL`, `UNIQUE`, `CHECK` and `DEFAULT`, and predict which inserts each rejects.",
            "Read constraint error messages and say which rule was broken.",
            "Create a table from a query with `CREATE TABLE ... AS SELECT`, and add a column with `ALTER TABLE`.",
            "Combine the fundamentals (filtering, grouping, joins, `CASE`, dates, subqueries, data changes) in mixed problems.",
          ],
        },
      ],
    },
    {
      id: "ddl",
      heading: "DDL: defining the shape of data",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "DDL: defining the shape of data"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "DDL: data definition",
            tone: "definition",
            blocks: [
              {
                type: "bullets",
                style: "dot",
                items: ["`CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`", "changes the **tables**: columns, types, constraints"],
              },
            ],
          },
          right: {
            title: "DML: data manipulation (day 44)",
            tone: "graphite",
            blocks: [{ type: "bullets", style: "dot", items: ["`INSERT`, `UPDATE`, `DELETE`", "changes the **rows**"] }],
          },
        },
        {
          type: "callout",
          tone: "definition",
          title: "Constraint",
          md: "A rule the database enforces on every insert and update. The cheapest data-quality tool there is: a rule the database enforces cannot be forgotten by an application or a tired analyst. In the course's runner each statement is rolled back, so tables you create vanish after the run; in a real database they persist.",
        },
      ],
    },
    {
      id: "data-types",
      heading: "Data types",
      kicker: "3",
      layout: "wide",
      covers: ["Data types"],
      blocks: [
        {
          type: "comparison",
          title: "The PostgreSQL types you will use most",
          columns: [{ title: "Stores" }, { title: "Watch out for" }],
          rows: [
            { label: "`integer` (`bigint`, `smallint`)", cells: ["whole numbers; ids, counts", "`integer` overflows above about 2.1 billion"] },
            {
              label: "`numeric(p, s)`",
              cells: ["exact decimals: `p` digits, `s` after the point; **money**", "slower than `real`, but exact"],
              verdict: "good",
            },
            {
              label: "`real`, `double precision`",
              cells: ["approximate floating point; measurements", "rounding noise: cast to `numeric` before `ROUND`; not for money"],
              verdict: "bad",
            },
            {
              label: "`text`, `varchar(n)`",
              cells: ["characters; `varchar(40)` rejects longer values", "same speed in PostgreSQL: use `n` only as a business rule"],
            },
            { label: "`boolean`", cells: ["true, false or NULL", "NULL is a third state"] },
            { label: "`date`, `timestamp`, `timestamptz`, `interval`", cells: ["dates and times (day 39)", "never store dates as text"] },
            { label: "`serial`", cells: ["integer filled from a sequence", "how `shipper_id` gets its values"] },
          ],
          note: "`numeric(10, 2)` stores up to 99999999.99 exactly. Pick the narrowest type that matches the meaning. Convert with `CAST(x AS type)` or `x::type`; `CAST('abc' AS integer)` fails with `invalid input syntax for type integer: \"abc\"` (reproduced in PGlite).",
        },
      ],
    },
    {
      id: "keys",
      heading: "Keys: PRIMARY KEY and FOREIGN KEY",
      kicker: "4",
      layout: "wide",
      covers: ["Keys: PRIMARY KEY and FOREIGN KEY"],
      blocks: [
        {
          type: "er",
          columns: "all",
          tables: [
            { name: "course", columns: [{ name: "course_id", type: "integer", pk: true }, { name: "title", type: "text", notNull: true }] },
            {
              name: "enrolment",
              columns: [
                { name: "enrolment_id", type: "serial", pk: true },
                { name: "course_id", type: "integer", notNull: true, fk: { table: "course", column: "course_id" } },
                { name: "student", type: "text", notNull: true },
              ],
            },
          ],
          relations: [{ from: { table: "enrolment", column: "course_id" }, to: { table: "course", column: "course_id" } }],
          caption: "Example 3's two tables. A **primary key** = `NOT NULL` + `UNIQUE`: every table should have one. A **foreign key** (`REFERENCES course (course_id)`) must hold a value that exists in the parent key; it makes joins reliable and stopped the delete of ALFKI on day 44.",
        },
        {
          type: "margin",
          md: "A foreign key column may be NULL (\"no related row\") unless it is also `NOT NULL`, as `enrolment.course_id` is here.",
        },
      ],
    },
    {
      id: "other-constraints",
      heading: "Other constraints",
      kicker: "5",
      layout: "wide",
      covers: ["Other constraints"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Every rule checks every new row",
            desc: "A new or changed row is checked against each declared rule. NOT NULL forbids missing values. UNIQUE forbids duplicates but accepts several NULLs. CHECK rejects a row only when its condition is false; an unknown (NULL) result passes. A foreign key needs the value to exist in the parent. If any rule fails, the whole statement fails, nothing of it is stored, and the message names the constraint.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "row", label: "new row", shape: "pill" },
              { id: "nn", label: "NOT NULL", sub: "no missing value" },
              { id: "uq", label: "UNIQUE", sub: "no duplicate; NULLs ok" },
              { id: "ck", label: "CHECK (cond)", sub: "false fails; NULL ok" },
              { id: "fk", label: "REFERENCES", sub: "value exists in parent" },
              { id: "ok", label: "row stored", tone: "result", shape: "pill" },
              { id: "err", label: "statement fails", sub: "names the constraint", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "row", to: "nn" },
              { from: "row", to: "uq" },
              { from: "row", to: "ck" },
              { from: "row", to: "fk" },
              { from: "nn", to: "ok", label: "pass" },
              { from: "uq", to: "ok", label: "pass" },
              { from: "ck", to: "ok", label: "pass" },
              { from: "fk", to: "ok", label: "pass" },
              { from: "nn", to: "err", label: "fails", style: "dashed" },
              { from: "uq", to: "err", label: "fails", style: "dashed" },
              { from: "ck", to: "err", label: "fails", style: "dashed" },
              { from: "fk", to: "err", label: "fails", style: "dashed" },
            ],
            caption: "The row is stored only if **every** rule passes; one failure fails the whole statement. `DEFAULT value` is not a check: it supplies the value when an insert omits the column.",
          },
        },
        {
          type: "example",
          example: {
            title: "UNIQUE accepts several NULLs; CHECK accepts NULL",
            lang: "sql",
            code: "CREATE TABLE gadget (\n  id     integer PRIMARY KEY,\n  code   text UNIQUE,\n  weight integer CHECK (weight > 0)\n);\n\nINSERT INTO gadget VALUES (1, NULL, NULL), (2, NULL, 5), (3, 'G3', NULL);\n\nSELECT COUNT(*) AS rows_stored, COUNT(code) AS codes, COUNT(weight) AS weights\nFROM gadget;",
            run: "pglite",
            output: { kind: "table", columns: ["rows_stored", "codes", "weights"], rows: [["3", "1", "1"]] },
            walkthrough: [
              { lines: [1, 5], md: "`code` is `UNIQUE`; `weight` has `CHECK (weight > 0)`." },
              { lines: [7, 7], md: "Two rows with a NULL `code`, two with a NULL `weight`: all three rows are accepted." },
              { lines: [9, 10], md: "3 rows stored; `COUNT(col)` counts only the non-NULL values." },
            ],
          },
        },
      ],
    },
    {
      id: "ctas-alter",
      heading: "Creating tables from queries and changing them",
      kicker: "6",
      layout: "wide",
      covers: ["Creating tables from queries and changing them"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "`CREATE TABLE new AS SELECT ...`",
            tone: "definition",
            blocks: [
              {
                type: "bullets",
                style: "dot",
                items: [
                  "copies the **data** and the column **types**",
                  "copies **no constraints**: no key, no `NOT NULL`",
                  "for snapshots and intermediate results",
                ],
              },
            ],
          },
          right: {
            title: "`ALTER TABLE t ADD COLUMN c type [DEFAULT v]`",
            tone: "definition",
            blocks: [
              {
                type: "bullets",
                style: "dot",
                items: [
                  "adds a column to an existing table",
                  "existing rows get the default, or NULL",
                  "`DROP TABLE` deletes the table and all its rows: careful",
                ],
              },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "CREATE TABLE AS SELECT drops the rules",
            lang: "sql",
            code: "CREATE TABLE course (course_id integer PRIMARY KEY, title text NOT NULL);\nINSERT INTO course VALUES (1, 'SQL'), (2, 'Python');\n\nCREATE TABLE course_copy AS SELECT * FROM course;\nINSERT INTO course_copy VALUES (1, NULL);\n\nSELECT course_id, title FROM course_copy ORDER BY course_id, title;",
            run: "pglite",
            output: { kind: "table", columns: ["course_id", "title"], rows: [["1", "SQL"], ["1", null], ["2", "Python"]] },
            walkthrough: [
              { lines: [1, 2], md: "The original has a primary key and `NOT NULL` on `title`." },
              { lines: [4, 5], md: "The copy accepts a duplicate key 1 **and** a NULL title: neither rule was copied." },
              { lines: [7, 7], md: "Three rows, one of them breaking both original rules." },
            ],
          },
        },
      ],
    },
    {
      id: "checkpoint",
      heading: "The checkpoint",
      kicker: "7",
      covers: ["The checkpoint"],
      blocks: [
        {
          type: "mindmap",
          center: "Fundamentals, days 31 to 45",
          branches: [
            { label: "Filtering and sorting", children: ["WHERE", "ORDER BY"] },
            { label: "NULLs", children: ["IS NULL", "unknown"] },
            { label: "Aggregation", children: ["GROUP BY", "HAVING"] },
            { label: "CASE and dates" },
            { label: "Joins", children: ["inner, left", "self, cross"] },
            { label: "Subqueries", children: ["scalar, IN", "derived"] },
            { label: "Data changes", children: ["DML", "DDL"] },
          ],
          caption: "What the checkpoint exercises mix. If one exposes a gap, return to that day's lesson before common table expressions on day 46.",
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "8",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "\"Constraints are only documentation\"",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "Applications have bugs, and other applications write to the same database: the database is the last line of defence. And `UNIQUE` does **not** allow only one NULL: in PostgreSQL it allows any number (see the example above).",
              },
            ],
          },
          right: {
            title: "Why it matters",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "Analysts build staging, lookup and summary tables all the time; engineers design the schemas the whole company queries. Good types and constraints prevent the bad data that wrecks every report afterwards.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "CREATE TABLE table_name (\n  id         integer PRIMARY KEY,\n  name       varchar(40) NOT NULL,\n  email      text UNIQUE,\n  score      integer NOT NULL DEFAULT 0 CHECK (score >= 0),\n  parent_id  integer REFERENCES other_table(id)\n);\n\nCREATE TABLE summary_table AS\nSELECT column_1, COUNT(*) AS n FROM source_table GROUP BY column_1;\n\nALTER TABLE table_name ADD COLUMN level text DEFAULT 'beginner';",
          caption: "As printed in the lesson.",
          annotations: [
            { line: 2, note: "unique + not null" },
            { line: 4, note: "several NULLs allowed" },
            { line: 5, note: "default and a rule" },
            { line: 6, note: "must exist in the parent" },
            { line: 9, note: "data and types, no constraints" },
            { line: 12, note: "existing rows get the default" },
          ],
        },
        {
          type: "comparison",
          title: "What each part enforces",
          columns: [{ title: "Enforces" }],
          rows: [
            { label: "`PRIMARY KEY`", cells: ["unique and not NULL; identifies the row"] },
            { label: "`REFERENCES t(col)`", cells: ["value must exist in `t.col` (or be NULL)"] },
            { label: "`NOT NULL`", cells: ["the value may not be missing"] },
            { label: "`UNIQUE`", cells: ["no duplicates; several NULLs are allowed"] },
            { label: "`CHECK (cond)`", cells: ["rows where `cond` is false are rejected"] },
            { label: "`DEFAULT v`", cells: ["value used when the column is omitted from an insert"] },
            { label: "`serial`", cells: ["integer filled automatically from a sequence"] },
          ],
          note: "The type table of the lesson is drawn in **Data types** above.",
        },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: a first table, what the constraints reject",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A first table with defaults", "Example 2: What the constraints reject"],
      blocks: [
        {
          type: "prose",
          md: "Each block creates its own tables, fills them and ends with a query, because the course's runner rolls everything back.",
        },
        {
          type: "code",
          lang: "sql",
          code: "CREATE TABLE course (\n  course_id integer PRIMARY KEY,\n  title     varchar(40) NOT NULL,\n  credits   integer NOT NULL DEFAULT 3 CHECK (credits > 0),\n  code      text UNIQUE\n);\n\nINSERT INTO course (course_id, title, code)\nVALUES (1, 'SQL', 'S1'), (2, 'Python', 'P1');\nINSERT INTO course (course_id, title, credits, code)\nVALUES (3, 'Statistics', 5, 'ST');\n\nSELECT * FROM course ORDER BY course_id;",
          caption: "Example 1",
          annotations: [{ line: 4, note: "default 3, must be > 0" }, { line: 8, note: "`credits` left out: default" }, { line: 10, note: "`credits` supplied" }],
        },
        {
          type: "code",
          lang: "text",
          code: "course_id | title | credits | code\n1 | SQL | 3 | S1\n2 | Python | 3 | P1\n3 | Statistics | 5 | ST",
          caption: "Output shown in the lesson (re-run in PGlite: same).",
        },
        {
          type: "code",
          lang: "text",
          code: "INSERT INTO course (course_id, title, credits) VALUES (4, 'x', 0);\n  ERROR: new row for relation \"course\" violates check constraint \"course_credits_check\"\nINSERT INTO course (course_id, title, code) VALUES (1, 'dup', 'Z');\n  ERROR: duplicate key value violates unique constraint \"course_pkey\"\nINSERT INTO course (course_id, title, code) VALUES (9, 'dup', 'S1');\n  ERROR: duplicate key value violates unique constraint \"course_code_key\"\nINSERT INTO course (course_id, title) VALUES (9, NULL);\n  ERROR: null value in column \"title\" of relation \"course\" violates not-null constraint",
          caption: "Example 2 against Example 1's table, as printed. Each statement fails and stores nothing; all four messages were reproduced word for word in PGlite.",
          annotations: [
            { line: 2, note: "`CHECK` (credits > 0)" },
            { line: 4, note: "primary key: 1 exists" },
            { line: 6, note: "`UNIQUE` code: S1 exists" },
            { line: 8, note: "`NOT NULL` title" },
          ],
        },
        {
          type: "comparison",
          title: "Read the constraint name",
          columns: [{ title: "Rule broken" }],
          rows: [
            { label: "`course_credits_check`", cells: ["`<table>_<column>_check`: a `CHECK`"] },
            { label: "`course_pkey`", cells: ["`<table>_pkey`: the primary key"] },
            { label: "`course_code_key`", cells: ["`<table>_<column>_key`: a `UNIQUE`"] },
            { label: "`null value in column \"title\"`", cells: ["a `NOT NULL` column"] },
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "CREATE TABLE course (\n  course_id integer PRIMARY KEY,\n  title     varchar(40) NOT NULL,\n  code      text UNIQUE\n);\n\nINSERT INTO course (course_id, title, code)\nVALUES (1, 'SQL', 'S1'), (2, 'Python', NULL), (3, 'Statistics', NULL);\n\nSELECT COUNT(*) AS rows_without_code\nFROM course\nWHERE code IS NULL;",
          caption: "The one thing `UNIQUE` allows: several NULLs.",
          annotations: [{ line: 4, note: "`UNIQUE`, nullable" }, { line: 8, note: "two rows without a code" }],
        },
        { type: "code", lang: "text", code: "rows_without_code\n2", caption: "Output shown in the lesson (re-run: same). Both are accepted." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: a foreign key, types and floating point",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: A foreign key links two tables", "Example 4: Types in Northwind and the cost of floating point"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "CREATE TABLE course (course_id integer PRIMARY KEY, title text NOT NULL);\nCREATE TABLE enrolment (\n  enrolment_id serial PRIMARY KEY,\n  course_id    integer NOT NULL REFERENCES course (course_id),\n  student      text NOT NULL\n);\n\nINSERT INTO course VALUES (1, 'SQL'), (2, 'Python'), (3, 'Statistics');\nINSERT INTO enrolment (course_id, student)\nVALUES (1, 'Ana'), (1, 'Ben'), (2, 'Ana');\n\nSELECT c.title, COUNT(e.enrolment_id) AS students\nFROM course c\nLEFT JOIN enrolment e ON e.course_id = c.course_id\nGROUP BY c.course_id, c.title\nORDER BY c.course_id;",
          caption: "Example 3: the child references the parent (drawn under **Keys** above).",
          annotations: [
            { line: 4, note: "must exist in `course`" },
            { line: 8, note: "parents first" },
            { line: 9, note: "then children" },
            { line: 14, note: "left join keeps the empty course" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "title | students\nSQL | 2\nPython | 1\nStatistics | 0",
          caption: "Output shown in the lesson (re-run: same).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT pg_typeof(od.unit_price) AS price_type,\n       pg_typeof(od.discount) AS discount_type,\n       pg_typeof(o.order_date) AS date_type,\n       0.1::double precision + 0.2::double precision AS float_sum,\n       0.1::numeric + 0.2::numeric AS numeric_sum\nFROM order_details od\nJOIN orders o ON o.order_id = od.order_id\nLIMIT 1;",
          caption: "Example 4: `pg_typeof` returns the type of an expression.",
          annotations: [
            { line: 1, note: "exact: `numeric`" },
            { line: 2, note: "exact too: `numeric(4,2)` reports as `numeric`" },
            { line: 4, note: "0.1 + 0.2 in floating point" },
            { line: 5, note: "the same in `numeric`" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "price_type | discount_type | date_type | float_sum | numeric_sum\nnumeric | numeric | date | 0.30000000000000004 | 0.3",
          caption: "Output shown in the lesson (re-run: same). Money needs `numeric`.",
        },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: CREATE TABLE AS SELECT, a realistic table",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: CREATE TABLE AS SELECT", "Example 6: A realistic table with rules, added to Northwind"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "CREATE TABLE customer_summary AS\nSELECT customer_id, COUNT(*) AS orders, SUM(freight) AS total_freight\nFROM orders\nGROUP BY customer_id;\n\nSELECT customer_id, orders, total_freight\nFROM customer_summary\nORDER BY total_freight DESC, customer_id\nLIMIT 5;",
          caption: "Example 5: a summary table built from a query.",
          annotations: [{ line: 1, note: "data and types, no constraints" }, { line: 7, note: "used like any table" }],
        },
        {
          type: "code",
          lang: "text",
          code: "customer_id | orders | total_freight\nBLAUS | 2 | 336.20\nBONAP | 3 | 298.49\nBLONP | 2 | 287.16\nALFKI | 2 | 257.04\nBERGS | 2 | 228.03",
          caption: "Output shown in the lesson (re-run: same).",
        },
        {
          type: "er",
          columns: "keys",
          tables: [
            {
              name: "complaint",
              columns: [
                { name: "complaint_id", type: "serial", pk: true },
                { name: "customer_id", type: "varchar(10)", notNull: true, fk: { table: "customers", column: "customer_id" } },
                { name: "order_id", type: "integer", fk: { table: "orders", column: "order_id" } },
                { name: "severity", type: "integer", notNull: true },
                { name: "opened", type: "date", notNull: true },
              ],
            },
            { name: "customers", columns: [{ name: "customer_id", type: "varchar(10)", pk: true }] },
            {
              name: "orders",
              columns: [
                { name: "order_id", type: "integer", pk: true },
                { name: "customer_id", type: "varchar(10)", fk: { table: "customers", column: "customer_id" } },
              ],
            },
          ],
          relations: [
            { from: { table: "complaint", column: "customer_id" }, to: { table: "customers", column: "customer_id" } },
            { from: { table: "complaint", column: "order_id" }, to: { table: "orders", column: "order_id" }, label: "optional" },
            { from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" } },
          ],
          focus: ["complaint"],
          caption: "Example 6 adds `complaint` to Northwind: a required link to a customer, an optional link to an order (FISSA's complaint has none), `severity` limited to 1 to 5 by a `CHECK`.",
        },
        {
          type: "code",
          lang: "sql",
          code: "CREATE TABLE complaint (\n  complaint_id serial PRIMARY KEY,\n  customer_id  varchar(10) NOT NULL REFERENCES customers (customer_id),\n  order_id     integer REFERENCES orders (order_id),\n  severity     integer NOT NULL CHECK (severity BETWEEN 1 AND 5),\n  note         text,\n  opened       date NOT NULL DEFAULT DATE '1998-01-01'\n);\n\nINSERT INTO complaint (customer_id, order_id, severity, note)\nVALUES ('ALFKI', 10248, 4, 'Order not shipped'),\n       ('ANATR', 10249, 2, 'Late delivery'),\n       ('FISSA', NULL, 1, 'General question');\n\nALTER TABLE complaint ADD COLUMN status text DEFAULT 'open';\n\nSELECT cm.complaint_id, c.company_name, o.order_date, cm.severity, cm.opened, cm.status\nFROM complaint cm\nJOIN customers c ON c.customer_id = cm.customer_id\nLEFT JOIN orders o ON o.order_id = cm.order_id\nORDER BY cm.complaint_id;",
          caption: "Example 6: DDL, DML and joins together.",
          annotations: [
            { line: 4, note: "nullable FK: optional order" },
            { line: 5, note: "rule: 1 to 5" },
            { line: 7, note: "default date" },
            { line: 15, note: "existing rows get 'open'" },
            { line: 20, note: "left join: FISSA has no order" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "complaint_id | company_name | order_date | severity | opened | status\n1 | Alfreds Futterkiste | 1996-01-01 | 4 | 1998-01-01 | open\n2 | Ana Trujillo Emparedados | 1997-02-02 | 2 | 1998-01-01 | open\n3 | FISSA Fabrica Inter. Salchichas | NULL | 1 | 1998-01-01 | open",
          caption: "Output shown in the lesson (re-run: same).",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        {
          type: "comparison",
          title: "Where definitions pay off",
          columns: [{ title: "Tool" }, { title: "Effect" }],
          rows: [
            {
              label: "Staging and reference tables",
              cells: ["keys, `NOT NULL` (Examples 1, 3)", "bad imports fail loudly instead of corrupting a report"],
            },
            {
              label: "Data quality at the source",
              cells: ["`CHECK`, `UNIQUE`, foreign keys (Examples 1 to 3, 6)", "no negative quantities, duplicate customers, orders for missing customers"],
            },
            {
              label: "Snapshots and intermediate results",
              cells: ["`CREATE TABLE AS SELECT` (Example 5)", "a frozen result for a report or test; faster repeated joins"],
            },
            { label: "Types for correctness", cells: ["`numeric`, `date` (Example 4)", "totals that reconcile to the cent"] },
          ],
        },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Wrong",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "`real` or `double precision` for money: totals like 0.30000000000000004.",
                  "Dates stored as text: sorting and date arithmetic fail.",
                  "No `NOT NULL` on a required column: NULL keys later.",
                  "A foreign key to a column that is not a key: `there is no unique constraint matching given keys for referenced table`.",
                  "A child row before its parent: `violates foreign key constraint`.",
                  "Expecting `UNIQUE` to block several NULLs, or `CHECK` to reject NULL.",
                  "Expecting `CREATE TABLE AS SELECT` to copy the primary key.",
                ],
              },
            ],
          },
          right: {
            title: "Right",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "`numeric(p, s)`.",
                  "`date` columns.",
                  "Declare `NOT NULL`.",
                  "Reference a primary key or `UNIQUE` column.",
                  "Insert the parent first.",
                  "Add `NOT NULL` when NULL must be refused.",
                  "Add the key with `ALTER TABLE` if needed.",
                ],
              },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Types", md: "`integer`, `numeric(p, s)`, `text` / `varchar(n)`, `boolean`, `date`, `serial`" },
            { term: "Constraints", md: "PRIMARY KEY, REFERENCES, NOT NULL, UNIQUE, CHECK, DEFAULT" },
            { term: "Error names", md: "`*_pkey`, `*_key`, `*_check`, `*_fkey`" },
            { term: "Order", md: "parent rows before child rows; child rows before deleting a parent" },
          ],
        },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 46 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Design",
              md: "`product_review`: an integer key, `product_id` referencing `products`, `rating` 1 to 5 by `CHECK`, a text `comment`, a `created` date with a default.",
            },
            { title: "Run", md: "Insert three reviews, then return each review with its product name, in one run." },
            {
              title: "Check",
              md: "Rating 6 fails naming the check constraint; product 999 fails with a foreign key message; the final query returns exactly three rows.",
            },
          ],
        },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "CREATE TABLE product_review (\n  review_id  serial PRIMARY KEY,\n  product_id integer NOT NULL REFERENCES products (product_id),\n  rating     integer NOT NULL CHECK (rating BETWEEN 1 AND 5),\n  comment    text,\n  created    date NOT NULL DEFAULT CURRENT_DATE\n);\n\nINSERT INTO product_review (product_id, rating, comment)\nVALUES (1, 5, 'Great tea'), (2, 3, 'Fine'), (11, 4, 'Good cheese');\n\nSELECT r.review_id, p.product_name, r.rating\nFROM product_review r\nJOIN products p ON p.product_id = r.product_id\nORDER BY r.review_id;",
            run: "none",
            output: {
              kind: "text",
              text: "review_id | product_name | rating\n1 | Chai | 5\n2 | Chang | 3\n3 | Queso Cabrales | 4\n\nrating 6: new row for relation \"product_review\" violates check constraint \"product_review_rating_check\"\nproduct 999: insert or update on table \"product_review\" violates foreign key constraint \"product_review_product_id_fkey\"",
            },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Output of a PGlite run against the course's Northwind copy, plus the two failing inserts run separately.",
            walkthrough: [
              { lines: [1, 7], md: "Key, foreign key, `CHECK`, default: one rule per line." },
              { lines: [9, 10], md: "Three valid reviews." },
              { lines: [12, 15], md: "Join back to `products` for the name." },
            ],
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 46 (common table expressions)",
          md: "Look at day 43's nested `FROM (SELECT ...) t` and think how you would give the inner query a name and write it first.",
        },
      ],
    },
  ],
  takeaways: [
    "`CREATE TABLE` lists columns, types and constraints: the type decides what is accepted, constraints enforce rules.",
    "Primary key = unique and not null. Foreign key = must exist in the parent table (or be NULL).",
    "`NOT NULL`, `UNIQUE` (allows several NULLs), `CHECK` and `DEFAULT` cover most business rules.",
    "Violations fail the whole statement and name the broken constraint.",
    "`numeric` for money, `date` for dates, `text` or `varchar(n)` for text; never dates as text.",
    "`CREATE TABLE AS SELECT` copies data and types, not constraints; `ALTER TABLE ADD COLUMN` extends a table.",
  ],
});
