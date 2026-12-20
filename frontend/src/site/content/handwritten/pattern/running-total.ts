import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Six made-up transactions on two accounts; account A has two on 2024-03-02 (a tie on the date). */
const TX = `DROP TABLE IF EXISTS rt_tx CASCADE;
CREATE TABLE rt_tx (tx_id int PRIMARY KEY, account text, tx_date date, amount numeric(8,2));
INSERT INTO rt_tx VALUES
  (1, 'A', '2024-03-01', 100), (2, 'B', '2024-03-01', 50),
  (3, 'A', '2024-03-02', -30), (4, 'A', '2024-03-02', 20),
  (5, 'B', '2024-03-04', -10), (6, 'A', '2024-03-05', 40);`;
/** Five made-up customers' revenue, total 1000. */
const CUST = `DROP TABLE IF EXISTS rt_customers CASCADE;
CREATE TABLE rt_customers (customer text PRIMARY KEY, revenue numeric);
INSERT INTO rt_customers VALUES ('Ace', 500), ('Bolt', 250), ('Cove', 120), ('Dune', 80), ('Echo', 50);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/running-total.md (/patterns/running-total). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:running-total",
  sourceHash: "f02e2dbe962b",
  title: "Running total",
  summary: "Add each row's value to the total of all previous rows with SUM(x) OVER (ORDER BY k ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), PARTITION BY to restart per group, and a unique order key so ties do not jump together.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP3", notes: ["Content: passed. Re-run: head/tail match; 138319.80 = SUM over all order_details (also via the orders join); per-customer LIMIT 20 head matches; correlated form head/tail match, and order 10339 is dated 1997-08-08. No ORDER BY, default RANGE and ROWS on tied dates are correct.", "Visual: passed. Frame-end flow; the 'no ORDER BY' node has only an outgoing edge, as a side case (converter point checked).", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: everything so far",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Running total",
          md: "Add each row's value to the **total of all previous rows**, for example cumulative monthly revenue.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Year-to-date** or cumulative revenue.",
            "**Account balances** from a list of transactions.",
            "**Pareto analysis**: the share of revenue reached by the top customers.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Running total of monthly revenue](/questions/q150-running-total-of-monthly-revenue), [First-order month cohort size](/questions/q168-first-order-month-cohort-size), [Customer share of total revenue](/questions/q154-customer-share-of-total-revenue).",
            "Notes: [Running totals](/notes/running-totals), [Window ORDER BY](/notes/window-order-by), [PARTITION BY](/notes/partition-by), [SUM](/notes/sum). Pattern: [Moving average](/patterns/moving-average).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: SUM over an explicit ROWS frame",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `WITH monthly AS (
  SELECT date_trunc('month', o.order_date)::date AS month,
         SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY 1
)
SELECT month,
       ROUND(revenue::numeric, 2) AS revenue,
       ROUND(SUM(revenue) OVER (ORDER BY month
                                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)::numeric, 2) AS running_total
