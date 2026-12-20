import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Three made-up staff (Ben has no email, Cleo has no ticket) and four tickets (ticket 12 has no staff). */
const DESK = `DROP TABLE IF EXISTS um_tickets CASCADE;
DROP TABLE IF EXISTS um_staff CASCADE;
CREATE TABLE um_staff (staff_id int PRIMARY KEY, name text, email text);
INSERT INTO um_staff VALUES (1, 'Ada', 'ada@x.com'), (2, 'Ben', NULL), (3, 'Cleo', 'cleo@x.com');
CREATE TABLE um_tickets (ticket_id int PRIMARY KEY, staff_id int, status text);
INSERT INTO um_tickets VALUES (10, 1, 'open'), (11, 2, 'closed'), (12, NULL, 'open'), (13, 1, 'closed');`;
/** Two loads of the same codes: load A has a duplicate x; both have a NULL. */
const LOADS = `DROP TABLE IF EXISTS um_load_a CASCADE;
DROP TABLE IF EXISTS um_load_b CASCADE;
CREATE TABLE um_load_a (code text);
CREATE TABLE um_load_b (code text);
INSERT INTO um_load_a VALUES ('x'), ('x'), ('y'), (NULL);
INSERT INTO um_load_b VALUES ('y'), (NULL);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/unmatched-records.md (/patterns/unmatched-records). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:unmatched-records",
  sourceHash: "29be2bca457f",
  title: "Unmatched records",
  summary: "List rows that exist on only one side of two sets: a FULL OUTER JOIN filtered to NULL-padded keys shows both kinds of mismatch in one pass, NOT EXISTS anti-joins combined with UNION ALL handle different columns, and EXCEPT compares whole rows.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP3", notes: ["Content: passed. Re-run: order 10347 has NULL employee_id, Buchanan (5) has 0 orders; FISSA, PARIS, products 17 and 9 (91 customers, 89 with orders); EXCEPT 9 + 4 countries head/tail match; unordered outputs flagged. Note: the printed text says 'Here the right side is employees', which is wrong (employees e is the LEFT side); the sheet's caption correctly says the right side is orders. New source issue for the lead (SOURCE_ISSUES.md).", "Visual: passed. FULL JOIN row-kind flow is correct.", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: rows on only one side",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Unmatched records",
          md: "Compare two sets and list the rows that exist **on only one side**: customers with no orders and orders with no employee, or two copies of a table that should match.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Reconciling** two systems or two loads of the same data.",
            "**Orphan rows:** a foreign key value with no parent, or a parent with no children.",
            "Interview prompts: **\"in A but not in B, or in B but not in A\"**.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Customers and orders, FULL OUTER JOIN](/questions/q51-customers-and-orders-full-outer-join), [Products and categories](/questions/q52-products-and-categories-full-outer-join), [Suppliers and products](/questions/q54-suppliers-and-products-full-outer-join), [Customers and total orders](/questions/q55-customers-and-total-orders-full-outer-join), [Products never ordered](/questions/q29-products-never-ordered).",
            "Notes: [FULL OUTER JOIN](/notes/full-outer-join), [LEFT JOIN](/notes/left-join), [EXISTS / NOT EXISTS](/notes/exists-not-exists), [EXCEPT](/notes/except). Pattern: [Missing records](/patterns/missing-records).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: one FULL OUTER JOIN, keep the padded rows",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT e.employee_id,
       o.order_id,
       CASE WHEN e.employee_id IS NULL THEN 'order without employee'
            ELSE 'employee without orders' END AS issue
FROM employees e
FULL OUTER JOIN orders o ON o.employee_id = e.employee_id
WHERE e.employee_id IS NULL
   OR o.order_id IS NULL;`,
          caption: "Printed solution. The right side is orders, which include the one order with a NULL `employee_id`.",
          annotations: [
            { line: 3, note: "Label the side the row came from." },
            { line: 6, note: "Matched pairs **plus** padded rows from both sides." },
            { line: 7, note: "Test the **keys** (never NULL in a real row) to keep only padded rows." },
          ],
        },
        {
          type: "table",
          columns: ["employee_id", "order_id", "issue"],
          rows: [[null, "10347", "order without employee"], ["5", null, "employee without orders"]],
          tone: "result",
          caption: `${NW} Order 10347 has no employee; Steven Buchanan (5) has no orders. No ORDER BY, so the row order is not guaranteed.`,
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three kinds of FULL JOIN row",
            desc: "A FULL OUTER JOIN returns matched pairs, left rows padded with NULLs on the right, and right rows padded with NULLs on the left. The WHERE clause tests the key of each side for IS NULL, which removes the matched pairs and keeps the two kinds of mismatch.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "fj", label: "FULL OUTER JOIN", sub: "o.employee_id = e.id", tone: "definition" },
              { id: "pair", label: "matched pair", sub: "both keys set" },
              { id: "left", label: "employee only", sub: "order_id NULL", tone: "warning" },
              { id: "right", label: "order only", sub: "employee_id NULL", tone: "warning" },
              { id: "where", label: "WHERE key IS NULL", sub: "on either side", shape: "diamond" },
              { id: "out", label: "mismatches", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "fj", to: "pair" },
              { from: "fj", to: "left" },
              { from: "fj", to: "right" },
              { from: "pair", to: "where", label: "removed", style: "dashed" },
              { from: "left", to: "where" },
              { from: "right", to: "where" },
              { from: "where", to: "out", label: "kept" },
            ],
          },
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
          type: "steps",
          items: [
            { title: "1. Join", md: "PostgreSQL joins every order to its employee." },
            { title: "2. Orphan order", md: "The order with a NULL `employee_id` matches nobody, so it appears with **NULL employee columns**." },
            { title: "3. Idle employee", md: "Any employee with no orders appears with **NULL order columns**." },
            { title: "4. Filter", md: "`WHERE … IS NULL OR … IS NULL` removes all matched pairs." },
            { title: "5. Label", md: "`CASE` labels which side the row came from." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The solution on staff and tickets",
            lang: "sql",
            setup: DESK,
            code: `SELECT s.staff_id, t.ticket_id,
       CASE WHEN s.staff_id IS NULL THEN 'ticket without staff'
            ELSE 'staff without tickets' END AS issue
FROM um_staff s
FULL OUTER JOIN um_tickets t ON t.staff_id = s.staff_id
WHERE s.staff_id IS NULL
   OR t.ticket_id IS NULL
ORDER BY issue, s.staff_id, t.ticket_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["staff_id", "ticket_id", "issue"], rows: [["3", null, "staff without tickets"], [null, "12", "ticket without staff"]] },
            walkthrough: [
              { lines: [5, 5], md: "Tickets 10, 11, 13 match Ada or Ben; ticket 12 and Cleo are padded." },
              { lines: [6, 7], md: "Both primary keys are NOT NULL in real rows, so a NULL means padding." },
              { lines: [8, 8], md: "Added `ORDER BY` so the output order is fixed." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: anti-joins and EXCEPT",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT 'customer without orders' AS issue, c.customer_id AS id
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)
UNION ALL
SELECT 'product never ordered', p.product_id::text
FROM products p
WHERE NOT EXISTS (SELECT 1 FROM order_details od WHERE od.product_id = p.product_id);`,
          caption: "Printed: two anti-joins combined with `UNION ALL`, easier to read when the two sides need different columns.",
          annotations: [{ line: 5, note: "`::text` so both branches have the same column type." }],
        },
        {
          type: "table",
          columns: ["issue", "id"],
          rows: [["customer without orders", "FISSA"], ["customer without orders", "PARIS"], ["product never ordered", "17"], ["product never ordered", "9"]],
          tone: "result",
          caption: `${NW} 91 customers, 89 with orders. No ORDER BY, so the row order is not guaranteed.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH a AS (SELECT DISTINCT country FROM customers),
     b AS (SELECT DISTINCT country FROM suppliers)
(SELECT 'only customers' AS side, country FROM a EXCEPT SELECT 'only customers', country FROM b)
UNION ALL
(SELECT 'only suppliers', country FROM b EXCEPT SELECT 'only suppliers', country FROM a)
ORDER BY side, country;`,
          caption: "Printed: comparing two versions of a set with `EXCEPT` (symmetric difference).",
          annotations: [{ line: 3, note: "The label is part of both rows, so it does not stop the match." }],
        },
        {
          type: "table",
          columns: ["side", "country"],
          rows: [["only customers", "Argentina"], ["only customers", "Austria"], ["…", "…"], ["only customers", "Venezuela"], ["only suppliers", "Australia"], ["only suppliers", "Japan"], ["only suppliers", "Netherlands"], ["only suppliers", "Singapore"]],
          totalRows: 13,
          tone: "result",
          caption: `${NW} 9 countries only among customers, 4 only among suppliers.`,
        },
        {
          type: "example",
          example: {
            title: "EXCEPT vs FULL JOIN: duplicates and NULLs",
            lang: "sql",
            setup: LOADS,
            code: `SELECT 'EXCEPT' AS method,
       COUNT(*) AS rows_out,
       string_agg(COALESCE(code, 'NULL'), ', ' ORDER BY code) AS a_codes
FROM (SELECT code FROM um_load_a EXCEPT SELECT code FROM um_load_b) e
UNION ALL
SELECT 'FULL OUTER JOIN, b.code IS NULL',
       COUNT(*),
       string_agg(COALESCE(a.code, 'NULL'), ', ' ORDER BY a.code)
FROM um_load_a a
FULL OUTER JOIN um_load_b b ON b.code = a.code
WHERE b.code IS NULL;`,
            run: "pglite",
            output: { kind: "table", columns: ["method", "rows_out", "a_codes"], rows: [["EXCEPT", "1", "x"], ["FULL OUTER JOIN, b.code IS NULL", "4", "x, x, NULL, NULL"]] },
            walkthrough: [
              { lines: [4, 4], md: "`EXCEPT` treats the two NULLs as equal and removes the duplicate x: **one** row." },
              { lines: [10, 10], md: "`NULL = NULL` is not true, so neither NULL row matches." },
              { lines: [11, 11], md: "Testing the nullable `code` keeps both x copies, A's NULL row **and** B's padded NULL row." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "comparison",
          title: "Which one when",
          rowHeader: "Method",
          columns: [{ title: "Strength" }, { title: "Limit" }],
          rows: [
            { label: "FULL OUTER JOIN", cells: ["both sides **in one pass**", "equality join conditions only"], verdict: "good" },
            { label: "NOT EXISTS + UNION ALL", cells: ["most flexible; different columns per side", "two queries to write"], verdict: "good" },
            { label: "EXCEPT", cells: ["whole-row compare; NULLs count as equal", "removes duplicates"], verdict: "neutral" },
            { label: "NOT IN (subquery)", cells: ["short to write", "one NULL returns **no rows**"], verdict: "bad" },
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
            title: "Which column to test: a nullable column or the key",
            lang: "sql",
            setup: DESK,
            code: `SELECT s.name, s.email, t.ticket_id,
       (s.email IS NULL)     AS email_is_null,
       (s.staff_id IS NULL)  AS key_is_null
FROM um_staff s
FULL OUTER JOIN um_tickets t ON t.staff_id = s.staff_id
ORDER BY t.ticket_id NULLS LAST;`,
            run: "pglite",
            output: { kind: "table", columns: ["name", "email", "ticket_id", "email_is_null", "key_is_null"], rows: [["Ada", "ada@x.com", "10", false, false], ["Ben", null, "11", true, false], [null, null, "12", true, true], ["Ada", "ada@x.com", "13", false, false], ["Cleo", "cleo@x.com", null, false, false]] },
            walkthrough: [
              { lines: [2, 2], md: "Ben's real row has no email, so `email IS NULL` flags a **matched** pair as a mismatch." },
              { lines: [3, 3], md: "Only the padded ticket 12 has a NULL key." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "NOT IN with a NULL in the subquery",
            lang: "sql",
            setup: DESK,
            code: `SELECT 'NOT EXISTS' AS method, string_agg(s.name, ', ' ORDER BY s.name) AS idle_staff
FROM um_staff s
WHERE NOT EXISTS (SELECT 1 FROM um_tickets t WHERE t.staff_id = s.staff_id)
UNION ALL
SELECT 'NOT IN', string_agg(s.name, ', ' ORDER BY s.name)
FROM um_staff s
WHERE s.staff_id NOT IN (SELECT staff_id FROM um_tickets);`,
            run: "pglite",
            output: { kind: "table", columns: ["method", "idle_staff"], rows: [["NOT EXISTS", "Cleo"], ["NOT IN", null]] },
            walkthrough: [{ lines: [7, 7], md: "Ticket 12's NULL `staff_id` makes `3 NOT IN (1, 2, NULL, 1)` unknown: no staff survives, and `string_agg` over no rows is NULL." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "A WHERE filter on one side drops its padded rows",
            lang: "sql",
            setup: DESK,
            code: `SELECT 'filter in WHERE' AS variant, COUNT(s.staff_id) AS staff_found, string_agg(s.name, ', ' ORDER BY s.name) AS names
FROM um_staff s
FULL OUTER JOIN um_tickets t ON t.staff_id = s.staff_id
WHERE t.status = 'open' AND t.ticket_id IS NULL
UNION ALL
SELECT 'filter before the join', COUNT(s.staff_id), string_agg(s.name, ', ' ORDER BY s.name)
FROM um_staff s
FULL OUTER JOIN (SELECT * FROM um_tickets WHERE status = 'open') t ON t.staff_id = s.staff_id
WHERE t.ticket_id IS NULL;`,
            run: "pglite",
            output: { kind: "table", columns: ["variant", "staff_found", "names"], rows: [["filter in WHERE", "0", null], ["filter before the join", "2", "Ben, Cleo"]] },
            walkthrough: [
              { lines: [4, 4], md: "A padded staff row has `t.status` NULL, so `t.status = 'open'` removes it: nothing is found." },
              { lines: [8, 8], md: "Filter the tickets **first**: Ben and Cleo have no open ticket." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Testing a nullable column for `IS NULL`:** test the join key or primary key of the padded side.",
            "**`NOT IN` with a subquery that can return NULL:** one NULL makes `NOT IN` return no rows.",
            "**A `WHERE` filter on one side before the mismatch check:** drops that side's padded rows.",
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
            "PostgreSQL runs `FULL OUTER JOIN` as a **hash or merge join**, so it supports only **equality-based** (merge- or hash-joinable) join conditions.",
            "**`NOT EXISTS`** becomes a hash anti-join and is usually the **cheapest** form.",
            "**Index the foreign-key columns.**",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`FULL OUTER JOIN` + `WHERE left_key IS NULL OR right_key IS NULL`: both kinds of mismatch.",
    "Test the **key** of the padded side, never a nullable column.",
    "`NOT EXISTS` anti-joins + `UNION ALL` when the sides need different columns.",
    "`EXCEPT` compares whole rows, treats NULLs as equal, removes duplicates.",
    "Avoid `NOT IN` with a subquery that can return NULL.",
  ],
});
