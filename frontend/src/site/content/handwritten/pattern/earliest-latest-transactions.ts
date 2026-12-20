import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/patterns/earliest-latest-transactions.md (/patterns/earliest-latest-transactions). Converter TP2. */
const ORD =
  "DROP TABLE IF EXISTS orders CASCADE;\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, freight numeric(10,2));\nINSERT INTO orders VALUES\n  (10248, 'ALFKI', '1996-01-01', 129.69), (10339, 'ALFKI', '1997-08-08', 127.35),\n  (10341, 'ANTON', '1996-10-10', 87.32), (10250, 'ANTON', '1998-03-03', 58.63),\n  (10344, 'BLAUS', '1996-01-13', 199.24), (10253, 'BLAUS', '1998-06-06', 136.96),\n  (10347, 'BONAP', '1996-04-16', 172.85), (10304, 'BONAP', '1998-09-01', 38.37),\n  (10256, 'BONAP', '1998-09-09', 87.27), (10269, 'FOLKO', '1996-10-22', 141.14),\n  (10271, 'FOLKO', '1998-12-24', 35.32), (10332, 'VINET', '1996-01-01', 82.88);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:earliest-latest-transactions",
  sourceHash: "e144b8b31375",
  title: "Earliest and latest transactions",
  summary: "How to show each customer's first and last order side by side with MIN/MAX, FIRST_VALUE/LAST_VALUE over a full frame, or ROW_NUMBER pivoted with FILTER, and why the default frame and MIN(order_id) give wrong answers.",
  author: "TP2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP2", notes: ["Content: passed. Read side by side with patterns/earliest-latest-transactions.md; 3/3 printed code verbatim; all brief items present (problem, MIN/MAX + FIRST/LAST_VALUE + ROW_NUMBER/FILTER PostgreSQL, 12 real orders checked row by row incl. freight, gate-run outputs, frame logic, frame diagram, performance, mistakes with added default-frame/MIN(order_id) example, when to use latest-record-per-group instead). Whole-site re-run in PGlite: top rows BONAP 876, BLAUS 875, FOLKO 793, AROUT/BERGS 586 tie, ALFKI 585; 79 customers at 0; MIN(order_id) differs from the first order by date for exactly ANTON, BLAUS, BONAP; no customer has two orders on one date. Converter source issue 5 (ORDER BY days_active DESC ties) is labelled. Tie-breakers in window ORDER BY are present and explained.", "Visual: passed. Static 0 broken/long/crowded; PDF 7 pages, 0 missing headings or code lines, 0 out-of-page/overlap/blank; DOM scan 390/1280 light/dark clean. Conceptual frame diagram values (10341 default, 10250 full) match the gate runs. Limitation: no screenshot; layout judged from spec and DOM text."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: both ends of a history",
      kicker: "1",
      layout: "wide",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Problem",
          md: "For each customer, return the **first** and the **most recent** transaction: both dates, and details such as the order id or freight.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "Customer **lifetime** (first order to last order).",
            "**Cohort** analysis based on the first purchase.",
            "Comparing the **opening and closing** values of a period.",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: MIN and MAX for dates",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "example",
          example: {
            title: "First and last order date per customer",
            lang: "sql",
            setup: ORD,
            code: "SELECT customer_id,\n       MIN(order_date) AS first_order,\n       MAX(order_date) AS last_order,\n       MAX(order_date) - MIN(order_date) AS days_active,\n       COUNT(*) AS orders\nFROM orders\nGROUP BY customer_id\nORDER BY days_active DESC;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 3], md: "One pass per group; only the values, not the rows they came from." },
              { lines: [4, 4], md: "`date - date` is an **integer** number of days in PostgreSQL." },
              { lines: [8, 8], md: "No tie-breaker: customers with the same `days_active` come back in no fixed order." },
            ],
            outputNote: "Printed solution on 12 real Northwind orders of six customers (no ties here). On the whole site data BERGS and AROUT tie on 586 and 79 customers tie on 0, so their order is not fixed; add `, customer_id` to the `ORDER BY` to fix it.",
            output: {
              kind: "table",
              columns: ["customer_id", "first_order", "last_order", "days_active", "orders"],
              rows: [
                ["BONAP", "1996-04-16", "1998-09-09", "876", "3"],
                ["BLAUS", "1996-01-13", "1998-06-06", "875", "2"],
                ["FOLKO", "1996-10-22", "1998-12-24", "793", "2"],
                ["ALFKI", "1996-01-01", "1997-08-08", "585", "2"],
                ["ANTON", "1996-10-10", "1998-03-03", "509", "2"],
                ["VINET", "1996-01-01", "1996-01-01", "0", "1"],
              ],
            },
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: windows for whole rows",
      kicker: "3",
      layout: "wide",
      covers: ["Alternatives", "How it works"],
      blocks: [
        {
          type: "example",
          example: {
            title: "FIRST_VALUE and LAST_VALUE over the whole partition",
            lang: "sql",
            setup: ORD,
            code: "SELECT DISTINCT customer_id,\n       FIRST_VALUE(order_id) OVER w AS first_order_id,\n       LAST_VALUE(order_id)  OVER w AS last_order_id,\n       FIRST_VALUE(freight)  OVER w AS first_freight,\n       LAST_VALUE(freight)   OVER w AS last_freight\nFROM orders\nWINDOW w AS (PARTITION BY customer_id\n             ORDER BY order_date, order_id\n             ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)\nORDER BY customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "Every row of a customer gets the same four values; `DISTINCT` keeps one copy." },
              { lines: [8, 8], md: "`order_id` breaks ties on the same date, so first and last are deterministic." },
              { lines: [9, 9], md: "The **full frame**: without it `LAST_VALUE` returns the current row." },
            ],
            outputNote: "Printed query on the sample. ANTON's first order by date is 10341, though 10250 has the smaller id.",
            output: {
              kind: "table",
              columns: ["customer_id", "first_order_id", "last_order_id", "first_freight", "last_freight"],
              rows: [
                ["ALFKI", "10248", "10339", "129.69", "127.35"],
                ["ANTON", "10341", "10250", "87.32", "58.63"],
                ["BLAUS", "10344", "10253", "199.24", "136.96"],
                ["BONAP", "10347", "10256", "172.85", "87.27"],
                ["FOLKO", "10269", "10271", "141.14", "35.32"],
                ["VINET", "10332", "10332", "82.88", "82.88"],
              ],
            },
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Which frame LAST_VALUE sees",
            provenance: "conceptual",
            direction: "right",
            desc: "For ANTON's first row (10341), the default frame runs from the partition start to the current row, so LAST_VALUE returns 10341. With ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING the frame is the whole partition and LAST_VALUE returns 10250.",
            nodes: [
              { id: "r1", label: "10341 · 1996-10-10", sub: "current row", tone: "definition" },
              { id: "r2", label: "10250 · 1998-03-03", sub: "later row" },
              { id: "d", label: "default frame", sub: "LAST_VALUE = 10341", tone: "warning" },
              { id: "f", label: "full frame", sub: "LAST_VALUE = 10250", tone: "result" },
            ],
            edges: [
              { from: "r1", to: "d", label: "frame ends here" },
              { from: "r1", to: "f" },
              { from: "r2", to: "f", label: "included" },
            ],
            caption: "The default frame ends at the current row (and its peers). Only the full frame lets `LAST_VALUE` see the newest row. Values from the PGlite run in the mistakes section.",
          },
        },
        {
          type: "example",
          example: {
            title: "Rank both ways and pivot with FILTER",
            lang: "sql",
            setup: ORD,
            code: "WITH r AS (\n  SELECT customer_id, order_id, order_date,\n         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date, order_id) AS first_rn,\n         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC, order_id DESC) AS last_rn\n  FROM orders\n)\nSELECT customer_id,\n       MAX(order_id) FILTER (WHERE first_rn = 1) AS first_order_id,\n       MAX(order_id) FILTER (WHERE last_rn = 1)  AS last_order_id\nFROM r\nGROUP BY customer_id\nORDER BY customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 4], md: "Two numberings with opposite sorts; `order_id` breaks ties both ways." },
              { lines: [8, 9], md: "Exactly one row per customer has `first_rn = 1` (and one `last_rn = 1`), so `MAX` just picks it out." },
            ],
            outputNote: "Printed query on the sample; same ids as the window version.",
            output: {
              kind: "table",
              columns: ["customer_id", "first_order_id", "last_order_id"],
              rows: [
                ["ALFKI", "10248", "10339"],
                ["ANTON", "10341", "10250"],
                ["BLAUS", "10344", "10253"],
                ["BONAP", "10347", "10256"],
                ["FOLKO", "10269", "10271"],
                ["VINET", "10332", "10332"],
              ],
            },
          },
        },
        {
          type: "comparison",
          title: "Three ways to get both ends",
          rowHeader: "Form",
          columns: [{ title: "Returns" }, { title: "Cost" }],
          rows: [
            { label: "`MIN` / `MAX`", cells: ["Only the values themselves", "One `GROUP BY` pass: cheapest"], verdict: "good" },
            { label: "`FIRST_VALUE` / `LAST_VALUE`", cells: ["Any column of the first and last row", "One sort; needs the full frame"], verdict: "good" },
            { label: "`ROW_NUMBER` both ways + `FILTER`", cells: ["Any column, one row per customer", "Two sorts"], verdict: "neutral" },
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
            { title: "1. Group", md: "Orders are grouped (or partitioned) by `customer_id`." },
            { title: "2. MIN / MAX", md: "`MIN(order_date)` and `MAX(order_date)` scan each group once." },
            { title: "3. Subtract", md: "Date minus date returns an integer number of days in PostgreSQL." },
            { title: "4. Sort", md: "`ORDER BY days_active DESC` lists the longest-active customers first.", tone: "result" },
          ],
        },
        {
          type: "table",
          caption: "Whole site data, re-run in PGlite on `northwind.sql` (not gate-run): top of the printed solution",
          columns: ["customer_id", "days_active", "orders"],
          rows: [["BONAP", "876", "3"], ["BLAUS", "875", "2"], ["FOLKO", "793", "2"], ["BERGS / AROUT", "586 (tie)", "2"], ["ALFKI", "585", "2"]],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "5",
      tone: "warning",
      layout: "wide",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Default frame and MIN(order_id) both mislead",
            lang: "sql",
            setup: ORD,
            code: "SELECT customer_id, order_id, order_date,\n       LAST_VALUE(order_id) OVER (PARTITION BY customer_id ORDER BY order_date) AS last_default_frame,\n       MIN(order_id) OVER (PARTITION BY customer_id) AS min_order_id\nFROM orders\nWHERE customer_id IN ('ANTON', 'BLAUS')\nORDER BY customer_id, order_date;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "Default frame: `LAST_VALUE` is just the current row's id." },
              { lines: [3, 3], md: "The smallest id is the **latest** order for both customers: ids do not follow dates." },
            ],
            outputNote: "Added example (not in the source), on the sample. On the whole site data `MIN(order_id)` differs from the first order by date for 3 customers (ANTON, BLAUS, BONAP).",
            output: {
              kind: "table",
              columns: ["customer_id", "order_id", "order_date", "last_default_frame", "min_order_id"],
              rows: [
                ["ANTON", "10341", "1996-10-10", "10341", "10250"],
                ["ANTON", "10250", "1998-03-03", "10250", "10250"],
                ["BLAUS", "10344", "1996-01-13", "10344", "10253"],
                ["BLAUS", "10253", "1998-06-06", "10253", "10253"],
              ],
            },
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "`LAST_VALUE` with the default frame. It returns the current row's value.",
            "`MIN(order_id)` as \"the first order\". Ids do not have to follow dates.",
            "Mixing `MIN(order_date)` with a non-aggregated column such as `freight`. PostgreSQL rejects it; use a window instead.",
            "No tie-breaker in the window `ORDER BY`: two orders on the same date make \"first\" arbitrary.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and when to use which",
      kicker: "6",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "One `GROUP BY` pass is **cheapest**.",
            "Two windows with different sort orders need **two sorts**.",
            "An index on `(customer_id, order_date)` helps all forms.",
            "Only the latest row per customer? Use the latest-record-per-group pattern (`DISTINCT ON` or `ROW_NUMBER`).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Dates only: `MIN` / `MAX` per group.",
    "Whole rows: `FIRST_VALUE` / `LAST_VALUE` with `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.",
    "Add a tie-breaker (`order_id`) to every window `ORDER BY`.",
    "`MIN(order_id)` is not the first order.",
    "`date - date` = days as an integer.",
  ],
});
