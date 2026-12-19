import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-natural-keys.md (/notes/dwh-natural-keys). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-natural-keys",
  sourceHash: "3af00473cc04",
  title: "Natural keys: how the warehouse recognises \"the same\" thing",
  summary: "Business keys from the source (single or composite), why every dimension keeps them next to the surrogate key, uniqueness among current SCD2 rows with a partial unique index, source-qualified keys for several systems, and uniqueness checks and deduplication in PostgreSQL.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD6", notes: ["HTD6 content check: read side by side with content/notes/warehousing/dwh-natural-keys.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 4 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (91/91 keys, composite top n = 1, dedupe ALFKI Munich); walkthrough and annotation line refs checked against the code. Partial unique index (WHERE is_current) and ON CONFLICT ... WHERE is_current verified; error text real.", "Visual passed: static 0 broken/long lines/crowded; PDF 9 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: identifiers that come from outside",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "`ALFKI`, an email address, an ISBN, a tax number: these identify things in the real world or in a source system. They are **natural keys**." },
        { type: "callout", tone: "definition", title: "Natural key (business key)", md: "An identifier that comes **from the source or the business**, not from the warehouse. It can be a **single column** (`customer_id`) or **composite** (`order_id, product_id`)." },
        {
          type: "compare",
          left: { title: "Natural key", tone: "definition", blocks: [{ type: "bullets", style: "dot", items: ["From the **source or business**.", "Has meaning: `ALFKI`.", "Used to **recognise** a member."] }] },
          right: { title: "Surrogate key", tone: "result", blocks: [{ type: "bullets", style: "dot", items: ["Made **by the warehouse**.", "No meaning: `1`, `2`, `3`.", "Used by **facts** to join."] }] },
          verdict: "A dimension keeps **both**, side by side.",
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "The warehouse uses surrogate keys internally, but the natural key is how it recognises **\"the same customer\" between loads**. Without it you cannot:" },
        { type: "bullets", style: "cross", items: ["**detect changes**,", "**deduplicate**,", "or **trace a row back** to the source."] },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: three rules",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Keep it in every dimension", md: "The natural key sits **next to** the surrogate key." },
            { title: "Expect repeats in Type 2", md: "The natural key repeats **once per version**; it is unique **only among current rows**." },
            { title: "Qualify it across sources", md: "With several sources, combine source system and key: `(source, customer_id)`." },
          ],
        },
        {
          type: "table",
          columns: ["customer_key", "customer_id", "city", "is_current"],
          rows: [[1, "ALFKI", "Berlin", false], [2, "ALFKI", "Munich", true], [3, "BONAP", "Marseille", true]],
          highlightCols: [1],
          caption: "In a Type 2 dimension `ALFKI` appears **twice**, but only **one** of its rows is current.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: partial and multi-source uniqueness",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `-- unique among current rows only
CREATE UNIQUE INDEX ux_dim_customer_current
  ON dim_customer (customer_id) WHERE is_current;

-- multi-source natural key
UNIQUE (source_system, customer_id)`,
          caption: "As printed. Line 6 is a table-constraint fragment that goes inside a `CREATE TABLE`.",
          annotations: [
            { line: 3, note: "`WHERE is_current`: a **partial** index. Old versions are not checked.", tone: "definition" },
            { line: 6, note: "Two sources may both use key `1001`; the **pair** is unique.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The partial index lets old versions repeat",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_customer;
CREATE TABLE dim_customer (customer_key int PRIMARY KEY, customer_id text NOT NULL, city text, is_current boolean NOT NULL);
CREATE UNIQUE INDEX ux_dim_customer_current
  ON dim_customer (customer_id) WHERE is_current;`,
            code: `INSERT INTO dim_customer VALUES
  (1, 'ALFKI', 'Berlin', false),
  (2, 'ALFKI', 'Munich', true),
  (3, 'BONAP', 'Marseille', true);

INSERT INTO dim_customer VALUES (4, 'ALFKI', 'Hamburg', true)
ON CONFLICT (customer_id) WHERE is_current DO NOTHING;

SELECT customer_key, customer_id, city, is_current
FROM dim_customer
ORDER BY customer_key;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_key", "customer_id", "city", "is_current"], rows: [["1", "ALFKI", "Berlin", "false"], ["2", "ALFKI", "Munich", "true"], ["3", "BONAP", "Marseille", "true"]] },
            walkthrough: [
              { lines: [2, 3], md: "Two ALFKI rows are allowed: only **one** is current." },
              { lines: [6, 7], md: "A **second current** ALFKI conflicts with the index, so `DO NOTHING` skips it. Without `ON CONFLICT` the insert fails: `duplicate key value violates unique constraint \"ux_dim_customer_current\"`." },
            ],
            outputNote: "The printed index on sample rows typed here. The error message was produced by running the plain insert in PGlite while converting this note.",
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: check single and composite keys",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "Check that a natural key is **really unique** in the source:" },
        {
          type: "code", lang: "sql",
          code: `SELECT COUNT(*) AS rows, COUNT(DISTINCT customer_id) AS distinct_keys
FROM customers;`,
          caption: "As printed. On the site's Northwind data it returned **91** rows and **91** distinct keys (run while converting this note).",
          annotations: [{ line: 1, note: "Equal counts mean **no duplicates**.", tone: "result" }],
        },
        {
          type: "example",
          example: {
            title: "Same check, plus a cleaned key",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS stg_customer;
CREATE TABLE stg_customer (customer_id text, city text);
INSERT INTO stg_customer VALUES ('ALFKI', 'Berlin'), ('alfki ', 'Berlin'), ('ANATR', 'México D.F.'), ('BONAP', 'Marseille');`,
            code: `SELECT COUNT(*)                                AS rows,
       COUNT(DISTINCT customer_id)             AS distinct_keys,
       COUNT(DISTINCT upper(trim(customer_id))) AS distinct_clean_keys
FROM stg_customer;`,
            run: "pglite",
            output: { kind: "table", columns: ["rows", "distinct_keys", "distinct_clean_keys"], rows: [["4", "4", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "Raw keys look unique: **4 of 4**." },
              { lines: [3, 3], md: "After `trim` and `upper`, `alfki ` equals `ALFKI`: only **3** real customers." },
            ],
            outputNote: "The printed check extended with a normalised count, on sample staging rows typed here.",
          },
        },
        { type: "prose", md: "A **composite** natural key: the grain of `order_details`." },
        {
          type: "code", lang: "sql",
          code: `SELECT order_id, product_id, COUNT(*) AS n
FROM order_details
GROUP BY order_id, product_id
ORDER BY n DESC
LIMIT 3;`,
          caption: "As printed. On the site's Northwind data the top count was **1**: the pair is unique.",
          annotations: [
            { line: 3, note: "Group by **both** key columns.", tone: "definition" },
            { line: 4, note: "Any `n > 1` floats to the top." },
          ],
        },
        {
          type: "example",
          example: {
            title: "A duplicated line rises to the top",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS order_details;
CREATE TABLE order_details (order_id int, product_id int, quantity int);
INSERT INTO order_details VALUES
  (10248, 11, 12), (10248, 42, 10), (10248, 72, 5),
  (10249, 14, 9),  (10249, 51, 40),
  (10248, 11, 12);`,
            code: `SELECT order_id, product_id, COUNT(*) AS n
FROM order_details
GROUP BY order_id, product_id
ORDER BY n DESC, order_id, product_id
LIMIT 3;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "product_id", "n"], rows: [["10248", "11", "2"], ["10248", "42", "1"], ["10248", "72", "1"]] },
            walkthrough: [
              { lines: [3, 3], md: "The line `(10248, 11)` was loaded **twice**." },
              { lines: [4, 4], md: "Tie-breakers added so the rows with `n = 1` come in a fixed order." },
            ],
            outputNote: "The printed query plus tie-breakers, on sample rows typed here with one deliberate duplicate.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: two sources, one dimension",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Source-qualified natural keys map to one surrogate key",
            desc: "The CRM identifies a customer as customer_id ALFKI; the ERP as customer_no 1001. Both flow into staging, which keeps the source and the natural key. Staging flows into dim_customer, which holds a surrogate key plus the source and natural key.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "crm", label: "CRM", sub: "customer_id ALFKI", shape: "db" },
              { id: "erp", label: "ERP", sub: "customer_no 1001", shape: "db" },
              { id: "stg", label: "Staging", sub: "(source, natural key)" },
              { id: "dim", label: "dim_customer", sub: "one SK per version", tone: "result" },
            ],
            edges: [
              { from: "crm", to: "stg" },
              { from: "erp", to: "stg" },
              { from: "stg", to: "dim" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and edges. The dimension keeps a **surrogate key plus (source, natural key)**: natural keys are kept, qualified by source, and mapped to one surrogate key per version.",
          },
        },
        {
          type: "table",
          columns: ["source_system", "natural_key", "customer_key"],
          rows: [["crm", "ALFKI", 7], ["erp", "1001", 7], ["erp", "1002", 8]],
          caption: "A mapping table, illustrated: CRM `ALFKI` and ERP `1001` are the same customer, so both map to key **7**. Building this is **master data management**.",
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: deduplicate on the natural key",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "Deduplicate a staged feed on its natural key, **keeping the latest** record:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE stg_customer AS
SELECT customer_id, city, now() - interval '1 day' AS extracted_at FROM customers
UNION ALL
SELECT 'ALFKI', 'Munich', now();

SELECT customer_id, city
FROM (
  SELECT s.*, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY extracted_at DESC) AS rn
  FROM stg_customer s
) x
WHERE rn = 1 AND customer_id = 'ALFKI';`,
          caption: "As printed. On the site's Northwind data it returned `ALFKI, Munich`.",
          annotations: [
            { line: 4, note: "A **newer** ALFKI record arrives in the same feed.", tone: "warning" },
            { line: 8, note: "Number each key's rows, **newest first**.", tone: "definition" },
            { line: 11, note: "`rn = 1` keeps one row per key: the latest.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "ROW_NUMBER per key keeps the newest row",
            desc: "Two ALFKI rows are numbered by extracted_at descending: the Munich row of 1997-07-01 gets 1 and the Berlin row of 1997-06-30 gets 2. The filter rn = 1 keeps Munich.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "m", label: "ALFKI Munich", sub: "07-01: rn 1", tone: "result" },
              { id: "b", label: "ALFKI Berlin", sub: "06-30: rn 2", tone: "warning" },
              { id: "f", label: "WHERE rn = 1", shape: "diamond" },
              { id: "out", label: "ALFKI, Munich", tone: "result" },
            ],
            edges: [
              { from: "m", to: "f" },
              { from: "b", to: "f", style: "dashed", label: "dropped" },
              { from: "f", to: "out" },
            ],
            caption: "Rows and dates from the sample below.",
          },
        },
        {
          type: "example",
          example: {
            title: "Deduplicate a sample feed",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS stg_customer;
CREATE TABLE stg_customer (customer_id text, city text, extracted_at timestamp);
INSERT INTO stg_customer VALUES
  ('ALFKI', 'Berlin',    '1997-06-30 02:00'),
  ('ALFKI', 'Munich',    '1997-07-01 02:00'),
  ('ANATR', 'México D.F.', '1997-06-30 02:00'),
  ('BONAP', 'Marseille', '1997-06-30 02:00');`,
            code: `SELECT customer_id, city
FROM (
  SELECT s.*, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY extracted_at DESC) AS rn
  FROM stg_customer s
) x
WHERE rn = 1
ORDER BY customer_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "city"], rows: [["ALFKI", "Munich"], ["ANATR", "México D.F."], ["BONAP", "Marseille"]] },
            walkthrough: [
              { lines: [3, 3], md: "ALFKI's Munich row is newer, so it gets `rn = 1`." },
              { lines: [6, 7], md: "One row per natural key, for **every** customer (the printed filter on ALFKI is removed)." },
            ],
            outputNote: "The printed dedupe query over fixed sample timestamps (instead of `now()`), so the output is repeatable.",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: ["Exercises", "Interview questions", "What is a natural key?", "Why keep the natural key if you have a surrogate key?", "How do you integrate natural keys from two systems?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Is an email address a good natural key?", md: "**Risky**: it can change and can be shared. Use it only if the business treats it as the identity, and handle changes." },
            { title: "Why is customer_id not unique in an SCD Type 2 dimension?", md: "Each version has its own row. It is unique **only among current rows**, enforced by a **partial unique index**." },
            { title: "What is a natural key?", md: "An identifier with **business meaning** from a source system, such as a customer code or ISBN." },
            { title: "Why keep the natural key if you have a surrogate key?", md: "To **match incoming rows** to existing members, **detect changes**, and **trace data back** to the source." },
            { title: "How do you integrate natural keys from two systems?", md: "**Qualify them with the source system**, or build a **mapping table** to one master identity (master data management)." },
          ],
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
            "**Assuming** source keys are unique without checking.",
            "Merging two sources on **bare keys that collide**.",
            "**Case and whitespace** differences (`alfki ` vs `ALFKI`); normalise before matching.",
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
            "**Index the natural key** for lookups during fact loads.",
            "**Standardise type and format** in staging (trim, upper-case).",
            "**Test uniqueness in the pipeline**, not only in production.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Natural key = business or source identifier.",
    "Keep it in every dimension.",
    "Unique among current rows in SCD2.",
    "Qualify with source when integrating systems.",
    "Validate and normalise in staging.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
