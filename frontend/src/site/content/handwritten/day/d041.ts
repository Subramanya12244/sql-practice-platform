import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d041.md (Daily day 41). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d041",
  sourceHash: "047b5b29455c",
  title: "Day 41: LEFT, RIGHT and FULL joins",
  summary: "Outer joins keep the rows an inner join drops and fill the missing side with NULL: LEFT JOIN keeps every left row, RIGHT JOIN every right row and FULL JOIN both; after an outer join count the right key, not *, to get 0 for no match, find rows without a partner with an anti-join (LEFT JOIN ... WHERE right primary key IS NULL), and put conditions on the optional table in ON, because the same test in WHERE drops the unmatched rows and turns the left join back into an inner join.",
  author: "TC05",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC05", notes: [
    "Content: passed (HTC05, 2026-12-23). sourceHash matches (gate, 106/106 for the batch); read side by side with daily/days/d041.md in full; all 14 source fences verbatim (script); 6 sql run blocks re-run on the course Northwind in PGlite (all match the printed output); 4 added pglite example(s) re-run by the gate (match); revision solution re-run on Northwind (matches its outputNote summary); 22 annotation and walkthrough refs in range (script) and read against their lines; diagram edges, labels and tones checked against the text. Four-joins, FULL JOIN, anti-join and ON/WHERE examples checked against the text; highlights on FISSA and PARIS rows correct; revision answers (products 9, 17; category counts sum 77) re-run.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (3 drawn); PDF JSON 13 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 8 or fewer, labels). Limitation: the DOM JSON qa/tn/daily-common-05-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Write `LEFT JOIN`, `RIGHT JOIN` and `FULL JOIN` and say which rows each keeps.",
          "Read the NULL columns of unmatched rows, and count with `COUNT(column)` to get 0 for no matches.",
          "Find rows with no partner with an anti-join: `LEFT JOIN ... WHERE right_key IS NULL`.",
          "Explain why a right-table filter in `WHERE` turns a left join into an inner join, and when to use `ON`.",
          "Choose between inner and outer joins for a business question.",
        ] },
      ],
    },
    {
      id: "inner-loses",
      heading: "What the inner join loses",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "What the inner join loses"],
      blocks: [
        { type: "callout", tone: "definition", title: "Outer join", md: "Keeps the **unmatched** rows of one or both tables and fills the columns of the missing side with NULL. Needed for \"every customer and their number of orders, **including customers with none**\": an inner join silently drops them and the report is incomplete." },
        {
          type: "example",
          example: {
            title: "Four joins on the same two tables",
            lang: "sql",
            setup: "CREATE TABLE a (id INTEGER PRIMARY KEY);\nCREATE TABLE b (id INTEGER PRIMARY KEY);\nINSERT INTO a VALUES (1), (2), (3);\nINSERT INTO b VALUES (2), (3), (4);",
            code: "SELECT 'INNER' AS join_type, COUNT(*) AS result_rows FROM a INNER JOIN b ON a.id = b.id\nUNION ALL\nSELECT 'LEFT', COUNT(*) FROM a LEFT JOIN b ON a.id = b.id\nUNION ALL\nSELECT 'RIGHT', COUNT(*) FROM a RIGHT JOIN b ON a.id = b.id\nUNION ALL\nSELECT 'FULL', COUNT(*) FROM a FULL JOIN b ON a.id = b.id;",
            run: "pglite",
            output: {"kind":"table","columns":["join_type","result_rows"],"rows":[["INNER","2"],["LEFT","3"],["RIGHT","3"],["FULL","4"]]},
            walkthrough: [
              { lines: [1, 1], md: "Matched pairs only: 2 and 3." },
              { lines: [3, 3], md: "Plus `a`'s unmatched 1." },
              { lines: [5, 5], md: "Plus `b`'s unmatched 4 instead." },
              { lines: [7, 7], md: "Both: 1, 2, 3, 4." },
            ],
          },
        },
      ],
    },
    {
      id: "left-join",
      heading: "LEFT JOIN",
      kicker: "3",
      layout: "wide",
      covers: ["LEFT JOIN"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "LEFT JOIN: every left row survives",
            desc: "Each row of the left table, written before JOIN, looks for matching rows in the right table. With one or more matches it gives one row per match. With no match it still appears once, with NULL in every right-table column. So the result has at least as many rows as the left table.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "left", label: "left row", sub: "customers c", shape: "db" },
              { id: "match", label: "matches in right?", shape: "diamond" },
              { id: "many", label: "one row per match", sub: "ALFKI x 2 orders", tone: "result" },
              { id: "nulls", label: "one row, right NULL", sub: "FISSA, PARIS", tone: "warning" },
            ],
            edges: [
              { from: "left", to: "match" },
              { from: "match", to: "many", label: "1 or more" },
              { from: "match", to: "nulls", label: "none" },
            ],
            caption: "Card files again: an inner join throws away customer cards with no slips; a left join keeps the card and clips a **blank** slip to it. Northwind: 91 customers give 102 rows, 100 orders matched plus 2 unmatched customers.",
          },
        },
        {
          type: "dataframe",
          name: "customers c LEFT JOIN orders o",
          columns: ["customer_id", "company_name", "order_id"],
          rows: [["ALFKI", "Alfreds Futterkiste", 10248], ["ALFKI", "Alfreds Futterkiste", 10339], ["FISSA", "FISSA Fabrica Inter. Salchichas", null], ["PARIS", "Paris spécialités", null]],
          highlight: { rows: [2, 3], tone: "warning" },
          caption: "Example 1's printed output: ALFKI once per order; FISSA and PARIS once each with a NULL `order_id`.",
        },
      ],
    },
    {
      id: "right-full",
      heading: "RIGHT JOIN and FULL JOIN",
      kicker: "4",
      layout: "wide",
      covers: ["RIGHT JOIN and FULL JOIN"],
      blocks: [
        { type: "comparison", title: "The outer join family", columns: [{ title: "Keeps" }, { title: "Note" }], rows: [
          { label: "`A LEFT JOIN B`", cells: ["all rows of A", "most people always write this, keep-table first"] },
          { label: "`B RIGHT JOIN A`", cells: ["all rows of A", "the mirror image: exactly the same rows"] },
          { label: "`A FULL JOIN B`", cells: ["all rows of both", "reconciling two lists: what exists in one system and not the other"] },
        ], note: "`OUTER` is optional in all three: `FULL OUTER JOIN` = `FULL JOIN`." },
        {
          type: "example",
          example: {
            title: "FULL JOIN: NULLs on either side",
            lang: "sql",
            setup: "CREATE TABLE a (id INTEGER PRIMARY KEY);\nCREATE TABLE b (id INTEGER PRIMARY KEY);\nINSERT INTO a VALUES (1), (2), (3);\nINSERT INTO b VALUES (2), (3), (4);",
            code: "SELECT a.id AS a_id, b.id AS b_id\nFROM a\nFULL JOIN b ON a.id = b.id\nORDER BY COALESCE(a.id, b.id);",
            run: "pglite",
            output: {"kind":"table","columns":["a_id","b_id"],"rows":[["1",null],["2","2"],["3","3"],[null,"4"]]},
            walkthrough: [
              { lines: [3, 3], md: "Matched pairs, plus left rows with right NULL (1), plus right rows with left NULL (4)." },
              { lines: [4, 4], md: "Neither key alone is filled on every row; `COALESCE` gives one to sort by." },
            ],
          },
        },
      ],
    },
    {
      id: "counting",
      heading: "Counting through a left join",
      kicker: "5",
      layout: "wide",
      covers: ["Counting through a left join"],
      blocks: [
        {
          type: "compare",
          left: { title: "`COUNT(*)`", tone: "warning", blocks: [{ type: "prose", md: "Counts rows. An unmatched customer is still **one row**, so it reports 1 for a customer with no orders." }] },
          right: { title: "`COUNT(o.order_id)`", tone: "result", blocks: [{ type: "prose", md: "Counts non-NULL values (day 36): **0** for no orders. After an outer join, count a column of the right table, preferably its key." }] },
        },
      ],
    },
    {
      id: "anti-join",
      heading: "Anti-join: rows with no match",
      kicker: "6",
      layout: "wide",
      covers: ["Anti-join: rows with no match"],
      blocks: [
        { type: "callout", tone: "definition", title: "Anti-join", md: "Left join, then keep the rows where the right key is NULL: `WHERE o.order_id IS NULL`. Only rows that found no match have a NULL **primary key** on the right. Day 48 shows another way to write it." },
        {
          type: "example",
          example: {
            title: "Test the right primary key, not a nullable column",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id VARCHAR(5) PRIMARY KEY);\nCREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id VARCHAR(5), shipped_date DATE);\nINSERT INTO customers VALUES ('ALFKI'), ('ANATR'), ('FISSA');\nINSERT INTO orders VALUES (1, 'ALFKI', '1998-05-01'), (2, 'ANATR', NULL);",
            code: "SELECT c.customer_id,\n       o.order_id IS NULL AS no_order_by_key,\n       o.shipped_date IS NULL AS no_order_by_date\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nORDER BY c.customer_id;",
            run: "pglite",
            output: {"kind":"table","columns":["customer_id","no_order_by_key","no_order_by_date"],"rows":[["ALFKI","false","false"],["ANATR","false","true"],["FISSA","true","true"]]},
            walkthrough: [
              { lines: [2, 2], md: "The key is NULL only for FISSA, which really has no order." },
              { lines: [3, 3], md: "ANATR has an order that is not shipped yet: testing `shipped_date` gives a false hit." },
            ],
          },
        },
      ],
    },
    {
      id: "on-or-where",
      heading: "Filtering an outer join: ON or WHERE",
      kicker: "7",
      layout: "wide",
      covers: ["Filtering an outer join: ON or WHERE"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where the right-table test goes",
            desc: "Question: each customer with their orders from 1998. With the date test in ON it is part of the matching rule: customers without a 1998 order are kept with NULLs, so all customers stay. With the date test in WHERE it runs after the join: unmatched customers have a NULL order_date, the comparison is unknown, and those rows are dropped, so the left join acts like an inner join.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "q", label: "customers + 1998 orders", shape: "pill" },
              { id: "on", label: "test in ON", sub: "part of matching", tone: "definition" },
              { id: "where", label: "test in WHERE", sub: "after the join", tone: "warning" },
              { id: "keep", label: "all customers kept", sub: "NULLs for no match", tone: "result" },
              { id: "drop", label: "unmatched dropped", sub: "NULL date: unknown", tone: "warning" },
            ],
            edges: [
              { from: "q", to: "on" },
              { from: "q", to: "where" },
              { from: "on", to: "keep" },
              { from: "where", to: "drop" },
            ],
            caption: "Rule: conditions on the preserved (left) table go in `WHERE`; conditions on the optional (right) table that should only limit which partners count go in `ON`.",
          },
        },
        {
          type: "example",
          example: {
            title: "Same test, two placements",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id VARCHAR(5) PRIMARY KEY);\nCREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id VARCHAR(5), order_date DATE);\nINSERT INTO customers VALUES ('ALFKI'), ('ANATR'), ('FISSA');\nINSERT INTO orders VALUES (1, 'ALFKI', '1998-02-10'), (2, 'ANATR', '1997-06-01');",
            code: "SELECT 'date test in ON' AS placement, COUNT(*) AS result_rows\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id AND o.order_date >= '1998-01-01'\nUNION ALL\nSELECT 'date test in WHERE', COUNT(*)\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_date >= '1998-01-01';",
            run: "pglite",
            output: {"kind":"table","columns":["placement","result_rows"],"rows":[["date test in ON","3"],["date test in WHERE","1"]]},
            walkthrough: [
              { lines: [3, 3], md: "In `ON`: ALFKI matches; ANATR (1997 only) and FISSA (none) stay with NULLs: 3 rows." },
              { lines: [8, 8], md: "In `WHERE`: ANATR's 1997 row fails, FISSA's NULL date is unknown: only ALFKI is left." },
            ],
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "8",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "\"LEFT JOIN = inner join plus a few rows\"", tone: "warning", blocks: [{ type: "prose", md: "It is not about the left table being bigger. It means every left row is kept **at least once**. A left row with several matches still multiplies exactly as in an inner join: day 40's warning about repeated values holds." }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Completeness is a business requirement: all customers (inactive too), all products (unsold too), all employees (no sales this quarter too). Inner-join reports quietly hide the zero rows, often the most interesting ones." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT l.column, r.column\nFROM left_table l\nLEFT JOIN right_table r ON l.key = r.key;", caption: "The left table is the one written before `JOIN`.", annotations: [
          { line: 2, note: "every row survives" },
        ] },
        { type: "code", lang: "sql", code: "SELECT l.column\nFROM left_table l\nLEFT JOIN right_table r ON l.key = r.key\nWHERE r.primary_key IS NULL;\n\nLEFT JOIN right_table r ON l.key = r.key AND r.some_column >= value", caption: "Anti-join, and a filter that belongs in `ON`.", annotations: [
          { line: 4, note: "no partner" },
          { line: 6, note: "limits partners, keeps left rows" },
        ] },
        { type: "table", columns: ["Join", "Keeps", "NULLs appear in"], rows: [
          ["`INNER JOIN`", "Matched pairs only", "Nowhere"],
          ["`LEFT JOIN`", "All left rows, matched or not", "Right columns of unmatched left rows"],
          ["`RIGHT JOIN`", "All right rows, matched or not", "Left columns of unmatched right rows"],
          ["`FULL JOIN`", "All rows of both tables", "Either side, for unmatched rows"],
        ] },
        { type: "comparison", title: "Patterns", columns: [{ title: "Use" }], rows: [
          { label: "`COUNT(r.key)`", cells: ["Count right-side matches; 0 when none"], verdict: "good" },
          { label: "`WHERE r.key IS NULL` after a left join", cells: ["Left rows without a match (anti-join)"] },
          { label: "Right-table filter in `ON`", cells: ["Keep unmatched left rows"], verdict: "good" },
          { label: "Right-table filter in `WHERE`", cells: ["Drops unmatched rows (acts like an inner join)"], verdict: "bad" },
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: NULLs for the missing side, COUNT(*) against COUNT(key)",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A left join shows the missing side as NULL", "Example 2: COUNT(*) against COUNT(right key)"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT c.customer_id, c.company_name, o.order_id\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE c.customer_id IN ('ALFKI', 'FISSA', 'PARIS')\nORDER BY c.customer_id, o.order_id;", caption: "Example 1: ALFKI has two orders, FISSA and PARIS none", annotations: [
          { line: 4, note: "filters the preserved left table: safe" },
        ] },
        { type: "code", lang: "text", code: "customer_id | company_name | order_id\nALFKI | Alfreds Futterkiste | 10248\nALFKI | Alfreds Futterkiste | 10339\nFISSA | FISSA Fabrica Inter. Salchichas | NULL\nPARIS | Paris spécialités | NULL", caption: "Output shown in the lesson." },
        { type: "code", lang: "sql", code: "SELECT c.customer_id,\n       COUNT(*) AS rows_after_join,\n       COUNT(o.order_id) AS orders\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.customer_id\nORDER BY orders, c.customer_id\nLIMIT 4;", caption: "Example 2: the four customers with the fewest orders", annotations: [
          { line: 2, note: "1 for an unmatched customer" },
          { line: 3, note: "the real number: 0" },
        ] },
        { type: "code", lang: "text", code: "customer_id | rows_after_join | orders\nFISSA | 1 | 0\nPARIS | 1 | 0\nBOTTM | 1 | 1\nBSBEV | 1 | 1", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: anti-join, RIGHT JOIN",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Anti-join, customers who never ordered", "Example 4: RIGHT JOIN keeps the right table"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT c.customer_id, c.company_name\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_id IS NULL\nORDER BY c.customer_id;", caption: "Example 3: customers who never ordered", annotations: [
          { line: 4, note: "`orders`' primary key: NULL only when unmatched" },
        ] },
        { type: "code", lang: "text", code: "customer_id | company_name\nFISSA | FISSA Fabrica Inter. Salchichas\nPARIS | Paris spécialités", caption: "Output shown in the lesson: the two customers from the dataset notes." },
        { type: "code", lang: "sql", code: "SELECT e.employee_id, e.last_name, COUNT(o.order_id) AS orders\nFROM orders o\nRIGHT JOIN employees e ON o.employee_id = e.employee_id\nGROUP BY e.employee_id, e.last_name\nORDER BY e.employee_id;", caption: "Example 4: every employee kept", annotations: [
          { line: 3, note: "`employees` is on the right" },
        ] },
        { type: "code", lang: "text", code: "employee_id | last_name | orders\n1 | Davolio | 11\n2 | Fuller | 11\n3 | Leverling | 11\n4 | Peacock | 11\n5 | Buchanan | 0\n6 | Suyama | 22\n7 | King | 11\n8 | Callahan | 11\n9 | Dodsworth | 11", caption: "Output shown in the lesson. Buchanan shows 0; order 10347 (no employee) is not kept, because it is on the non-preserved side." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: FULL JOIN, a condition in ON",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: FULL JOIN finds unmatched rows on both sides", "Example 6: A condition in ON keeps every customer"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT e.employee_id, e.last_name, o.order_id\nFROM employees e\nFULL JOIN orders o ON o.employee_id = e.employee_id\nWHERE e.employee_id IS NULL OR o.order_id IS NULL\nORDER BY o.order_id NULLS LAST;", caption: "Example 5: only the unmatched rows of either side", annotations: [
          { line: 4, note: "unmatched on the left or on the right" },
        ] },
        { type: "code", lang: "text", code: "employee_id | last_name | order_id\nNULL | NULL | 10347\n5 | Buchanan | NULL", caption: "Output shown in the lesson: order 10347 has no employee; Buchanan has no order." },
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS result_rows,\n       COUNT(o.order_id) AS matched_1998_orders,\n       COUNT(*) FILTER (WHERE o.order_id IS NULL) AS customers_without_1998_order\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\n                  AND o.order_date >= '1998-01-01';", caption: "Example 6: the date test is part of the join rule", annotations: [
          { line: 6, note: "in `ON`: no customer is dropped" },
        ] },
        { type: "code", lang: "text", code: "result_rows | matched_1998_orders | customers_without_1998_order\n92 | 33 | 59", caption: "Output shown in the lesson. 92 rows for 91 customers: one customer has two 1998 orders. In `WHERE`, the 59 would vanish, leaving 33 rows." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Outer joins at work", columns: [{ title: "Pattern" }, { title: "Question" }], rows: [
          { label: "Zero-inclusive reports", cells: ["left join + `COUNT(right.key)` (Example 2)", "orders per customer, units per product, zeros shown"] },
          { label: "Finding gaps", cells: ["anti-join (Example 3)", "who never ordered, products never sold, employees without sales"] },
          { label: "Reconciling two sources", cells: ["full join (Example 5)", "what is missing from each side: first step of migration checks"] },
          { label: "Time-limited activity", cells: ["date test in `ON` (Example 6)", "last year's orders while keeping inactive customers"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`COUNT(*)` after a left join: 1 order for customers with none.",
            "`WHERE o.order_id = NULL`: never returns rows.",
            "`WHERE o.order_date >= '1998-01-01'` on the right table: customers vanish.",
            "Anti-join on a nullable column such as `o.shipped_date`.",
            "The table to keep on the right of a `LEFT JOIN`.",
            "Grouping a `FULL JOIN` by one side's key only.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Count `o.order_id`.",
            "`IS NULL`.",
            "Move the condition into `ON`.",
            "Test the right primary key.",
            "Keep the \"all rows\" table first.",
            "Remember NULLs on both sides.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "LEFT JOIN", md: "the left table survives; NULLs fill the right side" },
          { term: "Right key", md: "count it; test it for `IS NULL`" },
          { term: "Filters", md: "left-table filter: `WHERE`; optional-table filter that must not drop rows: `ON`" },
          { term: "Northwind", md: "91 customers, 100 orders matched, 102 rows after the left join" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 42 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Query 1", md: "`product_id` and `product_name` of products that never appear in `order_details`, with an anti-join, by `product_id`." },
          { title: "Query 2", md: "Every category's `category_name` with its number of products: left join `categories` to `products`, `COUNT(p.product_id)`, by `category_name`." },
          { title: "Check", md: "Query 1 returns products 9 and 17; query 2's counts add up to 77." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1) products never sold\nSELECT p.product_id, p.product_name\nFROM products p\nLEFT JOIN order_details od ON od.product_id = p.product_id\nWHERE od.order_id IS NULL\nORDER BY p.product_id;\n\n-- (2) products per category, zeros included\nSELECT c.category_name, COUNT(p.product_id) AS products\nFROM categories c\nLEFT JOIN products p ON p.category_id = c.category_id\nGROUP BY c.category_name\nORDER BY c.category_name;",
            run: "none",
            output: { kind: "text", text: "query 1: 9 Mishi Kobe Niku, 17 Alice Mutton\nquery 2: Beverages 12, Condiments 12, Confections 13, Dairy Products 10, Grains/Cereals 7, Meat/Poultry 6, Produce 5, Seafood 12 (sum 77)" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run of these queries against the course's Northwind copy.",
            walkthrough: [
              { lines: [4, 5], md: "`order_id` is part of `order_details`' primary key, so it is NULL only for unmatched products." },
              { lines: [9, 11], md: "Count the right key so an empty category would show 0." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 42 (self, cross and multi-table joins)", md: "Run `SELECT employee_id, last_name, reports_to FROM employees ORDER BY employee_id;` and think how you would show each employee's manager's name. Day 42: self joins, cross joins, and joins of three or more tables." },
      ],
    },
  ],
  takeaways: [
    "`LEFT JOIN` keeps every left row, NULLs in the right columns when unmatched; `RIGHT` mirrors it; `FULL` keeps both.",
    "`COUNT(*)` counts an unmatched row as 1; `COUNT(right.key)` counts real matches and gives 0.",
    "Anti-join: `LEFT JOIN ... WHERE right.primary_key IS NULL`.",
    "A right-table condition in `WHERE` removes unmatched rows; in `ON` it only limits which partners match.",
    "A left join still multiplies rows when a left row has several matches.",
  ],
});
