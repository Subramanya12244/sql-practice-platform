import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/joins/join-cardinality.md (/notes/join-cardinality). Converter TS3. */
const OD = "CREATE TABLE orders (order_id int, freight numeric(10,2));\nCREATE TABLE order_details (order_id int, product_id int);\nINSERT INTO orders VALUES (10, 30.00), (11, 20.00);\nINSERT INTO order_details VALUES (10, 1), (10, 2), (11, 3);";
const CS = "CREATE TABLE customers (customer_id text, country text);\nCREATE TABLE suppliers (supplier_id int, country text);\nINSERT INTO customers VALUES ('C1', 'Germany'), ('C2', 'Germany'), ('C3', 'UK');\nINSERT INTO suppliers VALUES (1, 'Germany'), (2, 'Germany'), (3, 'Germany'), (4, 'UK'), (5, 'UK');";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:join-cardinality",
  sourceHash: "475a60a7fbee",
  title: "Join cardinality: how many rows come out?",
  summary: "One-to-one, one-to-many and many-to-many joins, the rule that rows per key equal left count times right count, how fan-out inflates sums, and how to fix it by choosing the grain and pre-aggregating instead of using DISTINCT.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed HTS3 [minor] uniqueness-check table caption now says 25 orders have 4 lines and the five shown are PGlite's arbitrary pick (reviewer's exact text). Please re-check.", "Content: changes-requested [minor], 1 defect. fan-out / table under the printed uniqueness check (order_id, lines) | wrong: caption \"Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).\" | right: \"Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql). 25 orders have 4 lines; with no tie-breaker after `lines DESC`, which five come back is arbitrary (this is PGlite's pick).\" Reason: on the full northwind.sql each line count 1-4 has exactly 25 orders, so 10267, 10315, 10343, 10323, 10347 are not \"the\" top five, and the bare caption presents an arbitrary subset as a fixed result. Everything else checked: side-by-side read of the 167-line source; all 6 printed fences verbatim; the other 4 NW tables re-run by me and identical: 100/250/250; wrong 23554.40 vs correct 9851.61; many-to-many top 5 (USA 13 4 52 ... Brazil 9 1 9); pre-aggregated fix top 5 (France/Germany tie at 11 and 33 in PGlite's order, both rows shown, so no subset issue). Transform, many-to-many sample, fan-out sample (with outputNote), COUNT(DISTINCT) and SUM(DISTINCT) examples gate-checked. Annotations (syntax 5; counts 3; fan-out 1-2; fix 1, 2, 5) match. Aggregate-then-join flow correct. PostgreSQL specifics, 4 Common mistakes, Performance, 4 interview answers present.","Visual: passed. Text evidence only: static JSON (2 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (9 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Limitation: SVG label wrapping not screenshot-confirmed.", "HX2 re-check: caption now says 25 orders have 4 lines and the five are PGlite's arbitrary pick. PGlite on full northwind.sql: 25 orders each for 1, 2, 3, 4 lines; limit-5 query returns 10267, 10315, 10343, 10323, 10347 with 4 lines each. Diff vs pre-fix: only caption and review. Vitest green; sql-note-03-fix-static/pdf.json clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: decide the grain first",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "One-to-one", md: "Each row matches **at most one** row." },
            { term: "One-to-many", md: "A parent row (order) matches **many** child rows (order lines)." },
            { term: "Many-to-many", md: "Both sides repeat the key; result rows = **sum over keys of (left count × right count)**.", tone: "warning" },
            { term: "Grain", md: "What **one row** of a result represents: one order, one order line, one customer-month.", tone: "definition" },
          ],
        },
        {
          type: "comparison",
          title: "Output rows by relationship",
          rowHeader: "Relationship",
          columns: [{ title: "Example" }, { title: "Output rows" }],
          rows: [
            { label: "many-to-one", cells: ["order_details → products", "= order lines"], verdict: "good" },
            { label: "one-to-many", cells: ["orders → order_details", "= order lines (orders repeat)"], verdict: "neutral" },
            { label: "many-to-many", cells: ["customers ↔ suppliers on country", "Σ customers × suppliers per country"], verdict: "bad" },
            { label: "one-to-one", cells: ["orders ↔ per-order revenue CTE", "= orders"], verdict: "good" },
          ],
          note: "The printed table, as a grid.",
        },
        {
          type: "callout",
          tone: "warning",
          title: "Ask before you join",
          md: "\"How many rows will come out?\" Getting this wrong is the **most common source of inflated totals**.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: left count × right count",
      kicker: "2",
      layout: "wide",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "transform",
          inputs: [
            { type: "table", caption: "orders: one row per order", columns: ["order_id", "freight"], rows: [["10", "30.00"], ["11", "20.00"]] },
            {
              type: "table",
              caption: "order_details: 2 lines + 1 line",
              columns: ["order_id", "product_id"],
              rows: [["10", "1"], ["10", "2"], ["11", "3"]],
            },
          ],
          op: "JOIN order_details USING (order_id)",
          opLang: "sql",
          output: {
            type: "table",
            caption: "Grain is now the order line: freight 30.00 appears twice",
            highlightRows: [0, 1],
            columns: ["order_id", "product_id", "freight"],
            rows: [["10", "1", "30.00"], ["10", "2", "30.00"], ["11", "3", "20.00"]],
          },
          caption: "Re-run in PGlite on a 2-order sample. Key 10: 1 × 2 = 2 rows; key 11: 1 × 1 = 1 row.",
        },
        {
          type: "callout",
          tone: "definition",
          title: "The rule",
          md: "For an equality join on key `k`, output rows for each key = (left rows with `k`) × (right rows with `k`). Joining from the many side to a **unique** key (many-to-one) **never increases** the row count.",
        },
        {
          type: "example",
          example: {
            title: "Many-to-many: rows per key multiply",
            lang: "sql",
            setup: CS,
            code: "SELECT c.country,\n       COUNT(DISTINCT c.customer_id) AS customers,\n       COUNT(DISTINCT s.supplier_id) AS suppliers,\n       COUNT(*)                      AS joined_rows\nFROM customers c\nJOIN suppliers s ON s.country = c.country\nGROUP BY c.country\nORDER BY c.country;",
            run: "pglite",
            walkthrough: [
              { lines: [4, 4], md: "Germany: 2 customers × 3 suppliers = 6 rows. UK: 1 × 2 = 2. Total 8." },
              { lines: [6, 6], md: "`country` is not unique on either side, so this is many-to-many." },
            ],
            output: { kind: "table", columns: ["country", "customers", "suppliers", "joined_rows"], rows: [["Germany", "2", "3", "6"], ["UK", "1", "2", "2"]] },
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "Joins multiply rows. Summing a value from the \"one\" side after joining to the \"many\" side counts it **many times**. Interviewers love asking why a total is too high.",
        },
        {
          type: "code",
          lang: "sql",
          code: "-- check uniqueness of a join key before joining\nSELECT key_col, COUNT(*)\nFROM table_name\nGROUP BY key_col\nHAVING COUNT(*) > 1;",
          caption: "Check uniqueness of a join key before joining. As printed.",
          annotations: [{ line: 5, note: "Any row returned means the key is **not unique**.", tone: "warning" }],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple example: the grain changes",
      kicker: "3",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT (SELECT COUNT(*) FROM orders)                                             AS orders,\n       (SELECT COUNT(*) FROM order_details)                                      AS order_lines,\n       (SELECT COUNT(*) FROM orders o JOIN order_details od USING (order_id))    AS joined_rows;",
          caption: "Row counts of each table versus the join. As printed.",
          annotations: [{ line: 3, note: "One row per order **line**: the grain changed from order to order line." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["orders", "order_lines", "joined_rows"],
          rows: [["100", "250", "250"]],
        },
      ],
    },
    {
      id: "fan-out",
      heading: "The fan-out bug, and checking uniqueness",
      kicker: "4",
      layout: "two-col",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT ROUND(SUM(o.freight), 2)                          AS wrong_total_freight,\n       (SELECT ROUND(SUM(freight), 2) FROM orders)       AS correct_total_freight\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id;",
          caption: "Fan-out bug: freight is per order, but after joining lines it is summed once per line. As printed.",
          annotations: [
            { line: 1, note: "Each order's freight × its number of lines.", tone: "warning" },
            { line: 2, note: "Summed at the order grain: correct.", tone: "result" },
          ],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["wrong_total_freight", "correct_total_freight"],
          rows: [["23554.40", "9851.61"]],
        },
        {
          type: "example",
          example: {
            title: "The printed fan-out query on the 2-order sample",
            lang: "sql",
            setup: OD,
            code: "SELECT ROUND(SUM(o.freight), 2)                          AS wrong_total_freight,\n       (SELECT ROUND(SUM(freight), 2) FROM orders)       AS correct_total_freight\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "30.00 + 30.00 + 20.00 = 80.00: order 10 is counted once per line." },
              { lines: [2, 2], md: "30.00 + 20.00 = 50.00 from `orders` alone." },
            ],
            outputNote: "The query is the printed one; the two orders are a small sample, not the Northwind table.",
            output: { kind: "table", columns: ["wrong_total_freight", "correct_total_freight"], rows: [["80.00", "50.00"]] },
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id, COUNT(*) AS lines\nFROM order_details\nGROUP BY order_id\nHAVING COUNT(*) > 1\nORDER BY lines DESC\nLIMIT 5;",
          caption: "Check whether a key is unique before trusting a join to it. As printed.",
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql). 25 orders have 4 lines; with no tie-breaker after `lines DESC`, which five come back is arbitrary (this is PGlite's pick).",
          columns: ["order_id", "lines"],
          rows: [["10267", "4"], ["10315", "4"], ["10343", "4"], ["10323", "4"], ["10347", "4"]],
        },
      ],
    },
    {
      id: "many-to-many",
      heading: "Many-to-many explosion and the fix",
      kicker: "5",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.country,\n       COUNT(DISTINCT c.customer_id) AS customers,\n       COUNT(DISTINCT s.supplier_id) AS suppliers,\n       COUNT(*)                      AS joined_rows\nFROM customers c\nJOIN suppliers s ON s.country = c.country\nGROUP BY c.country\nORDER BY joined_rows DESC\nLIMIT 5;",
          caption: "Joining customers to suppliers through `country` multiplies rows per country. As printed.",
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["country", "customers", "suppliers", "joined_rows"],
          rows: [["USA", "13", "4", "52"], ["France", "11", "3", "33"], ["Germany", "11", "3", "33"], ["UK", "7", "2", "14"], ["Brazil", "9", "1", "9"]],
        },
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "Aggregate to the grain, then join",
            desc: "Customers are counted per country and suppliers are counted per country, so each side has one row per country. Joining the two summaries on country is then one-to-one and nothing is multiplied.",
            direction: "right",
            nodes: [
              { id: "c", label: "customers", sub: "many per country" },
              { id: "s", label: "suppliers", sub: "many per country" },
              { id: "cust", label: "cust", sub: "1 row per country", tone: "definition" },
              { id: "supp", label: "supp", sub: "1 row per country", tone: "definition" },
              { id: "j", label: "JOIN on country", sub: "one-to-one", tone: "result" },
            ],
            edges: [
              { from: "c", to: "cust", label: "GROUP BY country" },
              { from: "s", to: "supp", label: "GROUP BY country" },
              { from: "cust", to: "j" },
              { from: "supp", to: "j" },
            ],
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "WITH cust AS (SELECT country, COUNT(*) AS customers FROM customers GROUP BY country),\n     supp AS (SELECT country, COUNT(*) AS suppliers FROM suppliers GROUP BY country)\nSELECT cust.country, cust.customers, supp.suppliers\nFROM cust\nJOIN supp ON supp.country = cust.country\nORDER BY cust.customers DESC\nLIMIT 5;",
          caption: "Fix: aggregate each side to the target grain, then join one-to-one. As printed.",
          annotations: [{ line: 1, note: "One row per country." }, { line: 2, note: "One row per country." }, { line: 5, note: "Now a one-to-one join." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["country", "customers", "suppliers"],
          rows: [["USA", "13", "4"], ["France", "11", "3"], ["Germany", "11", "3"], ["Brazil", "9", "1"], ["UK", "7", "2"]],
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real use",
      kicker: "6",
      layout: "two-col",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "example",
          example: {
            title: "COUNT(DISTINCT) hides fan-out for counts, not sums",
            lang: "sql",
            setup: OD,
            code: "SELECT COUNT(*)                   AS joined_rows,\n       COUNT(DISTINCT o.order_id)  AS orders_counted_once,\n       SUM(o.freight)              AS freight_still_inflated\nFROM orders o\nJOIN order_details od USING (order_id);",
            run: "pglite",
            walkthrough: [{ lines: [2, 2], md: "`DISTINCT` rescues the count: 2 orders." }, { lines: [3, 3], md: "The sum is still 80.00 instead of 50.00." }],
            output: { kind: "table", columns: ["joined_rows", "orders_counted_once", "freight_still_inflated"], rows: [["3", "2", "80.00"]] },
          },
        },
        {
          type: "glossary",
          items: [
            { term: "PRIMARY KEY / UNIQUE", md: "Guarantees the \"one\" side; PostgreSQL uses it to **remove unneeded left joins**." },
            { term: "EXPLAIN ANALYZE", md: "Shows **estimated versus actual** rows for each join node." },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Dashboard totals that do not match finance: often a fan-out.",
            "Joining two event tables on user id (many-to-many) and counting events.",
            "Validating ETL output by comparing row counts before and after each join.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and performance",
      kicker: "7",
      covers: ["Common mistakes", "Performance"],
      blocks: [
        {
          type: "example",
          example: {
            title: "SUM(DISTINCT freight) is not a fix",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, freight numeric(10,2));\nINSERT INTO orders VALUES (1, 20.00), (2, 20.00), (3, 10.00);",
            code: "SELECT SUM(freight)          AS true_total,\n       SUM(DISTINCT freight) AS distinct_total\nFROM orders;",
            run: "pglite",
            walkthrough: [{ lines: [2, 2], md: "Orders 1 and 2 both have freight 20.00; `DISTINCT` keeps one of them, so 30.00 instead of 50.00." }],
            output: { kind: "table", columns: ["true_total", "distinct_total"], rows: [["50.00", "30.00"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "Summing parent columns after joining children.",
            "`DISTINCT` or `SUM(DISTINCT x)` to \"fix\" totals: also removes genuinely equal values.",
            "Joining on non-unique attributes (name, country) believing they are keys.",
            "Not checking the row count after each join step.",
          ],
        },
        {
          type: "callout",
          tone: "advanced",
          title: "Performance",
          md: "Fan-out inflates **intermediate results**, costing memory and time even when a later `DISTINCT` hides it. Pre-aggregating to the target grain keeps joins **small and correct**.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "Why is my SUM too large after a join?",
        "How many rows does a many-to-many join return?",
        "Does a many-to-one join change the row count?",
        "Is SUM(DISTINCT freight) a valid fix?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Why is my SUM too large after a join?",
              md: "The join is one-to-many or many-to-many, so each value repeats **once per matching row**. Aggregate before joining.",
            },
            { title: "Rows from a many-to-many join?", md: "For each key, left count × right count; the total is the **sum over all keys**." },
            {
              title: "Does many-to-one change the row count?",
              md: "**No**, provided the \"one\" side's key is unique and every row matches (or you use `LEFT JOIN`).",
            },
            {
              title: "Is SUM(DISTINCT freight) a valid fix?",
              md: "**No.** Two different orders with the same freight would be counted once. Fix the grain instead.",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Decide the grain of the result first.",
    "Rows per key = left count × right count.",
    "Many-to-one from the fact table is safe.",
    "Pre-aggregate parent and child measures separately.",
    "Verify key uniqueness with `GROUP BY ... HAVING COUNT(*) > 1`.",
    "`DISTINCT` is not a fix for fan-out.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
