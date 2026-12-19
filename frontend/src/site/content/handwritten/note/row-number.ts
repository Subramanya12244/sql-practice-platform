import { defineHandwrittenNote } from "../../../lib/dual/types";

/** The printed visual's three orders of customer A (two on 2025-03-01), with made-up order ids. */
const VISUAL = `DROP TABLE IF EXISTS orders;
CREATE TABLE orders (order_id int, customer_id text, order_date date);
INSERT INTO orders VALUES (1, 'A', '2025-01-10'), (2, 'A', '2025-03-01'), (3, 'A', '2025-03-01');`;
/** The same three orders plus two for customer B. */
const TWO_CUSTOMERS = `DROP TABLE IF EXISTS orders;
CREATE TABLE orders (order_id int, customer_id text, order_date date);
INSERT INTO orders VALUES (1, 'A', '2025-01-10'), (2, 'A', '2025-03-01'), (3, 'A', '2025-03-01'), (4, 'B', '2025-02-05'), (5, 'B', '2025-01-20');`;
/** Made-up event log with exact duplicates and no key. */
const DUPES = `DROP TABLE IF EXISTS events;
CREATE TABLE events (user_id int, event text, ts date);
INSERT INTO events VALUES (1, 'login', '2025-01-01'), (1, 'login', '2025-01-01'), (1, 'login', '2025-01-01'), (2, 'click', '2025-01-02'), (2, 'click', '2025-01-02');`;

