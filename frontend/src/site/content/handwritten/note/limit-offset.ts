import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/fundamentals/limit-offset.md (/notes/limit-offset). Converter TS3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:limit-offset",
  sourceHash: "87169ea48108",
  title: "LIMIT and OFFSET: top-N lists and pages",
  summary: "How LIMIT and OFFSET cut a sorted result, why they need ORDER BY with a tie-breaker, how WITH TIES and DISTINCT handle ties and Nth-highest values, and why keyset pagination beats deep OFFSET.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS3", notes: ["Content: passed. Side-by-side read of the 163-line source. Printed fences 1-6 and 8 verbatim; fence 7 (OFFSET 3 / LIMIT 2 picture) is redrawn as the section-1 transform, and I confirmed `ORDER BY n OFFSET 3 LIMIT 2` over 1..9 returns 4, 5 in PGlite. Both NW tables re-run by me on the full northwind.sql: top 5 (Côte de Blaye 263.50, Thüringer Rostbratwurst 123.79, Mishi Kobe Niku 97.00, Sir Rodney's Marmalade 81.00, Carnarvon Tigers 62.50) and second-highest distinct price 123.79, exactly as shown. Syntax annotations on lines 1, 5 and 7 match the OFFSET...FETCH FIRST and WITH TIES lines (blank lines counted). WITH TIES example: the walkthrough states that the order among the tied B, C and D is not guaranteed, and the outputNote names the 10-order sample, so the fixed expected order is not presented as a rule. Second-highest, OFFSET-vs-keyset examples are gate-checked. Definition, PostgreSQL specifics, 5 Common mistakes, Performance and 4 interview answers all present.","Visual: passed. Text evidence only: static JSON (2 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (7 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). The flow ORDER BY, OFFSET, LIMIT matches the real order. Limitation: transform op-label wrapping at 390 px is not screenshot-confirmed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: skip m, keep n",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "Sorted rows; rows 4 and 5 survive",
              highlightRows: [3, 4],
              columns: ["sorted_row"],
              rows: [["r1"], ["r2"], ["r3"], ["r4"], ["r5"], ["r6"], ["r7"], ["r8"], ["r9"]],
            },
          ],
          op: "ORDER BY n OFFSET 3 LIMIT 2",
          opLang: "sql",
          output: { type: "table", caption: "r4 and r5", columns: ["sorted_row"], rows: [["r4"], ["r5"]] },
          caption: "The printed picture, re-run in PGlite: `OFFSET 3` discards r1 to r3, then `LIMIT 2` keeps r4 and r5.",
        },
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`LIMIT n` returns **at most n** rows. `OFFSET m` **discards the first m** rows of the sorted result. The standard SQL form is `OFFSET m ROWS FETCH FIRST n ROWS ONLY`.",
        },
        {
          type: "prose",
          md: "`LIMIT` caps how many rows a query returns; `OFFSET` skips rows first. Together with `ORDER BY` they give **top-N lists** and **pages**.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: applied last",
      kicker: "2",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "LIMIT runs after ORDER BY",
            desc: "The query's rows are sorted by ORDER BY, then OFFSET discards the first m, then LIMIT keeps the next n. Without ORDER BY the input to OFFSET and LIMIT has no defined order, so the subset is arbitrary.",
            direction: "right",
            nodes: [
              { id: "rows", label: "result rows" },
              { id: "sort", label: "ORDER BY", sub: "plus tie-breaker", tone: "definition" },
              { id: "off", label: "OFFSET m", sub: "discard first m" },
              { id: "lim", label: "LIMIT n", sub: "keep next n", tone: "result" },
            ],
            edges: [{ from: "rows", to: "sort" }, { from: "sort", to: "off" }, { from: "off", to: "lim" }],
            caption: "Without `ORDER BY` you get an **arbitrary** subset.",
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "\"Top 5 customers by revenue\" is one of the most common interview prompts. The follow-ups are **ties**, the **second-highest** value, and **pagination performance**.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT ... ORDER BY sort_key LIMIT n OFFSET m;\n\n-- SQL standard (also supported by PostgreSQL)\nSELECT ... ORDER BY sort_key\nOFFSET m ROWS FETCH FIRST n ROWS ONLY;\n\nSELECT ... ORDER BY sort_key FETCH FIRST n ROWS WITH TIES;",
          caption: "PostgreSQL and standard forms, as printed.",
          annotations: [
            { line: 1, note: "PostgreSQL and MySQL syntax." },
            { line: 5, note: "Standard form, same meaning." },
            { line: 7, note: "Also returns rows **tied** with the last one.", tone: "advanced" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Top-N, pages and the second-highest value",
      kicker: "3",
      layout: "two-col",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name, unit_price\nFROM products\nORDER BY unit_price DESC, product_id\nLIMIT 5;",
          caption: "Five most expensive products. As printed.",
          annotations: [{ line: 3, note: "`product_id` breaks price ties." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["product_name", "unit_price"],
          rows: [
            ["Côte de Blaye", "263.50"],
            ["Thüringer Rostbratwurst", "123.79"],
            ["Mishi Kobe Niku", "97.00"],
            ["Sir Rodney's Marmalade", "81.00"],
            ["Carnarvon Tigers", "62.50"],
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT customer_id, company_name\nFROM customers\nORDER BY customer_id\nLIMIT 10 OFFSET 10;",
          caption: "Page 2 with 10 rows per page. As printed.",
          annotations: [{ line: 4, note: "Skip page 1 (10 rows), take the next 10." }],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT customer_id, COUNT(*) AS orders\nFROM orders\nGROUP BY customer_id\nORDER BY orders DESC, customer_id\nLIMIT 5;",
          caption: "Top 5 customers by number of orders. As printed.",
          annotations: [{ line: 4, note: "Sort by the count, then a unique tie-breaker." }],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT DISTINCT unit_price\nFROM products\nORDER BY unit_price DESC\nLIMIT 1 OFFSET 1;",
          caption: "Second-highest distinct price. As printed.",
          annotations: [{ line: 1, note: "`DISTINCT` first, so a tied top price counts once.", tone: "result" }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["unit_price"],
          rows: [["123.79"]],
        },
        {
          type: "example",
          example: {
            title: "Why the second-highest needs DISTINCT",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, unit_price numeric(10,2));\nINSERT INTO products VALUES ('A', 50.00), ('B', 50.00), ('C', 40.00), ('D', 30.00);",
            code: "SELECT (SELECT unit_price FROM products\n        ORDER BY unit_price DESC LIMIT 1 OFFSET 1)          AS without_distinct,\n       (SELECT DISTINCT unit_price FROM products\n        ORDER BY unit_price DESC LIMIT 1 OFFSET 1)          AS with_distinct;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 2], md: "Two products tie at 50.00, so the 2nd row is **50.00 again**: a tie of the highest." },
              { lines: [3, 4], md: "Deduplicate first: 50.00, 40.00, 30.00. The 2nd value is the real second-highest, 40.00." },
            ],
            output: { kind: "table", columns: ["without_distinct", "with_distinct"], rows: [["50.00", "40.00"]] },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Ties and keyset pagination",
      kicker: "4",
      covers: ["Advanced examples", "Performance"],
      blocks: [
        {
          type: "example",
          example: {
            title: "The printed WITH TIES query on a 10-order sample",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, customer_id text);\nINSERT INTO orders VALUES (1, 'A'), (2, 'A'), (3, 'A'), (4, 'B'), (5, 'B'), (6, 'C'), (7, 'C'),\n  (8, 'D'), (9, 'D'), (10, 'E');",
            code: "SELECT customer_id, COUNT(*) AS orders\nFROM orders\nGROUP BY customer_id\nORDER BY orders DESC\nFETCH FIRST 3 ROWS WITH TIES;",
            run: "pglite",
            walkthrough: [
              { lines: [4, 4], md: "A has 3 orders; B, C and D tie with 2." },
              {
                lines: [5, 5],
                md: "3 rows were asked for, but the 3rd row (2 orders) has ties, so **4 rows** come back. The order among B, C and D is not guaranteed.",
              },
            ],
            outputNote: "The query is the printed one (PostgreSQL 13+); the ten orders are a small sample, not the Northwind table.",
            output: { kind: "table", columns: ["customer_id", "orders"], rows: [["A", "3"], ["B", "2"], ["C", "2"], ["D", "2"]] },
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT customer_id, company_name\nFROM customers\nWHERE customer_id > 'CACTU'\nORDER BY customer_id\nLIMIT 10;",
          caption: "Keyset (seek) pagination: remember the last key of the previous page instead of using `OFFSET`. As printed.",
          annotations: [{ line: 3, note: "Start **after** the last key seen; an index on `customer_id` jumps straight there.", tone: "result" }],
        },
        {
          type: "example",
          example: {
            title: "Same page two ways: OFFSET and keyset",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text PRIMARY KEY);\nINSERT INTO customers VALUES ('ALFKI'), ('ANATR'), ('ANTON'), ('AROUT'), ('BERGS'), ('BLAUS');",
            code: "SELECT 'offset' AS method, customer_id\nFROM (SELECT customer_id FROM customers ORDER BY customer_id LIMIT 2 OFFSET 2) a\nUNION ALL\nSELECT 'keyset', customer_id\nFROM (SELECT customer_id FROM customers\n      WHERE customer_id > 'ANATR' ORDER BY customer_id LIMIT 2) b;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 2], md: "Page 2 by `OFFSET`: the database produces rows 1 to 4 and discards 2." },
              { lines: [4, 6], md: "Page 2 by keyset: page 1 ended at 'ANATR', so seek past it. Same rows, no discarded work." },
            ],
            output: {
              kind: "table",
              columns: ["method", "customer_id"],
              rows: [["offset", "ANTON"], ["offset", "AROUT"], ["keyset", "ANTON"], ["keyset", "AROUT"]],
            },
          },
        },
        {
          type: "comparison",
          title: "Deep pages: OFFSET versus keyset",
          columns: [{ title: "OFFSET m LIMIT n", tone: "warning" }, { title: "WHERE key > last LIMIT n", tone: "result" }],
          rows: [
            { label: "Work per page", cells: ["produces and throws away m rows", "index seek, reads n rows"] },
            { label: "Cost as pages grow", cells: ["grows with page number", "stays flat at any depth"] },
            { label: "Jump to page 50", cells: ["yes", "no: needs the previous key"] },
          ],
          note: "With an index on the sort key, `ORDER BY ... LIMIT n` **stops after n rows** (top-N heapsort or index scan).",
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real use",
      kicker: "5",
      layout: "two-col",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "comparison",
          title: "Row limiting by database",
          rowHeader: "Database",
          columns: [{ title: "Syntax" }],
          rows: [
            { label: "PostgreSQL, MySQL", cells: ["`LIMIT n OFFSET m`"] },
            { label: "SQL Server", cells: ["`TOP` or `OFFSET ... FETCH`"] },
            { label: "Oracle 12c+", cells: ["`FETCH FIRST`"] },
          ],
          note: "`FETCH FIRST ... WITH TIES` needs an `ORDER BY` (PostgreSQL 13+). `LIMIT ALL` means no limit.",
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Dashboards: top 10 products, worst 5 shippers.",
            "API pagination: **keyset** for feeds and large tables, **offset** for small admin lists.",
            "Sampling a table during exploration (`LIMIT 20`).",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "6",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Undefined rows", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT * FROM products LIMIT 5;" }] },
          right: {
            title: "Repeatable top 5",
            tone: "result",
            blocks: [{ type: "code", lang: "sql", code: "... ORDER BY unit_price DESC, product_id LIMIT 5;" }],
          },
          verdict: "No `ORDER BY` means any 5 rows; no tie-breaker means page contents can change between requests.",
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "Second-highest via `OFFSET 1` without `DISTINCT`: returns a tie of the highest.",
            "Large `OFFSET` on big tables: slow, because skipped rows are still read.",
            "Assuming `LIMIT 5` gives \"top 5 including ties\".",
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
        "How do you get the second-highest salary or price?",
        "Why is OFFSET pagination slow on deep pages?",
        "How do you include ties in a top-N result?",
        "What does LIMIT do without ORDER BY?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Second-highest salary or price?",
              md: "`SELECT DISTINCT price ... ORDER BY price DESC LIMIT 1 OFFSET 1`, or `DENSE_RANK() = 2`, or `MAX(price) WHERE price < (SELECT MAX(price) ...)`.",
            },
            {
              title: "Why is deep OFFSET slow?",
              md: "The database must **generate and discard** all skipped rows. Keyset pagination uses `WHERE key > last_key` and an index.",
            },
            { title: "Include ties in a top-N?", md: "`FETCH FIRST n ROWS WITH TIES`, or filter on `RANK() <= n` / `DENSE_RANK() <= n`." },
            { title: "LIMIT without ORDER BY?", md: "Returns **any** n rows; the choice is not guaranteed." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`LIMIT n OFFSET m` runs after `ORDER BY`.",
    "Always sort with a unique tie-breaker first.",
    "`FETCH FIRST n ROWS WITH TIES` keeps ties (PostgreSQL 13+).",
    "Use `DISTINCT` or `DENSE_RANK` for \"Nth highest value\".",
    "Prefer keyset pagination for deep pages.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
  omittedCode: [{ index: 7, reason: "Plain-text picture of OFFSET 3 then LIMIT 2; redrawn natively as the transform in section 1 and re-run in PGlite." }],
});
