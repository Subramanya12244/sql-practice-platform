import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/fundamentals/order-by.md (/notes/order-by). Converter TS3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:order-by",
  sourceHash: "10918d50f48c",
  title: "ORDER BY: the only guaranteed order",
  summary: "How ORDER BY sorts by one or more keys, ASC and DESC, where NULLs go in PostgreSQL, why a unique tie-breaker makes results repeatable, and how CASE builds custom orders.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed HTS3 [minor] transform caption now says six Northwind products, four at 18.00 (1, 35, 39, 76), three shown (reviewer's exact text). Please re-check.", "Content: changes-requested [minor], 1 defect. advanced / transform (ORDER BY unit_price DESC, product_id), block caption | wrong: \"The printed picture, extended to a tie and re-run in PGlite. Prices are Northwind's (product 1 Chai, 35 and 39 also cost 18.00).\" | right: \"The printed picture, extended to a tie and re-run in PGlite on six Northwind products. Northwind has four products at 18.00 (1, 35, 39 and 76); this extract shows three.\" Reason: on the full northwind.sql product 76 (Lakkalikööri) also costs 18.00, so the output caption \"Three products tie at 18.00\" reads as a dataset fact without the extract label. Everything else checked: side-by-side read of the 161-line source; all 7 printed fences verbatim; CASE custom-order NW table re-run by me (USA 1, Germany 2, Argentina, Austria, Belgium, Brazil 3), identical; transform order 38, 29, 9, 1, 35, 39 matches PGlite; margin claim verified (`ORDER BY gross * -1` fails with `column \"gross\" does not exist`); multi-key sample (with outputNote), NULLS LAST and collation examples gate-checked; syntax annotations lines 3-4 and alias annotation line 5 match; key-by-key flow correct. PostgreSQL specifics, 5 Common mistakes, Performance, 4 interview answers present.","Visual: passed. Text evidence only: static JSON (2 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (8 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Limitation: SVG label wrapping not screenshot-confirmed.", "HX2 re-check: transform caption now 'on six Northwind products. Northwind has four products at 18.00 (1, 35, 39 and 76); this extract shows three.' Re-run in PGlite on full northwind.sql: products at 18.00 are 1, 35, 39, 76; the six listed products order 38, 29, 9, 1, 35, 39 as printed. Diff vs pre-fix: only caption and review. Vitest green; sql-note-03-fix-static/pdf.json clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: no ORDER BY, no order",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`ORDER BY` sorts the **final result** by one or more expressions, each `ASC` (default) or `DESC`, with optional `NULLS FIRST` or `NULLS LAST`.",
        },
        { type: "prose", md: "SQL tables have **no inherent order**. The only way to get rows back in a guaranteed order is `ORDER BY`." },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "Top-N reports, pagination and readable output depend on it. Interviewers look for **tie-breakers** and correct **NULL placement**.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: key by key",
      kicker: "2",
      layout: "two-col",
      covers: ["How it works", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "Comparing two rows",
            desc: "Two rows are compared on the first sort key. If they differ, that decides. If they tie, the second key decides, and so on. Rows tied on every key come back in an unspecified order.",
            direction: "down",
            nodes: [
              { id: "k1", label: "compare key 1", shape: "diamond" },
              { id: "done", label: "order decided", tone: "result" },
              { id: "k2", label: "compare key 2", shape: "diamond" },
              { id: "any", label: "tied on every key", sub: "unspecified order", tone: "warning" },
            ],
            edges: [
              { from: "k1", to: "done", label: "differ" },
              { from: "k1", to: "k2", label: "tie" },
              { from: "k2", to: "done", label: "differ" },
              { from: "k2", to: "any", label: "tie on all keys" },
            ],
            caption: "`ORDER BY` runs **after `SELECT` and `DISTINCT`**, so it can use select aliases and column positions.",
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT ...\nFROM table_name\nORDER BY expr1 [ASC | DESC] [NULLS FIRST | NULLS LAST],\n         expr2 [ASC | DESC] ...;",
          caption: "As printed.",
          annotations: [{ line: 3, note: "Each key has its own direction and NULL placement." }, { line: 4, note: "Later keys only break ties of earlier ones." }],
        },
        {
          type: "example",
          example: {
            title: "The printed multi-key query on a 5-customer sample",
            lang: "sql",
            setup: "CREATE TABLE customers (country text, city text, company_name text);\nINSERT INTO customers VALUES ('UK', 'London', 'B''s Beverages'), ('UK', 'London', 'Around the Horn'),\n  ('Germany', 'Berlin', 'Alfreds Futterkiste'), ('UK', 'Cowes', 'Island Trading'), ('France', 'Paris', 'Paris specialites');",
            code: "SELECT country, city, company_name\nFROM customers\nORDER BY country, city, company_name\nLIMIT 10;",
            run: "pglite",
            walkthrough: [
              {
                lines: [3, 3],
                md: "Country first; the three UK rows tie, so `city` decides (Cowes before London); the two London rows tie again, so `company_name` decides.",
              },
            ],
            outputNote: "The query is the printed one; the five customers are a small sample, not the Northwind table.",
            output: {
              kind: "table",
              columns: ["country", "city", "company_name"],
              rows: [
                ["France", "Paris", "Paris specialites"],
                ["Germany", "Berlin", "Alfreds Futterkiste"],
                ["UK", "Cowes", "Island Trading"],
                ["UK", "London", "Around the Horn"],
                ["UK", "London", "B's Beverages"],
              ],
            },
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Descending, aliases and NULL placement",
      kicker: "3",
      layout: "two-col",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name, unit_price\nFROM products\nORDER BY unit_price DESC\nLIMIT 5;",
          caption: "As printed.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT country, city, company_name\nFROM customers\nORDER BY country, city, company_name\nLIMIT 10;",
          caption: "Multiple keys. As printed (run on a sample in section 2).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id,\n       SUM(unit_price * quantity) AS gross\nFROM order_details\nGROUP BY order_id\nORDER BY gross DESC\nLIMIT 5;",
          caption: "Sort by an alias. As printed.",
          annotations: [{ line: 5, note: "`gross` exists because `ORDER BY` runs after `SELECT`.", tone: "result" }],
        },
        {
          type: "margin",
          tone: "warning",
          md: "A bare alias works; an alias **inside an expression** (`ORDER BY gross * -1`) fails in PostgreSQL with `column \"gross\" does not exist` (checked in PGlite).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id, shipped_date\nFROM orders\nORDER BY shipped_date DESC NULLS LAST, order_id\nLIMIT 5;",
          caption: "NULL placement. In PostgreSQL NULLs sort last for `ASC` and first for `DESC`. As printed.",
          annotations: [{ line: 3, note: "Unshipped orders moved to the **bottom** of a `DESC` sort." }],
        },
        {
          type: "example",
          example: {
            title: "DESC puts NULLs first unless told otherwise",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, shipped_date date);\nINSERT INTO orders VALUES (1, '2024-01-05'), (2, NULL), (3, '2024-01-09'), (4, NULL);",
            code: "SELECT string_agg(order_id::text, ', ' ORDER BY shipped_date DESC, order_id)            AS desc_default,\n       string_agg(order_id::text, ', ' ORDER BY shipped_date DESC NULLS LAST, order_id) AS desc_nulls_last\nFROM orders;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "Default `DESC`: the unshipped orders 2 and 4 come **first**." },
              { lines: [2, 2], md: "`NULLS LAST`: newest shipped first, unshipped at the end; `order_id` breaks the NULL tie." },
            ],
            output: { kind: "table", columns: ["desc_default", "desc_nulls_last"], rows: [["2, 4, 3, 1", "3, 1, 2, 4"]] },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Custom orders and deterministic tie-breakers",
      kicker: "4",
      layout: "wide",
      covers: ["Advanced examples", "Visual explanation"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT DISTINCT country,\n       CASE country WHEN 'USA' THEN 1 WHEN 'Germany' THEN 2 ELSE 3 END AS sort_key\nFROM customers\nORDER BY sort_key, country\nLIMIT 6;",
          caption: "Custom order with `CASE`: chosen countries first, then the rest alphabetically. As printed.",
          annotations: [{ line: 2, note: "USA gets 1, Germany 2, everything else 3." }, { line: 4, note: "`country` sorts the rest A to Z." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["country", "sort_key"],
          rows: [["USA", "1"], ["Germany", "2"], ["Argentina", "3"], ["Austria", "3"], ["Belgium", "3"], ["Brazil", "3"]],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_id, product_name, unit_price\nFROM products\nORDER BY unit_price DESC, product_id\nLIMIT 10;",
          caption: "Deterministic tie-breaker: several products share a price, so add the primary key. As printed.",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "Stored order: means nothing",
              columns: ["product_id", "unit_price"],
              rows: [["9", "97.00"], ["38", "263.50"], ["1", "18.00"], ["29", "123.79"], ["39", "18.00"], ["35", "18.00"]],
            },
          ],
          op: "ORDER BY unit_price DESC, product_id",
          opLang: "sql",
          output: {
            type: "table",
            caption: "Three products tie at 18.00: `product_id` orders them",
            highlightRows: [3, 4, 5],
            columns: ["product_id", "unit_price", "sort_position"],
            rows: [["38", "263.50", "1"], ["29", "123.79", "2"], ["9", "97.00", "3"], ["1", "18.00", "4"], ["35", "18.00", "5"], ["39", "18.00", "6"]],
          },
          caption: "The printed picture, extended to a tie and re-run in PGlite on six Northwind products. Northwind has four products at 18.00 (1, 35, 39 and 76); this extract shows three.",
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
          title: "Where NULL sorts by default",
          rowHeader: "Database",
          columns: [{ title: "ASC" }, { title: "DESC" }],
          rows: [{ label: "PostgreSQL", cells: ["last", "first"] }, { label: "SQL Server, MySQL", cells: ["first (NULL is smallest)", "last"] }],
          note: "With `SELECT DISTINCT`, every `ORDER BY` expression must appear in the select list.",
        },
        {
          type: "example",
          example: {
            title: "Text order depends on the collation",
            lang: "sql",
            code: "SELECT string_agg(x, ' ' ORDER BY x COLLATE \"C\") AS c_collation_order\nFROM (VALUES ('b'), ('B'), ('a'), ('A')) AS v(x);",
            run: "pglite",
            walkthrough: [
              {
                lines: [1, 1],
                md: "The `C` collation compares bytes: all upper-case letters sort before lower-case ones. Other collations can order the same strings differently.",
              },
            ],
            output: { kind: "table", columns: ["c_collation_order"], rows: [["A B a b"]] },
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Leaderboards and top-N reports.",
            "Stable pagination: sort key plus a unique column.",
            "Business-defined orders: status workflow, priority tiers.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and performance",
      kicker: "6",
      covers: ["Common mistakes", "Performance"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Breaks silently",
            tone: "warning",
            blocks: [{ type: "code", lang: "sql", code: "SELECT product_name, unit_price FROM products ORDER BY 2 DESC;" }],
          },
          right: { title: "Says what it means", tone: "result", blocks: [{ type: "code", lang: "sql", code: "... ORDER BY unit_price DESC, product_id;" }] },
          verdict: "A column position changes meaning when the select list changes.",
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "Relying on insertion order or \"it always came back sorted\".",
            "No tie-breaker before `LIMIT`: results can change between runs.",
            "Forgetting `NULLS LAST` on a `DESC` sort, so NULLs appear on top.",
            "Sorting inside a subquery and expecting the outer query to keep that order.",
          ],
        },
        {
          type: "callout",
          tone: "advanced",
          title: "Performance",
          md: "Sorting is O(n log n) and may **spill to disk** beyond `work_mem`. An index matching the `ORDER BY` (direction and NULLS order included) lets PostgreSQL read rows already sorted, which is especially fast with `LIMIT`.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "Is the order of rows guaranteed without ORDER BY?",
        "Where do NULLs sort in PostgreSQL?",
        "How do you implement a custom sort order?",
        "Why add a unique column to ORDER BY when paginating?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Order guaranteed without ORDER BY?", md: "**No.** It depends on the plan and can change at any time." },
            {
              title: "Where do NULLs sort in PostgreSQL?",
              md: "**Last** in ascending order, **first** in descending order. Override with `NULLS FIRST` / `NULLS LAST`.",
            },
            { title: "Custom sort order?", md: "`ORDER BY CASE col WHEN 'A' THEN 1 WHEN 'B' THEN 2 ELSE 3 END, col`." },
            { title: "Why a unique column when paginating?", md: "Without it, tied rows can move between pages, so rows get **skipped or repeated**." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "No `ORDER BY`, no order.",
    "Multiple keys sort left to right; `ASC` is the default.",
    "PostgreSQL: NULLs last for ASC, first for DESC.",
    "Aliases work in `ORDER BY`.",
    "Add a unique tie-breaker before `LIMIT`.",
    "Use `CASE` for custom orders.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
