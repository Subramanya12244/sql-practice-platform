import { defineHandwrittenNote } from "../../../lib/dual/types";

/** The printed visual's sorted values 10, 20, 20, 20, 30, with made-up ids. */
const VISUAL = `DROP TABLE IF EXISTS t;
CREATE TABLE t (id int, v int);
INSERT INTO t VALUES (1, 10), (2, 20), (3, 20), (4, 20), (5, 30);`;

const SAMPLE = "Run in PGlite on the five labelled sample rows above (the printed visual's values), not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/window-order-by.md (/notes/window-order-by). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:window-order-by",
  sourceHash: "d0dcc17b6ae8",
  title: "ORDER BY in windows and frames",
  summary: "ORDER BY inside OVER sets the row order within each partition and defines peers (equal keys); it also switches the default frame from the whole partition to RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW, which includes peers. ROWS counts physical rows, RANGE measures value distance, GROUPS counts peer groups.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS5", notes: ["Content: passed. Printed source read side by side; all 16 headings covered (Quick revision = takeaways); 6/6 printed fences verbatim; printed visual reproduced exactly by an executed string_agg example; 4 Northwind tables re-run in PGlite on the WHOLE northwind.sql and match. Converter source issue 1 checked: the printed rows_frame window (ORDER BY order_date only) summed 10332 before 10248 (212.57 then 82.88 in display order); the caption labels it as this run's tie order and the order_id re-run gives 129.69 / 212.57 (verified). Intermediate counts (RANGE 3 at 7.75, 1 at 9.00, 4 at 9.50; GROUPS 3), freight_7d 364.69 and row 10 = 10251 152.89, EXCLUDE avg 41.02 = (455.75 - 4.50) / 11 verified; added product_name sort keys are labelled; RANGE-offset and frame-start error texts verified; 5 sample examples match; walkthrough/annotation lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean, incl. the 6-column frame transform at 390 px (0 overflow); static 0 broken/long/crowded; PDF 13 pages, 0 missing/out-of-page/overlaps/blank. Limitation: no screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: order, peers and the frame",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Window ORDER BY and frame",
          md: "**Window `ORDER BY`**: the order of rows within each partition. Rows with equal sort keys are **peers**.\n\n**Frame**: the subset of the partition visible to the function for the current row, defined with `ROWS`, `RANGE` or `GROUPS`.\n\n`ORDER BY` does two jobs: it orders rows for ranking and offset functions, and it **changes the frame** used by aggregates and `FIRST_VALUE` / `LAST_VALUE`. Most window-function bugs come from the frame.",
        },
        {
          type: "code",
          lang: "text",
          code: `sorted rows:   10   20   20   20   30
current row:             ^ (2nd 20)

ROWS   1 PRECEDING..CURRENT   ->  20 20          (2 rows)
RANGE  10 PRECEDING..CURRENT  ->  10 20 20 20    (values 10..20, all peers)
GROUPS 1 PRECEDING..CURRENT   ->  10 20 20 20    (prev group + peer group)
default RANGE UNBOUNDED..CURR ->  10 20 20 20    (peers of 20 included)`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["id", "v"], rows: [["1", "10"], ["2", "20"], ["3", "20"], ["4", "20"], ["5", "30"]], caption: "5 sample rows, values as printed" }],
          op: "string_agg(v) over four frames",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["id", "v", "rows_1", "range_10", "groups_1", "default"],
            rows: [["1", "10", "10", "10", "10", "10"], ["2", "20", "10 20", "10 20 20 20", "10 20 20 20", "10 20 20 20"], ["3", "20", "20 20", "10 20 20 20", "10 20 20 20", "10 20 20 20"], ["4", "20", "20 20", "10 20 20 20", "10 20 20 20", "10 20 20 20"], ["5", "30", "20 30", "20 20 20 30", "20 20 20 30", "10 20 20 20 30"]],
            highlightRows: [2],
            tone: "result",
          },
          caption: "Real output of the executed example below: each cell lists the values **inside the frame**. Row id 3 is the printed \"2nd 20\", and its row matches the printed visual exactly.",
        },
        {
          type: "example",
          example: {
            title: "The visual, executed: what each frame sees",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT id, v,
       string_agg(v::text, ' ') OVER (ORDER BY v, id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) AS rows_1,
       string_agg(v::text, ' ') OVER (ORDER BY v RANGE BETWEEN 10 PRECEDING AND CURRENT ROW) AS range_10,
       string_agg(v::text, ' ') OVER (ORDER BY v GROUPS BETWEEN 1 PRECEDING AND CURRENT ROW) AS groups_1,
       string_agg(v::text, ' ') OVER (ORDER BY v) AS default_frame
FROM t
ORDER BY v, id;`,
            run: "pglite",
            output: { kind: "table", columns: ["id", "v", "rows_1", "range_10", "groups_1", "default_frame"], rows: [["1", "10", "10", "10", "10", "10"], ["2", "20", "10 20", "10 20 20 20", "10 20 20 20", "10 20 20 20"], ["3", "20", "20 20", "10 20 20 20", "10 20 20 20", "10 20 20 20"], ["4", "20", "20 20", "10 20 20 20", "10 20 20 20", "10 20 20 20"], ["5", "30", "20 30", "20 20 20 30", "20 20 20 30", "10 20 20 20 30"]] },
            walkthrough: [
              { lines: [2, 2], md: "`ROWS`: the previous **physical** row and this one. `id` is an added tie-breaker so \"previous\" is fixed." },
              { lines: [3, 3], md: "`RANGE 10 PRECEDING`: every row whose value is within 10 below, **plus all peers**." },
              { lines: [4, 4], md: "`GROUPS 1 PRECEDING`: the previous **peer group** (10) and the current one (all 20s)." },
              { lines: [5, 5], md: "Default frame with `ORDER BY`: start of partition to the current row **and its peers**." },
            ],
            outputNote: SAMPLE,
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
          type: "bullets",
          style: "arrow",
          items: [
            "**Running totals, moving averages and \"last value\"** all depend on the frame: [Running total of monthly revenue](/questions/q150-running-total-of-monthly-revenue), [Three-month moving average](/questions/q151-three-month-moving-average-revenue), [First and latest product per customer](/questions/q156-first-and-latest-product-per-customer).",
            "**The default frame silently includes peers**, so ties change results.",
            "Interviewers often ask why **`LAST_VALUE` \"doesn't work\"**.",
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Which default frame applies",
            desc: "If the window has no ORDER BY, the frame is the whole partition. If it has an ORDER BY, the default frame is RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW, which includes every peer of the current row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "w", label: "OVER (...)", tone: "definition" },
              { id: "q", label: "ORDER BY given?", shape: "diamond" },
              { id: "whole", label: "whole partition", tone: "result", shape: "pill" },
              { id: "range", label: "RANGE start..current", sub: "peers included", tone: "warning", shape: "pill" },
            ],
            edges: [
              { from: "w", to: "q" },
              { from: "q", to: "whole", label: "no" },
              { from: "q", to: "range", label: "yes" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The two default frames",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT id, v,
       SUM(v) OVER () AS no_order,
       SUM(v) OVER (ORDER BY v) AS with_order
FROM t
ORDER BY v, id;`,
            run: "pglite",
            output: { kind: "table", columns: ["id", "v", "no_order", "with_order"], rows: [["1", "10", "100", "10"], ["2", "20", "100", "70"], ["3", "20", "100", "70"], ["4", "20", "100", "70"], ["5", "30", "100", "100"]] },
            walkthrough: [
              { lines: [2, 2], md: "No `ORDER BY`: every row sees the whole partition, 100." },
              { lines: [3, 3], md: "With `ORDER BY`: a running sum, but all three 20s show **70** because peers are included." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "comparison",
          title: "Frame modes",
          rowHeader: "Mode",
          columns: [{ title: "Offsets count" }, { title: "CURRENT ROW means" }],
          rows: [
            { label: "`ROWS`", cells: ["Physical rows.", "Just this row."] },
            { label: "`RANGE`", cells: ["Value distance on the single `ORDER BY` key.", "This row **and all its peers**."] },
            { label: "`GROUPS`", cells: ["Peer groups: `1 PRECEDING` = the previous set of tied rows.", "This row's peer group."] },
          ],
          note: "Bounds: `UNBOUNDED PRECEDING`, `n PRECEDING`, `CURRENT ROW`, `n FOLLOWING`, `UNBOUNDED FOLLOWING`.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Who reads the frame",
            desc: "The window ORDER BY feeds two kinds of functions. Ranking functions (ROW_NUMBER, RANK, DENSE_RANK) and offset functions (LAG, LEAD) use only the order and ignore the frame. Aggregates and FIRST_VALUE, LAST_VALUE and NTH_VALUE read the frame.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ord", label: "window ORDER BY", tone: "definition" },
              { id: "rank", label: "ranking, LAG/LEAD", sub: "frame ignored" },
              { id: "agg", label: "aggregates", sub: "FIRST/LAST/NTH_VALUE", tone: "advanced" },
              { id: "frame", label: "frame decides result", tone: "warning", shape: "pill" },
            ],
            edges: [
              { from: "ord", to: "rank", label: "order only" },
              { from: "ord", to: "agg", label: "order + frame" },
              { from: "agg", to: "frame" },
            ],
          },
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
          code: `OVER (
  [PARTITION BY ...]
  ORDER BY key [ASC|DESC] [NULLS FIRST|LAST]
  { ROWS | RANGE | GROUPS }
    BETWEEN frame_start AND frame_end
  [ EXCLUDE { CURRENT ROW | GROUP | TIES | NO OTHERS } ]
)

frame_start / frame_end:
  UNBOUNDED PRECEDING | offset PRECEDING | CURRENT ROW
  | offset FOLLOWING | UNBOUNDED FOLLOWING`,
          annotations: [
            { line: 3, note: "Order and peers inside each partition." },
            { line: 4, note: "The frame mode: how offsets are counted." },
            { line: 6, note: "Optionally drop rows from the frame (section 4)." },
          ],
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
          code: `SELECT order_id, order_date, freight,
       SUM(freight) OVER (ORDER BY order_date) AS range_default,
       SUM(freight) OVER (ORDER BY order_date
                          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS rows_frame
FROM orders
ORDER BY order_date, order_id
LIMIT 10;`,
          caption: "Simple: default frame vs `ROWS` (printed). Many orders share an `order_date`; with the default `RANGE` frame all same-day orders get the same running total.",
          annotations: [
            { line: 2, note: "Default `RANGE`: same-day orders are peers and share a total." },
            { line: 3, note: "`ROWS` ordered by `order_date` **only**: among same-day orders, which comes first is arbitrary." },
          ],
        },
        {
          type: "table",
          columns: ["order_id", "order_date", "freight", "range_default", "rows_frame"],
          rows: [["10248", "1996-01-01", "129.69", "212.57", "212.57"], ["10332", "1996-01-01", "82.88", "212.57", "82.88"], ["10308", "1996-01-05", "197.96", "410.53", "410.53"], ["10284", "1996-01-09", "166.73", "577.26", "577.26"], ["10260", "1996-01-13", "10.17", "786.67", "587.43"], ["10344", "1996-01-13", "199.24", "786.67", "786.67"], ["…", "…", "…", "…", "…"]],
          highlightRows: [0, 1],
          tone: "result",
          caption: `${NW} First 6 of 10 rows of the printed query, as PGlite returned them. On 1996-01-01 the window summed order 10332 **before** 10248, so \`rows_frame\` appears to fall from 212.57 to 82.88 in the displayed order. Adding \`order_id\` to the \`ROWS\` window gives 129.69 then 212.57 (also re-run); see Common mistakes.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT product_name, unit_price,
       COUNT(*) OVER (ORDER BY unit_price ROWS   BETWEEN 1 PRECEDING AND CURRENT ROW) AS rows_cnt,
       COUNT(*) OVER (ORDER BY unit_price RANGE  BETWEEN 1 PRECEDING AND CURRENT ROW) AS range_cnt,
       COUNT(*) OVER (ORDER BY unit_price GROUPS BETWEEN 1 PRECEDING AND CURRENT ROW) AS groups_cnt
FROM products
ORDER BY unit_price
LIMIT 10;`,
          caption: "Intermediate: `ROWS`, `RANGE` and `GROUPS` side by side on product prices, which have ties (printed).",
          annotations: [
            { line: 2, note: "`rows_cnt`: at most 2 (previous row + current)." },
            { line: 3, note: "`range_cnt`: all rows priced within 1.00 below the current price, plus peers." },
            { line: 4, note: "`groups_cnt`: current price group + previous distinct price group." },
          ],
        },
        {
          type: "table",
          columns: ["product_name", "unit_price", "rows_cnt", "range_cnt", "groups_cnt"],
          rows: [["Filo Mix", "7.00", "2", "2", "2"], ["Tourtière", "7.45", "2", "2", "2"], ["Rhönbräu Klosterbier", "7.75", "2", "3", "2"], ["Tunnbröd", "9.00", "2", "1", "2"], ["Teatime Chocolate Biscuits", "9.20", "2", "2", "2"], ["Rogede sild", "9.50", "2", "4", "3"], ["Zaanse koeken", "9.50", "2", "4", "3"]],
          highlightRows: [2, 5, 6],
          tone: "result",
          caption: `${NW} Rows 4 to 10. The two 9.50 products tie, so this re-run added \`product_name\` as a final sort key for display (no count changes). At 7.75, \`RANGE\` reaches back to 6.75: 7.00, 7.45, 7.75 = 3. At 9.50, it counts 9.00, 9.20 and both 9.50s = 4, while \`GROUPS\` counts 9.20 + both 9.50s = 3.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, order_date, freight,
       SUM(freight) OVER (ORDER BY order_date
                          RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW) AS freight_7d
FROM orders
ORDER BY order_date, order_id
LIMIT 10;`,
          caption: "Advanced: `RANGE` with an interval, freight in the 7 days up to and including each order date (printed).",
          annotations: [{ line: 3, note: "6 days back + the current day = a 7-day calendar window, however many rows it holds." }],
        },
        {
          type: "table",
          columns: ["order_id", "order_date", "freight", "freight_7d"],
          rows: [["10308", "1996-01-05", "197.96", "410.53"], ["10284", "1996-01-09", "166.73", "364.69"], ["10260", "1996-01-13", "10.17", "376.14"], ["10344", "1996-01-13", "199.24", "376.14"], ["…", "…", "…", "…"], ["10251", "1996-04-04", "48.53", "152.89"]],
          tone: "result",
          caption: `${NW} Rows 3 to 6 and 10. On 1996-01-09 the window covers 01-03 to 01-09, so it drops the two 01-01 orders: 197.96 + 166.73 = 364.69.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT product_name, category_id, unit_price,
       ROUND(AVG(unit_price) OVER (PARTITION BY category_id ORDER BY unit_price
             ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
             EXCLUDE CURRENT ROW), 2) AS avg_of_others
FROM products
ORDER BY category_id, unit_price
LIMIT 8;`,
          caption: "Advanced: `EXCLUDE CURRENT ROW`, the average price of the other products in the category (printed).",
          annotations: [
            { line: 3, note: "Whole partition..." },
            { line: 4, note: "...minus this row." },
          ],
        },
        {
          type: "table",
          columns: ["product_name", "category_id", "unit_price", "avg_of_others"],
          rows: [["Guaraná Fantástica", "1", "4.50", "41.02"], ["Rhönbräu Klosterbier", "1", "7.75", "40.73"], ["Laughing Lumberjack Lager", "1", "14.00", "40.16"], ["Sasquatch Ale", "1", "14.00", "40.16"], ["…", "…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 4 of 8 rows. Category 1 has 12 products totalling 455.75, so Guaraná's others average (455.75 − 4.50) / 11 = 41.02. Prices tie at 14.00 and 18.00 and the \`LIMIT\` cuts inside the 18.00 group, so this re-run added \`product_name\` as a final sort key.`,
        },
        {
          type: "example",
          example: {
            title: "EXCLUDE CURRENT ROW, GROUP and TIES",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT id, v,
       SUM(v) OVER (ORDER BY v ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS all_rows,
       SUM(v) OVER (ORDER BY v ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING EXCLUDE CURRENT ROW) AS ex_current,
       SUM(v) OVER (ORDER BY v ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING EXCLUDE GROUP) AS ex_group,
       SUM(v) OVER (ORDER BY v ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING EXCLUDE TIES) AS ex_ties
FROM t
ORDER BY v, id;`,
            run: "pglite",
            output: { kind: "table", columns: ["id", "v", "all_rows", "ex_current", "ex_group", "ex_ties"], rows: [["1", "10", "100", "90", "90", "100"], ["2", "20", "100", "80", "40", "60"], ["3", "20", "100", "80", "40", "60"], ["4", "20", "100", "80", "40", "60"], ["5", "30", "100", "70", "70", "100"]] },
            walkthrough: [
              { lines: [3, 3], md: "Drop only this row: 100 − 20 = 80 for each 20." },
              { lines: [4, 4], md: "Drop this row **and its peers**: 100 − 60 = 40." },
              { lines: [5, 5], md: "Drop the peers but **keep** this row: 40 + 20 = 60. With no peers (10, 30) nothing is dropped." },
            ],
            outputNote: SAMPLE,
          },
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
          type: "comparison",
          title: "PostgreSQL rules (errors checked in PGlite)",
          rowHeader: "Rule",
          columns: [{ title: "Detail" }],
          rows: [
            { label: "Since PostgreSQL 11", cells: ["`GROUPS` mode, `RANGE` with an offset, and `EXCLUDE`."] },
            { label: "`RANGE` with an offset", cells: ["Exactly **one** `ORDER BY` column of a type that supports addition (numeric, date, timestamp with interval offsets). Two columns: `RANGE with offset PRECEDING/FOLLOWING requires exactly one ORDER BY column`; a text key: `... is not supported for column type text`."] },
            { label: "Frame end before start", cells: ["An error: `BETWEEN CURRENT ROW AND 1 PRECEDING` gives `frame starting from current row cannot have preceding rows`."] },
            { label: "Shorthand", cells: ["`ROWS UNBOUNDED PRECEDING` = `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`."] },
          ],
        },
        {
          type: "comparison",
          title: "Real-world frames",
          rowHeader: "Use",
          columns: [{ title: "Frame" }],
          rows: [
            { label: "Cumulative revenue", cells: ["`ROWS UNBOUNDED PRECEDING`"] },
            { label: "Rolling 7-day or 30-day metrics on dates", cells: ["`RANGE INTERVAL`"] },
            { label: "Last N rows moving average", cells: ["`ROWS n PRECEDING`"] },
            { label: "Comparing with tied rows as a block", cells: ["`GROUPS`"] },
          ],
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
            title: "ROWS, ORDER BY order_date",
            tone: "warning",
            blocks: [{ type: "table", columns: ["order_id", "rows_frame"], rows: [["10248", "212.57"], ["10332", "82.88"]], caption: "Tie order picked by the engine." }],
          },
          right: {
            title: "ROWS, ORDER BY order_date, order_id",
            tone: "result",
            blocks: [{ type: "table", columns: ["order_id", "rows_frame"], rows: [["10248", "129.69"], ["10332", "212.57"]], caption: "Tie broken by the key." }],
          },
          verdict: "The two 1996-01-01 orders on Northwind, re-run in PGlite (section 4). Add a unique tie-breaker, or the running total depends on how the engine orders ties.",
        },
        {
          type: "example",
          example: {
            title: "LAST_VALUE with the default frame",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT id, v,
       LAST_VALUE(v) OVER (ORDER BY v) AS last_default,
       LAST_VALUE(v) OVER (ORDER BY v
                            ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_whole
FROM t
ORDER BY v, id;`,
            run: "pglite",
            output: { kind: "table", columns: ["id", "v", "last_default", "last_whole"], rows: [["1", "10", "10", "30"], ["2", "20", "20", "30"], ["3", "20", "20", "30"], ["4", "20", "20", "30"], ["5", "30", "30", "30"]] },
            walkthrough: [
              { lines: [2, 2], md: "The default frame **ends at the current row's last peer**, so each row gets its own value back." },
              { lines: [3, 4], md: "Extend the frame to `UNBOUNDED FOLLOWING` to get the real last value, 30." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Relying on the default frame for running totals** when the order key has ties. Use `ROWS` or add a unique tiebreaker.",
            "**`LAST_VALUE(x) OVER (ORDER BY y)`** returns the current row's (last peer's) value, because the frame ends at the current row.",
            "**Non-deterministic order:** `ORDER BY order_date` alone with ties makes `ROW_NUMBER` arbitrary among ties.",
            "**Expecting the window `ORDER BY` to sort the output.** Add a final `ORDER BY`.",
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
            "**`ROWS` frames are cheapest to reason about**; PostgreSQL computes sliding aggregates incrementally for many built-in aggregates when the frame start moves.",
            "**`RANGE` / `GROUPS`** require peer detection but are similar cost.",
            "**An index on `(partition_key, order_key)`** can avoid the sort.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "What is the default window frame?", "ROWS vs RANGE?", "What is GROUPS mode?", "Which functions ignore the frame?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What is the default window frame?", md: "Without `ORDER BY`: the **whole partition**. With `ORDER BY`: `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, which **includes all peers** of the current row." },
            { title: "ROWS vs RANGE?", md: "`ROWS` counts **physical rows**. `RANGE` works on **values** of the sort key; `CURRENT ROW` includes ties, and offsets are value distances like `INTERVAL '7 days'`." },
            { title: "What is GROUPS mode?", md: "Offsets count **peer groups** (sets of tied rows). `GROUPS BETWEEN 1 PRECEDING AND CURRENT ROW` covers the previous distinct key value and the current one." },
            { title: "Which functions ignore the frame?", md: "`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `PERCENT_RANK`, `CUME_DIST`, `NTILE`, `LAG` and `LEAD`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Window `ORDER BY` sets order and peers, not output order.",
    "Default frame with `ORDER BY` = `RANGE UNBOUNDED PRECEDING .. CURRENT ROW` (peers included).",
    "`ROWS` = physical rows; `RANGE` = value distance; `GROUPS` = peer groups.",
    "Use `ROWS` for running totals with ties.",
    "`LAST_VALUE` needs `... AND UNBOUNDED FOLLOWING`.",
    "`EXCLUDE`, `GROUPS`, `RANGE` offsets: PostgreSQL 11+.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
