import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/fundamentals/distinct.md (/notes/distinct). Converter TS3. */
const ORDERS = "CREATE TABLE orders (order_id int, customer_id text, order_date date);\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', '2023-08-25'), (10692, 'ALFKI', '2023-10-03'), (11011, 'ALFKI', '2024-04-09'),\n  (10308, 'ANATR', '2022-09-18'), (10926, 'ANATR', '2024-03-04'),\n  (10365, 'ANTON', '2022-11-27');";
const CITIES = "CREATE TABLE customers (country text, city text);\nINSERT INTO customers VALUES\n  ('Germany', 'Berlin'), ('Germany', 'Berlin'), ('Germany', 'Aachen'),\n  ('France', 'Paris'), ('UK', NULL), ('UK', NULL);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:distinct",
  sourceHash: "56f2ff0b31f2",
  title: "DISTINCT: one copy of each result row",
  summary: "How SELECT DISTINCT removes duplicate whole rows, how COUNT(DISTINCT col) counts unique non-NULL values, how PostgreSQL's DISTINCT ON keeps one row per key, and why DISTINCT must not hide a bad join.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed HTS3 [minor] walkthrough step 2 now points at lines [1, 1] (SELECT DISTINCT line). Please re-check.", "Content: changes-requested [minor], 1 defect. simple / example \"The printed country-city query on a 6-row sample\", walkthrough step 2 | wrong: lines [3, 3] (the ORDER BY line) for \"The two UK rows with a NULL city collapse into one: NULLs are equal for `DISTINCT`.\" | right: lines [1, 1] (the `SELECT DISTINCT country, city` line), where the deduplication happens. Everything else checked: side-by-side read of the 163-line source; 7 of 8 printed fences verbatim (fence 7, the ASCII before/after picture, is redrawn as the section-1 transform with the same five input rows and an honest note that the order is sorted); Definition, How it works, PostgreSQL specifics, the 4 Common mistakes, Performance and 4 interview answers all match the source; every example output (country-city, unique counts, DISTINCT ON, duplicate finder, COUNT(DISTINCT (a, b)) = 4) is a gate-checked PGlite run, and the small-sample ones carry a clear outputNote; DISTINCT ON transform rows and highlights (0, 3, 5) match the sample sorted by the printed ORDER BY; syntax annotations on lines 1, 2, 3, 5 match. I also confirmed in PGlite that `SELECT DISTINCT country FROM customers ORDER BY city` is rejected (\"for SELECT DISTINCT, ORDER BY expressions must appear in select list\").","Visual: passed. Text evidence only: static JSON (3 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (8 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). The flow diagram follows the logical order FROM/WHERE, SELECT, DISTINCT, ORDER BY. Limitation: wrapping of the transform op label at 390 px is not screenshot-confirmed.", "HX2 re-check: walkthrough step 2 lines [1, 1] = `SELECT DISTINCT country, city` line. Diff vs pre-fix: only that line and review. Vitest green; sql-note-03-fix-static/pdf.json clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: collapse identical rows",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters", "Visual explanation"],
      blocks: [
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              columns: ["country"],
              rows: [["Germany"], ["Germany"], ["France"], ["Spain"], ["France"]],
              caption: "`SELECT country`: 5 rows",
            },
          ],
          op: "SELECT DISTINCT country ... ORDER BY country",
          opLang: "sql",
          output: { type: "table", caption: "3 rows (re-run in PGlite)", columns: ["country"], rows: [["France"], ["Germany"], ["Spain"]] },
          caption: "The printed picture, redrawn. Without `ORDER BY` the order of the distinct rows is **not guaranteed**, so this run sorts them.",
        },
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`SELECT DISTINCT` removes duplicate rows from the result. Two rows are duplicates when **every** selected column is equal; **NULLs count as equal** to each other here.",
        },
        {
          type: "prose",
          md: "Joins and projections often produce repeated rows. `DISTINCT` collapses identical result rows into one; `COUNT(DISTINCT col)` counts unique values.",
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "\"How many unique customers?\" and \"list each country once\" are everyday questions. Interviewers also check that you do **not** use `DISTINCT` to hide a bad join.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "Where DISTINCT runs, and its syntax",
      kicker: "2",
      covers: ["How it works", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "DISTINCT in logical order",
            desc: "Logical order of a query: FROM, WHERE, GROUP BY and HAVING, then SELECT computes the output rows, then DISTINCT removes duplicates by sorting or hashing, then ORDER BY sorts and LIMIT cuts.",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM / WHERE", sub: "rows" },
              { id: "sel", label: "SELECT", sub: "output columns" },
              { id: "dis", label: "DISTINCT", sub: "sort or hash", tone: "definition" },
              { id: "ord", label: "ORDER BY", sub: "then LIMIT" },
            ],
            edges: [{ from: "from", to: "sel" }, { from: "sel", to: "dis" }, { from: "dis", to: "ord" }],
            caption: "`DISTINCT` runs **after `SELECT` and before `ORDER BY`**. PostgreSQL removes duplicates by sorting or hashing the result rows.",
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT DISTINCT col1, col2 FROM table_name;\nSELECT COUNT(DISTINCT col) FROM table_name;\nSELECT DISTINCT ON (group_col) col1, col2\nFROM table_name\nORDER BY group_col, sort_col DESC;          -- PostgreSQL only",
          caption: "The three forms, as printed.",
          annotations: [
            { line: 1, note: "Duplicates judged on **both** columns together." },
            { line: 2, note: "Counts unique **non-NULL** values." },
            { line: 3, note: "One row per `group_col`: the first by `ORDER BY`.", tone: "advanced" },
            { line: 5, note: "Leftmost `ORDER BY` key must match the `DISTINCT ON` key." },
          ],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples: the whole row counts",
      kicker: "3",
      layout: "two-col",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT DISTINCT country\nFROM customers\nORDER BY country;",
          caption: "Each customer country once. As printed; written for the site's Northwind dataset, not re-run here.",
        },
        {
          type: "example",
          example: {
            title: "The printed country-city query on a 6-row sample",
            lang: "sql",
            setup: CITIES,
            code: "SELECT DISTINCT country, city\nFROM customers\nORDER BY country, city\nLIMIT 10;",
            run: "pglite",
            walkthrough: [
              {
                lines: [1, 1],
                md: "Duplicates are judged on the pair: Germany/Berlin appears twice and is kept once, but Germany/Aachen is a different row.",
              },
              { lines: [1, 1], md: "The two UK rows with a NULL city collapse into one: NULLs are equal for `DISTINCT`." },
            ],
            outputNote: "The query is the printed one; the six customers are a small sample, not the Northwind table.",
            output: { kind: "table", columns: ["country", "city"], rows: [["France", "Paris"], ["Germany", "Aachen"], ["Germany", "Berlin"], ["UK", null]] },
          },
        },
      ],
    },
    {
      id: "counting",
      heading: "Counting unique values",
      kicker: "4",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "The printed unique-count query on a 5-order sample",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, customer_id text, employee_id int);\nINSERT INTO orders VALUES (1, 'ALFKI', 1), (2, 'ALFKI', 2), (3, 'ANATR', 1), (4, 'BONAP', NULL), (5, 'BONAP', 3);",
            code: "SELECT COUNT(*)                    AS orders,\n       COUNT(DISTINCT customer_id) AS customers_who_ordered,\n       COUNT(DISTINCT employee_id) AS employees_who_sold\nFROM orders;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "`COUNT(*)` counts all 5 rows." },
              { lines: [2, 2], md: "ALFKI, ANATR, BONAP: 3 unique customers." },
              { lines: [3, 3], md: "Employees 1, 2, 3: the NULL of order 4 is **ignored**, so 3, not 4." },
            ],
            outputNote: "The query is the printed one; the five orders are a small sample, not the Northwind table.",
            output: { kind: "table", columns: ["orders", "customers_who_ordered", "employees_who_sold"], rows: [["5", "3", "3"]] },
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT employee_id, COUNT(DISTINCT customer_id) AS customers_served\nFROM orders\nWHERE employee_id IS NOT NULL\nGROUP BY employee_id\nORDER BY customers_served DESC;",
          caption: "Unique customers served per employee. As printed; written for the site's Northwind dataset, not re-run here.",
          annotations: [{ line: 1, note: "Unique count **per group**." }, { line: 3, note: "Drops the order with no employee before grouping." }],
        },
      ],
    },
    {
      id: "one-per-group",
      heading: "DISTINCT ON: one row per key, and finding duplicates",
      kicker: "5",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "Sorted by the `ORDER BY`",
              highlightRows: [0, 3, 5],
              columns: ["customer_id", "order_id", "order_date"],
              rows: [
                ["ALFKI", "11011", "2024-04-09"],
                ["ALFKI", "10692", "2023-10-03"],
                ["ALFKI", "10643", "2023-08-25"],
                ["ANATR", "10926", "2024-03-04"],
                ["ANATR", "10308", "2022-09-18"],
                ["ANTON", "10365", "2022-11-27"],
              ],
            },
          ],
          op: "DISTINCT ON (customer_id)",
          opLang: "sql",
          output: {
            type: "table",
            caption: "First row of each customer",
            columns: ["customer_id", "order_id", "order_date"],
            rows: [["ALFKI", "11011", "2024-04-09"], ["ANATR", "10926", "2024-03-04"], ["ANTON", "10365", "2022-11-27"]],
          },
          caption: "Both tables re-run in PGlite on the 6-order sample below. The highlighted rows are the first of each group.",
        },
        {
          type: "example",
          example: {
            title: "The printed latest-order query on a 6-order sample",
            lang: "sql",
            setup: ORDERS,
            code: "SELECT DISTINCT ON (customer_id)\n       customer_id, order_id, order_date\nFROM orders\nORDER BY customer_id, order_date DESC, order_id DESC\nLIMIT 10;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 2], md: "Keep **one** row per `customer_id` and return three columns." },
              { lines: [4, 4], md: "Within a customer, newest date first; `order_id DESC` breaks date ties. The first row wins." },
            ],
            outputNote: "The query is the printed one; the six orders are a small sample, not the Northwind table.",
            output: {
              kind: "table",
              columns: ["customer_id", "order_id", "order_date"],
              rows: [["ALFKI", "11011", "2024-04-09"], ["ANATR", "10926", "2024-03-04"], ["ANTON", "10365", "2022-11-27"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "The printed duplicate finder on a 6-customer sample",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text, city text, country text);\nINSERT INTO customers VALUES ('A', 'London', 'UK'), ('B', 'London', 'UK'), ('C', 'Madrid', 'Spain'),\n  ('D', 'Madrid', 'Spain'), ('E', 'Madrid', 'Spain'), ('F', 'Paris', 'France');",
            code: "SELECT city, country, COUNT(*) AS customers\nFROM customers\nGROUP BY city, country\nHAVING COUNT(*) > 1\nORDER BY customers DESC;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "One group per (city, country)." },
              { lines: [4, 4], md: "Keep only groups that occur more than once: the duplicates `DISTINCT` would hide." },
            ],
            outputNote: "The query is the printed one; the six customers are a small sample, not the Northwind table.",
            output: { kind: "table", columns: ["city", "country", "customers"], rows: [["Madrid", "Spain", "3"], ["London", "UK", "2"]] },
          },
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
          type: "glossary",
          items: [
            { term: "DISTINCT ON (...)", md: "A PostgreSQL extension. Its expressions must match the **leftmost** `ORDER BY` items.", tone: "advanced" },
            { term: "COUNT(DISTINCT a, b)", md: "Not allowed. Use `COUNT(DISTINCT (a, b))` with a row value, or a subquery.", tone: "warning" },
            { term: "IS DISTINCT FROM", md: "A NULL-safe comparison, **unrelated** to `SELECT DISTINCT`." },
          ],
        },
        {
          type: "example",
          example: {
            title: "COUNT(DISTINCT (a, b)) with a row value",
            lang: "sql",
            setup: CITIES,
            code: "SELECT COUNT(*)                        AS total_rows,\n       COUNT(DISTINCT country)         AS countries,\n       COUNT(DISTINCT city)            AS cities,\n       COUNT(DISTINCT (country, city)) AS country_city_pairs\nFROM customers;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "The two NULL cities are skipped: Berlin, Aachen, Paris." },
              { lines: [4, 4], md: "A row value such as ('UK', NULL) is itself not NULL, so the UK pair is counted." },
            ],
            output: { kind: "table", columns: ["total_rows", "countries", "cities", "country_city_pairs"], rows: [["6", "3", "3", "4"]] },
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Unique visitors, buyers or products sold in a period.",
            "Dropdown lists of countries or categories.",
            "One representative row per key with `DISTINCT ON`.",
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
          type: "compare",
          left: {
            title: "Hides a fan-out",
            tone: "warning",
            blocks: [{ type: "code", lang: "sql", code: "SELECT DISTINCT c.* FROM customers c JOIN orders o USING (customer_id)" }],
          },
          right: {
            title: "Asks the real question",
            tone: "result",
            blocks: [{ type: "code", lang: "sql", code: "... WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)" }],
          },
          verdict: "The join repeats each customer once per order; `DISTINCT` then sorts or hashes them all away. Fix the join, aggregate first, or use `EXISTS`.",
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "`DISTINCT` is **not** per first column: it applies to the whole row.",
            "`SELECT DISTINCT ... ORDER BY col_not_selected`: PostgreSQL rejects it.",
            "`COUNT(DISTINCT col)` ignores NULLs.",
          ],
        },
        {
          type: "callout",
          tone: "advanced",
          title: "Performance",
          md: "`DISTINCT` needs a **sort or hash over the full result**: memory and time on large sets. If you only need existence, `EXISTS` is cheaper than `DISTINCT` on a join. An index on the `DISTINCT ON` key plus sort column helps.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "What is the difference between DISTINCT and GROUP BY?",
        "Does COUNT(DISTINCT col) count NULL?",
        "How do you get one row per group in PostgreSQL?",
        "Why is \"SELECT DISTINCT\" after a join a code smell?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "DISTINCT versus GROUP BY?",
              md: "Both can produce unique rows. `GROUP BY` also computes **aggregates per group**. For plain deduplication they usually produce the same plan.",
            },
            { title: "Does COUNT(DISTINCT col) count NULL?", md: "**No.** Aggregate functions other than `COUNT(*)` ignore NULLs." },
            {
              title: "One row per group in PostgreSQL?",
              md: "`DISTINCT ON (group) ... ORDER BY group, sort DESC`, or portable `ROW_NUMBER() OVER (PARTITION BY group ORDER BY sort DESC) = 1`.",
            },
            {
              title: "Why is SELECT DISTINCT after a join a smell?",
              md: "It often hides a **fan-out** from a one-to-many join. The real fix is joining at the right grain or using `EXISTS`.",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`DISTINCT` deduplicates whole result rows.",
    "`COUNT(DISTINCT col)` counts unique non-NULL values.",
    "`DISTINCT ON` (PostgreSQL) keeps the first row per key by `ORDER BY`.",
    "Use `GROUP BY ... HAVING COUNT(*) > 1` to find duplicates.",
    "Do not use `DISTINCT` to mask join fan-out.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 7,
      reason: "Plain-text before/after picture; redrawn natively as the transform diagram in section 1 with the same five input rows.",
    },
  ],
});
