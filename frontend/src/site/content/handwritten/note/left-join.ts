import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/joins/left-join.md (/notes/left-join). Converter TS4. */
const NW = "DROP TABLE IF EXISTS customers, orders, products, order_details CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Germany'),\n  ('ANATR', 'Ana Trujillo Emparedados', 'Mexico'),\n  ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Spain'),\n  ('PARIS', 'Paris specialites', 'France');\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, ship_via int, order_date date);\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 6, 1, '1997-08-25'),\n  (10692, 'ALFKI', 4, 2, '1997-10-03'),\n  (10308, 'ANATR', 7, 3, '1996-09-18');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric);\nINSERT INTO products VALUES\n  (1, 'Chai', 1, 18), (2, 'Chang', 1, 19), (3, 'Aniseed Syrup', 2, 10), (4, 'Ikura', 8, 31);\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric, quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18, 15, 0.25), (10643, 2, 19, 21, 0.25), (10692, 3, 10, 20, 0), (10308, 1, 18, 1, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:left-join",
  sourceHash: "2e93c3da92fa",
  title: "LEFT JOIN: keep every left row",
  summary: "How LEFT JOIN keeps every left row and NULL-fills the right side, how to write anti-joins with IS NULL, why a right-table filter belongs in ON and not WHERE, and how to zero-fill counts and sums.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX4", notes: ["lead: fixed walkthrough line 5-6 text per HTS4 [minor].", "Content: changes-requested [minor]. examples / example 'Every customer with order count, including zero', walkthrough lines 5-6 (left-join.ts:113) | \"Lowest counts first; the printed query shows 5 rows.\" | \"Lowest counts first; `LIMIT 5` allows up to 5 rows, and the sample has only 4 customers.\" (the output shown has 4 rows, so the current text contradicts it).", "Visual: passed (two-step flow edges follow ON -> NULL-pad -> WHERE).", "Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only.", "HX4 re-check: passed. Diff vs pre-fix = lines 5-6 walkthrough text only, identical to HTS4 requested text; LIMIT 5 with 4 sample customers (NW setup, customers=4) is consistent with the 4-row output. Lead static/PDF/visual fix JSONs clean. Gate run."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: keep every left row",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`A LEFT [OUTER] JOIN B ON condition` returns **every matched pair**, plus **each row of `A` that matched nothing**, with NULLs in `B`'s columns.",
        },
        {
          type: "prose",
          md: "`INNER JOIN` drops rows with no match. When the question says **\"all customers\"**, **\"including those with none\"** or **\"never ordered\"**, you need `LEFT JOIN`.",
        },
        {
          type: "transform",
          inputs: [
            { type: "table", caption: "customers c", columns: ["customer_id"], rows: [["ALFKI"], ["ANATR"], ["FISSA"], ["PARIS"]], highlightRows: [2, 3] },
            { type: "table", caption: "orders o", columns: ["order_id", "customer_id"], rows: [["10643", "ALFKI"], ["10692", "ALFKI"], ["10308", "ANATR"]] },
          ],
          op: "c LEFT JOIN o ON o.customer_id = c.customer_id",
          opLang: "sql",
          output: {
            type: "table",
            caption: "FISSA and PARIS kept, NULL-extended",
            columns: ["customer_id", "order_id"],
            rows: [["ALFKI", "10643"], ["ALFKI", "10692"], ["ANATR", "10308"], ["FISSA", null], ["PARIS", null]],
            highlightRows: [3, 4],
          },
          caption: "The printed text picture, re-run in PGlite on a few Northwind-shaped rows. ALFKI matches two orders, ANATR one; FISSA and PARIS match nothing and get `order_id = NULL`. Adding `WHERE o.order_id IS NULL` keeps only FISSA and PARIS.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: inner join, then add the unmatched",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "LEFT JOIN in two steps",
            provenance: "conceptual",
            direction: "down",
            desc: "Step 1: compute the inner join using the ON condition. Step 2: for each left row with no match, add one row with NULL in every right column. Only after that does WHERE filter the joined result, NULL-extended rows included.",
            nodes: [
              { id: "on", label: "1. inner join", sub: "ON decides matching" },
              { id: "pad", label: "2. add unmatched left", sub: "right columns = NULL", tone: "definition" },
              { id: "where", label: "WHERE", sub: "filters joined rows", shape: "diamond" },
              { id: "out", label: "result", tone: "result" },
            ],
            edges: [{ from: "on", to: "pad" }, { from: "pad", to: "where" }, { from: "where", to: "out" }],
            caption: "`WHERE` runs **after** NULL-extension, so a right-table test in `WHERE` can remove the rows `LEFT JOIN` just added.",
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "Zero-filled reports and \"find missing records\" questions depend on it. The classic interview trap: a `WHERE` filter on the right table **silently turns the left join into an inner join**.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT a.*, b.*\nFROM table_a a\nLEFT [OUTER] JOIN table_b b ON b.a_id = a.id;\n\n-- anti-join: rows of a with no match in b\nSELECT a.*\nFROM table_a a\nLEFT JOIN table_b b ON b.a_id = a.id\nWHERE b.a_id IS NULL;",
          caption: "Syntax, as printed: the plain left join and the anti-join.",
          annotations: [
            { line: 3, note: "`OUTER` is optional: `LEFT JOIN` = `LEFT OUTER JOIN`." },
            { line: 9, note: "Keep only left rows whose match was **NULL-extended**: no partner in `b`.", tone: "definition" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Simple and intermediate examples",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Every customer with order count, including zero",
            lang: "sql",
            setup: NW,
            code: "SELECT c.customer_id, c.company_name, COUNT(o.order_id) AS orders\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.customer_id, c.company_name\nORDER BY orders, c.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "`COUNT(o.order_id)` counts only real matches, so a NULL-extended row gives **0**." },
              { lines: [3, 3], md: "`LEFT JOIN` keeps FISSA and PARIS although they have no orders." },
              { lines: [5, 6], md: "Lowest counts first; `LIMIT 5` allows up to 5 rows, and the sample has only 4 customers." },
            ],
            outputNote: "Source query as printed, run on four sample customers and three orders (not the full Northwind data).",
            output: {
              kind: "table",
              columns: ["customer_id", "company_name", "orders"],
              rows: [
                ["FISSA", "FISSA Fabrica Inter. Salchichas", "0"],
                ["PARIS", "Paris specialites", "0"],
                ["ANATR", "Ana Trujillo Emparedados", "1"],
                ["ALFKI", "Alfreds Futterkiste", "2"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Customers with no orders (anti-join)",
            lang: "sql",
            setup: NW,
            code: "SELECT c.customer_id, c.company_name\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_id IS NULL;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "Each customer is paired with its orders, or with one NULL row." },
              { lines: [4, 4], md: "`o.order_id` is the right table's primary key: it is NULL **only** on the padded rows." },
            ],
            output: {
              kind: "table",
              columns: ["customer_id", "company_name"],
              rows: [["PARIS", "Paris specialites"], ["FISSA", "FISSA Fabrica Inter. Salchichas"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Products never ordered",
            lang: "sql",
            setup: NW,
            code: "SELECT p.product_id, p.product_name\nFROM products p\nLEFT JOIN order_details od ON od.product_id = p.product_id\nWHERE od.product_id IS NULL;",
            run: "pglite",
            walkthrough: [{ lines: [4, 4], md: "Anti-join again: Ikura (product 4) appears in no `order_details` row." }],
            output: { kind: "table", columns: ["product_id", "product_name"], rows: [["4", "Ikura"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Zero-fill a sum with COALESCE",
            lang: "sql",
            setup: NW,
            code: "SELECT p.product_name, COALESCE(SUM(od.quantity), 0) AS units_sold\nFROM products p\nLEFT JOIN order_details od ON od.product_id = p.product_id\nGROUP BY p.product_name\nORDER BY units_sold, p.product_name\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "`SUM` over only NULLs is NULL; `COALESCE(..., 0)` turns it into **0** for Ikura." },
              { lines: [5, 6], md: "Smallest totals first." },
            ],
            output: { kind: "table", columns: ["product_name", "units_sold"], rows: [["Ikura", "0"], ["Chai", "16"], ["Aniseed Syrup", "20"], ["Chang", "21"]] },
          },
        },
      ],
    },
    {
      id: "on-vs-where",
      heading: "Advanced: the ON vs WHERE trap and chained left joins",
      kicker: "4",
      tone: "warning",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Filter in WHERE",
            tone: "warning",
            blocks: [
              { type: "code", lang: "sql", code: "LEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.ship_via = 1" },
              { type: "prose", md: "Unmatched rows have `ship_via` NULL; `NULL = 1` is not TRUE, so they are **removed**: an inner join in disguise." },
            ],
          },
          right: {
            title: "Filter in ON",
            tone: "result",
            blocks: [
              { type: "code", lang: "sql", code: "LEFT JOIN orders o ON o.customer_id = c.customer_id\n                  AND o.ship_via = 1" },
              { type: "prose", md: "The filter only decides **which orders match**. Every customer stays." },
            ],
          },
          verdict: "Right-table filters go in `ON`, not `WHERE`.",
        },
        {
          type: "example",
          example: {
            title: "Count the customers each version keeps",
            lang: "sql",
            setup: NW,
            code: "SELECT\n  (SELECT COUNT(DISTINCT c.customer_id)\n     FROM customers c\n     LEFT JOIN orders o ON o.customer_id = c.customer_id\n    WHERE o.ship_via = 1)                                   AS filter_in_where,\n  (SELECT COUNT(DISTINCT c.customer_id)\n     FROM customers c\n     LEFT JOIN orders o ON o.customer_id = c.customer_id\n                       AND o.ship_via = 1)                  AS filter_in_on;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 5], md: "WHERE version: only customers with a `ship_via = 1` order survive." },
              { lines: [6, 9], md: "ON version: all customers survive; unmatched ones are NULL-extended." },
            ],
            outputNote: "Source query as printed, run on the four sample customers: only ALFKI has a `ship_via = 1` order.",
            output: { kind: "table", columns: ["filter_in_where", "filter_in_on"], rows: [["1", "4"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Chained left joins: revenue per customer",
            lang: "sql",
            setup: NW,
            code: "SELECT c.customer_id,\n       ROUND(COALESCE(SUM(od.unit_price * od.quantity * (1 - od.discount)), 0)::numeric, 2) AS revenue\nFROM customers c\nLEFT JOIN orders o         ON o.customer_id = c.customer_id\nLEFT JOIN order_details od ON od.order_id   = o.order_id\nGROUP BY c.customer_id\nORDER BY revenue, c.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [4, 5], md: "**Both** joins are `LEFT`. An inner join to `order_details` here would drop FISSA and PARIS again." },
              { lines: [2, 2], md: "`COALESCE(..., 0)` turns the NULL sum of a customer without orders into 0." },
            ],
            output: { kind: "table", columns: ["customer_id", "revenue"], rows: [["FISSA", "0.00"], ["PARIS", "0.00"], ["ANATR", "18.00"], ["ALFKI", "701.75"]] },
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
          type: "comparison",
          title: "Five left-join slips",
          rowHeader: "Slip",
          columns: [{ title: "What goes wrong", tone: "warning" }, { title: "Fix", tone: "result" }],
          rows: [
            { label: "`WHERE right.col = value`", cells: ["Turns it into an inner join", "Put the filter in `ON`"], verdict: "bad" },
            { label: "`COUNT(*)`", cells: ["Counts the NULL row as 1", "`COUNT(right.key)`"], verdict: "bad" },
            { label: "`LEFT` then `INNER` on the right table", cells: ["Drops the unmatched rows again", "Keep later joins `LEFT`"], verdict: "bad" },
            {
              label: "Anti-join on a nullable column",
              cells: ["Real NULLs look unmatched", "Test the right table's join key or primary key"],
              verdict: "bad",
            },
            { label: "No `COALESCE`", cells: ["Sums show NULL, not 0", "`COALESCE(SUM(...), 0)`"], verdict: "bad" },
          ],
        },
      ],
    },
    {
      id: "in-practice",
      heading: "Real world, PostgreSQL and performance",
      kicker: "6",
      covers: ["Real-world scenarios", "PostgreSQL specifics", "Performance"],
      blocks: [
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Reports that must list **every entity**, including inactive ones.",
            "**Finding orphans**: customers without orders, products never sold.",
            "**Optional attributes** stored in a side table.",
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "LEFT = LEFT OUTER", md: "Identical in PostgreSQL." },
            {
              term: "Anti-join plan",
              md: "The planner turns `LEFT JOIN ... WHERE b.key IS NULL` and `NOT EXISTS` into the **same anti-join plan** in most cases.",
              tone: "definition",
            },
            { term: "Join removal", md: "PostgreSQL can **remove an unused left join** to a table with a unique key.", tone: "advanced" },
          ],
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Index the right table's join column.**",
            "`NOT IN` is slower and **NULL-unsafe**; prefer `LEFT JOIN ... IS NULL` or `NOT EXISTS`.",
            "**Aggregate the right table before joining** to avoid fan-out on wide chains.",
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
        "What is the difference between INNER JOIN and LEFT JOIN?",
        "How do you find customers who never placed an order?",
        "Why does adding a WHERE condition on the right table change the row count?",
        "Why use COUNT(o.order_id) instead of COUNT(*) after a LEFT JOIN?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "INNER JOIN vs LEFT JOIN?",
              md: "`INNER JOIN` keeps only matches. `LEFT JOIN` also keeps **unmatched left rows** with NULLs for the right side.",
            },
            {
              title: "Customers who never placed an order?",
              md: "`LEFT JOIN orders ... WHERE o.order_id IS NULL`, or `WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)`.",
            },
            {
              title: "Why does a WHERE on the right table change the row count?",
              md: "Unmatched rows have NULL in right columns, so the condition is NULL and the row is removed. **Move the condition into `ON`.**",
            },
            { title: "Why COUNT(o.order_id), not COUNT(*)?", md: "`COUNT(*)` counts the NULL-extended row, so customers with no orders would show **1**." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Keeps all left rows; unmatched right columns are NULL.",
    "Anti-join: `LEFT JOIN ... WHERE right.key IS NULL`.",
    "Right-table filters go in `ON`, not `WHERE`.",
    "Count `right.key`, not `*`.",
    "`COALESCE(SUM(...), 0)` for zero-filled totals.",
    "Keep later joins `LEFT` in a chain.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 7,
      reason: "Plain-text arrow picture; redrawn natively as the LEFT JOIN transform in section 1 with the same customers (FISSA, PARIS unmatched).",
    },
  ],
});
