import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/patterns/latest-record-per-group.md (/patterns/latest-record-per-group). Converter TP2. */
const ORD =
  "DROP TABLE IF EXISTS orders CASCADE;\nDROP TABLE IF EXISTS customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY);\nINSERT INTO customers VALUES ('ALFKI'), ('ANTON'), ('BONAP'), ('FISSA'), ('VINET');\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text REFERENCES customers, employee_id int,\n  order_date date, freight numeric(10,2));\nINSERT INTO orders VALUES\n  (10248, 'ALFKI', 1, '1996-01-01', 129.69), (10339, 'ALFKI', 2, '1997-08-08', 127.35),\n  (10341, 'ANTON', 4, '1996-10-10', 87.32), (10250, 'ANTON', 3, '1998-03-03', 58.63),\n  (10347, 'BONAP', NULL, '1996-04-16', 172.85), (10304, 'BONAP', 3, '1998-09-01', 38.37),\n  (10256, 'BONAP', 9, '1998-09-09', 87.27), (10332, 'VINET', 4, '1996-01-01', 82.88);";
const TIE = ORD + "\n-- invented row (not in Northwind): a second VINET order on the same day\nINSERT INTO orders VALUES (10999, 'VINET', 5, '1996-01-01', 15.00);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:latest-record-per-group",
  sourceHash: "6c8b38c10fcb",
  title: "Latest record per group",
  summary: "How to return the whole most recent row per group with ROW_NUMBER, PostgreSQL's DISTINCT ON or a join to MAX(date), why a tie-breaker makes the answer deterministic, and when LATERAL … LIMIT 1 is faster.",
  author: "TP2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX9", notes: ["lead: fixed Portable? cell per HTP2 [minor].", "Content: changes-requested [minor]. Read side by side with patterns/latest-record-per-group.md; 3/3 printed code verbatim; all brief items present (problem, ROW_NUMBER / DISTINCT ON / MAX join / added LEFT JOIN LATERAL PostgreSQL, 8 real orders checked row by row incl. employee and freight, invented order 10999 labelled in setup comment and outputNote and absent from northwind.sql, gate-run outputs, partition/order logic, tie-breaker diagram, performance, mistakes with both error texts, comparison). Whole-site re-run in PGlite: ROW_NUMBER and DISTINCT ON both 89 rows, 0 differences; ANTON latest 10250; MAX join 89 rows (no same-day orders); both error messages reproduced verbatim. Tie handling and unordered-output labels are right.", "[minor] alternatives / comparison \"Which form?\" row `LATERAL … LIMIT 1`, cell Portable? | wrong: \"PostgreSQL (and SQL standard)\" | right: \"`LATERAL` is standard SQL; `LIMIT` is not (standard: `FETCH FIRST 1 ROW ONLY`)\"", "Visual: passed. Static 0 broken/long/crowded; PDF 8 pages, 0 missing headings or code lines, 0 out-of-page/overlap/blank; DOM scan 390/1280 light/dark clean. Transform rn values match the gate runs; tie-breaker diagram is correct. Limitation: no screenshot; layout judged from spec and DOM text.","HX9 re-check: passed. Diff vs pre-fix copy shows only the LATERAL ... LIMIT 1 Portable? cell and the review block; text matches HTP2 right-text and is correct (LATERAL is standard SQL, LIMIT is not, FETCH FIRST 1 ROW ONLY is). Lead evidence clean; gate 64/64."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: the whole newest row",
      kicker: "1",
      layout: "wide",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Problem",
          md: "Return the **whole latest row** for each group, such as each customer's most recent order with its date, employee and freight. `MAX(order_date)` alone gives the date, not the row.",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "orders, numbered per customer",
              columns: ["customer_id", "order_id", "order_date", "rn"],
              rows: [
                ["ALFKI", "10339", "1997-08-08", "1"],
                ["ALFKI", "10248", "1996-01-01", "2"],
                ["ANTON", "10250", "1998-03-03", "1"],
                ["ANTON", "10341", "1996-10-10", "2"],
                ["BONAP", "10256", "1998-09-09", "1"],
                ["BONAP", "10304", "1998-09-01", "2"],
                ["BONAP", "10347", "1996-04-16", "3"],
                ["VINET", "10332", "1996-01-01", "1"],
              ],
              highlightRows: [0, 2, 4, 7],
            },
          ],
          op: "WHERE rn = 1",
          opLang: "sql",
          output: {
            type: "table",
            caption: "one row per customer",
            columns: ["customer_id", "order_id", "order_date"],
            rows: [["ALFKI", "10339", "1997-08-08"], ["ANTON", "10250", "1998-03-03"], ["BONAP", "10256", "1998-09-09"], ["VINET", "10332", "1996-01-01"]],
            tone: "result",
          },
          caption: "Eight real Northwind orders of four customers, numbered newest first inside each customer (values from the PGlite runs below). Row 1 is the latest.",
        },
        {
          type: "bullets",
          style: "check",
          items: ["**Current status** per entity from a history table.", "Latest order, login, price or event per customer or product."],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: ROW_NUMBER with a tie-breaker",
      kicker: "2",
      layout: "wide",
      covers: ["Solution", "How it works"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Each customer's latest order",
            lang: "sql",
            setup: ORD,
            code: "SELECT customer_id, order_id, order_date, freight\nFROM (\n  SELECT o.*,\n         ROW_NUMBER() OVER (PARTITION BY customer_id\n                            ORDER BY order_date DESC, order_id DESC) AS rn\n  FROM orders o\n) t\nWHERE rn = 1\nORDER BY customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [4, 4], md: "Number each customer's orders separately." },
              { lines: [5, 5], md: "Newest first; `order_id DESC` breaks ties on the same date, so exactly one row gets 1." },
              { lines: [8, 8], md: "Keep row 1 per customer. FISSA has no orders, so no row." },
            ],
            outputNote: "Printed solution on the sample. On the whole site data it returns 89 rows (one per customer with orders); ANTON's latest is order 10250, which has a smaller id than its earlier order 10341.",
            output: {
              kind: "table",
              columns: ["customer_id", "order_id", "order_date", "freight"],
              rows: [
                ["ALFKI", "10339", "1997-08-08", "127.35"],
                ["ANTON", "10250", "1998-03-03", "58.63"],
                ["BONAP", "10256", "1998-09-09", "87.27"],
                ["VINET", "10332", "1996-01-01", "82.88"],
              ],
            },
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: DISTINCT ON, MAX join, LATERAL",
      kicker: "3",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "example",
          example: {
            title: "DISTINCT ON (PostgreSQL)",
            lang: "sql",
            setup: ORD,
            code: "SELECT DISTINCT ON (customer_id)\n       customer_id, order_id, order_date, freight\nFROM orders\nORDER BY customer_id, order_date DESC, order_id DESC;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "Keep the **first** row of each `customer_id`…" },
              { lines: [4, 4], md: "…in this sort. The leading `ORDER BY` column must be the `DISTINCT ON` column; the rest decide which row survives." },
            ],
            outputNote: "Printed query on the sample: same rows as `ROW_NUMBER` (also on the whole site data: 89 rows, 0 differences).",
            output: {
              kind: "table",
              columns: ["customer_id", "order_id", "order_date", "freight"],
              rows: [
                ["ALFKI", "10339", "1997-08-08", "127.35"],
                ["ANTON", "10250", "1998-03-03", "58.63"],
                ["BONAP", "10256", "1998-09-09", "87.27"],
                ["VINET", "10332", "1996-01-01", "82.88"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Join to the maximum date keeps ties",
            lang: "sql",
            setup: TIE,
            code: "SELECT o.customer_id, o.order_id, o.order_date\nFROM orders o\nJOIN (\n  SELECT customer_id, MAX(order_date) AS last_date\n  FROM orders\n  GROUP BY customer_id\n) m ON m.customer_id = o.customer_id\n   AND m.last_date = o.order_date\nORDER BY o.customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [4, 6], md: "The latest date per customer." },
              { lines: [7, 8], md: "Every order on that date matches: VINET's two same-day orders both come back." },
              { lines: [9, 9], md: "Sorted only by customer: the two VINET rows have no fixed order." },
            ],
            outputNote: "Printed query on the sample plus one **invented** order 10999 (VINET, same day as 10332) to create a tie. The real Northwind data has no customer with two orders on one date, so there it returns 89 rows.",
            output: {
              kind: "table",
              columns: ["customer_id", "order_id", "order_date"],
              rows: [["ALFKI", "10339", "1997-08-08"], ["ANTON", "10250", "1998-03-03"], ["BONAP", "10256", "1998-09-09"], ["VINET", "10332", "1996-01-01"], ["VINET", "10999", "1996-01-01"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "LATERAL … LIMIT 1, keeping customers without orders",
            lang: "sql",
            setup: TIE,
            code: "SELECT c.customer_id, l.order_id, l.order_date\nFROM customers c\nLEFT JOIN LATERAL (\n  SELECT o.order_id, o.order_date\n  FROM orders o\n  WHERE o.customer_id = c.customer_id\n  ORDER BY o.order_date DESC, o.order_id DESC\n  LIMIT 1\n) l ON true\nORDER BY c.customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "`LATERAL`: the subquery runs once per customer and can see `c`." },
              { lines: [7, 8], md: "Newest first with a tie-breaker, one row. On the tie, 10999 wins because its id is larger." },
              { lines: [9, 9], md: "`LEFT JOIN … ON true` keeps FISSA with NULLs." },
            ],
            outputNote: "Added example (not in the source), same data as the tie example.",
            output: {
              kind: "table",
              columns: ["customer_id", "order_id", "order_date"],
              rows: [["ALFKI", "10339", "1997-08-08"], ["ANTON", "10250", "1998-03-03"], ["BONAP", "10256", "1998-09-09"], ["FISSA", null, null], ["VINET", "10999", "1996-01-01"]],
            },
          },
        },
        {
          type: "comparison",
          title: "Which form?",
          rowHeader: "Form",
          columns: [{ title: "Rows per group" }, { title: "Portable?" }],
          rows: [
            { label: "`ROW_NUMBER() … rn = 1`", cells: ["Exactly one (with a tie-breaker)", "Yes"], verdict: "good" },
            { label: "`DISTINCT ON`", cells: ["Exactly one; the sort decides", "PostgreSQL only"], verdict: "good" },
            { label: "Join to `MAX(date)`", cells: ["All rows tied on the latest date", "Yes"], verdict: "neutral" },
            { label: "`LATERAL … LIMIT 1`", cells: ["One; can keep empty groups", "`LATERAL` is standard SQL; `LIMIT` is not (standard: `FETCH FIRST 1 ROW ONLY`)"], verdict: "neutral" },
          ],
        },
      ],
    },
    {
      id: "walkthrough",
      heading: "Execution walkthrough",
      kicker: "4",
      layout: "two-col",
      covers: ["Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. Partition", md: "Rows are partitioned by `customer_id`." },
            { title: "2. Sort", md: "Inside each partition, rows are sorted by `order_date DESC`, then `order_id DESC` to break ties." },
            { title: "3. Number", md: "`ROW_NUMBER` assigns 1 to the newest order." },
            { title: "4. Filter", md: "The outer query keeps `rn = 1`, one row per customer who has orders.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why the tie-breaker matters",
            provenance: "conceptual",
            direction: "down",
            desc: "Two orders on the latest date. Sorting only by order_date leaves their order undefined, so either can get row number 1. Adding order_id DESC makes the larger id row 1 every time.",
            nodes: [
              { id: "t", label: "2 orders, same date", shape: "pill" },
              { id: "a", label: "ORDER BY date DESC", sub: "either can be rn 1", tone: "warning" },
              { id: "b", label: "+ order_id DESC", sub: "larger id is rn 1", tone: "result" },
            ],
            edges: [
              { from: "t", to: "a" },
              { from: "t", to: "b" },
            ],
          },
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
          type: "bullets",
          style: "cross",
          items: [
            "`SELECT customer_id, MAX(order_date), order_id … GROUP BY customer_id`. `order_id` is not grouped, so PostgreSQL rejects it (\"must appear in the GROUP BY clause or be used in an aggregate function\"), and other databases may return a random id.",
            "`DISTINCT ON` whose leading `ORDER BY` columns differ from the `DISTINCT ON` columns. PostgreSQL raises \"SELECT DISTINCT ON expressions must match initial ORDER BY expressions\".",
            "No tie-breaker, so two orders on the same date make the result **non-deterministic**.",
            "Expecting customers without orders. Start from `customers` with a `LEFT JOIN` (or `LEFT JOIN LATERAL`) if they must appear.",
          ],
        },
        {
          type: "margin",
          tone: "warning",
          md: "Both error messages were reproduced in PGlite (PostgreSQL 18) on the whole site data.",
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
            "An index on `(customer_id, order_date DESC)` helps all forms.",
            "With **many rows per group and few groups**, `LATERAL (… ORDER BY order_date DESC LIMIT 1)` per customer is the fastest option: one index probe per group.",
            "With few rows per group, one sort for `ROW_NUMBER` or `DISTINCT ON` is fine.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`ROW_NUMBER() OVER (PARTITION BY key ORDER BY date DESC, id DESC)` then `rn = 1`.",
    "`DISTINCT ON (key) … ORDER BY key, date DESC, id DESC` in PostgreSQL.",
    "Always add a unique tie-breaker.",
    "A join to `MAX(date)` returns every tied row.",
    "`LEFT JOIN LATERAL … LIMIT 1` keeps empty groups and is fast with an index.",
  ],
});
