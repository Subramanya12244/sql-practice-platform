import { defineHandwrittenNote } from "../../../lib/dual/types";

/** A staging table with fully identical rows and no id: ana x3, bo x2, cy x1. */
const STAGING = `DROP TABLE IF EXISTS rd_staging CASCADE;
CREATE TABLE rd_staging (email text, name text);
INSERT INTO rd_staging VALUES
  ('ana@x.com', 'Ana'), ('bo@x.com', 'Bo'), ('ana@x.com', 'Ana'),
  ('cy@x.com', 'Cy'), ('bo@x.com', 'Bo'), ('ana@x.com', 'Ana');`;
/** Users with a unique id: ana x3 (ids 3 and 5 share a date), bo x2, cy x1. */
const USERS = `DROP TABLE IF EXISTS rd_users_clean CASCADE;
DROP TABLE IF EXISTS rd_users CASCADE;
CREATE TABLE rd_users (id int PRIMARY KEY, email text, signed_up date);
INSERT INTO rd_users VALUES
  (1, 'ana@x.com', '2024-01-05'), (2, 'bo@x.com', '2024-01-06'),
  (3, 'ana@x.com', '2024-02-01'), (4, 'cy@x.com', '2024-02-03'),
  (5, 'ana@x.com', '2024-02-01'), (6, 'bo@x.com', '2024-03-10');`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above (pattern-only tables, not Northwind).";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`) inside `BEGIN … ROLLBACK`, so nothing was kept; the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/remove-duplicates.md (/patterns/remove-duplicates). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:remove-duplicates",
  sourceHash: "936513724281",
  title: "Remove duplicates",
  summary: "Keep exactly one row per business key: number the rows of each key with ROW_NUMBER() OVER (PARTITION BY key ORDER BY a deterministic tie-breaker) and delete every row numbered above 1, or self-join on a unique id, or rebuild the table with DISTINCT ON.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP3", notes: ["Content: passed. Re-run inside BEGIN ... ROLLBACK: ctid transform (0,1)-(0,5) with rn 1,1,1,2,2 exact; RETURNING Speedy Express, United Package; 3 rows remain; product_copy RETURNING 1001-1003; DISTINCT ON rebuild keeps 3 rows, its unordered SELECT is flagged. Deterministic survivor: ctid order in the printed query; added signed_up DESC, id DESC tie-breaker; DISTINCT ON gives the same survivors.", "Visual: passed. Partition/order/rn flow and transform are correct.", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: one row per key, delete the rest",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Remove duplicates",
          md: "A table has several rows with the **same business key**. **Keep exactly one row per key** and delete the rest. Northwind has no duplicates, so the printed example first copies some rows into a **temporary table**; the runnable blocks run inside a transaction that is rolled back.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "Cleaning a **staging table** before you add a unique constraint.",
            "Removing rows **loaded twice** by a retried import.",
            "Interview prompt: **\"delete duplicate emails, keep the lowest id\"**.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Delete small order lines with RETURNING](/questions/q187-delete-small-order-lines-with-returning), [Latest order per customer](/questions/q147-latest-order-per-customer).",
            "Notes: [ROW_NUMBER](/notes/row-number), [PARTITION BY](/notes/partition-by), [CTE](/notes/cte), [Transactions](/notes/transactions).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: ROW_NUMBER over ctid, delete rn > 1",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "ctid",
          md: "In PostgreSQL every row has a hidden **`ctid`** (its physical location), which identifies rows even when they are **identical in every column**.",
        },
        {
          type: "code",
          lang: "sql",
          code: `CREATE TEMP TABLE shipper_copy AS
SELECT company_name, phone FROM shippers
UNION ALL
SELECT company_name, phone FROM shippers WHERE shipper_id <= 2;

WITH ranked AS (
  SELECT ctid,
         ROW_NUMBER() OVER (PARTITION BY company_name ORDER BY ctid) AS rn
  FROM shipper_copy
)
DELETE FROM shipper_copy s
USING ranked r
WHERE s.ctid = r.ctid
  AND r.rn > 1
RETURNING s.company_name;`,
          caption: "Printed solution.",
          annotations: [
            { line: 4, note: "Shippers 1 and 2 again: 3 + 2 = 5 rows." },
            { line: 8, note: "Number the rows of each name; the lowest `ctid` becomes row 1." },
            { line: 13, note: "Join each table row to its ranked row by `ctid`." },
            { line: 14, note: "Delete only the extra copies." },
            { line: 15, note: "Show what was deleted." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["ctid", "company_name"], rows: [["(0,1)", "Speedy Express"], ["(0,2)", "United Package"], ["(0,3)", "Federal Shipping"], ["(0,4)", "Speedy Express"], ["(0,5)", "United Package"]], caption: "shipper_copy" }],
          op: "ROW_NUMBER() OVER (PARTITION BY company_name ORDER BY ctid)",
          opLang: "sql",
          output: { type: "table", columns: ["ctid", "company_name", "rn"], rows: [["(0,1)", "Speedy Express", "1"], ["(0,2)", "United Package", "1"], ["(0,3)", "Federal Shipping", "1"], ["(0,4)", "Speedy Express", "2"], ["(0,5)", "United Package", "2"]], highlightRows: [3, 4], tone: "warning" },
          caption: `${NW} The two rows with rn = 2 are the ones the DELETE removes.`,
        },
        {
          type: "table",
          columns: ["company_name"],
          rows: [["Speedy Express"], ["United Package"]],
          tone: "result",
          caption: `${NW} The RETURNING rows of the printed DELETE: 2 deleted, 3 unique rows remain. \`RETURNING\` has no ORDER BY, so the row order is not guaranteed.`,
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works, step by step",
      kicker: "3",
      covers: ["How it works", "Execution walkthrough"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Number each key, keep row 1",
            desc: "ROW_NUMBER numbers the rows of each key 1, 2, 3 in the window's ORDER BY. That ORDER BY decides which copy is row 1. The DELETE joins back to the ranked rows: rows numbered 1 are kept, every row numbered above 1 is deleted and listed by RETURNING.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "part", label: "PARTITION BY key", sub: "one group per key", tone: "definition" },
              { id: "ord", label: "ORDER BY tie-breaker", sub: "decides the survivor" },
              { id: "rn", label: "rn = ?", shape: "diamond" },
              { id: "keep", label: "keep", sub: "rn = 1", tone: "result" },
              { id: "del", label: "DELETE … RETURNING", sub: "rn > 1", tone: "warning" },
            ],
            edges: [
              { from: "part", to: "ord" },
              { from: "ord", to: "rn" },
              { from: "rn", to: "keep", label: "1" },
              { from: "rn", to: "del", label: "2, 3, …" },
            ],
          },
        },
        {
          type: "steps",
          items: [
            { title: "1. Build the copy", md: "`CREATE TEMP TABLE` builds 3 shippers plus 2 copies: **5 rows**." },
            { title: "2. Rank", md: "The CTE partitions by `company_name`; the two duplicated names get rows numbered 1 and 2." },
            { title: "3. Match by ctid", md: "`DELETE … USING ranked` matches each table row to its ranked row by `ctid`." },
            { title: "4. Delete rn > 1", md: "Only the second copy of each name goes: **2 rows deleted**." },
            { title: "5. Check", md: "`RETURNING` lists the 2 deleted names; **3 unique rows remain**." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The ctid method on identical rows, counted per key",
            lang: "sql",
            setup: STAGING,
            code: `WITH ranked AS (
  SELECT ctid,
         ROW_NUMBER() OVER (PARTITION BY email ORDER BY ctid) AS rn
  FROM rd_staging
),
deleted AS (
  DELETE FROM rd_staging s
  USING ranked r
  WHERE s.ctid = r.ctid
    AND r.rn > 1
  RETURNING s.email
)
SELECT email, COUNT(*) AS copies_deleted
FROM deleted
GROUP BY email
ORDER BY email;`,
            run: "pglite",
            output: { kind: "table", columns: ["email", "copies_deleted"], rows: [["ana@x.com", "2"], ["bo@x.com", "1"]] },
            walkthrough: [
              { lines: [3, 3], md: "Rows are identical, so only `ctid` can tell them apart." },
              { lines: [6, 11], md: "The DELETE sits in a data-modifying CTE so its `RETURNING` rows can be summarised." },
              { lines: [13, 16], md: "Ana loses 2 copies, Bo 1, Cy none. One row per email remains (checked)." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: self-join on an id, or rebuild",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `CREATE TEMP TABLE product_copy AS
SELECT product_id AS id, product_name FROM products
UNION ALL
SELECT product_id + 1000, product_name FROM products WHERE product_id <= 3;

DELETE FROM product_copy a
USING product_copy b
WHERE a.product_name = b.product_name
  AND a.id > b.id
RETURNING a.id, a.product_name;`,
          caption: "Printed: with a unique id, keep the smallest id per key.",
          annotations: [{ line: 9, note: "A row is deleted when a row with the same name and a **smaller** id exists." }],
        },
        {
          type: "table",
          columns: ["id", "product_name"],
          rows: [["1001", "Chai"], ["1002", "Chang"], ["1003", "Aniseed Syrup"]],
          tone: "result",
          caption: `${NW} Row order of RETURNING is not guaranteed.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `CREATE TEMP TABLE shipper_clean AS
SELECT DISTINCT ON (company_name) shipper_id, company_name, phone
FROM shippers
ORDER BY company_name, shipper_id;

SELECT * FROM shipper_clean;`,
          caption: "Printed: rebuild instead of deleting, which suits very large tables with many duplicates.",
          annotations: [{ line: 4, note: "`DISTINCT ON` keeps the **first** row per name in this order: the lowest `shipper_id`." }],
        },
        {
          type: "table",
          columns: ["shipper_id", "company_name", "phone"],
          rows: [["3", "Federal Shipping", "(503) 555-9931"], ["1", "Speedy Express", "(503) 555-9831"], ["2", "United Package", "(503) 555-3199"]],
          tone: "result",
          caption: `${NW} Shippers has no duplicates, so all 3 rows are kept. The final \`SELECT *\` has no ORDER BY, so its row order is not guaranteed.`,
        },
        {
          type: "example",
          example: {
            title: "Self-join DELETE with three copies of one key",
            lang: "sql",
            setup: USERS,
            code: `DELETE FROM rd_users a
USING rd_users b
WHERE a.email = b.email
  AND a.id > b.id;
SELECT id, email, signed_up FROM rd_users ORDER BY id;`,
            run: "pglite",
            output: { kind: "table", columns: ["id", "email", "signed_up"], rows: [["1", "ana@x.com", "2024-01-05"], ["2", "bo@x.com", "2024-01-06"], ["4", "cy@x.com", "2024-02-03"]] },
            walkthrough: [
              { lines: [3, 4], md: "Id 5 matches both 1 and 3, but each row is deleted once." },
              { lines: [5, 5], md: "The lowest id per email survives." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "comparison",
          title: "Which method when",
          rowHeader: "Method",
          columns: [{ title: "Needs" }, { title: "Watch out" }],
          rows: [
            { label: "ROW_NUMBER + ctid", cells: ["nothing: works on identical rows", "PostgreSQL-only; `ctid` changes after `UPDATE` or `VACUUM FULL`: use it **inside one statement**"], verdict: "good" },
            { label: "DELETE … USING self-join", cells: ["a **unique id**", "portable in spirit; other databases use different syntax"], verdict: "good" },
            { label: "Rebuild with DISTINCT ON", cells: ["a table swap", "avoids many row deletions; best when most rows are duplicates"], verdict: "neutral" },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "5",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Deleting every row of a duplicated key",
            lang: "sql",
            setup: USERS,
            code: `DELETE FROM rd_users
WHERE email IN (SELECT email FROM rd_users GROUP BY email HAVING COUNT(*) > 1);
SELECT id, email FROM rd_users ORDER BY id;`,
            run: "pglite",
            output: { kind: "table", columns: ["id", "email"], rows: [["4", "cy@x.com"]] },
            walkthrough: [{ lines: [2, 2], md: "The `IN` list names the duplicated **keys**, so the originals go too: only Cy is left." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "A deterministic survivor: newest date, then highest id",
            lang: "sql",
            setup: USERS,
            code: `SELECT id, email, signed_up,
       ROW_NUMBER() OVER (PARTITION BY email ORDER BY signed_up DESC, id DESC) AS rn
FROM rd_users
ORDER BY email, rn;`,
            run: "pglite",
            output: { kind: "table", columns: ["id", "email", "signed_up", "rn"], rows: [["5", "ana@x.com", "2024-02-01", "1"], ["3", "ana@x.com", "2024-02-01", "2"], ["1", "ana@x.com", "2024-01-05", "3"], ["6", "bo@x.com", "2024-03-10", "1"], ["2", "bo@x.com", "2024-01-06", "2"], ["4", "cy@x.com", "2024-02-03", "1"]] },
            walkthrough: [{ lines: [2, 2], md: "Ids 3 and 5 share the newest date; `id DESC` breaks the tie, so id 5 is row 1 on every run. With `signed_up` alone, either could survive." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**`WHERE key IN (… HAVING COUNT(*) > 1)`:** removes the original too.",
            "**No deterministic `ORDER BY`** in the window: a random copy survives.",
            "**Running it outside a transaction first:** run `BEGIN`, check `RETURNING`, then `COMMIT` or `ROLLBACK`.",
            "**Using `ctid` across statements:** it is only stable within one statement.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "6",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "The window **sorts by the partition key**: an index on that key helps.",
            "Deleting many rows creates **dead tuples**: run `VACUUM` afterwards.",
            "When **most rows are duplicates**, `CREATE TABLE AS SELECT DISTINCT ON …` and a swap is usually faster than `DELETE`.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Rebuild keeping the newest row per email",
            lang: "sql",
            setup: USERS,
            code: `CREATE TABLE rd_users_clean AS
SELECT DISTINCT ON (email) id, email, signed_up
FROM rd_users
ORDER BY email, signed_up DESC, id DESC;
SELECT * FROM rd_users_clean ORDER BY id;`,
            run: "pglite",
            output: { kind: "table", columns: ["id", "email", "signed_up"], rows: [["4", "cy@x.com", "2024-02-03"], ["5", "ana@x.com", "2024-02-01"], ["6", "bo@x.com", "2024-03-10"]] },
            walkthrough: [
              { lines: [2, 4], md: "`DISTINCT ON (email)` keeps the first row of each email in this `ORDER BY`; the leading `ORDER BY` column must match it." },
              { lines: [5, 5], md: "Same survivors as the ROW_NUMBER example above." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
  ],
  takeaways: [
    "`ROW_NUMBER() OVER (PARTITION BY key ORDER BY tie-breaker)`, delete `rn > 1`.",
    "The window `ORDER BY` decides the survivor: make it unique.",
    "No id? `ctid` separates identical rows, within one statement only.",
    "With an id: `DELETE … USING` self-join, `a.id > b.id`.",
    "Many duplicates: rebuild with `DISTINCT ON` and swap.",
    "`BEGIN`, check `RETURNING`, then `COMMIT` or `ROLLBACK`.",
  ],
});