const SAMPLE = "Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/row-number.md (/notes/row-number). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:row-number",
  sourceHash: "1c604b454db6",
  title: "ROW_NUMBER: exactly one number per row",
  summary: "ROW_NUMBER() numbers the rows of each partition 1, 2, 3... in the window order and never repeats a number, even for ties (tied rows get an arbitrary order unless a unique tie-breaker is added), so it is the tool for exactly one row per group: latest per group, deduplication and pagination.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX8", notes: ["lead: fixed: two row-order captions per HTS5 [minor].", "Content: changes-requested [minor], 2 row-order captions (rows not ordered by the query are shown without saying so). (1) examples / duplicate-like rows Northwind table caption (row-number.ts:229) | \"First 4 of 22 rows. London alone contributes 5 (rn 2 to 6).\" | \"First 4 of 22 rows. London alone contributes 5 (rn 2 to 6). The printed `ORDER BY country, city` does not order rows of the same city, so OCEAN/RANCH (and QUEDE/RICAR) may list in either order; add `rn` as a final sort key for a fixed listing.\" (2) examples / DELETE ... RETURNING table caption (row-number.ts:254) | \"Run inside `BEGIN` … `ROLLBACK` so the data stays intact: 25 orders have 4 lines, and each loses its 4th line by `product_id` (25 of 250 rows).\" | \"Run inside `BEGIN` … `ROLLBACK` so the data stays intact: 25 orders have 4 lines, and each loses its 4th line by `product_id` (25 of 250 rows). `RETURNING` rows have no guaranteed order; these are in the order PGlite returned them.\"","Otherwise correct: all 14 headings covered, 6/6 printed fences verbatim, printed Markdown-table visual redrawn as a transform and confirmed by an example with a labelled order_id tie-break; 5 Northwind tables re-run in PGlite on the WHOLE northwind.sql and match; '10 prices shared by 2 to 4 products', London rn 2-6 (5 rows), 22 dup rows, 25 orders with 4 lines (orders have 1-4 lines, 25 each), DELETE 25 rows 10251..10347, DISTINCT ON latest orders verified; pagination annotation correctly says the outer query has no ORDER BY; 3 sample examples match; walkthrough lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded; PDF 11 pages, 0 missing/out-of-page/overlaps/blank; tie diamond has labelled yes/no edges. Limitation: no screenshots.","HX8 re-check: diff vs pre-fix = two captions (lines 229, 254) plus review block; both match HTS5 text verbatim. PGlite: OCEAN/RANCH both Argentina/Buenos Aires, QUEDE/RICAR both Brazil/Rio de Janeiro, so same-city pairs; DELETE ... RETURNING order statement is a hedge, true by SQL semantics. fix-static/fix-pdf clean (11 pages). Gate 34/34 passed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a unique position in the window",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "ROW_NUMBER() OVER ([PARTITION BY ...] ORDER BY ...)",
          md: "Returns the **position of the current row within its partition**, starting at 1. It **never repeats** a number: **ties get different numbers in an unspecified order**. That makes it the right tool when you need **exactly one** row per group.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["customer", "order_date"], rows: [["A", "2025-03-01"], ["A", "2025-03-01"], ["A", "2025-01-10"]], caption: "Customer A's 3 orders, as in the printed visual" }],
          op: "ROW_NUMBER / RANK / DENSE_RANK OVER (ORDER BY order_date DESC)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["customer", "order_date", "ROW_NUMBER", "RANK", "DENSE_RANK"],
            rows: [["A", "2025-03-01", "1", "1", "1"], ["A", "2025-03-01", "2", "1", "1"], ["A", "2025-01-10", "3", "3", "2"]],
            highlightCols: [2],
            tone: "result",
          },
          caption: "The printed note's visual explanation (a table), confirmed by the executed example below. The two orders on 2025-03-01 tie, yet `ROW_NUMBER` gives them **1 and 2**.",
        },
        {
          type: "example",
          example: {
            title: "The visual, executed",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT customer_id, order_date, order_id,
       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC, order_id) AS row_number,
       RANK()       OVER (PARTITION BY customer_id ORDER BY order_date DESC) AS rank,
       DENSE_RANK() OVER (PARTITION BY customer_id ORDER BY order_date DESC) AS dense_rank
FROM orders
ORDER BY order_date DESC, order_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "order_date", "order_id", "row_number", "rank", "dense_rank"], rows: [["A", "2025-03-01", "2", "1", "1", "1"], ["A", "2025-03-01", "3", "2", "1", "1"], ["A", "2025-01-10", "1", "3", "3", "2"]] },
            walkthrough: [
              { lines: [2, 2], md: "`order_id` is an **added** tie-breaker: without it, which March order gets 1 is arbitrary." },
              { lines: [3, 4], md: "For contrast: both March orders share rank 1; `RANK` then skips to 3, `DENSE_RANK` continues with 2." },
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
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How ROW_NUMBER numbers rows",
            desc: "Rows are partitioned, then each partition is sorted by the window ORDER BY. Rows are numbered 1 to n; the frame is ignored. If the sort key has ties, which tied row gets the lower number is arbitrary unless a unique tie-breaker is part of the ORDER BY.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "part", label: "1. partition rows", tone: "definition" },
              { id: "sort", label: "2. sort each", sub: "window ORDER BY" },
              { id: "tie", label: "ties in the key?", shape: "diamond" },
              { id: "num", label: "3. number 1..n", sub: "frame ignored", tone: "result" },
              { id: "brk", label: "add a tie-breaker", sub: "else order arbitrary", tone: "warning" },
            ],
            edges: [
              { from: "part", to: "sort" },
              { from: "sort", to: "tie" },
              { from: "tie", to: "num", label: "no" },
              { from: "tie", to: "brk", label: "yes" },
              { from: "brk", to: "num" },
            ],
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Latest / first record per group**: [Latest order per customer](/questions/q147-latest-order-per-customer).",
            "**Removing duplicates** while keeping one copy.",
            "**Stable pagination** and sampling.",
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
          code: "ROW_NUMBER() OVER ([PARTITION BY p] ORDER BY k [, tiebreaker])",
          annotations: [{ line: 1, note: "No argument. A **unique** tie-breaker (usually the key) makes the numbering repeatable." }],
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
          code: `SELECT product_name, unit_price,
       ROW_NUMBER() OVER (ORDER BY unit_price DESC, product_id) AS rn
FROM products
ORDER BY rn
LIMIT 5;`,
          caption: "Simple (printed).",
          annotations: [{ line: 2, note: "`product_id` is the tie-breaker: Northwind has 10 prices shared by 2 to 4 products (four at 18.00)." }],
        },
        {
          type: "table",
          columns: ["product_name", "unit_price", "rn"],
          rows: [["Côte de Blaye", "263.50", "1"], ["Thüringer Rostbratwurst", "123.79", "2"], ["Mishi Kobe Niku", "97.00", "3"], ["Sir Rodney's Marmalade", "81.00", "4"], ["Carnarvon Tigers", "62.50", "5"]],
          tone: "result",
          caption: NW,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH ranked AS (
  SELECT order_id, customer_id, order_date,
         ROW_NUMBER() OVER (PARTITION BY customer_id
                            ORDER BY order_date DESC, order_id DESC) AS rn
  FROM orders
)
SELECT customer_id, order_id, order_date
FROM ranked
WHERE rn = 1
ORDER BY customer_id
LIMIT 10;`,
          caption: "Intermediate: latest order per customer (printed). Practice: [Latest order per customer](/questions/q147-latest-order-per-customer).",
          annotations: [
            { line: 4, note: "Newest first; `order_id DESC` decides between two orders on the same day." },
            { line: 9, note: "Filter in the **outer** query: exactly one row per customer." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Latest row per group in two steps",
            desc: "The CTE numbers each customer's orders newest first. The outer query keeps only row number 1, which is exactly one order per customer, the latest one.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "o", label: "orders", shape: "db" },
              { id: "cte", label: "CTE ranked", sub: "rn per customer", tone: "definition" },
              { id: "f", label: "WHERE rn = 1", shape: "diamond" },
              { id: "out", label: "1 row per customer", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "o", to: "cte", label: "newest first" },
              { from: "cte", to: "f" },
              { from: "f", to: "out", label: "keep" },
            ],
          },
        },
        {
          type: "table",
          columns: ["customer_id", "order_id", "order_date"],
          rows: [["ALFKI", "10339", "1997-08-08"], ["ANATR", "10340", "1998-09-09"], ["ANTON", "10250", "1998-03-03"], ["AROUT", "10342", "1997-11-11"], ["…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 4 of 10 rows. ALFKI has two orders; only the later one (1997-08-08) is kept.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH d AS (
  SELECT customer_id, country, city,
         ROW_NUMBER() OVER (PARTITION BY country, city ORDER BY customer_id) AS rn
  FROM customers
)
SELECT customer_id, country, city, rn
FROM d
WHERE rn > 1
ORDER BY country, city;`,
          caption: "Advanced: duplicate-like rows, customers sharing a country and city, keeping the first one by id (printed).",
          annotations: [{ line: 8, note: "`rn > 1` lists every row **after** the first in its city: the copies." }],
        },
        {
          type: "table",
          columns: ["customer_id", "country", "city", "rn"],
          rows: [["OCEAN", "Argentina", "Buenos Aires", "2"], ["RANCH", "Argentina", "Buenos Aires", "3"], ["QUEDE", "Brazil", "Rio de Janeiro", "2"], ["RICAR", "Brazil", "Rio de Janeiro", "3"], ["…", "…", "…", "…"]],
          totalRows: 22,
          tone: "result",
          caption: `${NW} First 4 of 22 rows. London alone contributes 5 (rn 2 to 6). The printed \`ORDER BY country, city\` does not order rows of the same city, so OCEAN/RANCH (and QUEDE/RICAR) may list in either order; add \`rn\` as a final sort key for a fixed listing.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `DELETE FROM order_details od
USING (
  SELECT ctid,
         ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY product_id) AS rn
  FROM order_details
) d
WHERE od.ctid = d.ctid AND d.rn > 3
RETURNING od.order_id, od.product_id;`,
          caption: "Advanced: keep at most 3 lines per order and delete the rest, the same shape as dedup with `rn > 1` (printed).",
          annotations: [
            { line: 4, note: "Number each order's lines by `product_id`." },
            { line: 7, note: "Join back on `ctid` (the physical row id): no key needed." },
          ],
        },
        {
          type: "table",
          columns: ["order_id", "product_id"],
          rows: [["10251", "32"], ["10255", "36"], ["10259", "40"], ["…", "…"], ["10347", "51"]],
          totalRows: 25,
          tone: "result",
          caption: `${NW} Run inside \`BEGIN\` … \`ROLLBACK\` so the data stays intact: 25 orders have 4 lines, and each loses its 4th line by \`product_id\` (25 of 250 rows). \`RETURNING\` rows have no guaranteed order; these are in the order PGlite returned them.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT *
FROM (
  SELECT product_id, product_name,
         ROW_NUMBER() OVER (ORDER BY product_name) AS rn
  FROM products
) p
WHERE rn BETWEEN 6 AND 10;`,
          caption: "Advanced: pagination, page 2 with 5 rows per page (printed).",
          annotations: [{ line: 7, note: "The outer query has no `ORDER BY`, so the order of the 5 rows is not guaranteed; add `ORDER BY rn` in real code." }],
        },
        {
          type: "table",
          columns: ["product_id", "product_name", "rn"],
          rows: [["1", "Chai", "6"], ["2", "Chang", "7"], ["39", "Chartreuse verte", "8"], ["4", "Chef Anton's Cajun Seasoning", "9"], ["5", "Chef Anton's Gumbo Mix", "10"]],
          tone: "result",
          caption: `${NW} PGlite happened to return the rows in \`rn\` order.`,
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
          title: "PostgreSQL details (checked in PGlite)",
          rowHeader: "Feature",
          columns: [{ title: "Behaviour" }],
          rows: [
            { label: "`DISTINCT ON (customer_id)`", cells: ["PostgreSQL-only top-1 per group: with `ORDER BY customer_id, order_date DESC, order_id DESC` it returns the same latest orders as section 4 (ALFKI 10339, ANATR 10340, ANTON 10250)."] },
            { label: "`ctid`", cells: ["The physical row id, PostgreSQL-specific; handy for deleting exact duplicates when there is no key."] },
            { label: "`QUALIFY`", cells: ["Not available: filter `rn` in an outer query."] },
          ],
        },
        {
          type: "example",
          example: {
            title: "Delete exact duplicates with ctid, keep one",
            lang: "sql",
            setup: DUPES,
            code: `DELETE FROM events e
USING (
  SELECT ctid,
         ROW_NUMBER() OVER (PARTITION BY user_id, event, ts ORDER BY ctid) AS rn
  FROM events
) d
WHERE e.ctid = d.ctid AND d.rn > 1;
SELECT user_id, event, ts FROM events ORDER BY user_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["user_id", "event", "ts"], rows: [["1", "login", "2025-01-01"], ["2", "click", "2025-01-02"]] },
            walkthrough: [
              { lines: [4, 4], md: "Partition by **every column**: identical rows land in one partition and get 1, 2, 3." },
              { lines: [7, 7], md: "Delete all but number 1." },
              { lines: [8, 8], md: "5 rows became 2: one copy of each event." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: ["**Current address / status per user** from a history table.", "**Dedup ingested events.**", "**Pick one representative row** per group."],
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
          left: { title: "In WHERE", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT order_id FROM orders WHERE ROW_NUMBER() OVER (ORDER BY order_id) = 1;" }] },
          right: { title: "Filter outside", tone: "result", blocks: [{ type: "prose", md: "Number the rows in a **CTE or subquery**, then `WHERE rn = 1` in the outer query (section 4)." }] },
          verdict: "PGlite: `window functions are not allowed in WHERE`.",
        },
        {
          type: "example",
          example: {
            title: "ROW_NUMBER drops the tied latest order",
            lang: "sql",
            setup: TWO_CUSTOMERS,
            code: `WITH ranked AS (
  SELECT order_id, customer_id, order_date,
         ROW_NUMBER() OVER (PARTITION BY customer_id
                            ORDER BY order_date DESC, order_id DESC) AS rn
  FROM orders
)
SELECT customer_id, order_id, order_date
FROM ranked
WHERE rn = 1
ORDER BY customer_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "order_id", "order_date"], rows: [["A", "3", "2025-03-01"], ["B", "4", "2025-02-05"]] },
            walkthrough: [
              { lines: [4, 4], md: "Orders 2 and 3 tie on 2025-03-01; `order_id DESC` picks 3, every time." },
              { lines: [9, 9], md: "Order 2 is silently dropped. If both tied orders are wanted, use `RANK` instead." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**No tie-breaker:** results change between runs.",
            "**`WHERE ROW_NUMBER() OVER (...) = 1`** directly: not allowed.",
            "**Using `ROW_NUMBER` when ties should all be returned:** use `RANK` / `DENSE_RANK`.",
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
            "**Needs a sort on `(partition, order)`**; an index matching it lets PostgreSQL skip the sort.",
            "**Top-1 per group on big tables:** `DISTINCT ON` or a `LATERAL ... LIMIT 1` with a good index can be faster.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "ROW_NUMBER vs RANK vs DENSE_RANK?", "How do you get the latest row per group?", "How do you delete duplicates but keep one?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "ROW_NUMBER vs RANK vs DENSE_RANK?", md: "For ties: `ROW_NUMBER` gives **1, 2, 3**; `RANK` gives **1, 1, 3**; `DENSE_RANK` gives **1, 1, 2**." },
            { title: "How do you get the latest row per group?", md: "`ROW_NUMBER() OVER (PARTITION BY g ORDER BY ts DESC, id DESC)` in a CTE, then `WHERE rn = 1`. In PostgreSQL, `DISTINCT ON` also works." },
            { title: "How do you delete duplicates but keep one?", md: "Number rows per duplicate key with `ROW_NUMBER`, delete rows where `rn > 1`, joining back by primary key or `ctid` (section 5)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Unique 1..n per partition.",
    "Ties broken arbitrarily; add a tiebreaker.",
    "Frame ignored.",
    "Filter in outer query: `WHERE rn = 1`.",
    "Uses: latest per group, dedup, pagination.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
