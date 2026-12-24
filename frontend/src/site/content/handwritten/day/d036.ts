import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d036.md (Daily day 36). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d036",
  sourceHash: "4a68b8216efc",
  title: "Day 36: Aggregate functions",
  summary: "An aggregate reads many rows and returns one value, and without GROUP BY the whole filtered set becomes one output row; COUNT(*) counts rows, COUNT(column) non-NULL values and COUNT(DISTINCT column) different non-NULL values, every other aggregate skips NULLs (AVG divides by the values, not the rows), an empty set gives 0 for COUNT and NULL for the rest, WHERE runs before the aggregate and cannot contain one, and ROUND with a numeric cast keeps figures stable.",
  author: "TC05",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX1", notes: ["lead: fixed many-to-one transform ids (10248-10251 -> 1-4) and caption per HTC05 [minor].", 
    "Content: changes-requested [minor] x1 (HTC05, 2026-12-23). sourceHash matches (gate, 106/106 for the batch); read side by side with daily/days/d036.md in full; all 15 source fences verbatim (script); 6 sql run blocks re-run on the course Northwind in PGlite (all match the printed output); 3 added pglite example(s) re-run by the gate (match); revision solution re-run on Northwind (matches its outputNote summary); 21 annotation and walkthrough refs in range (script) and read against their lines; diagram edges, labels and tones checked against the text. Source issue (ROUND(AVG(discount), 2)) is labelled in a margin; PGlite confirms 'function round(double precision, integer) does not exist'. Order-of-work 'notes' entry on WHERE accepted. GROUP BY and aggregate-in-WHERE error texts verified.",
    "many-to-one / transform (4 freight rows to one summary row) | input order_id values 10248, 10249, 10250, 10251 (freight 32.38, 11.61, 65.83, NULL), caption ending \"Values from a PGlite run on this small table.\" | order_id values 1, 2, 3, 4 (same freight values), caption ending \"A made-up four-row table, not the course's orders; values from a PGlite run on it.\" [minor] (the course Northwind has freight 129.69, 9.88, 58.63 and 48.53 for orders 10248 to 10251 and no NULL freight; d040 states order 10251's freight is 48.53, so the same order id carries two different values across days)",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (2 drawn); PDF JSON 12 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 8 or fewer, labels). Limitation: the DOM JSON qa/tn/daily-common-05-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
    "HX1 re-check: diff = review block plus the transform input ids and caption only. Ids are 1-4 with the same freight values, caption equals HTC05's right text. PGlite run on that 4-row table (CREATE TABLE plus INSERT) returns n_rows 4, n_freight 3, total 109.82, biggest 65.83, as shown in the output table; no other 1024x id left in the note. gate handwrittenNotes day:d036 passed; static and PDF checks passed (dl-fix-1); DOM visual JSON dl-fix-1-visual-desktop/mobile.json was not present at check time (limitation, not blocking a content-only fix).",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Summarise a whole table or a filtered set of rows with `COUNT`, `SUM`, `AVG`, `MIN` and `MAX`.",
          "Tell `COUNT(*)`, `COUNT(column)` and `COUNT(DISTINCT column)` apart, and predict each with NULLs.",
          "Predict what each aggregate returns for an empty set and for a column with NULLs.",
          "Use `ROUND` and a cast to `numeric` for stable, readable values.",
          "Combine `WHERE` with aggregates for one-number questions such as total revenue for a year.",
        ] },
      ],
    },
    {
      id: "many-to-one",
      heading: "From many rows to one row",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "From many rows to one row"],
      blocks: [
        { type: "callout", tone: "definition", title: "Aggregate function", md: "Reads **many** rows and returns **one** value that summarises them. Like a till at the end of the day: not every sale, but the number of sales, the total takings and the biggest sale." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "freight"], rows: [[1, "32.38"], [2, "11.61"], [3, "65.83"], [4, null]] }],
          op: "SELECT COUNT(*), COUNT(freight), SUM(freight), MAX(freight)",
          opLang: "sql",
          output: { type: "table", columns: ["n_rows", "n_freight", "total", "biggest"], rows: [[4, 3, "109.82", "65.83"]] },
          caption: "Four rows in, **one** row out. The NULL freight is counted by `COUNT(*)` only. A made-up four-row table, not the course's orders; values from a PGlite run on it.",
        },
        {
          type: "compare",
          left: { title: "Error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT product_name, COUNT(*) FROM products" }, { type: "prose", md: "One row cannot hold 77 product names next to a single count." }] },
          right: { title: "Rule without GROUP BY", tone: "result", blocks: [{ type: "prose", md: "The whole set of surviving rows is **one group**: exactly one output row, and every select-list item is an aggregate (or a constant). Day 37 adds `GROUP BY`: one row per group." }] },
        },
      ],
    },
    {
      id: "order-of-work",
      heading: "Where aggregates sit in the order of work",
      kicker: "3",
      layout: "wide",
      covers: ["Where aggregates sit in the order of work"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "WHERE first, then the aggregate",
            desc: "Logical order: FROM reads the table, WHERE decides which rows survive, the aggregate summarises the surviving rows, and SELECT returns the result. Because the aggregate needs the finished set of rows that WHERE produces, an aggregate cannot appear inside WHERE.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM orders", shape: "db" },
              { id: "where", label: "WHERE", sub: "1998 orders only" },
              { id: "agg", label: "aggregate", sub: "SUM(freight)", tone: "definition" },
              { id: "select", label: "SELECT", sub: "one row", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "from", to: "where" },
              { from: "where", to: "agg" },
              { from: "agg", to: "select" },
            ],
            notes: [
              { target: "where", md: "No aggregate here: the rows are not chosen yet.", tone: "warning", side: "bottom" },
            ],
            caption: "`SELECT SUM(freight) FROM orders WHERE order_date >= '1998-01-01'` adds up only 1998 orders. `WHERE freight > AVG(freight)` fails: the average needs the rows `WHERE` is still choosing. Day 37 filters on aggregates; day 43 solves \"above average\" with a subquery.",
          },
        },
      ],
    },
    {
      id: "five-aggregates",
      heading: "The five core aggregates",
      kicker: "4",
      layout: "wide",
      covers: ["The five core aggregates"],
      blocks: [
        { type: "comparison", title: "What each one works on", columns: [{ title: "Returns" }, { title: "Works on" }], rows: [
          { label: "`COUNT(*)`", cells: ["number of rows", "any rows"] },
          { label: "`SUM(x)`", cells: ["total", "numbers only"] },
          { label: "`AVG(x)`", cells: ["mean, a `numeric` with many decimals for integers and numerics", "numbers: wrap in `ROUND(AVG(x), 2)`"] },
          { label: "`MIN(x)`, `MAX(x)`", cells: ["smallest, largest", "numbers; text (alphabetical first, last); dates (earliest, latest)"] },
        ] },
        {
          type: "example",
          example: {
            title: "MIN and MAX on text and numbers",
            lang: "sql",
            setup: "CREATE TABLE products (product_id INTEGER PRIMARY KEY, product_name VARCHAR(40), unit_price NUMERIC(6,2));\nINSERT INTO products VALUES (1, 'Chai', 18.00), (2, 'Chang', 19.00), (3, 'Aniseed Syrup', 10.00), (4, 'Ikura', 31.00);",
            code: "SELECT MIN(product_name) AS first_name, MAX(product_name) AS last_name,\n       MIN(unit_price) AS lowest, MAX(unit_price) AS highest\nFROM products;",
            run: "pglite",
            output: {"kind":"table","columns":["first_name","last_name","lowest","highest"],"rows":[["Aniseed Syrup","Ikura","10.00","31.00"]]},
            walkthrough: [
              { lines: [1, 1], md: "On text: first and last in alphabetical order, not the shortest or longest." },
              { lines: [2, 2], md: "On numbers: smallest and largest. On a date column, `MIN(order_date)` is the first order." },
            ],
          },
        },
      ],
    },
    {
      id: "null-rule",
      heading: "How aggregates treat NULL",
      kicker: "5",
      layout: "wide",
      covers: ["How aggregates treat NULL"],
      blocks: [
        { type: "callout", tone: "warning", title: "Rule of the day", md: "**Every aggregate except `COUNT(*)` ignores NULL values.** `SUM`, `AVG`, `MIN`, `MAX` and `COUNT(column)` skip NULL rows as if they were not there." },
        { type: "comparison", title: "Three consequences", columns: [{ title: "What happens" }, { title: "Northwind" }], rows: [
          { label: "`COUNT(*)` versus `COUNT(col)`", cells: ["rows versus rows with a value", "100 orders, 85 with a ship date"] },
          { label: "`AVG(col)`", cells: ["sum of values / **number of values**, not number of rows", "1, 2, NULL: 1.5, not 1"] },
          { label: "empty set", cells: ["`COUNT` is 0; `SUM`, `AVG`, `MIN`, `MAX` are **NULL**", "report 0 with `COALESCE(SUM(x), 0)`"] },
        ], note: "If a missing value really means zero, say so: `AVG(COALESCE(x, 0))`. Whether that is right depends on what the NULL means (Example 4)." },
        {
          type: "example",
          example: {
            title: "AVG divides by the values, not the rows",
            lang: "sql",
            setup: "CREATE TABLE t (id INTEGER PRIMARY KEY, v INTEGER);\nINSERT INTO t VALUES (1, 1), (2, 2), (3, NULL);",
            code: "SELECT AVG(v) AS raw_avg,\n       ROUND(AVG(v), 2) AS avg_v,\n       ROUND(SUM(v)::numeric / COUNT(*), 2) AS sum_over_rows\nFROM t;",
            run: "pglite",
            output: {"kind":"table","columns":["raw_avg","avg_v","sum_over_rows"],"rows":[["1.5000000000000000","1.50","1.00"]]},
            walkthrough: [
              { lines: [1, 1], md: "(1 + 2) / 2 values = 1.5, printed with many decimals." },
              { lines: [2, 2], md: "`ROUND(..., 2)` for reports." },
              { lines: [3, 3], md: "Dividing by all 3 rows treats the NULL as 0: 1.00, a different question." },
            ],
          },
        },
      ],
    },
    {
      id: "distinct-inside",
      heading: "DISTINCT inside an aggregate",
      kicker: "6",
      layout: "wide",
      covers: ["DISTINCT inside an aggregate"],
      blocks: [
        {
          type: "compare",
          left: { title: "`SELECT DISTINCT` (day 34)", tone: "definition", blocks: [{ type: "prose", md: "Removes duplicate **output rows**." }] },
          right: { title: "`COUNT(DISTINCT x)`", tone: "advanced", blocks: [{ type: "prose", md: "Acts on the **values going into one aggregate**: repeats and NULLs ignored. 100 orders, `COUNT(DISTINCT customer_id)` = 89 customers." }] },
        },
        {
          type: "example",
          example: {
            title: "COUNT(DISTINCT) counts people; SUM(DISTINCT) loses money",
            lang: "sql",
            setup: "CREATE TABLE payments (payment_id INTEGER PRIMARY KEY, customer_id VARCHAR(5), amount NUMERIC(8, 2));\nINSERT INTO payments VALUES (1, 'ALFKI', 10.00), (2, 'ALFKI', 10.00), (3, 'ANATR', 20.00), (4, NULL, 5.00);",
            code: "SELECT COUNT(customer_id) AS payments_with_customer,\n       COUNT(DISTINCT customer_id) AS customers,\n       SUM(amount) AS total,\n       SUM(DISTINCT amount) AS sum_distinct\nFROM payments;",
            run: "pglite",
            output: {"kind":"table","columns":["payments_with_customer","customers","total","sum_distinct"],"rows":[["3","2","45.00","35.00"]]},
            walkthrough: [
              { lines: [1, 2], md: "3 payments name a customer, but only 2 different customers; the NULL is skipped by both." },
              { lines: [3, 4], md: "`SUM(DISTINCT)` adds the value 10.00 only once: 35.00 instead of the real 45.00. Rarely what you want." },
            ],
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "7",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "\"COUNT(column) = COUNT(*)\", \"AVG counts NULL as zero\"", tone: "warning", blocks: [{ type: "prose", md: "Neither is true. When a count looks too low or an average too high, check the column for NULLs." }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Almost every business metric is an aggregate: orders, revenue, average basket, first and last activity. NULL and `DISTINCT` rules decide whether a dashboard figure reconciles with finance." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT aggregate_1(expression), aggregate_2(expression)\nFROM table_name\nWHERE condition;", caption: "An aggregate query without grouping returns one row.", annotations: [
          { line: 3, note: "filters rows before aggregating" },
        ] },
        { type: "code", lang: "sql", code: "COUNT(*)                 -- rows\nCOUNT(column)            -- rows where column is not NULL\nCOUNT(DISTINCT column)   -- different non-NULL values", caption: "The `COUNT` forms and `DISTINCT` inside an aggregate." },
        { type: "code", lang: "sql", code: "ROUND(SUM(unit_price * quantity * (1 - discount)), 2)", caption: "Stable numeric output. `ROUND(value, digits)` needs a `numeric` value; cast `real` and `double precision` first (day 32). Northwind's `discount` is `numeric(4,2)`, so no cast is needed." },
        { type: "table", columns: ["Function", "Returns", "NULL handling"], rows: [
          ["`COUNT(*)`", "Number of rows", "Counts every row"],
          ["`COUNT(x)`", "Number of rows where `x` is not NULL", "Skips NULLs; 0 for no rows"],
          ["`COUNT(DISTINCT x)`", "Number of distinct non-NULL values", "Skips NULLs"],
          ["`SUM(x)`", "Total of `x`", "Skips NULLs; NULL for no rows"],
          ["`AVG(x)`", "Mean of the non-NULL values", "Skips NULLs; NULL for no rows"],
          ["`MIN(x)`, `MAX(x)`", "Smallest and largest value (numbers, text, dates)", "Skips NULLs; NULL for no rows"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: three counts, five aggregates",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: COUNT(*) against COUNT(column)", "Example 2: The five aggregates together"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS all_orders,\n       COUNT(shipped_date) AS shipped,\n       COUNT(employee_id) AS with_employee\nFROM orders;", caption: "Example 1: three counts on the same table", annotations: [
          { line: 2, note: "skips unshipped orders" },
          { line: 3, note: "skips the one order with no employee" },
        ] },
        { type: "code", lang: "text", code: "all_orders | shipped | with_employee\n100 | 85 | 99", caption: "Output shown in the lesson: 100 - 85 = 15 unshipped." },
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS orders,\n       SUM(freight) AS total_freight,\n       ROUND(AVG(freight), 2) AS avg_freight,\n       MIN(order_date) AS first_order,\n       MAX(order_date) AS last_order\nFROM orders;", caption: "Example 2: every aggregate reads the same rows", annotations: [
          { line: 3, note: "rounded for readability" },
          { line: 4, note: "dates: first and last order" },
        ] },
        { type: "code", lang: "text", code: "orders | total_freight | avg_freight | first_order | last_order\n100 | 9851.61 | 98.52 | 1996-01-01 | 1998-12-28", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: distinct values, AVG and NULL",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Counting distinct values", "Example 4: AVG ignores NULL"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT COUNT(customer_id) AS orders_with_customer,\n       COUNT(DISTINCT customer_id) AS distinct_customers,\n       COUNT(DISTINCT ship_country) AS ship_countries\nFROM orders;", caption: "Example 3: orders versus the customers who placed them", annotations: [
          { line: 2, note: "people, not events" },
        ] },
        { type: "code", lang: "text", code: "orders_with_customer | distinct_customers | ship_countries\n100 | 89 | 21", caption: "Output shown in the lesson." },
        { type: "code", lang: "sql", code: "SELECT COUNT(shipped_date - order_date) AS values_used,\n       ROUND(AVG(shipped_date - order_date), 2) AS avg_days_shipped_only,\n       ROUND(AVG(COALESCE(shipped_date - order_date, 0)), 2) AS avg_days_null_as_zero\nFROM orders;", caption: "Example 4: date minus date is a number of days (day 39)", annotations: [
          { line: 2, note: "85 values: shipped orders only" },
          { line: 3, note: "invents zero-day shipments: divides by 100" },
        ] },
        { type: "code", lang: "text", code: "values_used | avg_days_shipped_only | avg_days_null_as_zero\n85 | 5.65 | 4.80", caption: "Output shown in the lesson. The first answers \"how long do shipped orders take\"; neither is automatically right." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: an empty set, a revenue summary",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: An empty set", "Example 6: A realistic revenue summary"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS orders,\n       SUM(freight) AS total_freight,\n       COALESCE(SUM(freight), 0) AS total_or_zero,\n       MAX(order_date) AS latest\nFROM orders\nWHERE order_date > '2000-01-01';", caption: "Example 5: no order is dated after 2000", annotations: [
          { line: 3, note: "NULL sum shown as 0 for a report" },
          { line: 6, note: "removes every row" },
        ] },
        { type: "code", lang: "text", code: "orders | total_freight | total_or_zero | latest\n0 | NULL | 0 | NULL", caption: "Output shown in the lesson: `COUNT` still returns 0; `SUM` and `MAX` have nothing to summarise." },
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS order_lines,\n       COUNT(DISTINCT product_id) AS products_sold,\n       COUNT(DISTINCT order_id) AS orders,\n       SUM(quantity) AS units,\n       ROUND(SUM(unit_price * quantity * (1 - discount)), 2) AS revenue\nFROM order_details;", caption: "Example 6: every order line (`order_details` has no date)", annotations: [
          { line: 5, note: "`discount` is `numeric(4,2)`: exact, so `ROUND` works directly" },
        ] },
        { type: "code", lang: "text", code: "order_lines | products_sold | orders | units | revenue\n250 | 75 | 100 | 5080 | 138319.80", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Aggregates at work", columns: [{ title: "Query" }, { title: "Use" }], rows: [
          { label: "Headline figures", cells: ["orders, total, average (Example 2)", "dashboard tiles; add a date `WHERE` for any period"] },
          { label: "Data completeness", cells: ["`COUNT(*)` vs `COUNT(column)` (Example 1)", "how many values are missing, on every column of a new dataset"] },
          { label: "Counting people, not events", cells: ["`COUNT(DISTINCT customer_id)` (Example 3)", "`COUNT(*)` counts orders: mixing them inflates customer numbers"] },
          { label: "Revenue for finance", cells: ["line value after discount, rounded to cents (Example 6)", "the same shape works for margins and tax"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "13",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`SELECT product_name, MAX(unit_price) FROM products`: \"column must appear in the GROUP BY clause or be used in an aggregate function\".",
            "`WHERE freight > AVG(freight)`: \"aggregate functions are not allowed in WHERE\".",
            "`COUNT(column)` to count rows: too small with NULLs.",
            "`COUNT(*)` to count customers: you get orders.",
            "Assuming `AVG` treats NULL as 0.",
            "`ROUND(AVG(x), 2)` on a `real` or `double precision` column: no such `round` function.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Add `GROUP BY` (day 37) or remove the column.",
            "Compute the average in a subquery (day 43).",
            "`COUNT(*)` for rows.",
            "`COUNT(DISTINCT customer_id)`.",
            "Write `AVG(COALESCE(x, 0))` if zero is what you mean.",
            "Cast with `::numeric` first.",
          ] }] },
        },
        { type: "margin", tone: "warning", md: "Checked in PGlite: `AVG` of a `real` column returns `double precision`, so the error names `round(double precision, integer)`. Northwind's `discount` is `numeric(4,2)`, so `ROUND(AVG(discount), 2)` works there." },
        { type: "glossary", items: [
          { term: "COUNT forms", md: "`COUNT(*)` rows, `COUNT(x)` non-NULL, `COUNT(DISTINCT x)` distinct non-NULL" },
          { term: "NULL rule", md: "every aggregate but `COUNT(*)` skips NULL; empty set: 0 for `COUNT`, NULL for the rest" },
          { term: "No GROUP BY", md: "one output row, only aggregates in `SELECT`" },
          { term: "WHERE", md: "filters before the aggregate; aggregates cannot appear in it" },
          { term: "Rounding", md: "cast `real` or `double precision` to `numeric` before `ROUND`; round averages for display" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 37 preview",
      kicker: "14",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Query 1", md: "One row from `products`: number of products, number of different categories, lowest, highest and average `unit_price` (2 decimals), total `units_in_stock`, with sensible aliases." },
          { title: "Query 2", md: "Count the orders with a NULL `shipped_date` twice: with `WHERE ... IS NULL` and with `COUNT(*) - COUNT(shipped_date)`." },
          { title: "Check", md: "Both counts are 15; the product count is 77." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1) one-row product summary\nSELECT COUNT(*) AS products,\n       COUNT(DISTINCT category_id) AS categories,\n       MIN(unit_price) AS lowest,\n       MAX(unit_price) AS highest,\n       ROUND(AVG(unit_price), 2) AS avg_price,\n       SUM(units_in_stock) AS stock\nFROM products;\n\n-- (2a) unshipped, by filtering\nSELECT COUNT(*) AS unshipped FROM orders WHERE shipped_date IS NULL;\n\n-- (2b) unshipped, by subtracting\nSELECT COUNT(*) - COUNT(shipped_date) AS unshipped FROM orders;",
            run: "none",
            output: { kind: "text", text: "query 1: products 77 | categories 8 | lowest 2.50 | highest 263.50 | avg_price 28.87 | stock 4543\nquery 2a: 15\nquery 2b: 15" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run of these queries against the course's Northwind copy.",
            walkthrough: [
              { lines: [2, 8], md: "Only aggregates in the select list, so one row." },
              { lines: [11, 11], md: "`WHERE` keeps the NULL rows, then `COUNT(*)` counts them." },
              { lines: [14, 14], md: "All rows minus rows with a value." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 37 (GROUP BY and HAVING)", md: "Run `SELECT COUNT(*) FROM orders WHERE ship_country = 'Germany';` and the same for 'France' and 'Brazil'. How could one query return all three numbers? Day 37: one summary row per customer, country or category, and filtering on aggregate results." },
      ],
    },
  ],
  takeaways: [
    "An aggregate reads many rows and returns one value; without `GROUP BY` the result is one row.",
    "`COUNT(*)` rows; `COUNT(column)` non-NULL values; `COUNT(DISTINCT column)` different non-NULL values.",
    "`SUM`, `AVG`, `MIN`, `MAX` ignore NULL; `AVG` divides by the number of non-NULL values.",
    "On an empty set `COUNT` is 0 and the other aggregates are NULL.",
    "`WHERE` filters before the aggregate runs; aggregates are not allowed inside `WHERE`.",
    "Cast `real` or `double precision` to `numeric` before `ROUND`, and round averages for display.",
  ],
});
