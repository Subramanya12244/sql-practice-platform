import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten study version of the mind map content/mindmaps/postgresql-fundamentals.json (/mindmaps/postgresql-fundamentals). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "map:postgresql-fundamentals",
  sourceHash: "dbc39f75ebac",
  title: "PostgreSQL Fundamentals: the mind map, drawn out",
  summary: "The whole PostgreSQL Fundamentals map on paper: data types, JSONB, sequences, MVCC, DML extras, schemas and objects, roles, extensions and EXPLAIN.",
  author: "E1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. JSONB example output is PGlite's JS serialisation, not PostgreSQL output. Verified in PGlite with ::text: `payload -> 'user'` prints `{\"name\": \"Ann\"}` (with a space) and `payload #> '{user,name}'` prints `\"Ann\"` (a quoted jsonb string). The note shows `{\"name\":\"Ann\"}` and `Ann`, which makes #> look identical to ->> and undercuts the teaching point. Cast to ::text in the query (or print psql-style) and show `\"Ann\"` / `\"Bob\"`.", "Extensions callout: \"add features to the database without changing the server\" is not true for pg_stat_statements, which needs shared_preload_libraries and a restart. Reword.", "Empty \"Extensions\" branch handled correctly: mindmap leaf with no children, caption says so, conceptmap only draws the two extensions named in the source detail. Numeric/cast and upsert/RETURNING outputs re-run and match. All node labels present.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled.", "fixed by H2r: JSONB example now casts -> and #> results to ::text. Its PGlite-verified output is {\"name\": \"Ann\"} and \"Ann\" / \"Bob\" with quotes, and the walkthrough contrasts #> with ->>. The Extensions callout now says pg_stat_statements needs shared_preload_libraries and a restart. Gate handwrittenNotes.test.ts -t map:postgresql-fundamentals green. Needs an independent re-check of content and visual.", "HP1 re-check: JSONB example casts -> and #> to ::text, output {\"name\": \"Ann\"} / \"Ann\" verified by the PGlite gate; walkthrough line refs 2-5 correct; Extensions callout names shared_preload_libraries + restart for pg_stat_statements. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: 200, no overflow, switcher present, no clipped or overlapping SVG text, headings, contrast and console clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "overview",
      heading: "The map at a glance",
      kicker: "0",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "PostgreSQL", md: "**Open-source object-relational database.** Core concepts: data types, MVCC, transactions, roles, schemas, sequences, JSONB, extensions and `EXPLAIN`. Start with the [intro to SQL note](/notes/intro-to-sql)." },
        {
          type: "mindmap",
          center: "PostgreSQL",
          branches: [
            { label: "Data types", tone: "definition", children: ["Numeric types", "text / varchar", "date / timestamptz", "Casting ::", "boolean & arrays"] },
            { label: "JSONB", tone: "definition", children: ["-> ->> #> @>", "GIN index on JSONB"] },
            { label: "Sequences & identity", tone: "definition", children: ["SERIAL vs IDENTITY", "Gaps are normal"] },
            { label: "MVCC", tone: "advanced", children: ["Row versions", "VACUUM", "Isolation levels"] },
            { label: "DML extras", tone: "result", children: ["RETURNING", "ON CONFLICT", "UPDATE ... FROM"] },
            { label: "Schemas & objects", tone: "result", children: ["Schemas", "Views & mat. views", "Temporary tables", "Constraints"] },
            { label: "Roles & privileges", tone: "warning", children: ["GRANT / REVOKE", "Row-level security"] },
            { label: "Extensions", tone: "advanced", children: [] },
            { label: "EXPLAIN", tone: "advanced", children: ["EXPLAIN ANALYZE", "BUFFERS option"] },
          ],
          caption: "Nine first-level branches, 23 leaves. Extensions is a single leaf with no children.",
        },
      ],
    },
    {
      id: "data-types",
      heading: "Data types",
      kicker: "1",
      tone: "definition",
      covers: ["Data types"],
      blocks: [
        { type: "callout", tone: "definition", title: "Data types", md: "**Pick precise types.** The type decides exactness, storage and which operators work. ([database design note](/notes/database-design))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Data types: five families to know",
            provenance: "conceptual",
            nodes: [
              { id: "t", label: "Data types", sub: "pick precise types", tone: "definition", shape: "pill" },
              { id: "num", label: "Numeric types", sub: "exact numeric vs inexact double" },
              { id: "txt", label: "text / varchar", sub: "no perf difference" },
              { id: "tm", label: "date / timestamptz", sub: "prefer timestamptz; interval" },
              { id: "cast", label: "Casting ::", sub: "x::numeric, CAST(x AS type)" },
              { id: "bool", label: "boolean & arrays", sub: "native types" },
            ],
            edges: [
              { from: "t", to: "num", kind: "relates" },
              { from: "t", to: "txt", kind: "relates" },
              { from: "t", to: "tm", kind: "relates" },
              { from: "t", to: "cast", kind: "relates" },
              { from: "t", to: "bool", kind: "relates" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Numeric types", md: "`integer`, `bigint`, `numeric` (**exact**, use for money), `double precision` (**inexact** floating point). [Note](/notes/database-design) · [Q57](/questions/q57-employees-and-total-revenue), [Q1](/questions/q01-product-revenue)" },
            { term: "text / varchar", md: "`text` has **no performance penalty** vs `varchar(n)`; use `varchar(n)` only when the length limit is a rule. [String functions note](/notes/string-functions) · [Q169](/questions/q169-employee-full-name-and-initials)" },
            { term: "date / timestamptz", md: "**Prefer `timestamptz`** (stores an absolute instant); use `interval` for durations. [Date and time note](/notes/date-time-functions) · [Q164](/questions/q164-employee-age-at-hire-and-tenure), [Q163](/questions/q163-unshipped-orders-older-than-30-days)" },
            { term: "Casting ::", md: "`x::numeric` (Postgres shorthand) or standard `CAST(x AS type)`. [SELECT note](/notes/select) · [Q159](/questions/q159-orders-per-year-and-month)" },
            { term: "boolean & arrays", md: "Native `boolean`; **arrays of any type** (`text[]`, `int[]`). [Note](/notes/database-design)" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Exact vs inexact numbers, and casting",
            lang: "sql",
            code: "SELECT 7 / 2 AS int_div, 7::numeric / 2 AS numeric_div, CAST('2024-03-01' AS date) + 30 AS plus_30_days, 0.1::float8 + 0.2::float8 = 0.3 AS float_equal, 0.1::numeric + 0.2::numeric = 0.3 AS numeric_equal;",
            run: "pglite",
            output: { kind: "table", columns: ["int_div", "numeric_div", "plus_30_days", "float_equal", "numeric_equal"], rows: [["3", "3.5000000000000000", "2024-03-31", "false", "true"]] },
            walkthrough: [
              { lines: [1, 1], md: "Integer division truncates (3); casting one side to `numeric` keeps the fraction. `date + integer` adds days. `double` (float8) is inexact, so 0.1 + 0.2 is not exactly 0.3; `numeric` is exact." },
            ],
          },
        },
      ],
    },
    {
      id: "jsonb",
      heading: "JSONB",
      kicker: "2",
      tone: "definition",
      covers: ["JSONB"],
      blocks: [
        { type: "callout", tone: "definition", title: "JSONB", md: "**Binary JSON, indexable.** Stored parsed, so operators and GIN indexes work on it. ([JSONB note](/notes/jsonb))" },
        {
          type: "comparison",
          title: "-> ->> #> @>: the four operators",
          columns: [{ title: "Does" }, { title: "Returns" }],
          rows: [
            { label: "`->`", cells: ["**Get object** field (or array element)", "jsonb"] },
            { label: "`->>`", cells: ["**Get text** of a field", "text"] },
            { label: "`#>`", cells: ["Follow a **path** `'{user,name}'`", "jsonb"] },
            { label: "`@>`", cells: ["**Containment**: left contains right", "boolean"] },
          ],
          note: "A **GIN index on JSONB** speeds `@>` and the key-exists operator `?`. Learn the operators first. ([indexes note](/notes/indexes))",
        },
        {
          type: "example",
          example: {
            title: "The four JSONB operators on one table",
            lang: "sql",
            setup: "CREATE TABLE events (id int, payload jsonb);\nINSERT INTO events VALUES\n  (1, '{\"user\": {\"name\": \"Ann\"}, \"type\": \"click\", \"tags\": [\"a\", \"b\"]}'),\n  (2, '{\"user\": {\"name\": \"Bob\"}, \"type\": \"view\"}');",
            code: "SELECT id,\n       (payload -> 'user')::text        AS user_obj,\n       payload ->> 'type'               AS type_text,\n       (payload #> '{user,name}')::text AS name_json,\n       payload @> '{\"type\": \"click\"}'   AS is_click\nFROM events\nORDER BY id;",
            run: "pglite",
            output: { kind: "table", columns: ["id", "user_obj", "type_text", "name_json", "is_click"], rows: [["1", "{\"name\": \"Ann\"}", "click", "\"Ann\"", "true"], ["2", "{\"name\": \"Bob\"}", "view", "\"Bob\"", "false"]] },
            walkthrough: [
              { lines: [2, 2], md: "`->` keeps JSON: the nested `user` object. `::text` shows it the way PostgreSQL prints it." },
              { lines: [3, 3], md: "`->>` returns plain text." },
              { lines: [4, 4], md: "`#>` follows a path and returns jsonb, so the string keeps its quotes: `\"Ann\"`, not `Ann` as `->>` would give." },
              { lines: [5, 5], md: "`@>` tests containment: a GIN index can answer this." },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "-> ->> #> @>", md: "Get object, get text, path, containment. [Note](/notes/jsonb)" },
            { term: "GIN index on JSONB", tone: "result", md: "`CREATE INDEX ... USING gin (payload)` speeds `@>` and key-exists `?`. [Indexes note](/notes/indexes)" },
          ],
        },
      ],
    },
    {
      id: "sequences-identity",
      heading: "Sequences & identity",
      kicker: "3",
      tone: "definition",
      covers: ["Sequences & identity"],
      blocks: [
        { type: "callout", tone: "definition", title: "Sequences & identity", md: "**Auto-increment keys** come from a sequence object. ([primary and foreign keys note](/notes/primary-foreign-keys))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why gaps are normal: nextval() is not rolled back",
            desc: "Transaction A takes id 1 and commits. Transaction B takes id 2 then rolls back; the sequence does not give 2 back. Transaction C gets id 3, leaving a gap at 2.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "tx A: nextval() = 1", sub: "COMMIT", tone: "result" },
              { id: "b", label: "tx B: nextval() = 2", sub: "ROLLBACK", tone: "warning" },
              { id: "c", label: "tx C: nextval() = 3", sub: "COMMIT", tone: "result" },
              { id: "t", label: "table ids: 1, 3", sub: "gap at 2", shape: "db" },
            ],
            edges: [
              { from: "a", to: "b" },
              { from: "b", to: "c", label: "2 is not reused" },
              { from: "c", to: "t" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "SERIAL vs IDENTITY", md: "**Prefer `GENERATED ... AS IDENTITY`** (SQL standard) over the older `SERIAL` shorthand. [Note](/notes/primary-foreign-keys) · [Q184](/questions/q184-insert-new-shipper-with-returning)" },
            { term: "Gaps are normal", tone: "warning", md: "`nextval()` **is not rolled back**, so failed inserts leave gaps. Never rely on ids being consecutive. [Transactions note](/notes/transactions)" },
          ],
        },
      ],
    },
    {
      id: "mvcc",
      heading: "MVCC",
      kicker: "4",
      tone: "advanced",
      covers: ["MVCC"],
      blocks: [
        { type: "callout", tone: "definition", title: "MVCC (multi-version concurrency control)", md: "**Readers don't block writers.** Each row change creates a new row version; each transaction sees the versions valid for its snapshot. ([transactions note](/notes/transactions))" },
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "Life of a row version: live, dead, reclaimed",
            desc: "INSERT creates a live tuple with xmin set to the inserting transaction. UPDATE writes a new tuple and sets xmax on the old one; once no transaction can see the old tuple it is dead. VACUUM reclaims dead tuples.",
            provenance: "conceptual",
            nodes: [
              { id: "live", label: "live tuple", sub: "xmin = inserting tx", tone: "result" },
              { id: "old", label: "old version", sub: "xmax = updating tx" },
              { id: "dead", label: "dead tuple", sub: "visible to no snapshot", tone: "warning" },
              { id: "free", label: "space reclaimed", sub: "by VACUUM / autovacuum", tone: "definition" },
            ],
            edges: [
              { from: "live", to: "old", label: "UPDATE writes new tuple" },
              { from: "old", to: "dead", label: "older snapshots end" },
              { from: "dead", to: "free", label: "VACUUM" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Row versions", md: "`UPDATE` **writes a new tuple**; hidden columns `xmin` (creating transaction) and `xmax` (deleting/updating transaction) decide visibility. [Note](/notes/transactions) · [Q188](/questions/q188-upsert-customers-with-on-conflict)" },
            { term: "VACUUM", md: "**Reclaims dead tuples**; **autovacuum** runs it automatically. Learn first: Row versions. [Query optimization note](/notes/query-optimization)" },
            { term: "Isolation levels", tone: "advanced", md: "**Read Committed** is the default (new snapshot per statement); **Repeatable Read** (one snapshot per transaction) and **Serializable** (as if run one at a time) are stricter. [Transactions note](/notes/transactions)" },
          ],
        },
      ],
    },
    {
      id: "dml-extras",
      heading: "DML extras",
      kicker: "5",
      tone: "result",
      covers: ["DML extras"],
      blocks: [
        { type: "callout", tone: "definition", title: "DML extras", md: "**Postgres-specific write features** that save a round trip or a second query. ([transactions note](/notes/transactions))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Upsert: insert, or update on conflict, and return the rows",
            desc: "INSERT tries each row. A row whose key already exists hits ON CONFLICT and is updated from EXCLUDED, the row that was proposed. RETURNING sends back every inserted or updated row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ins", label: "INSERT row", tone: "definition" },
              { id: "q", label: "key exists?", shape: "diamond" },
              { id: "new", label: "insert", tone: "result" },
              { id: "upd", label: "ON CONFLICT DO UPDATE", sub: "SET col = EXCLUDED.col", tone: "advanced" },
              { id: "ret", label: "RETURNING", sub: "rows back to the client", tone: "result" },
            ],
            edges: [
              { from: "ins", to: "q" },
              { from: "q", to: "new", label: "no" },
              { from: "q", to: "upd", label: "yes" },
              { from: "new", to: "ret" },
              { from: "upd", to: "ret" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "ON CONFLICT upsert with RETURNING",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id int PRIMARY KEY, city text);\nINSERT INTO customers VALUES (1, 'Oslo'), (2, 'Lima');",
            code: "INSERT INTO customers (customer_id, city)\nVALUES (2, 'Quito'), (3, 'Rome')\nON CONFLICT (customer_id)\nDO UPDATE SET city = EXCLUDED.city\nRETURNING customer_id, city, (xmax <> 0) AS was_update;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "city", "was_update"], rows: [["2", "Quito", "true"], ["3", "Rome", "false"]] },
            walkthrough: [
              { lines: [3, 4], md: "Customer 2 exists: the conflict branch updates it with the proposed (`EXCLUDED`) city." },
              { lines: [5, 5], md: "`RETURNING` gives both rows back. `xmax <> 0` is a known trick (MVCC row versions): it is true for the updated row." },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "RETURNING", md: "Get rows back from `INSERT`/`UPDATE`/`DELETE` (e.g. the generated id). [Note](/notes/transactions) · [Q184](/questions/q184-insert-new-shipper-with-returning), [Q185](/questions/q185-raise-prices-for-one-supplier)" },
            { term: "ON CONFLICT", md: "**Upsert** using `EXCLUDED` (the proposed row). [Constraints note](/notes/constraints) · [remove duplicates pattern](/patterns/remove-duplicates) · [Q188](/questions/q188-upsert-customers-with-on-conflict)" },
            { term: "UPDATE ... FROM", md: "**Update using a join**: `UPDATE products p SET ... FROM suppliers s WHERE s.supplier_id = p.supplier_id`. [Multiple joins note](/notes/multiple-joins) · [Q186](/questions/q186-update-prices-using-a-join-with-from)" },
          ],
        },
      ],
    },
    {
      id: "schemas-objects",
      heading: "Schemas & objects",
      kicker: "6",
      tone: "result",
      covers: ["Schemas & objects"],
      blocks: [
        { type: "callout", tone: "definition", title: "Schemas & objects", md: "**Organize the database**: namespaces and the objects that live in them. ([database design note](/notes/database-design))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Schemas & objects: a schema holds the objects",
            provenance: "conceptual",
            nodes: [
              { id: "s", label: "Schemas", sub: "namespaces; search_path", tone: "definition", shape: "pill" },
              { id: "v", label: "Views & mat. views", sub: "saved query vs stored result" },
              { id: "t", label: "Temporary tables", sub: "session-scoped" },
              { id: "c", label: "Constraints", sub: "PK, FK, UNIQUE, CHECK, NOT NULL", tone: "result" },
            ],
            edges: [
              { from: "s", to: "v", label: "contains", kind: "relates" },
              { from: "s", to: "c", label: "tables carry", kind: "relates" },
              { from: "s", to: "t", label: "pg_temp schema", kind: "relates" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Schemas", md: "**Namespaces**; `search_path` decides which schema an unqualified name is looked up in. [Note](/notes/database-design)" },
            { term: "Views & mat. views", md: "A view is a **saved query** (runs each time); a materialized view stores the **result** and needs `REFRESH MATERIALIZED VIEW`. [Views note](/notes/views)" },
            { term: "Temporary tables", md: "**Session-scoped** tables, dropped at the end of the session. [Note](/notes/temporary-tables) · [Q190](/questions/q190-create-customer-revenue-summary-table-as-select)" },
            { term: "Constraints", tone: "result", md: "`PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, `CHECK`, `NOT NULL`. [Note](/notes/constraints) · [Q191](/questions/q191-add-column-and-check-constraint-to-products)" },
          ],
        },
      ],
    },
    {
      id: "roles-privileges",
      heading: "Roles & privileges",
      kicker: "7",
      tone: "warning",
      covers: ["Roles & privileges"],
      blocks: [
        { type: "callout", tone: "definition", title: "Roles & privileges", md: "**Users and groups are both roles**: a login role is a user; a role granted to other roles acts as a group. ([database design note](/notes/database-design))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Two gates: privileges on the object, then row policies",
            desc: "A role's query first needs privileges granted with GRANT on the schema, table or column. If row-level security is enabled, its policies then filter which rows the role can see.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "r", label: "role", shape: "pill" },
              { id: "g", label: "GRANT / REVOKE", sub: "schema, table, column", tone: "definition" },
              { id: "rls", label: "Row-level security", sub: "policies filter rows", tone: "warning" },
              { id: "rows", label: "rows visible", tone: "result" },
            ],
            edges: [
              { from: "r", to: "g", label: "allowed?" },
              { from: "g", to: "rls", label: "if RLS enabled" },
              { from: "rls", to: "rows" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "GRANT / REVOKE", md: "Give or take **privileges on schemas, tables, columns** (`SELECT`, `INSERT`, `USAGE`...). [Note](/notes/database-design)" },
            { term: "Row-level security", tone: "warning", md: "**Policies filter rows per role** once RLS is enabled on the table. [Note](/notes/database-design)" },
          ],
        },
      ],
    },
    {
      id: "extensions",
      heading: "Extensions",
      kicker: "8",
      tone: "advanced",
      covers: ["Extensions"],
      blocks: [
        { type: "callout", tone: "advanced", title: "Extensions", md: "`CREATE EXTENSION pg_trgm`, `pg_stat_statements`... add features to the database. Some need server configuration too: `pg_stat_statements` must be in `shared_preload_libraries`, which takes a restart. ([indexes note](/notes/indexes))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Extensions named on the map",
            provenance: "conceptual",
            nodes: [
              { id: "e", label: "CREATE EXTENSION", tone: "advanced", shape: "pill" },
              { id: "trgm", label: "pg_trgm", sub: "trigram similarity; GIN for LIKE '%x%'" },
              { id: "pss", label: "pg_stat_statements", sub: "per-query execution statistics" },
            ],
            edges: [
              { from: "e", to: "trgm", kind: "relates" },
              { from: "e", to: "pss", kind: "relates" },
            ],
          },
        },
      ],
    },
    {
      id: "explain",
      heading: "EXPLAIN",
      kicker: "9",
      tone: "advanced",
      covers: ["EXPLAIN"],
      blocks: [
        { type: "callout", tone: "definition", title: "EXPLAIN", md: "**Show the query plan** the planner chose, with estimated costs and rows. ([query optimization note](/notes/query-optimization))" },
        {
          type: "comparison",
          title: "EXPLAIN vs EXPLAIN ANALYZE vs BUFFERS",
          columns: [{ title: "Runs the query?" }, { title: "Shows" }],
          rows: [
            { label: "`EXPLAIN`", cells: ["No", "Plan, **estimated** cost and rows"], verdict: "neutral" },
            { label: "EXPLAIN ANALYZE", cells: ["**Yes** (careful with writes: wrap them in a transaction and roll back)", "**Actual** times and rows next to estimates"], verdict: "good" },
            { label: "BUFFERS option", cells: ["With ANALYZE", "**Shared hit vs read** pages (cache vs disk)"], verdict: "good" },
          ],
          note: "BUFFERS builds on EXPLAIN ANALYZE: learn that first.",
        },
      ],
    },
  ],
  takeaways: [
    "Pick precise types: `numeric` exact, `double` inexact, `text` as fast as `varchar`, prefer `timestamptz`.",
    "JSONB: `->` object, `->>` text, `#>` path, `@>` containment; GIN index speeds `@>` and `?`.",
    "Prefer `GENERATED ... AS IDENTITY`; sequence gaps are normal because `nextval()` is not rolled back.",
    "MVCC: readers don't block writers; `UPDATE` writes a new tuple, VACUUM reclaims dead ones; Read Committed is the default.",
    "`RETURNING`, `ON CONFLICT ... EXCLUDED` and `UPDATE ... FROM` are Postgres write shortcuts.",
    "Schemas are namespaces (`search_path`); roles are users and groups; RLS policies filter rows.",
    "`EXPLAIN` estimates, `EXPLAIN ANALYZE` runs, `BUFFERS` shows hit vs read.",
  ],
});
