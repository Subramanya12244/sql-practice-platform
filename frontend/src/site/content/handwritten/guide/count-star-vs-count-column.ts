import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/count-star-vs-count-column.md (/concepts/count-star-vs-count-column). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:count-star-vs-count-column",
  sourceHash: "13c4cf11038e",
  title: "COUNT(*) vs COUNT(column) vs COUNT(DISTINCT)",
  summary: "COUNT(*) counts rows, COUNT(column) counts non-NULL values and COUNT(DISTINCT column) counts unique non-NULL values; the choice decides whether an unmatched entity shows 0 or 1 and whether a fan-out join counts orders or lines.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. All 4 source code blocks verbatim; the COUNT forms table, LEFT JOIN 0-vs-1, fan-out, COUNT never NULL, each mistake (incl. Q62 lesson), use table and interview answers match. The printed shipper table keeps the source's \"assume a fourth shipper\" illustrative label. 3 new pglite examples verified by test.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "big-idea",
      heading: "Three counts, three meanings",
      kicker: "1",
      covers: [],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "COUNT(*)", md: "Counts **rows**, even rows full of NULLs.", tone: "definition" },
            { term: "COUNT(column)", md: "Counts rows where that column is **not NULL**.", tone: "definition" },
            { term: "COUNT(DISTINCT column)", md: "Counts **unique non-NULL** values.", tone: "definition" },
          ],
        },
        { type: "callout", tone: "warning", title: "Why it matters", md: "It decides whether a customer with **no orders** shows **0 or 1**, and whether a **fan-out join** counts orders or order lines." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Which COUNT answers my question?",
            desc: "Ask in order: does any row exist (EXISTS)? Counting related rows over a LEFT JOIN with zero included (COUNT of the right table's primary key)? Only filled-in values (COUNT of the column)? Different things, or duplicates from a fan-out join (COUNT DISTINCT)? Otherwise count rows with COUNT star.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "q0", label: "Does any row exist?", shape: "diamond" },
              { id: "a0", label: "EXISTS", sub: "stops at first match", tone: "result" },
              { id: "q1", label: "Related rows over a LEFT JOIN, zero included?", shape: "diamond" },
              { id: "a1", label: "COUNT(right.pk)", tone: "result" },
              { id: "q2", label: "Only rows with a value filled in?", shape: "diamond" },
              { id: "a2", label: "COUNT(col)", tone: "result" },
              { id: "q3", label: "How many different X? / fan-out duplicates?", shape: "diamond" },
              { id: "a3", label: "COUNT(DISTINCT x)", tone: "result" },
              { id: "a4", label: "COUNT(*)", sub: "rows in this table", tone: "result" },
            ],
            edges: [
              { from: "q0", to: "a0", label: "yes" },
              { from: "q0", to: "q1", label: "no" },
              { from: "q1", to: "a1", label: "yes" },
              { from: "q1", to: "q2", label: "no" },
              { from: "q2", to: "a2", label: "yes" },
              { from: "q2", to: "q3", label: "no" },
              { from: "q3", to: "a3", label: "yes" },
              { from: "q3", to: "a4", label: "no" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "SELECT COUNT(*)                 AS all_rows,\n       COUNT(col)               AS non_null_values,\n       COUNT(DISTINCT col)      AS unique_values,\n       COUNT(*) FILTER (WHERE condition) AS conditional_rows\nFROM some_table;",
          annotations: [
            { line: 1, note: "Every row." },
            { line: 2, note: "NULLs in `col` skipped." },
            { line: 3, note: "Repeats collapsed, NULLs skipped." },
            { line: 4, note: "Only rows passing the condition (PostgreSQL `FILTER`).", tone: "advanced" },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: orders per shipper, zeros included",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** for each shipper, how many orders have they handled? Include shippers with none." },
        {
          type: "code", lang: "sql",
          code: "SELECT s.shipper_id,\n       s.company_name,\n       COUNT(*)          AS count_star,\n       COUNT(o.order_id) AS orders_handled\nFROM shippers s\nLEFT JOIN orders o ON o.ship_via = s.shipper_id\nGROUP BY s.shipper_id, s.company_name\nORDER BY orders_handled DESC;",
          annotations: [
            { line: 3, note: "Counts the NULL-padded row too: wrong for unmatched shippers.", tone: "warning" },
            { line: 4, note: "Counts only real orders: correct.", tone: "result" },
            { line: 6, note: "Keeps every shipper, matched or not." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (as printed in the guide; it assumes a fourth shipper with no orders):", tone: "warning" },
        { type: "table", columns: ["shipper_id", "company_name", "count_star", "orders_handled"], rows: [[1, "Speedy Express", 34, 34], [2, "United Package", 33, 33], [3, "Federal Shipping", 33, 33], [4, "New Courier", 1, 0]], highlightRows: [3] },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["shipper_id", "company_name", "order_id"], rows: [[1, "Speedy Express", 10], [1, "Speedy Express", 11], [2, "United Package", 12], [4, "New Courier", null]], highlightRows: [3], caption: "after the LEFT JOIN: New Courier keeps one row, order_id NULL" },
          ],
          op: "GROUP BY shipper · COUNT(*) vs COUNT(o.order_id)",
          opLang: "sql",
          output: { type: "table", columns: ["shipper_id", "company_name", "count_star", "orders_handled"], rows: [["1", "Speedy Express", "2", "2"], ["2", "United Package", "1", "1"], ["4", "New Courier", "1", "0"]], highlightRows: [2], tone: "result" },
          caption: "Real result of the example below (PGlite): `COUNT(*)` counts the padded row (1); `COUNT(o.order_id)` skips the NULL (0). Only the second is correct.",
        },
        {
          type: "example",
          example: {
            title: "COUNT(*) vs COUNT(o.order_id) over a LEFT JOIN",
            lang: "sql",
            setup: "CREATE TABLE shippers (shipper_id int PRIMARY KEY, company_name text);\nCREATE TABLE orders (order_id int PRIMARY KEY, ship_via int, shipped_date date);\nINSERT INTO shippers VALUES (1, 'Speedy Express'), (2, 'United Package'), (4, 'New Courier');\nINSERT INTO orders VALUES (10, 1, '1997-01-02'), (11, 1, '1997-01-05'), (12, 2, NULL);",
            code: "SELECT s.shipper_id,\n       s.company_name,\n       COUNT(*)          AS count_star,\n       COUNT(o.order_id) AS orders_handled\nFROM shippers s\nLEFT JOIN orders o ON o.ship_via = s.shipper_id\nGROUP BY s.shipper_id, s.company_name\nORDER BY orders_handled DESC, s.shipper_id;",
            run: "pglite",
            output: { kind: "table", columns: ["shipper_id", "company_name", "count_star", "orders_handled"], rows: [["1", "Speedy Express", "2", "2"], ["2", "United Package", "1", "1"], ["4", "New Courier", "1", "0"]] },
            walkthrough: [
              { lines: [5, 6], md: "New Courier has no orders, so the join pads one row with NULLs." },
              { lines: [3, 4], md: "`COUNT(*)` sees 1 row; `COUNT(o.order_id)` sees no non-NULL value: 0." },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "4",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "What each form counts",
          columns: [{ title: "Counts" }, { title: "NULLs" }],
          rows: [
            { label: "`COUNT(*)`", cells: ["Rows", "Included"] },
            { label: "`COUNT(1)`", cells: ["Rows (same as `COUNT(*)`)", "Included"] },
            { label: "`COUNT(col)`", cells: ["Non-NULL values", "Excluded"] },
            { label: "`COUNT(DISTINCT col)`", cells: ["Unique non-NULL values", "Excluded"] },
          ],
          note: "`COUNT` never returns NULL: empty input gives 0, so it needs no `COALESCE`, unlike `SUM`.",
        },
        { type: "callout", tone: "warning", title: "Fan-out", md: "After `orders JOIN order_details`, each row is a **line item**. `COUNT(*)` and `COUNT(o.order_id)` both count lines; only `COUNT(DISTINCT o.order_id)` counts orders." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "customer_id"], rows: [[1, "ALFKI"], [2, "ALFKI"], [3, "BONAP"]], caption: "orders: 3 rows" },
            { type: "table", columns: ["order_id", "product_id"], rows: [[1, 11], [1, 42], [1, 72], [2, 11], [3, 42]], caption: "order_details: 5 lines" },
          ],
          op: "JOIN ON order_id, GROUP BY customer_id",
          opLang: "sql",
          output: { type: "table", columns: ["customer_id", "order_lines", "order_id_values", "orders", "distinct_products"], rows: [["ALFKI", "4", "4", "2", "3"], ["BONAP", "1", "1", "1", "1"]], highlightCols: [3], tone: "result" },
          caption: "Real result of the example below (PGlite): ALFKI has 2 orders but 4 joined rows; only `COUNT(DISTINCT o.order_id)` says 2.",
        },
        {
          type: "code", lang: "sql",
          code: "SELECT o.customer_id,\n       COUNT(*)                   AS order_lines,\n       COUNT(DISTINCT o.order_id) AS orders,\n       COUNT(DISTINCT od.product_id) AS distinct_products\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id\nGROUP BY o.customer_id\nORDER BY orders DESC\nLIMIT 5;",
          annotations: [
            { line: 2, note: "Lines, not orders." },
            { line: 3, note: "Orders: each `order_id` once." },
            { line: 4, note: "Breadth: how many different products." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Fan-out on a tiny dataset",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int PRIMARY KEY, customer_id text);\nCREATE TABLE order_details (order_id int, product_id int, quantity int);\nINSERT INTO orders VALUES (1, 'ALFKI'), (2, 'ALFKI'), (3, 'BONAP');\nINSERT INTO order_details VALUES (1, 11, 5), (1, 42, 2), (1, 72, 1), (2, 11, 3), (3, 42, 4);",
            code: "SELECT o.customer_id,\n       COUNT(*)                      AS order_lines,\n       COUNT(o.order_id)             AS order_id_values,\n       COUNT(DISTINCT o.order_id)    AS orders,\n       COUNT(DISTINCT od.product_id) AS distinct_products\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id\nGROUP BY o.customer_id\nORDER BY o.customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "order_lines", "order_id_values", "orders", "distinct_products"], rows: [["ALFKI", "4", "4", "2", "3"], ["BONAP", "1", "1", "1", "1"]] },
            walkthrough: [
              { lines: [6, 7], md: "ALFKI's 2 orders fan out to 4 line rows." },
              { lines: [2, 3], md: "`COUNT(*)` and `COUNT(o.order_id)` both say 4: the key is repeated, never NULL." },
              { lines: [4, 5], md: "`DISTINCT` recovers 2 orders and 3 different products." },
            ],
          },
        },
        { type: "prose", md: "**Counting a nullable column on purpose:** `COUNT(shipped_date)` counts shipped orders, because unshipped orders have NULL there." },
        {
          type: "code", lang: "sql",
          code: "SELECT COUNT(*) AS total_orders,\n       COUNT(shipped_date) AS shipped_orders,\n       COUNT(*) - COUNT(shipped_date) AS unshipped_orders\nFROM orders;",
          annotations: [{ line: 3, note: "Rows minus non-NULL values = NULL count." }],
        },
        {
          type: "example",
          example: {
            title: "Shipped vs unshipped, and COUNT of nothing is 0",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int PRIMARY KEY, ship_via int, shipped_date date);\nINSERT INTO orders VALUES (10, 1, '1997-01-02'), (11, 1, '1997-01-05'), (12, 2, NULL), (13, 3, NULL);",
            code: "SELECT COUNT(*)                        AS total_orders,\n       COUNT(shipped_date)             AS shipped_orders,\n       COUNT(*) - COUNT(shipped_date)  AS unshipped_orders,\n       (SELECT COUNT(*) FROM orders WHERE ship_via = 9) AS count_of_nothing,\n       (SELECT SUM(order_id) FROM orders WHERE ship_via = 9) AS sum_of_nothing\nFROM orders;",
            run: "pglite",
            output: { kind: "table", columns: ["total_orders", "shipped_orders", "unshipped_orders", "count_of_nothing", "sum_of_nothing"], rows: [["4", "2", "2", "0", null]] },
            walkthrough: [
              { lines: [1, 3], md: "4 orders, 2 with a shipped date, so 2 unshipped." },
              { lines: [4, 5], md: "No row has `ship_via = 9`: `COUNT` returns 0, `SUM` returns NULL." },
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
          type: "compare",
          left: { title: "Shows 1 for no matches", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "COUNT(*)  -- over a LEFT JOIN" }] },
          right: { title: "Shows 0", tone: "result", blocks: [{ type: "code", lang: "sql", code: "COUNT(o.order_id)  -- the optional side's primary key" }] },
          verdict: "Over an outer join, count a non-null column from the optional side, ideally its primary key.",
        },
        {
          type: "compare",
          left: { title: "Right number, wrong intent", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "COUNT(e.reports_to)" }] },
          right: { title: "Counts the employees", tone: "result", blocks: [{ type: "code", lang: "sql", code: "COUNT(e.employee_id)" }] },
          verdict: "A recorded lesson on this site (Q62): count the key of the thing you are counting, not a foreign key.",
        },
        {
          type: "compare",
          left: { title: "Understates the total", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "COUNT(region)  -- customers" }] },
          right: { title: "All customers", tone: "result", blocks: [{ type: "code", lang: "sql", code: "COUNT(*)  -- or COUNT(customer_id)" }] },
          verdict: "Counting a nullable column by accident skips customers with no region.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Missing `DISTINCT` after fan-out**: order counts inflate once `order_details` is joined.",
            "**`DISTINCT` everywhere \"just in case\"**: `COUNT(DISTINCT o.order_id)` is unnecessary without fan-out and can hide a join bug. Know your grain.",
            "**Believing `COUNT(1)` is faster**: in PostgreSQL `COUNT(*)` is the optimized form; `COUNT(1)` is equivalent at best.",
          ],
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use it vs alternatives",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Question → use",
          columns: [{ title: "Use", tone: "result" }],
          rows: [
            { label: "How many rows / orders in this table?", cells: ["`COUNT(*)`"] },
            { label: "How many related rows, zero included, over a LEFT JOIN?", cells: ["`COUNT(right.pk)`"] },
            { label: "How many have a value filled in?", cells: ["`COUNT(col)`"] },
            { label: "How many different X?", cells: ["`COUNT(DISTINCT x)`"] },
            { label: "How many rows meet a condition?", cells: ["`COUNT(*) FILTER (WHERE ...)` or `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`"] },
            { label: "Does any row exist?", cells: ["`EXISTS` (stops at first match)"] },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the difference between COUNT(*) and COUNT(column)?",
        "Is COUNT(1) faster than COUNT(*)?",
        "Can COUNT return NULL?",
        "When should you use COUNT(DISTINCT)?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "COUNT(*) vs COUNT(column)?", md: "`COUNT(*)` counts every row, even all-NULL rows; `COUNT(column)` counts rows where the column is not NULL. Over a `LEFT JOIN` this decides 0 or 1 for unmatched entities." },
            { title: "Is COUNT(1) faster?", md: "No. Same rows, same result; in PostgreSQL `COUNT(*)` is the specially optimized form, so `COUNT(1)` is no faster and may be marginally slower." },
            { title: "Can COUNT return NULL?", md: "No: 0 for no rows or no non-NULL values. `SUM` and `AVG` return NULL there, which is why they often need `COALESCE`." },
            { title: "When COUNT(DISTINCT)?", md: "For breadth (unique customers an employee served) or when a join fans out and duplicates the entity. Without fan-out, plain `COUNT` on the primary key is enough." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`COUNT(*)` = rows · `COUNT(col)` = non-NULL values · `COUNT(DISTINCT col)` = unique non-NULL values.",
    "Over a `LEFT JOIN`, count the optional side's primary key so unmatched rows show 0.",
    "After a fan-out join, only `COUNT(DISTINCT key)` counts the entity.",
    "`COUNT` never returns NULL; empty input gives 0.",
    "Count the key of the thing you are counting; `COUNT(1)` is not faster than `COUNT(*)`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