FROM monthly
ORDER BY month;`,
          caption: "Printed solution.",
          annotations: [
            { line: 2, note: "One revenue row per month first." },
            { line: 10, note: "Sort months; the frame starts at the first month." },
            { line: 11, note: "…and ends at the current row." },
          ],
        },
        {
          type: "table",
          columns: ["month", "revenue", "running_total"],
          rows: [["1996-01-01", "5217.41", "5217.41"], ["1996-04-01", "18574.06", "23791.47"], ["1996-07-01", "19336.35", "43127.82"], ["1996-10-01", "9197.44", "52325.26"], ["…", "…", "…"], ["1998-12-01", "18476.96", "138319.80"]],
          totalRows: 12,
          tone: "result",
          caption: `${NW} First 4 and last of 12 rows. The last running total, 138319.80, equals the total revenue of all order lines (checked separately).`,
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where the frame ends",
            desc: "Rows are sorted by the window ORDER BY. The frame starts at the first row of the partition. With ROWS it ends at the current row, so each row adds exactly one value. With the default RANGE frame it ends after the current row's peers (rows with the same sort value), so tied rows share one total. Without ORDER BY the frame is the whole partition, so every row shows the grand total.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "sort", label: "1. ORDER BY in OVER", tone: "definition" },
              { id: "end", label: "2. frame end?", sub: "start = first row", shape: "diamond" },
              { id: "rows", label: "ROWS", sub: "current row", tone: "result" },
              { id: "range", label: "RANGE (default)", sub: "current row + peers", tone: "warning" },
              { id: "none", label: "no ORDER BY", sub: "whole partition", tone: "warning" },
              { id: "sum", label: "3. SUM the frame", shape: "pill" },
            ],
            edges: [
              { from: "sort", to: "end" },
              { from: "end", to: "rows", label: "ROWS" },
              { from: "end", to: "range", label: "default" },
              { from: "rows", to: "sum" },
              { from: "range", to: "sum" },
              { from: "none", to: "sum", style: "dashed", label: "grand total" },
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
            { title: "1. One row per month", md: "`monthly` reduces order lines to one revenue row per month." },
            { title: "2. Sort", md: "The window sorts months in ascending order." },
            { title: "3. Sum the frame", md: "For each month, `SUM` covers every month from the first up to this one." },
            { title: "4. Last row", md: "The last running total equals **total revenue**." },
          ],
        },
        {
          type: "callout",
          tone: "warning",
          title: "Default frame",
          md: "Without an explicit frame, `ORDER BY` in `OVER` means `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, which includes **every peer row with the same sort value**. `ROWS` counts physical rows, so ties do not jump together.",
        },
        {
          type: "example",
          example: {
            title: "No ORDER BY, default RANGE and ROWS on tied dates",
            lang: "sql",
            setup: TX,
            code: `SELECT tx_id, tx_date, amount,
       SUM(amount) OVER () AS no_order_by,
       SUM(amount) OVER (ORDER BY tx_date) AS default_range,
       SUM(amount) OVER (ORDER BY tx_date, tx_id
                         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS rows_frame
FROM rt_tx
WHERE account = 'A'
ORDER BY tx_date, tx_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["tx_id", "tx_date", "amount", "no_order_by", "default_range", "rows_frame"], rows: [["1", "2024-03-01", "100.00", "130.00", "100.00", "100.00"], ["3", "2024-03-02", "-30.00", "130.00", "90.00", "70.00"], ["4", "2024-03-02", "20.00", "130.00", "90.00", "90.00"], ["6", "2024-03-05", "40.00", "130.00", "130.00", "130.00"]] },
            walkthrough: [
              { lines: [2, 2], md: "No `ORDER BY`: every row shows the grand total, **130**." },
              { lines: [3, 3], md: "Default `RANGE`: transactions 3 and 4 share a date, so both show **90**." },
              { lines: [4, 5], md: "`ROWS` with `tx_id` as tie-breaker: 70, then 90." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: per-group totals and a correlated subquery",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT customer_id, order_id, order_date, freight,
       SUM(freight) OVER (PARTITION BY customer_id
                          ORDER BY order_date, order_id) AS running_freight
FROM orders
ORDER BY customer_id, order_date, order_id
LIMIT 20;`,
          caption: "Printed: restart the total for each group with `PARTITION BY` (freight per customer).",
          annotations: [
            { line: 2, note: "A new total starts for each customer." },
            { line: 3, note: "`order_id` makes the key unique, so the default `RANGE` frame has no peers here." },
          ],
        },
        {
          type: "table",
          columns: ["customer_id", "order_id", "order_date", "freight", "running_freight"],
          rows: [["ALFKI", "10248", "1996-01-01", "129.69", "129.69"], ["ALFKI", "10339", "1997-08-08", "127.35", "257.04"], ["ANATR", "10249", "1997-02-02", "9.88", "9.88"], ["ANATR", "10340", "1998-09-09", "159.46", "169.34"], ["ANTON", "10341", "1996-10-10", "87.32", "87.32"], ["ANTON", "10250", "1998-03-03", "58.63", "145.95"], ["…", "…", "…", "…", "…"]],
          totalRows: 20,
          tone: "result",
          caption: `${NW} First 6 of 20 rows. Each customer starts again from its own first order.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT o.order_id, o.freight,
       (SELECT SUM(o2.freight) FROM orders o2 WHERE o2.order_id <= o.order_id) AS running_freight
FROM orders o
ORDER BY o.order_id
LIMIT 10;`,
          caption: "Printed: correlated subquery, for engines without window functions.",
          annotations: [{ line: 2, note: "Re-reads every earlier row for **each** row: O(n²)." }],
        },
        {
          type: "table",
          columns: ["order_id", "freight", "running_freight"],
          rows: [["10248", "129.69", "129.69"], ["10249", "9.88", "139.57"], ["10250", "58.63", "198.20"], ["10251", "48.53", "246.73"], ["…", "…", "…"], ["10257", "10.81", "831.31"]],
          totalRows: 10,
          tone: "result",
          caption: `${NW} First 4 and last of 10 rows. This runs in \`order_id\` order; on this site order ids do not follow order dates (10339 is dated 1997-08-08), so it is not a chronological total.`,
        },
        {
          type: "example",
          example: {
            title: "Account balances: PARTITION BY account",
            lang: "sql",
            setup: TX,
            code: `SELECT account, tx_id, tx_date, amount,
       SUM(amount) OVER (PARTITION BY account
                         ORDER BY tx_date, tx_id
                         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS balance
FROM rt_tx
ORDER BY account, tx_date, tx_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["account", "tx_id", "tx_date", "amount", "balance"], rows: [["A", "1", "2024-03-01", "100.00", "100.00"], ["A", "3", "2024-03-02", "-30.00", "70.00"], ["A", "4", "2024-03-02", "20.00", "90.00"], ["A", "6", "2024-03-05", "40.00", "130.00"], ["B", "2", "2024-03-01", "50.00", "50.00"], ["B", "5", "2024-03-04", "-10.00", "40.00"]] },
            walkthrough: [
              { lines: [2, 2], md: "Account B starts again at 50, not at A's total." },
              { lines: [3, 4], md: "Date plus a unique id: a deterministic order and one row per step." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Pareto: cumulative share of revenue (added)",
            lang: "sql",
            setup: CUST,
            code: `SELECT customer, revenue,
       SUM(revenue) OVER (ORDER BY revenue DESC, customer
                          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,
       ROUND(100 * SUM(revenue) OVER (ORDER BY revenue DESC, customer
                                      ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
             / SUM(revenue) OVER (), 1) AS cum_pct
FROM rt_customers
ORDER BY revenue DESC, customer;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer", "revenue", "running", "cum_pct"], rows: [["Ace", "500", "500", "50.0"], ["Bolt", "250", "750", "75.0"], ["Cove", "120", "870", "87.0"], ["Dune", "80", "950", "95.0"], ["Echo", "50", "1000", "100.0"]] },
            walkthrough: [
              { lines: [2, 3], md: "Largest customers first; the running total grows down the list." },
              { lines: [6, 6], md: "`SUM(revenue) OVER ()` is the grand total (1000): the top 2 customers reach **75%**." },
            ],
            outputNote: SAMPLE,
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
            "**Leaving out `ORDER BY` in `OVER`:** every row shows the grand total (section 3 example).",
            "**Default `RANGE` frame with duplicate sort keys:** tied rows all get the same, larger total.",
            "**Non-unique order key without a tie-breaker:** the running order is not deterministic.",
            "**Correlated subquery** on big tables: correct but O(n²).",
          ],
        },
        {
          type: "comparison",
          title: "Frame choices on tied dates (section 3 output)",
          rowHeader: "OVER (...)",
          columns: [{ title: "Tx 3 (-30)" }, { title: "Tx 4 (+20)" }],
          rows: [
            { label: "()", cells: ["130", "130"], verdict: "bad" },
            { label: "(ORDER BY tx_date)", cells: ["90", "90"], verdict: "bad" },
            { label: "(ORDER BY tx_date, tx_id ROWS …)", cells: ["70", "90"], verdict: "good" },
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
            "**One sort per distinct window definition**; the sum then grows in one pass.",
            "Reuse a **named `WINDOW`** when several columns share one.",
            "**Aggregate to months first** to keep the window input small.",
            "The window form reads the data **once**; the correlated form is O(n²).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`SUM(x) OVER (ORDER BY k ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)`.",
    "`PARTITION BY` restarts the total per group.",
    "Default `RANGE` frame: tied rows share one total. Use `ROWS` and a unique key.",
    "No `ORDER BY` in `OVER` = grand total on every row.",
    "Aggregate first; the last running total = the grand total.",
  ],
});
