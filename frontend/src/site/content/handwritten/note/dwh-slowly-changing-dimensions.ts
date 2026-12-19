import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-slowly-changing-dimensions.md (/notes/dwh-slowly-changing-dimensions). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-slowly-changing-dimensions",
  sourceHash: "30c4bd0c0ca1",
  title: "Slowly changing dimensions: Berlin or Munich?",
  summary: "SCD types 0, 1, 2, 3 and 4/6; the Type 2 columns (surrogate key, natural key, valid_from, valid_to, is_current); a full close-then-insert Type 2 load in PostgreSQL; why IS DISTINCT FROM beats <> for change detection; and a one-statement version with UPDATE ... RETURNING.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX6", notes: ["HX6 re-check: verdict removed from rows 1 and 2 of the SCD comparison, no other verdict left, rows 0 and 3 untouched; matches HTD6 text exactly; gate 56/56; lead static/PDF/desktop/mobile JSON clean.", "lead: removed Type 1/2 verdicts per HTD6 [minor].", "[minor] big-idea / comparison \"The common SCD types\" (dwh-slowly-changing-dimensions.ts:29-30) | row \"1\" has `verdict: \"bad\"` and row \"2\" has `verdict: \"good\"`, which marks Type 1 as wrong; the print does not rank the types and its exercise 1 (section 8) picks Type 1 for corrections | delete `, verdict: \"bad\"` from row \"1\" and `, verdict: \"good\"` from row \"2\"", "HTD6 content check: read side by side with content/notes/warehousing/dwh-slowly-changing-dimensions.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 4 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (91 customers, new version keys 92 and 93, Type 3 ALFKI Munich Berlin); walkthrough and annotation line refs checked against the code. Type 1/2/3 mechanics verified: close-then-insert Type 2 load, IS DISTINCT FROM vs <> on NULLs, and the one-statement UPDATE ... RETURNING CTE (same-snapshot note is correct for PostgreSQL); MERGE claim correct for PostgreSQL 15+.", "Visual passed: static 0 broken/long lines/crowded; PDF 11 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: rules for attributes that change",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "A customer moves from **Berlin to Munich**. Should last year's sales report Berlin or Munich? **Slowly Changing Dimensions** (SCDs) are the rules for answering that." },
        { type: "callout", tone: "definition", title: "SCD", md: "A dimension whose **attributes change over time**. Each **type** is a rule for what to keep." },
        {
          type: "comparison",
          title: "The common SCD types",
          rowHeader: "Type",
          columns: [{ title: "Behaviour" }, { title: "History" }],
          rows: [
            { label: "0", cells: ["Never change the attribute", "Original value only"] },
            { label: "1", cells: ["Overwrite", "None"] },
            { label: "2", cells: ["Add a new row with a new surrogate key; close the old row", "Full"] },
            { label: "3", cells: ["Keep a `previous_value` column", "One level"] },
            { label: "4 / 6", cells: ["History table / hybrid of 1 + 2 + 3", "Varies"] },
          ],
          note: "The printed table, row for row.",
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        { type: "callout", tone: "warning", title: "Type 2 is the classic interview question", md: "It is the **most asked** SCD question in data engineering interviews, and getting it wrong **silently rewrites history** in every report." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: a Type 2 load",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "Surrogate key", md: "**New per version**.", tag: "Type 2 column" },
            { term: "Natural key", md: "The **same for all versions**.", tag: "Type 2 column" },
            { term: "valid_from, valid_to", md: "The version's range; an open-ended row has `valid_to = 9999-12-31`.", tag: "Type 2 column" },
            { term: "is_current", md: "True on **exactly one** row per natural key.", tag: "Type 2 column" },
          ],
        },
        {
          type: "steps",
          items: [
            { title: "Close the current row of every changed key", md: "`valid_to = load date`, `is_current = false`." },
            { title: "Insert a new current row", md: "For changed keys, and a **first row** for new keys." },
            { title: "Facts store the version's surrogate key", md: "The key that was **current when the event happened**." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["key", "customer_id", "city", "valid_to", "is_current"], rows: [[1, "ALFKI", "Berlin", "9999-12-31", true]] }],
          op: "Load 1997-07-01: ALFKI is now in Munich",
          opLang: "text",
          output: { type: "table", columns: ["key", "customer_id", "city", "valid_to", "is_current"], rows: [[1, "ALFKI", "Berlin", "1997-07-01", false], [4, "ALFKI", "Munich", "9999-12-31", true]], highlightRows: [1] },
          caption: "Row 1 is **closed**, not changed; row 4 is the **new version** with a new surrogate key. Keys match the run in section 7.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: close, then insert",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `-- 1. close changed rows
UPDATE dim_customer d
SET valid_to = :load_date, is_current = false
FROM staging s
WHERE d.customer_id = s.customer_id AND d.is_current
  AND (d.city, d.country) IS DISTINCT FROM (s.city, s.country);

-- 2. insert new versions and new customers
INSERT INTO dim_customer (customer_id, city, country, valid_from, valid_to, is_current)
SELECT s.customer_id, s.city, s.country, :load_date, DATE '9999-12-31', true
FROM staging s
LEFT JOIN dim_customer d ON d.customer_id = s.customer_id AND d.is_current
WHERE d.customer_id IS NULL;`,
          caption: "As printed (a template). `:load_date` is a parameter placeholder.",
          annotations: [
            { line: 3, note: "Close: the old version **ends** on the load date.", tone: "definition" },
            { line: 6, note: "Only rows whose **tracked columns** differ, NULL-safe.", tone: "result" },
            { line: 12, note: "Lines 12 and 13: keys with **no current row**, which after step 1 means changed **or** brand new." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: Type 1 overwrite versus Type 3 previous column",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_customer_t3 AS
SELECT customer_id, city, NULL::text AS previous_city FROM customers;

UPDATE dim_customer_t3
SET previous_city = city, city = 'Munich'
WHERE customer_id = 'ALFKI';

SELECT customer_id, city, previous_city FROM dim_customer_t3 WHERE customer_id = 'ALFKI';`,
          caption: "As printed (the Type 3 half). On the site's Northwind data it returned `ALFKI, Munich, Berlin`.",
          annotations: [
            { line: 5, note: "In one `UPDATE`, every right-hand side reads the **old** row: `previous_city` gets Berlin.", tone: "definition" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Type 1 and Type 3 side by side",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_customer_t1, dim_customer_t3, customers;
CREATE TABLE customers (customer_id text PRIMARY KEY, city text);
INSERT INTO customers VALUES ('ALFKI', 'Berlin'), ('BONAP', 'Marseille');`,
            code: `CREATE TABLE dim_customer_t1 AS SELECT customer_id, city FROM customers;
UPDATE dim_customer_t1 SET city = 'Munich' WHERE customer_id = 'ALFKI';

CREATE TABLE dim_customer_t3 AS
SELECT customer_id, city, NULL::text AS previous_city FROM customers;
UPDATE dim_customer_t3
SET previous_city = city, city = 'Munich'
WHERE customer_id = 'ALFKI';

SELECT 'type 1' AS scd, customer_id, city, NULL AS previous_city FROM dim_customer_t1 WHERE customer_id = 'ALFKI'
UNION ALL
SELECT 'type 3', customer_id, city, previous_city FROM dim_customer_t3 WHERE customer_id = 'ALFKI';`,
            run: "pglite",
            output: { kind: "table", columns: ["scd", "customer_id", "city", "previous_city"], rows: [["type 1", "ALFKI", "Munich", null], ["type 3", "ALFKI", "Munich", "Berlin"]] },
            walkthrough: [
              { lines: [2, 2], md: "Type 1: Berlin is **gone**." },
              { lines: [7, 7], md: "Type 3: Berlin moves to `previous_city`, **one level** of history." },
            ],
            outputNote: "The printed Type 3 statements (without `TEMP`) plus a Type 1 table added here for contrast, on two sample customers.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: compare, then split into three groups",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Each load splits keys into changed, new and unchanged",
            desc: "The staging snapshot is compared with current dimension rows. Changed keys have their old row closed. New or changed keys get a current row inserted. Unchanged keys are left alone. Closed and inserted rows both land in the Type 2 dim_customer.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "stg", label: "Staging snapshot", shape: "db" },
              { id: "cmp", label: "Compare with current", sub: "dimension rows", shape: "diamond" },
              { id: "chg", label: "Changed:", sub: "close old row", tone: "warning" },
              { id: "new", label: "New or changed:", sub: "insert current row", tone: "result" },
              { id: "same", label: "Unchanged:", sub: "do nothing" },
              { id: "dim", label: "dim_customer (Type 2)", shape: "db", tone: "definition" },
            ],
            edges: [
              { from: "stg", to: "cmp" },
              { from: "cmp", to: "chg" },
              { from: "cmp", to: "new" },
              { from: "cmp", to: "same" },
              { from: "chg", to: "dim" },
              { from: "new", to: "dim" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and edges. A changed key goes down **both** the close and the insert paths.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a full Type 2 load",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "A full SCD Type 2 load. The initial load comes from Northwind; a second staged snapshot **moves ALFKI** and **adds a new customer**." },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_customer (
  customer_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  text NOT NULL,
  city         text,
  country      text,
  valid_from   date NOT NULL,
  valid_to     date NOT NULL DEFAULT DATE '9999-12-31',
  is_current   boolean NOT NULL DEFAULT true
);

INSERT INTO dim_customer (customer_id, city, country, valid_from)
SELECT customer_id, city, country, DATE '1996-01-01' FROM customers ORDER BY customer_id;

CREATE TEMP TABLE stg_customer AS
SELECT customer_id,
       CASE WHEN customer_id = 'ALFKI' THEN 'Munich' ELSE city END AS city,
       country
FROM customers
UNION ALL
SELECT 'NEWCO', 'Oslo', 'Norway';

UPDATE dim_customer d
SET valid_to = DATE '1997-07-01', is_current = false
FROM stg_customer s
WHERE d.customer_id = s.customer_id
  AND d.is_current
  AND (d.city, d.country) IS DISTINCT FROM (s.city, s.country);

INSERT INTO dim_customer (customer_id, city, country, valid_from)
SELECT s.customer_id, s.city, s.country, DATE '1997-07-01'
FROM stg_customer s
LEFT JOIN dim_customer d ON d.customer_id = s.customer_id AND d.is_current
WHERE d.customer_id IS NULL;

SELECT customer_key, customer_id, city, valid_from, valid_to, is_current
FROM dim_customer
WHERE customer_id IN ('ALFKI', 'NEWCO')
ORDER BY customer_id, valid_from;`,
          caption: "As printed. On the site's Northwind data (91 customers) the new versions got keys 92 and 93.",
          annotations: [
            { line: 7, note: "Lines 7 and 8: defaults make every inserted row **open and current**.", tone: "definition" },
            { line: 12, note: "Initial load: every customer valid from 1996-01-01." },
            { line: 16, note: "The second snapshot: ALFKI moves." },
            { line: 20, note: "...and NEWCO appears." },
            { line: 23, note: "Step 1: **close** ALFKI's Berlin row.", tone: "warning" },
            { line: 33, note: "Step 2: ALFKI (now without a current row) and NEWCO get **new current rows**.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The Type 2 load on three sample customers",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_customer, stg_customer, customers;
CREATE TABLE customers (customer_id text PRIMARY KEY, city text, country text);
INSERT INTO customers VALUES ('ALFKI', 'Berlin', 'Germany'), ('ANATR', 'México D.F.', 'Mexico'), ('BONAP', 'Marseille', 'France');`,
            code: `CREATE TABLE dim_customer (
  customer_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  text NOT NULL,
  city         text,
  country      text,
  valid_from   date NOT NULL,
  valid_to     date NOT NULL DEFAULT DATE '9999-12-31',
  is_current   boolean NOT NULL DEFAULT true
);

INSERT INTO dim_customer (customer_id, city, country, valid_from)
SELECT customer_id, city, country, DATE '1996-01-01' FROM customers ORDER BY customer_id;

CREATE TABLE stg_customer AS
SELECT customer_id,
       CASE WHEN customer_id = 'ALFKI' THEN 'Munich' ELSE city END AS city,
       country
FROM customers
UNION ALL
SELECT 'NEWCO', 'Oslo', 'Norway';

UPDATE dim_customer d
SET valid_to = DATE '1997-07-01', is_current = false
FROM stg_customer s
WHERE d.customer_id = s.customer_id
  AND d.is_current
  AND (d.city, d.country) IS DISTINCT FROM (s.city, s.country);

INSERT INTO dim_customer (customer_id, city, country, valid_from)
SELECT s.customer_id, s.city, s.country, DATE '1997-07-01'
FROM stg_customer s
LEFT JOIN dim_customer d ON d.customer_id = s.customer_id AND d.is_current
WHERE d.customer_id IS NULL;

SELECT customer_key, customer_id, city, valid_from, valid_to, is_current
FROM dim_customer
ORDER BY customer_id, valid_from;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_key", "customer_id", "city", "valid_from", "valid_to", "is_current"], rows: [["1", "ALFKI", "Berlin", "1996-01-01", "1997-07-01", "false"], ["4", "ALFKI", "Munich", "1997-07-01", "9999-12-31", "true"], ["2", "ANATR", "México D.F.", "1996-01-01", "9999-12-31", "true"], ["3", "BONAP", "Marseille", "1996-01-01", "9999-12-31", "true"], ["5", "NEWCO", "Oslo", "1997-07-01", "9999-12-31", "true"]] },
            walkthrough: [
              { lines: [11, 12], md: "Initial load: keys **1, 2, 3** in customer order." },
              { lines: [22, 27], md: "Only ALFKI differs from staging, so only key 1 is **closed**." },
              { lines: [29, 33], md: "ALFKI has no current row any more and NEWCO never had one: keys **4** and **5**." },
              { lines: [35, 37], md: "ANATR and BONAP are untouched: **one row each**, still current." },
            ],
            outputNote: "The printed load without `TEMP` and without the final `WHERE customer_id IN (...)`, so unchanged customers show too. Three sample customers typed here.",
          },
        },
        { type: "prose", md: "Facts then pick the version valid on the event date: `ON d.customer_id = o.customer_id AND o.order_date >= d.valid_from AND o.order_date < d.valid_to`." },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      layout: "wide",
      covers: ["Exercises", "Interview questions", "Explain SCD Type 2.", "Type 1 vs Type 2 vs Type 3?", "How do you find the current version of every customer?", "How would you implement SCD2 in one statement?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Which SCD type for a customer's corrected spelling of their name?", md: "**Type 1**: it is a correction, not a real change, so history is not needed." },
            { title: "Why use IS DISTINCT FROM instead of <> when detecting changes?", md: "`<>` returns **NULL** when either side is NULL, so changes **to or from NULL** would be missed." },
            { title: "Why close rows before inserting new versions?", md: "The insert finds keys **without a current row**. After closing, changed keys have none, so they get a new version **in the same statement as new keys**." },
          ],
        },
        {
          type: "example",
          example: {
            title: "<> versus IS DISTINCT FROM",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS pairs;
CREATE TABLE pairs (old_city text, new_city text);
INSERT INTO pairs VALUES ('Berlin', 'Munich'), ('Berlin', 'Berlin'), (NULL, 'Oslo'), (NULL, NULL);`,
            code: `SELECT old_city, new_city,
       old_city <> new_city                AS ne_says_changed,
       old_city IS DISTINCT FROM new_city  AS distinct_says_changed
FROM pairs;`,
            run: "pglite",
            output: { kind: "table", columns: ["old_city", "new_city", "ne_says_changed", "distinct_says_changed"], rows: [["Berlin", "Munich", "true", "true"], ["Berlin", "Berlin", "false", "false"], [null, "Oslo", null, "true"], [null, null, null, "false"]] },
            walkthrough: [
              { lines: [2, 2], md: "Row 3: a city **appears** (NULL to Oslo), but `<>` gives NULL, and a `WHERE` treats NULL as false: the change is **missed**." },
              { lines: [3, 3], md: "`IS DISTINCT FROM` always answers true or false, treating two NULLs as equal." },
            ],
            outputNote: "Added here to prove exercise 2; four sample pairs.",
          },
        },
        {
          type: "steps",
          items: [
            { title: "Explain SCD Type 2.", md: "Each change adds a **new row** with a new surrogate key and validity dates; the old row is **closed**. Facts reference the version that was current at event time, so **history is preserved**." },
            { title: "Type 1 vs Type 2 vs Type 3?", md: "Type 1 **overwrites** (no history). Type 2 **adds rows** (full history). Type 3 **adds a column** for the previous value (one level of history)." },
            { title: "How do you find the current version of every customer?", md: "`WHERE is_current` or `WHERE valid_to = DATE '9999-12-31'`. Both rely on the load keeping **exactly one current row per natural key**." },
            { title: "How would you implement SCD2 in one statement?", md: "PostgreSQL 15+ `MERGE` cannot insert a second row for a matched key in the same pass, so the usual approach is the **close-then-insert pair in one transaction**, or a **CTE with `UPDATE ... RETURNING`** feeding an `INSERT`." },
          ],
        },
        {
          type: "example",
          example: {
            title: "SCD2 in one statement with UPDATE ... RETURNING",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_customer, stg_customer;
CREATE TABLE dim_customer (
  customer_key int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id  text NOT NULL,
  city         text,
  valid_from   date NOT NULL,
  valid_to     date NOT NULL DEFAULT DATE '9999-12-31',
  is_current   boolean NOT NULL DEFAULT true
);
INSERT INTO dim_customer (customer_id, city, valid_from) VALUES
  ('ALFKI', 'Berlin', '1996-01-01'), ('BONAP', 'Marseille', '1996-01-01');
CREATE TABLE stg_customer (customer_id text, city text);
INSERT INTO stg_customer VALUES ('ALFKI', 'Munich'), ('BONAP', 'Marseille'), ('NEWCO', 'Oslo');`,
            code: `WITH closed AS (
  UPDATE dim_customer d
  SET valid_to = DATE '1997-07-01', is_current = false
  FROM stg_customer s
  WHERE d.customer_id = s.customer_id AND d.is_current
    AND d.city IS DISTINCT FROM s.city
  RETURNING d.customer_id
)
INSERT INTO dim_customer (customer_id, city, valid_from)
SELECT s.customer_id, s.city, DATE '1997-07-01'
FROM stg_customer s
WHERE s.customer_id IN (SELECT customer_id FROM closed)
   OR NOT EXISTS (SELECT 1 FROM dim_customer d WHERE d.customer_id = s.customer_id);

SELECT customer_key, customer_id, city, valid_to, is_current
FROM dim_customer
ORDER BY customer_id, valid_from;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_key", "customer_id", "city", "valid_to", "is_current"], rows: [["1", "ALFKI", "Berlin", "1997-07-01", "false"], ["3", "ALFKI", "Munich", "9999-12-31", "true"], ["2", "BONAP", "Marseille", "9999-12-31", "true"], ["4", "NEWCO", "Oslo", "9999-12-31", "true"]] },
            walkthrough: [
              { lines: [7, 7], md: "The `UPDATE` hands the **closed keys** to the outer statement." },
              { lines: [12, 12], md: "Changed keys come from `closed`: inside one statement every part sees the **same snapshot**, where ALFKI still looks current, so the printed `LEFT JOIN ... is_current` test would not find it." },
              { lines: [13, 13], md: "New keys: no row at all in the dimension." },
            ],
            outputNote: "Written here for the printed answer \"a CTE with UPDATE ... RETURNING feeding an INSERT\" (tracking only `city`). Sample rows typed here; real output.",
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "9",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Using `valid_to IS NULL` in some queries and `9999-12-31` in others; **pick one**.",
            "**Overlapping or gapped** validity ranges. Use half-open ranges: `valid_from <= d < valid_to`.",
            "Joining facts to the dimension on the **natural key only**, which **multiplies rows** across versions.",
            "Running the load twice and creating **duplicate versions**; make it **idempotent**.",
          ],
        },
      ],
    },
    {
      id: "best-practices",
      heading: "Performance and best practices",
      kicker: "10",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Index `(customer_id) WHERE is_current` for loads and `(customer_id, valid_from)` for point-in-time joins.",
            "Track **only the columns that matter** as Type 2; treat the rest as Type 1.",
            "Run the close and insert **in one transaction**.",
            "Compare a **row hash** (`md5(row(...)::text)`) when many columns are tracked.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Type 0 fixed, 1 overwrite, 2 new row, 3 previous column.",
    "Type 2 columns: surrogate key, natural key, valid_from, valid_to, is_current.",
    "Close changed rows, then insert new versions.",
    "Detect changes with IS DISTINCT FROM.",
    "Half-open validity ranges avoid overlaps.",
    "Facts store the surrogate key current at event time.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
