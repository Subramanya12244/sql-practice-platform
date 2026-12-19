import { defineHandwrittenNote } from "../../../lib/dual/types";

/** The printed visual's three order dates, as one made-up customer's orders. */
const VISUAL = `CREATE TABLE orders (order_id int, customer_id text, order_date date);
INSERT INTO orders VALUES (1, 'ALFKI', '2024-01-05'), (2, 'ALFKI', '2024-02-10'), (3, 'ALFKI', '2024-03-01');`;

const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/lead.md (/notes/lead). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:lead",
  sourceHash: "fb458e11cdc2",
  title: "LEAD: look ahead to the next row",
  summary: "LEAD(expr, offset, default) is the mirror of LAG: it returns expr from the row offset rows after the current one in its ordered partition, or the default/NULL when none exists, which answers time-to-next-event questions and builds valid_from/valid_to ranges from a change log.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS5", notes: ["Content: passed. Printed source read side by side; all 14 headings covered (Quick revision = takeaways); 6/6 printed fences verbatim; 4 Northwind tables re-run in PGlite on the WHOLE northwind.sql and match (next_order_date with the 1996-01-01 tie broken by order_id, days_to_next first 4 of 10, valid_from/valid_to first 4 of 8, LEAD IS NULL list); the 5 listed last-order dates are distinct and the 6th is later, so LIMIT 5 is deterministic; sample example (LEAD vs LAG DESC on unique dates) matches; timeline values (1997-08-07, 9999-12-31) verified; annotation lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded; PDF 7 pages, 0 missing/out-of-page/overlaps/blank; LAG/LEAD diagram edges point into the current row, matching data flow. Limitation: no screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: each row reads the row after it",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "LEAD(expr [, offset [, default]])",
          md: "Returns `expr` from the row **`offset` rows after** the current row **in its partition** (default offset **1**), or `default`/**NULL** when none exists. \"How many days until this customer's next order?\" is a `LEAD` question.",
        },
        {
          type: "code",
          lang: "text",
          code: `order_date   LEAD(order_date)
2024-01-05   2024-02-10
2024-02-10   2024-03-01
2024-03-01   NULL`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_date"], rows: [["2024-01-05"], ["2024-02-10"], ["2024-03-01"]], caption: "3 sample orders" }],
          op: "LEAD(order_date) OVER (ORDER BY order_date)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["order_date", "next_date", "days_to_next"],
            rows: [["2024-01-05", "2024-02-10", "36"], ["2024-02-10", "2024-03-01", "20"], ["2024-03-01", null, null]],
            highlightCols: [1],
            tone: "result",
          },
          caption: "Real output of the executed example below. Each value slides **one row up**; the last row has no next row, so it gets NULL.",
        },
        {
          type: "example",
          example: {
            title: "The visual, executed, with LAG DESC beside it",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT order_date,
       LEAD(order_date) OVER (ORDER BY order_date) AS next_date,
       LAG(order_date)  OVER (ORDER BY order_date DESC) AS lag_desc,
       LEAD(order_date) OVER (ORDER BY order_date) - order_date AS days_to_next
FROM orders
ORDER BY order_date;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_date", "next_date", "lag_desc", "days_to_next"], rows: [["2024-01-05", "2024-02-10", "2024-02-10", "36"], ["2024-02-10", "2024-03-01", "2024-03-01", "20"], ["2024-03-01", null, null, null]] },
            walkthrough: [
              { lines: [2, 2], md: "The next order's date." },
              { lines: [3, 3], md: "`LAG` over the **reversed** order gives the same column, because the dates are unique." },
              { lines: [4, 4], md: "date − date = whole days; NULL on the last row." },
            ],
            outputNote: "Run in PGlite on the three labelled sample rows above, not on Northwind.",
          },
        },
      ],
    },
    {
      id: "why-how",
      heading: "Why it matters and how it works",
      kicker: "2",
      covers: ["Why it matters", "How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "LEAD is LAG in the other direction",
            desc: "Within an ordered partition, LAG copies the value of the row before the current row onto it, and LEAD copies the value of the row after it. LEAD(x) OVER (ORDER BY k) equals LAG(x) OVER (ORDER BY k DESC) when the keys are unique.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "prev", label: "previous row", sub: "1 row back", tone: "graphite" },
              { id: "cur", label: "current row", sub: "gets the value", tone: "definition" },
              { id: "next", label: "next row", sub: "1 row ahead", tone: "result" },
            ],
            edges: [
              { from: "prev", to: "cur", label: "LAG(x)", style: "dashed" },
              { from: "next", to: "cur", label: "LEAD(x)" },
            ],
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Time to next event**, churn detection.",
            "**Validity ranges** (`valid_from`, `valid_to`) from a change log.",
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "LEAD(expr [, offset [, default]]) OVER ([PARTITION BY p] ORDER BY k)",
          annotations: [{ line: 1, note: "Same signature as `LAG`. The frame is ignored." }],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "4",
      layout: "wide",
      covers: ["Simple examples", "Intermediate examples", "Advanced examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, order_date,
       LEAD(order_date) OVER (ORDER BY order_date, order_id) AS next_order_date
FROM orders
ORDER BY order_date, order_id
LIMIT 5;`,
          caption: "Simple (printed).",
        },
        {
          type: "table",
          columns: ["order_id", "order_date", "next_order_date"],
          rows: [["10248", "1996-01-01", "1996-01-01"], ["10332", "1996-01-01", "1996-01-05"], ["10308", "1996-01-05", "1996-01-09"], ["10284", "1996-01-09", "1996-01-13"], ["10260", "1996-01-13", "1996-01-13"]],
          tone: "result",
          caption: `${NW} Two orders share 1996-01-01, so the first one's \"next\" date is the same day; \`order_id\` decides which comes first.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT customer_id, order_id, order_date,
       LEAD(order_date) OVER w AS next_date,
       LEAD(order_date) OVER w - order_date AS days_to_next
FROM orders
WINDOW w AS (PARTITION BY customer_id ORDER BY order_date, order_id)
ORDER BY customer_id, order_date
LIMIT 10;`,
          caption: "Intermediate: days until next order per customer, with a named window (printed). Practice: [Days until next customer order](/questions/q153-days-until-next-customer-order).",
          annotations: [{ line: 5, note: "`PARTITION BY customer_id`: a customer's last order gets NULL, not another customer's date." }],
        },
        {
          type: "table",
          columns: ["customer_id", "order_id", "order_date", "next_date", "days_to_next"],
          rows: [["ALFKI", "10248", "1996-01-01", "1997-08-08", "585"], ["ALFKI", "10339", "1997-08-08", null, null], ["ANATR", "10249", "1997-02-02", "1998-09-09", "584"], ["ANATR", "10340", "1998-09-09", null, null], ["…", "…", "…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 4 of 10 rows.`,
        },
        { type: "prose", md: "**Validity ranges** for each customer's order: the period during which it was the latest order." },
        {
          type: "code",
          lang: "sql",
          code: `SELECT customer_id, order_id,
       order_date AS valid_from,
       COALESCE(LEAD(order_date) OVER (PARTITION BY customer_id ORDER BY order_date, order_id) - 1,
                DATE '9999-12-31') AS valid_to
FROM orders
ORDER BY customer_id, order_date
LIMIT 8;`,
          caption: "Advanced (printed).",
          annotations: [
            { line: 3, note: "The next order's date minus one day ends this order's period." },
            { line: 4, note: "No next order: the current row gets a far-future end date." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "ALFKI: two orders, two periods",
            desc: "Order 10248 is valid from 1996-01-01 to 1997-08-07, the day before the next order. Order 10339 is valid from 1997-08-08 to 9999-12-31 because LEAD finds no later order.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "a", label: "1996-01-01", sub: "10248 valid_from", tone: "definition" },
              { id: "b", label: "1997-08-07", sub: "10248 valid_to" },
              { id: "c", label: "1997-08-08", sub: "10339 valid_from", tone: "definition" },
              { id: "d", label: "9999-12-31", sub: "COALESCE default", tone: "result" },
            ],
            edges: [
              { from: "a", to: "b" },
              { from: "b", to: "c", label: "next day" },
              { from: "c", to: "d" },
            ],
          },
        },
        {
          type: "table",
          columns: ["customer_id", "order_id", "valid_from", "valid_to"],
          rows: [["ALFKI", "10248", "1996-01-01", "1997-08-07"], ["ALFKI", "10339", "1997-08-08", "9999-12-31"], ["ANATR", "10249", "1997-02-02", "1998-09-08"], ["ANATR", "10340", "1998-09-09", "9999-12-31"], ["…", "…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 4 of 8 rows.`,
        },
        { type: "prose", md: "**Last order per customer** via `LEAD IS NULL`: customers whose last order was followed by nothing for the rest of the dataset." },
        {
          type: "code",
          lang: "sql",
          code: `SELECT customer_id, order_id, order_date
FROM (
  SELECT customer_id, order_id, order_date,
         LEAD(order_id) OVER (PARTITION BY customer_id ORDER BY order_date, order_id) AS nxt
  FROM orders
) t
WHERE nxt IS NULL
ORDER BY order_date
LIMIT 5;`,
          caption: "Advanced (printed).",
          annotations: [
            { line: 7, note: "No next order = the customer's last order. Filter outside: `WHERE` cannot see a window function." },
            { line: 8, note: "Oldest last orders first: the customers silent the longest." },
          ],
        },
        {
          type: "table",
          columns: ["customer_id", "order_id", "order_date"],
          rows: [["VINET", "10332", "1996-01-01"], ["QUEDE", "10308", "1996-01-05"], ["HUNGO", "10284", "1996-01-09"], ["CENTC", "10260", "1996-01-13"], ["SIMOB", "10320", "1996-01-17"]],
          tone: "result",
          caption: NW,
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "5",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "bullets",
          style: "dot",
          items: ["**Date subtraction** gives integer days.", "**No `IGNORE NULLS`** in PostgreSQL 16."],
        },
        {
          type: "bullets",
          style: "arrow",
          items: ["**Next purchase interval** for retention.", "**Slowly changing dimension** end dates.", "**Next status** in an order workflow."],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "6",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "LAST_VALUE",
            tone: "warning",
            blocks: [{ type: "prose", md: "The **last row of the frame**: with the default frame that is the current row, never \"the next row\"." }],
          },
          right: {
            title: "LEAD",
            tone: "result",
            blocks: [{ type: "prose", md: "Exactly **one row ahead** (or `offset` rows) in the partition." }],
          },
          verdict: "When you mean \"the next row\", use `LEAD`.",
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Forgetting **`PARTITION BY`**, so the last order of one customer points to another customer's order.",
            "Using **`LAST_VALUE`** when you mean \"the next row\" (`LEAD`).",
            "**Ties on the order key** give arbitrary \"next\" rows.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "7",
      covers: ["Performance"],
      blocks: [{ type: "bullets", style: "check", items: ["Same as `LAG`: **one sort per window definition**."] }],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "How do you compute days until the next order per customer?", "LEAD vs LAG?", "How do you build valid_to from a change log?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How do you compute days until the next order per customer?", md: "`LEAD(order_date) OVER (PARTITION BY customer_id ORDER BY order_date) - order_date`." },
            { title: "LEAD vs LAG?", md: "`LEAD` looks **forward**, `LAG` looks **backward**; otherwise identical signatures." },
            { title: "How do you build valid_to from a change log?", md: "`LEAD(valid_from) OVER (PARTITION BY key ORDER BY valid_from)` **minus one unit**, with a **far-future default** for the current row." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`LEAD(x, n, default)` = value n rows ahead.",
    "Last row(s) return NULL/default.",
    "Frame ignored.",
    "Great for time-to-next and validity ranges.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
