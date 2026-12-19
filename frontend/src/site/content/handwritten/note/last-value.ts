import { defineHandwrittenNote } from "../../../lib/dual/types";

/** The printed visual's three ordered rows A, B, C. */
const ABC = `CREATE TABLE t (k int, v text);
INSERT INTO t VALUES (1, 'A'), (2, 'B'), (3, 'C');`;

const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";
const FULL = "ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING";

/** Handwritten counterpart of content/notes/window-functions/last-value.md (/notes/last-value). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:last-value",
  sourceHash: "fec7302a10b4",
  title: "LAST_VALUE: the classic frame trap",
  summary: "LAST_VALUE(expr) returns expr at the last row of the window frame; with ORDER BY the default frame ends at the current row and its peers, so the naive form returns the current row's value. Extend the frame to UNBOUNDED FOLLOWING, or use FIRST_VALUE with the order reversed.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS5", notes: ["Content: passed. Printed source read side by side; all 14 headings covered (Quick revision = takeaways); 7/7 printed fences verbatim; Northwind tables re-run in PGlite on the WHOLE northwind.sql and match (wrong_last vs last_order, first/latest product with product_id tie-break, reversed FIRST_VALUE = ALFKI 10339 / ANATR 10340, peer table); the peer caption correctly says which peer is last is not fixed by ORDER BY order_date alone; sample example (default vs ROWS/RANGE full frame, NTH_VALUE trap) matches; walkthrough/annotation lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded; PDF 8 pages, 0 missing/out-of-page/overlaps/blank; trap diagram edges follow the frame logic. Limitation: no screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: the frame decides what \"last\" means",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "LAST_VALUE(expr)",
          md: "Returns `expr` evaluated at the **last row of the window frame** for the current row. Written naively it returns the **current row's value** instead of the group's last value. The cause is the **default frame**.",
        },
        {
          type: "code",
          lang: "text",
          code: `rows (ordered)   default frame for row 2   fixed frame
row1  A          [row1 row2]               [row1 row2 row3]
row2  B  <- cur   LAST_VALUE = B            LAST_VALUE = C
row3  C`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["k", "v"], rows: [["1", "A"], ["2", "B"], ["3", "C"]], caption: "3 sample rows, ordered by k" }],
          op: "LAST_VALUE(v) OVER (ORDER BY k [frame])",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["k", "default_frame", "rows_full"],
            rows: [["1", "A", "C"], ["2", "B", "C"], ["3", "C", "C"]],
            highlightCols: [1],
            tone: "result",
          },
          caption: "Real output of the executed example below. Default frame: each row returns its own value. Full frame: every row returns C.",
        },
        {
          type: "example",
          example: {
            title: "The visual, executed: default frame vs full frame",
            lang: "sql",
            setup: ABC,
            code: `SELECT k, v,
       LAST_VALUE(v) OVER (ORDER BY k) AS default_frame,
       LAST_VALUE(v) OVER (ORDER BY k
           ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS rows_full,
       LAST_VALUE(v) OVER (ORDER BY k
           RANGE BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS range_full,
       NTH_VALUE(v, 2) OVER (ORDER BY k) AS nth2_default
FROM t
ORDER BY k;`,
            run: "pglite",
            output: { kind: "table", columns: ["k", "v", "default_frame", "rows_full", "range_full", "nth2_default"], rows: [["1", "A", "A", "C", "C", null], ["2", "B", "B", "C", "C", "B"], ["3", "C", "C", "C", "C", "B"]] },
            walkthrough: [
              { lines: [2, 2], md: "Default frame: the frame ends at the current row, so each row gets **its own** value." },
              { lines: [3, 4], md: "Frame extended to the partition end: every row sees **C**." },
              { lines: [5, 6], md: "The `RANGE` form of the fix gives the same answer; `ROWS` is just clearer." },
              { lines: [7, 7], md: "`NTH_VALUE` has the same trap: on row 1 the frame holds only one row, so the 2nd value is NULL." },
            ],
            outputNote: "Run in PGlite on the three labelled sample rows above, not on Northwind.",
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "Why it matters and how it works",
      kicker: "2",
      covers: ["Why it matters", "How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why the naive LAST_VALUE is wrong",
            desc: "ORDER BY in OVER without a frame clause gives the default frame RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW. That frame ends at the current row plus its peers, so LAST_VALUE returns the current row's value, or the last peer's value when there are ties. Extending the frame end to UNBOUNDED FOLLOWING makes it return the partition's last row.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "ob", label: "OVER (ORDER BY k)", sub: "no frame clause" },
              { id: "def", label: "default frame", sub: "ends at CURRENT ROW", tone: "warning" },
              { id: "cur", label: "current row's value", sub: "or last peer's", tone: "warning", shape: "pill" },
              { id: "fix", label: "frame end moved", sub: "UNBOUNDED FOLLOWING", tone: "definition" },
              { id: "last", label: "partition's last value", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "ob", to: "def" },
              { from: "def", to: "cur", label: "LAST_VALUE" },
              { from: "ob", to: "fix", label: "add frame", style: "dashed" },
              { from: "fix", to: "last", label: "LAST_VALUE" },
            ],
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `LAST_VALUE(x) OVER (PARTITION BY p ORDER BY k
                    ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)`,
          caption: "The fix (printed): extend the frame to the partition end.",
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**\"Latest product per customer\"** next to every row: see [First and latest product per customer](/questions/q156-first-and-latest-product-per-customer).",
            "Interviewers ask **\"why is LAST_VALUE wrong here?\"** to test frame knowledge.",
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
          code: `LAST_VALUE(expr) OVER ([PARTITION BY p] ORDER BY k
                       { ROWS | RANGE | GROUPS } BETWEEN ... AND UNBOUNDED FOLLOWING)`,
          annotations: [{ line: 2, note: "Any frame mode works; what matters is that the frame **ends at `UNBOUNDED FOLLOWING`**." }],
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
        { type: "prose", md: "**Broken vs fixed:**" },
        {
          type: "code",
          lang: "sql",
          code: `SELECT customer_id, order_id, order_date,
       LAST_VALUE(order_id) OVER (PARTITION BY customer_id ORDER BY order_date, order_id) AS wrong_last,
       LAST_VALUE(order_id) OVER (PARTITION BY customer_id ORDER BY order_date, order_id
                                  ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_order
FROM orders
ORDER BY customer_id, order_date
LIMIT 8;`,
          caption: "Simple (printed). `wrong_last` equals `order_id` on every row.",
          annotations: [
            { line: 2, note: "Default frame: ends at the current row." },
            { line: 4, note: "Full frame: the customer's real last order." },
          ],
        },
        {
          type: "table",
          columns: ["customer_id", "order_id", "order_date", "wrong_last", "last_order"],
          rows: [["ALFKI", "10248", "1996-01-01", "10248", "10339"], ["ALFKI", "10339", "1997-08-08", "10339", "10339"], ["ANATR", "10249", "1997-02-02", "10249", "10340"], ["ANATR", "10340", "1998-09-09", "10340", "10340"], ["…", "…", "…", "…", "…"]],
          highlightCols: [3],
          tone: "result",
          caption: `${NW} First 4 of 8 rows.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT DISTINCT o.customer_id,
       FIRST_VALUE(p.product_name) OVER w AS first_product,
       LAST_VALUE(p.product_name)  OVER w AS latest_product
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
JOIN products p ON p.product_id = od.product_id
WINDOW w AS (PARTITION BY o.customer_id
             ORDER BY o.order_date, o.order_id, p.product_id
             ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)
ORDER BY o.customer_id
LIMIT 8;`,
          caption: "Intermediate: first and latest product per customer (printed).",
          annotations: [
            { line: 9, note: "One named window with the full frame serves both functions." },
            { line: 1, note: "`DISTINCT`: every line of a customer carries the same pair." },
          ],
        },
        {
          type: "table",
          columns: ["customer_id", "first_product", "latest_product"],
          rows: [["ALFKI", "Northwoods Cranberry Sauce", "Ipoh Coffee"], ["ANATR", "Pavlova", "Tunnbröd"], ["ANTON", "Guaraná Fantástica", "Thüringer Rostbratwurst"], ["…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 3 of 8 rows.`,
        },
        { type: "prose", md: "**Advanced:** alternative without frame clauses, `FIRST_VALUE` with reversed order." },
        {
          type: "code",
          lang: "sql",
          code: `SELECT customer_id, order_id, order_date,
       FIRST_VALUE(order_id) OVER (PARTITION BY customer_id
                                   ORDER BY order_date DESC, order_id DESC) AS last_order
FROM orders
ORDER BY customer_id, order_date
LIMIT 8;`,
          caption: "Printed. Northwind re-run: the same `last_order` values as the fixed `LAST_VALUE` above (ALFKI 10339, ANATR 10340).",
          annotations: [{ line: 3, note: "Reverse the order: the last row becomes the first, and the default frame always starts there." }],
        },
        { type: "prose", md: "**The peer effect** with the default `RANGE` frame: ordering only by `order_date`, same-day orders all see the last peer." },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, order_date,
       LAST_VALUE(order_id) OVER (ORDER BY order_date) AS last_peer
FROM orders
WHERE order_date IN (SELECT order_date FROM orders GROUP BY order_date HAVING COUNT(*) > 1)
ORDER BY order_date, order_id
LIMIT 6;`,
          caption: "Printed.",
          annotations: [{ line: 4, note: "Keep only dates shared by 2+ orders, so every row has peers." }],
        },
        {
          type: "table",
          columns: ["order_id", "order_date", "last_peer"],
          rows: [["10248", "1996-01-01", "10332"], ["10332", "1996-01-01", "10332"], ["10260", "1996-01-13", "10344"], ["10344", "1996-01-13", "10344"], ["10251", "1996-04-04", "10335"], ["10335", "1996-04-04", "10335"]],
          highlightRows: [0, 2, 4],
          tone: "result",
          caption: `${NW} Both orders of a day get the same \`last_peer\`: the frame ends at the **last peer**, not at the current row. Which peer is \"last\" is not fixed by \`ORDER BY order_date\` alone.`,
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
          items: [
            "Frame end **`UNBOUNDED FOLLOWING`** works in `ROWS`, `RANGE` and `GROUPS` modes.",
            "**`NTH_VALUE(x, n)`** has the same frame trap (see `nth2_default` in section 1).",
            "**No `IGNORE NULLS`** in PostgreSQL 16.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: ["**Closing price** of the day on each tick row.", "**Current status** of an entity on every history row.", "**Latest plan** per subscriber."],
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
            title: "Default frame",
            tone: "warning",
            blocks: [{ type: "code", lang: "sql", code: "LAST_VALUE(x) OVER (ORDER BY k)" }],
          },
          right: {
            title: "Frame to the end",
            tone: "result",
            blocks: [{ type: "prose", md: `\`LAST_VALUE(x) OVER (ORDER BY k ${FULL})\`` }],
          },
          verdict: "The default frame is **the main bug**. Fixing with `RANGE ... UNBOUNDED FOLLOWING` is correct too; `ROWS` is just clearer.",
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Using the **default frame** (the main bug).",
            "**Ties in the order key** make \"last\" arbitrary: add a tie-breaker.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "7",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "A frame to **`UNBOUNDED FOLLOWING`** is cheap for `LAST_VALUE`.",
            "**Reversed `FIRST_VALUE`** or **`ROW_NUMBER` + filter** are equally valid.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "Why does LAST_VALUE return the current row's value?", "How do you fix it?", "Which other function has the same issue?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why does LAST_VALUE return the current row's value?", md: "The default frame with `ORDER BY` **ends at the current row** (`RANGE ... CURRENT ROW`), so the last row of the frame is the current row or its last peer." },
            { title: "How do you fix it?", md: "Add **`ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`**, or use **`FIRST_VALUE` with descending order**." },
            { title: "Which other function has the same issue?", md: "**`NTH_VALUE`**, and **any aggregate** when you expect a whole-partition result but include `ORDER BY`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Default frame ends at current row: naive `LAST_VALUE` is wrong.",
    "Fix: `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.",
    "Or `FIRST_VALUE` with `ORDER BY ... DESC`.",
    "Ties: default `RANGE` returns the last peer.",
    "Same trap for `NTH_VALUE`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
