import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/patterns/inactive-customers.md (/patterns/inactive-customers). Converter TP2. */
const CO =
  "DROP TABLE IF EXISTS orders CASCADE;\nDROP TABLE IF EXISTS customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste'), ('ANTON', 'Antonio Moreno Taquería'), ('BLAUS', 'Blauer See Delikatessen'),\n  ('BONAP', 'Bon app'''), ('FISSA', 'FISSA Fabrica Inter. Salchichas'), ('FOLKO', 'Folk och fä HB'),\n  ('PARIS', 'Paris spécialités'), ('VINET', 'Vins et alcools Chevalier');\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text REFERENCES customers, order_date date);\nINSERT INTO orders VALUES\n  (10248, 'ALFKI', '1996-01-01'), (10339, 'ALFKI', '1997-08-08'), (10341, 'ANTON', '1996-10-10'),\n  (10250, 'ANTON', '1998-03-03'), (10344, 'BLAUS', '1996-01-13'), (10253, 'BLAUS', '1998-06-06'),\n  (10347, 'BONAP', '1996-04-16'), (10304, 'BONAP', '1998-09-01'), (10256, 'BONAP', '1998-09-09'),\n  (10269, 'FOLKO', '1996-10-22'), (10271, 'FOLKO', '1998-12-24'), (10332, 'VINET', '1996-01-01');";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:inactive-customers",
  sourceHash: "57db3ce962a3",
  title: "Inactive customers",
  summary: "How to find customers with no order in the last 6 months relative to a reference date, including never-ordered customers, with MAX(order_date) after a LEFT JOIN, NOT EXISTS with a time window, or HAVING for churned customers.",
  author: "TP2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP2", notes: ["Content: passed. Read side by side with patterns/inactive-customers.md; 3/3 printed code verbatim; all brief items present (problem, LEFT JOIN+MAX / NOT EXISTS / HAVING PostgreSQL, 8 real customers and 12 real orders checked against northwind.sql, gate-run outputs, logic, classify diagram, performance, mistakes with added IS NULL / CURRENT_DATE counts and 6 months vs 180 days, comparison of which question each form answers). Whole-site re-run in PGlite: reference date 1998-12-28; solution 76 of 91 (FISSA, PARIS, VINET 1092, QUEDE, HUNGO …); NOT EXISTS 76; HAVING 74 with 5 tied last dates incl. 1997-02-14 and 1997-11-11, so the not-fixed note is right; sample cutoff 1998-06-24 keeps BONAP and FOLKO active. The CURRENT_DATE column is clock-dependent but labelled, and it is 8 for any run after 1999-06-24 (sample max 1998-12-24), so the gate stays stable.", "Visual: passed. Static 0 broken/long/crowded; PDF 8 pages, 0 missing headings or code lines, 0 out-of-page/overlap/blank; DOM scan 390/1280 light/dark clean. Decision diagram yes/no branches are correct. Limitation: no screenshot; layout judged from spec and DOM text."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: who stopped ordering?",
      kicker: "1",
      layout: "two-col",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Problem",
          md: "Find customers who have **not ordered in the last 6 months**, including customers who **never** ordered. In real systems the reference date is `CURRENT_DATE`. Northwind's orders are historical, so the examples use the latest order date in the data as \"today\" (1998-12-28 on the whole site data).",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Classify the last order",
            provenance: "conceptual",
            direction: "down",
            desc: "Each customer's last order date is compared with the cutoff, today minus 6 months. NULL (never ordered) and dates before the cutoff are inactive; dates on or after the cutoff are active.",
            nodes: [
              { id: "last", label: "MAX(order_date)", sub: "per customer" },
              { id: "q", label: "NULL or < cutoff?", shape: "diamond" },
              { id: "in", label: "inactive", sub: "incl. never ordered", tone: "warning" },
              { id: "act", label: "active", tone: "result" },
            ],
            edges: [
              { from: "last", to: "q" },
              { from: "q", to: "in", label: "yes" },
              { from: "q", to: "act", label: "no" },
            ],
            caption: "cutoff = today − `interval '6 months'`. The NULL branch must be written out: `NULL < date` is not true.",
          },
        },
        {
          type: "bullets",
          style: "check",
          items: ["**Churn** and win-back campaigns.", "Flagging **dormant** accounts.", "**Retention** reports."],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: last order date after a LEFT JOIN",
      kicker: "2",
      layout: "wide",
      covers: ["Solution", "How it works"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Inactive for 6 months or never ordered",
            lang: "sql",
            setup: CO,
            code: "WITH ref AS (\n  SELECT MAX(order_date) AS today FROM orders\n),\nlast_order AS (\n  SELECT c.customer_id, MAX(o.order_date) AS last_order_date\n  FROM customers c\n  LEFT JOIN orders o ON o.customer_id = c.customer_id\n  GROUP BY c.customer_id\n)\nSELECT l.customer_id, l.last_order_date,\n       r.today - l.last_order_date AS days_inactive\nFROM last_order l\nCROSS JOIN ref r\nWHERE l.last_order_date IS NULL\n   OR l.last_order_date < r.today - interval '6 months'\nORDER BY l.last_order_date NULLS FIRST, l.customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 3], md: "The reference date: the latest order in the data." },
              { lines: [5, 8], md: "`LEFT JOIN` keeps customers without orders; their `MAX` is NULL." },
              { lines: [11, 11], md: "`date - date` = days; NULL for never-ordered customers." },
              { lines: [14, 15], md: "Keep NULLs **and** dates before the cutoff." },
              { lines: [16, 16], md: "Never-ordered first; `customer_id` breaks ties." },
            ],
            outputNote: "Printed solution on eight real Northwind customers and their 12 orders. Here \"today\" is 1998-12-24 (FOLKO's last order) and the cutoff 1998-06-24, so BONAP and FOLKO are active. On the whole site data it returns 76 of 91 customers: FISSA and PARIS (never), then VINET (1996-01-01, 1092 days), QUEDE, HUNGO, …",
            output: {
              kind: "table",
              columns: ["customer_id", "last_order_date", "days_inactive"],
              rows: [
                ["FISSA", null, null],
                ["PARIS", null, null],
                ["VINET", "1996-01-01", "1088"],
                ["ALFKI", "1997-08-08", "503"],
                ["ANTON", "1998-03-03", "296"],
                ["BLAUS", "1998-06-06", "201"],
              ],
            },
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: NOT EXISTS and HAVING",
      kicker: "3",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "example",
          example: {
            title: "No order inside the window (NOT EXISTS)",
            lang: "sql",
            setup: CO,
            code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE NOT EXISTS (\n  SELECT 1\n  FROM orders o\n  WHERE o.customer_id = c.customer_id\n    AND o.order_date >= (SELECT MAX(order_date) FROM orders) - interval '6 months'\n)\nORDER BY c.customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 7], md: "Inactive = no order **on or after** the cutoff, whatever happened before; never-ordered customers pass automatically." },
            ],
            outputNote: "Printed query on the sample: the same six customers as the solution. On the whole site data it also returns 76.",
            output: {
              kind: "table",
              columns: ["customer_id", "company_name"],
              rows: [
                ["ALFKI", "Alfreds Futterkiste"],
                ["ANTON", "Antonio Moreno Taquería"],
                ["BLAUS", "Blauer See Delikatessen"],
                ["FISSA", "FISSA Fabrica Inter. Salchichas"],
                ["PARIS", "Paris spécialités"],
                ["VINET", "Vins et alcools Chevalier"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Previously active, now inactive (HAVING)",
            lang: "sql",
            setup: CO,
            code: "SELECT customer_id, MAX(order_date) AS last_order_date\nFROM orders\nGROUP BY customer_id\nHAVING MAX(order_date) < (SELECT MAX(order_date) FROM orders) - interval '6 months'\nORDER BY last_order_date;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 3], md: "Starts from `orders`: customers who never ordered cannot appear." },
              { lines: [5, 5], md: "Only the date is sorted: customers with the same last date have no fixed order." },
            ],
            outputNote: "Printed query on the sample: FISSA and PARIS are gone. On the whole site data it returns 74 customers, and several pairs share a last order date (e.g. 1997-02-14, 1997-11-11), so their order is not fixed.",
            output: {
              kind: "table",
              columns: ["customer_id", "last_order_date"],
              rows: [["VINET", "1996-01-01"], ["ALFKI", "1997-08-08"], ["ANTON", "1998-03-03"], ["BLAUS", "1998-06-06"]],
            },
          },
        },
        {
          type: "comparison",
          title: "Which question does each form answer?",
          rowHeader: "Form",
          columns: [{ title: "Answers" }, { title: "Never-ordered?" }, { title: "Index use" }],
          rows: [
            { label: "`LEFT JOIN` + `MAX`", cells: ["Inactive, with last date and days", "Included (NULL)", "Groups every customer"], verdict: "good" },
            { label: "`NOT EXISTS` window", cells: ["Inactive", "Included", "`(customer_id, order_date)`; stops at first recent order"], verdict: "good" },
            { label: "`HAVING MAX(…) <`", cells: ["Churned (once active)", "Excluded", "Groups orders"], verdict: "neutral" },
          ],
        },
      ],
    },
    {
      id: "walkthrough",
      heading: "Execution walkthrough",
      kicker: "4",
      covers: ["Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. ref", md: "Finds the reference date." },
            { title: "2. last_order", md: "Returns one row per customer with the last order date, NULL for FISSA and PARIS." },
            { title: "3. WHERE", md: "Keeps NULLs and dates before the cutoff." },
            { title: "4. days_inactive", md: "`date - date` gives days inactive. It is NULL for customers who never ordered." },
            { title: "5. NULLS FIRST", md: "Lists never-ordered customers first.", tone: "result" },
          ],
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
            title: "Dropping IS NULL, or using CURRENT_DATE on old data",
            lang: "sql",
            setup: CO,
            code: "WITH ref AS (SELECT MAX(order_date) AS today FROM orders),\nlast_order AS (\n  SELECT c.customer_id, MAX(o.order_date) AS last_order_date\n  FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id\n  GROUP BY c.customer_id\n)\nSELECT\n  COUNT(*) FILTER (WHERE l.last_order_date IS NULL\n                      OR l.last_order_date < r.today - interval '6 months') AS correct,\n  COUNT(*) FILTER (WHERE l.last_order_date < r.today - interval '6 months') AS without_is_null,\n  COUNT(*) FILTER (WHERE l.last_order_date IS NULL\n                      OR l.last_order_date < CURRENT_DATE - interval '6 months') AS current_date_ref\nFROM last_order l CROSS JOIN ref r;",
            run: "pglite",
            walkthrough: [
              { lines: [8, 9], md: "The solution's condition: 6 inactive customers." },
              { lines: [10, 10], md: "Without `IS NULL`: FISSA and PARIS silently vanish (4)." },
              { lines: [11, 12], md: "`CURRENT_DATE` on 1990s data: every customer is \"inactive\" (8 of 8)." },
            ],
            outputNote: "Added example (not in the source), on the sample. The `CURRENT_DATE` column depends on the clock; it is 8 for any run after mid-1999.",
            output: { kind: "table", columns: ["correct", "without_is_null", "current_date_ref"], rows: [["6", "4", "8"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Six months is not 180 days",
            lang: "sql",
            code: "SELECT DATE '1998-12-28' - interval '6 months' AS six_months_back,\n       DATE '1998-12-28' - 180 AS days_180_back;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "`date - interval` is a **timestamp**, calendar-aware." },
              { lines: [2, 2], md: "`date - integer` is a date, 180 days back: 3 days later than the month-based cutoff." },
            ],
            outputNote: "Added example: the whole-data reference date 1998-12-28.",
            output: { kind: "table", columns: ["six_months_back", "days_180_back"], rows: [["1998-06-28 00:00:00", "1998-07-01"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Forgetting `OR … IS NULL`, which silently drops customers who never ordered. `NULL < date` is not true.",
            "Using an `INNER JOIN`, with the same effect.",
            "Using `CURRENT_DATE` on historical sample data, which flags everyone.",
            "Comparing `date - 180` with \"6 months\". Month lengths vary, so `interval '6 months'` is more exact.",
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
            "An index on `orders (customer_id, order_date)` lets PostgreSQL find each customer's latest order quickly.",
            "On large tables keep a `last_order_date` column or a **materialized view**.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Inactive = last order before the cutoff **or** no order at all.",
    "`LEFT JOIN` + `MAX(order_date)`, then `IS NULL OR < cutoff`.",
    "`NOT EXISTS` with a time window answers the same question.",
    "`HAVING` from `orders` answers \"churned\" and drops never-ordered customers.",
    "Use a fixed reference date on historical data; `interval '6 months'`, not 180 days.",
  ],
});
