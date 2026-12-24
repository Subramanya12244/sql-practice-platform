import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d043.md (Daily day 43). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d043",
  sourceHash: "4e94b3970954",
  title: "Day 43: Subqueries: scalar, IN, correlated and derived tables",
  summary: "A subquery is a SELECT in parentheses whose shape must fit where it sits: a scalar subquery returns one value for WHERE, HAVING or SELECT (no row gives NULL, several rows an error), an IN subquery returns one column used as a membership list, a correlated subquery refers to the outer row and is logically evaluated once per outer row, and a derived table in FROM is a whole table, named with an alias, that lets you aggregate an aggregate.",
  author: "TC06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC06", notes: ["Content: passed. Read side by side with d043.md in full. All 13 printed fences found verbatim in the note; every ##/### heading in covers. The note's own pglite examples re-run in fresh PGlite 0.5.10 (PostgreSQL 18): all match the stored output exactly. Verified: AVG(unit_price) 28.866, 25 of 77 above; Example 3 22 customers; Example 4 27 products; category averages 37.98 and 23.06 (diagram and caption); transform input rows ALFKI 2, BERGS 2, BLAUS 2, BLONP 2, BONAP 3 are real per-customer counts and t has 89 rows (dataframe correctly says 5 of 89; they are not the first five rows, and the caption cites day 45 Example 5 as provenance: harmless forward reference, not a defect). Source issue handled correctly: derived table without alias runs in PG 18 (alias optional since PG 16), labelled. Revision summary: q1 10334 ... 10346 194.36, average 98.52; q2 Chang, Chartreuse verte, Northwoods Cranberry Sauce, Rogede sild; q3 3.", "Visual (text evidence only): passed. Diagram specs read for edge direction, labels and tones; annotation and walkthrough line numbers checked mechanically. dualQaPdfTn (daily-common-06): PDF renders and reads back, every heading present, 0 code lines missing, 0 out-of-page, 0 overlaps, 0 blank pages. dualQaStaticTn: 0 broken ids, 0 long labels, 0 crowded.", "Limitation: the lead's DOM scan (qa/tn or qa/dl daily-common-06-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from DOM evidence. No screenshots taken (round rule)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Write a scalar subquery that returns one value and use it in `WHERE` or in the select list.",
            "Use `IN (subquery)` to filter by a list another query computes.",
            "Write a correlated subquery that refers to the outer row, and explain why it logically runs once per outer row.",
            "Put a subquery in `FROM` as a derived table and aggregate over an aggregate.",
            "Choose between a subquery and a join for a given question.",
          ],
        },
      ],
    },
    {
      id: "query-inside-query",
      heading: "A query inside a query",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "A query inside a query"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Subquery",
          md: "A `SELECT` in parentheses inside another query, the **outer query**. One statement can then use the result of another, so a two-step question becomes one query.",
        },
        {
          type: "compare",
          left: {
            title: "Two steps by hand",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "Step 1: find the average price, 28.87. Step 2: type `WHERE unit_price > 28.87`. The typed number goes **stale** as soon as prices change.",
              },
            ],
          },
          right: {
            title: "One statement",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "`WHERE unit_price > (SELECT AVG(unit_price) FROM products)` recomputes the average on every run. It also answers day 36: the aggregate lives in its own query, finished before `WHERE` runs.",
              },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where it sits decides its shape",
            desc: "A subquery can sit in four common places, and each place needs a different result shape. A scalar subquery returns one value, for WHERE, HAVING or SELECT. An IN subquery returns one column of many rows, for WHERE. A correlated subquery returns one value per outer row. A derived table returns a whole table, for FROM.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "outer", label: "outer query", tone: "definition", shape: "pill" },
              { id: "sc", label: "scalar", sub: "one value" },
              { id: "in", label: "IN list", sub: "one column" },
              { id: "co", label: "correlated", sub: "per outer row", tone: "advanced" },
              { id: "dt", label: "derived table", sub: "a table, in FROM", shape: "db" },
            ],
            edges: [
              { from: "sc", to: "outer", label: "WHERE / SELECT" },
              { from: "in", to: "outer", label: "WHERE ... IN" },
              { from: "co", to: "outer", label: "WHERE / SELECT" },
              { from: "dt", to: "outer", label: "FROM ... t" },
            ],
            caption: "The four sections below take the four places in turn.",
          },
        },
      ],
    },
    {
      id: "scalar",
      heading: "Scalar subqueries: one value",
      kicker: "3",
      layout: "wide",
      covers: ["Scalar subqueries: one value"],
      blocks: [
        {
          type: "comparison",
          title: "What the subquery returns",
          columns: [{ title: "Result" }],
          rows: [
            { label: "exactly one row, one column", cells: ["a value: use it in a comparison, arithmetic, or the select list"], verdict: "good" },
            { label: "more than one row", cells: ["error: `more than one row returned by a subquery used as an expression`"], verdict: "bad" },
            { label: "no row", cells: ["NULL: a comparison with it is unknown, so nothing matches"], verdict: "bad" },
          ],
          note: "An aggregate without `GROUP BY` always returns exactly one row, which is why `(SELECT MAX(order_date) FROM orders)` is the classic scalar subquery.",
        },
        {
          type: "example",
          example: {
            title: "A scalar subquery with no row is NULL",
            lang: "sql",
            setup: "CREATE TABLE products (name TEXT, price NUMERIC(6, 2), category_id INTEGER);\nINSERT INTO products VALUES ('a', 10, 1), ('b', 20, 1), ('c', 100, 2), ('d', 200, 2);",
            code: "SELECT (SELECT price FROM products WHERE category_id = 9) AS no_row_value,\n       (SELECT COUNT(*) FROM products\n        WHERE price > (SELECT price FROM products WHERE category_id = 9)) AS rows_matched;",
            run: "pglite",
            output: { kind: "table", columns: ["no_row_value", "rows_matched"], rows: [[null, "0"]] },
            walkthrough: [
              { lines: [1, 1], md: "No product is in category 9, so the subquery returns no row and its value is NULL." },
              { lines: [2, 3], md: "`price > NULL` is unknown for every row: nothing matches, and there is no error." },
            ],
          },
        },
      ],
    },
    {
      id: "in-subquery",
      heading: "IN subqueries: a list of values",
      kicker: "4",
      layout: "wide",
      covers: ["IN subqueries: a list of values"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "`IN (subquery)`",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "dot",
                items: ["One column, any number of rows.", "Membership test: each customer appears **at most once**, however many heavy orders."],
              },
            ],
          },
          right: {
            title: "Join to `orders`",
            tone: "warning",
            blocks: [{ type: "bullets", style: "dot", items: ["Adds columns from `orders`.", "Repeats the customer once per matching order (day 40)."] }],
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "`NOT IN` and NULL",
          md: "If the subquery's list contains a NULL, `NOT IN` returns **no rows at all**. Day 48 explains it and the safer alternative; until then, use `NOT IN` only on a column that cannot be NULL.",
        },
      ],
    },
    {
      id: "correlated",
      heading: "Correlated subqueries: one run per outer row",
      kicker: "5",
      layout: "wide",
      covers: ["Correlated subqueries: one run per outer row"],
      blocks: [
        {
          type: "prose",
          md: "A **correlated subquery** refers to a column of the outer query, so its result changes for every outer row. Products priced above the average of their own category: `WHERE p.unit_price > (SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id)`.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One inner run per outer row",
            desc: "The database works through the outer products one by one. For each product p it plugs p.category_id into the inner query, computes that category's average price, and compares. Product 38, Côte de Blaye at 263.50 in category 1, is compared with category 1's average 37.98 and kept. Product 6 at 25.00 in category 2 is compared with category 2's average 23.06 and kept.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "p", label: "outer row p", sub: "38: 263.50, cat 1", shape: "db" },
              { id: "plug", label: "plug in", sub: "p.category_id = 1", tone: "definition" },
              { id: "inner", label: "inner AVG", sub: "over p2 of cat 1", tone: "advanced" },
              { id: "avg", label: "37.98", sub: "category 1 average" },
              { id: "cmp", label: "263.50 > 37.98?", shape: "diamond" },
              { id: "keep", label: "row kept", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "p", to: "plug" },
              { from: "plug", to: "inner" },
              { from: "inner", to: "avg" },
              { from: "avg", to: "cmp" },
              { from: "cmp", to: "keep", label: "true" },
              { from: "keep", to: "p", label: "next outer row", style: "dashed" },
            ],
            caption: "Category averages 37.98 (category 1) and 23.06 (category 2), checked in PGlite on the course's Northwind copy. The planner may rewrite this as a join, but reason about one inner run per outer row: on large tables index the correlating column.",
          },
        },
        { type: "margin", md: "The inner table needs its own alias (`p2`), so `p2.category_id = p.category_id` says which side is which." },
        {
          type: "callout",
          tone: "definition",
          title: "In the select list too",
          md: "`(SELECT COUNT(*) FROM order_details od WHERE od.order_id = o.order_id)` counts each order's lines. The outer query still has one row per order: no row multiplication.",
        },
      ],
    },
    {
      id: "derived-tables",
      heading: "Subqueries in FROM: derived tables",
      kicker: "6",
      layout: "wide",
      covers: ["Subqueries in FROM: derived tables"],
      blocks: [
        {
          type: "prose",
          md: "A subquery in `FROM` produces a temporary table the outer query uses like any table. It is the way to aggregate twice: `SELECT n, COUNT(*) FROM (SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id) t GROUP BY n`.",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "dataframe",
              name: "t (5 of its 89 rows)",
              columns: ["customer_id", "n"],
              rows: [["ALFKI", 2], ["BERGS", 2], ["BLAUS", 2], ["BLONP", 2], ["BONAP", 3]],
            },
          ],
          op: "GROUP BY n, COUNT(*)",
          opLang: "sql",
          output: { type: "dataframe", name: "distribution", columns: ["orders_per_customer", "customers"], rows: [[1, 79], [2, 9], [3, 1]] },
          caption: "Inner rows: order counts as printed by day 45 Example 5, which re-runs identically in PGlite; the distribution is Example 6's output. One `SELECT` cannot apply an aggregate to another aggregate, so the first one goes in `FROM`.",
        },
        {
          type: "callout",
          tone: "warning",
          title: "The alias: required before PostgreSQL 16",
          md: "The lesson says the derived table **must** have an alias. Checked: PostgreSQL 16 and later (PGlite runs 18) accept a subquery in `FROM` without one; PostgreSQL 15 and older stop with `subquery in FROM must have an alias`. Name it anyway: its columns are referred to through it (`t.n`). Day 46's CTEs write the same thing more readably.",
        },
        {
          type: "example",
          example: {
            title: "PostgreSQL 18 accepts a derived table without an alias",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id TEXT);\nINSERT INTO orders VALUES (1, 'A'), (2, 'A'), (3, 'B');",
            code: "SELECT COUNT(*) AS customers\nFROM (SELECT customer_id FROM orders GROUP BY customer_id);",
            run: "pglite",
            output: { kind: "table", columns: ["customers"], rows: [["2"]] },
            walkthrough: [{ lines: [1, 2], md: "No alias after the parenthesis: accepted in PostgreSQL 16 and later; 2 customers have orders." }],
          },
        },
      ],
    },
    {
      id: "subquery-or-join",
      heading: "Subquery or join?",
      kicker: "7",
      covers: ["Subquery or join?"],
      blocks: [
        {
          type: "comparison",
          title: "Pick by what the output needs",
          columns: [{ title: "Use" }],
          rows: [
            { label: "columns from both tables in the output", cells: ["a join"] },
            { label: "the other table only decides which rows to keep", cells: ["`IN (subquery)`"] },
            { label: "one computed value (average, latest)", cells: ["a scalar subquery"] },
            { label: "aggregate before joining, or aggregate twice", cells: ["a derived table"] },
          ],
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
          left: {
            title: "\"A subquery is always evaluated once\"",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "Only **uncorrelated** subqueries behave that way. A correlated one depends on the outer row: correct, but possibly slow. And `= (subquery)` is not `IN (subquery)`: `=` demands one value, `IN` accepts a list.",
              },
            ],
          },
          right: {
            title: "Why it matters",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "\"Above average\", \"the latest\", \"customers who ever did X\" and \"distribution of counts\" all need a value computed from the data itself. Subqueries keep it live and correct; they are a common interview topic.",
              },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Forgetting the correlation changes the benchmark",
            lang: "sql",
            setup: "CREATE TABLE products (name TEXT, price NUMERIC(6, 2), category_id INTEGER);\nINSERT INTO products VALUES ('a', 10, 1), ('b', 20, 1), ('c', 100, 2), ('d', 200, 2);",
            code: "SELECT 'correlated' AS version, string_agg(p.name, ', ' ORDER BY p.name) AS above_average\nFROM products p\nWHERE p.price > (SELECT AVG(p2.price) FROM products p2 WHERE p2.category_id = p.category_id)\nUNION ALL\nSELECT 'p2 = p2 (mistake)', string_agg(p.name, ', ' ORDER BY p.name)\nFROM products p\nWHERE p.price > (SELECT AVG(p2.price) FROM products p2 WHERE p2.category_id = p2.category_id);",
            run: "pglite",
            output: { kind: "table", columns: ["version", "above_average"], rows: [["correlated", "b, d"], ["p2 = p2 (mistake)", "c, d"]] },
            walkthrough: [
              { lines: [1, 3], md: "Correlated: each product is compared with its own category's average (15 or 150): `b` and `d`." },
              {
                lines: [4, 7],
                md: "`p2.category_id = p2.category_id` is true for every inner row, so the subquery is uncorrelated: every product is compared with the overall average, 82.5: `c` and `d`.",
              },
            ],
          },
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
        {
          type: "code",
          lang: "sql",
          code: "-- scalar subquery in WHERE or SELECT\nWHERE column > (SELECT AVG(column) FROM table_name)\nSELECT (SELECT COUNT(*) FROM child c WHERE c.fk = p.pk) AS child_count\n\n-- list subquery\nWHERE column IN (SELECT column FROM table_name WHERE condition)\n\n-- correlated subquery\nWHERE p.value > (SELECT AVG(p2.value) FROM table_name p2 WHERE p2.group_id = p.group_id)\n\n-- derived table\nFROM (SELECT key, COUNT(*) AS n FROM table_name GROUP BY key) t",
          caption: "As printed in the lesson.",
          annotations: [
            { line: 2, note: "scalar: one value" },
            { line: 3, note: "correlated scalar in the select list" },
            { line: 6, note: "one column, many rows" },
            { line: 9, note: "inner refers to outer `p`" },
            { line: 12, note: "derived table with alias `t`" },
          ],
        },
        {
          type: "comparison",
          title: "The four kinds",
          columns: [{ title: "Must return" }, { title: "Placed in" }, { title: "Runs" }],
          rows: [
            { label: "Scalar", cells: ["one row, one column", "`WHERE`, `HAVING`, `SELECT`", "once"] },
            { label: "List (`IN`)", cells: ["one column, any number of rows", "`WHERE`", "once"] },
            { label: "Correlated", cells: ["one value per outer row (usually scalar)", "`WHERE`, `SELECT`", "logically once per outer row"] },
            { label: "Derived table", cells: ["a whole table, with an alias", "`FROM`", "once"] },
          ],
        },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: above average, the latest order",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Products above the average price", "Example 2: The latest order"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_id, product_name, unit_price\nFROM products\nWHERE unit_price > (SELECT AVG(unit_price) FROM products)\nORDER BY unit_price DESC, product_id\nLIMIT 5;",
          caption: "Example 1: the inner query returns one number, 28.87 before rounding.",
          annotations: [{ line: 3, note: "recomputed on every run" }, { line: 5, note: "5 of the 25 above average" }],
        },
        {
          type: "code",
          lang: "text",
          code: "product_id | product_name | unit_price\n38 | Côte de Blaye | 263.50\n29 | Thüringer Rostbratwurst | 123.79\n9 | Mishi Kobe Niku | 97.00\n20 | Sir Rodney's Marmalade | 81.00\n18 | Carnarvon Tigers | 62.50",
          caption: "Output shown in the lesson (re-run in PGlite on the course's Northwind copy: same rows; 25 of 77 products are above 28.866...).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id, customer_id, order_date\nFROM orders\nWHERE order_date = (SELECT MAX(order_date) FROM orders);",
          caption: "Example 2: `=` is safe because `MAX` returns exactly one row.",
          annotations: [{ line: 3, note: "ties on the latest date would all be returned" }],
        },
        {
          type: "code",
          lang: "text",
          code: "order_id | customer_id | order_date\n10331 | VICTE | 1998-12-28",
          caption: "Output shown in the lesson (re-run: same).",
        },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: membership with IN, a per-category benchmark",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Customers with a heavy order, using IN", "Example 4: Above the average of the product's own category"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT customer_id, company_name\nFROM customers\nWHERE customer_id IN (SELECT customer_id FROM orders WHERE freight > 150)\nORDER BY customer_id\nLIMIT 6;",
          caption: "Example 3: the inner list has repeats; `IN` only asks membership.",
          annotations: [{ line: 3, note: "`customer_id` of every order with freight > 150" }, { line: 5, note: "first 6 of 22 customers" }],
        },
        {
          type: "code",
          lang: "text",
          code: "customer_id | company_name\nANATR | Ana Trujillo Emparedados\nBLAUS | Blauer See Delikatessen\nBLONP | Blondesddsl père et fils\nBOLID | Bólido Comidas preparadas\nBONAP | Bon app'\nEASTC | Eastern Connection",
          caption: "Output shown in the lesson (re-run: same; 22 customers).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT p.product_id, p.product_name, p.unit_price, p.category_id\nFROM products p\nWHERE p.unit_price > (SELECT AVG(p2.unit_price)\n                      FROM products p2\n                      WHERE p2.category_id = p.category_id)\nORDER BY p.category_id, p.product_id\nLIMIT 6;",
          caption: "Example 4: a different average for each product's category.",
          annotations: [
            { line: 3, note: "outer `p` compared with ..." },
            { line: 5, note: "... the average of its own category" },
            { line: 7, note: "first 6 of 27 matches" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "product_id | product_name | unit_price | category_id\n38 | Côte de Blaye | 263.50 | 1\n43 | Ipoh Coffee | 46.00 | 1\n6 | Grandma's Boysenberry Spread | 25.00 | 2\n8 | Northwoods Cranberry Sauce | 40.00 | 2\n61 | Sirop d'érable | 28.50 | 2\n63 | Vegie-spread | 43.90 | 2",
          caption: "Output shown in the lesson (re-run: same; 27 products). 25.00 beats category 2's lower average (23.06).",
        },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: a per-row count, aggregating twice",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: A correlated subquery as a column", "Example 6: A subquery in FROM, aggregating twice"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT o.order_id, o.freight,\n       (SELECT COUNT(*) FROM order_details od WHERE od.order_id = o.order_id) AS lines\nFROM orders o\nORDER BY o.freight DESC, o.order_id\nLIMIT 3;",
          caption: "Example 5: one row per order, no multiplication.",
          annotations: [{ line: 2, note: "counts this order's lines" }, { line: 4, note: "highest freight first" }],
        },
        {
          type: "code",
          lang: "text",
          code: "order_id | freight | lines\n10334 | 199.52 | 3\n10344 | 199.24 | 1\n10308 | 197.96 | 1",
          caption: "Output shown in the lesson (re-run: same).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT t.n AS orders_per_customer, COUNT(*) AS customers\nFROM (SELECT customer_id, COUNT(*) AS n\n      FROM orders\n      GROUP BY customer_id) t\nGROUP BY t.n\nORDER BY t.n;",
          caption: "Example 6: the derived table `t` holds one row per customer with orders.",
          annotations: [{ line: 2, note: "inner: orders per customer" }, { line: 4, note: "alias `t`" }, { line: 5, note: "outer: customers per count" }],
        },
        {
          type: "code",
          lang: "text",
          code: "orders_per_customer | customers\n1 | 79\n2 | 9\n3 | 1",
          caption: "Output shown in the lesson (re-run: same). 79 + 9 + 1 = 89: customers without orders are not in `t`.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        {
          type: "comparison",
          title: "Where subqueries appear",
          columns: [{ title: "Shape" }, { title: "Examples" }],
          rows: [
            {
              label: "Above and below the benchmark",
              cells: ["scalar or correlated (Example 4)", "revenue above average, price above category average, orders larger than typical"],
            },
            {
              label: "Latest and earliest records",
              cells: ["scalar `MAX` / `MIN` (Example 2)", "most recent order, newest hire; works in every SQL database"],
            },
            { label: "Membership filters", cells: ["`IN` (Example 3)", "customers who bought X; one row per customer without `DISTINCT`"] },
            {
              label: "Distributions and nested statistics",
              cells: ["derived table (Example 6)", "customers per order count, average of per-customer totals"],
            },
          ],
        },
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
          left: {
            title: "Wrong",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "`=` with a subquery returning several rows: `more than one row returned by a subquery used as an expression`.",
                  "No alias on a derived table: `subquery in FROM must have an alias` (PostgreSQL 15 and older).",
                  "Two columns from an `IN` subquery: `subquery has too many columns`.",
                  "`WHERE p2.category_id = p2.category_id`: uncorrelated, compares with the overall average.",
                  "`NOT IN` against a nullable column: empty result (day 48).",
                  "A correlated subquery on a huge table.",
                ],
              },
            ],
          },
          right: {
            title: "Right",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "Use `IN`, or make it one row with an aggregate or `LIMIT 1`.",
                  "Always name it: `) t` (optional since PostgreSQL 16).",
                  "Select only the key.",
                  "Correlate inner to outer: `p2.category_id = p.category_id`.",
                  "Use `NOT IN` only on NOT NULL columns.",
                  "A join and `GROUP BY` may be faster.",
                ],
              },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Scalar", md: "`WHERE x > (SELECT AVG(x) ...)`: one value, once" },
            { term: "List", md: "`WHERE k IN (SELECT k ...)`: one column, many rows" },
            { term: "Correlated", md: "the inner query refers to the outer alias; evaluated per outer row" },
            { term: "Derived table", md: "`FROM (SELECT ...) t`: for aggregating twice" },
          ],
        },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 44 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Query 1",
              md: "Five orders with the highest `freight` among those above the average freight of all orders: `order_id`, `freight`, by freight descending, then `order_id`.",
            },
            { title: "Query 2", md: "Products in at least one order line with quantity 40 or more, using `IN`, ordered by `product_name`." },
            { title: "Query 3", md: "Orders per customer, then the highest of those counts, with a derived table." },
            { title: "Check", md: "Highest count 3; average freight 98.52, so every freight in query 1 is above it." },
          ],
        },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1) above the average freight\nSELECT order_id, freight\nFROM orders\nWHERE freight > (SELECT AVG(freight) FROM orders)\nORDER BY freight DESC, order_id\nLIMIT 5;\n\n-- (2) membership with IN\nSELECT product_name\nFROM products\nWHERE product_id IN (SELECT product_id FROM order_details WHERE quantity >= 40)\nORDER BY product_name;\n\n-- (3) aggregate twice\nSELECT MAX(n) AS most_orders\nFROM (SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id) t;",
            run: "none",
            output: {
              kind: "text",
              text: "query 1: 10334 199.52, 10344 199.24, 10308 197.96, 10281 194.76, 10346 194.36\nquery 2: Chang, Chartreuse verte, Northwoods Cranberry Sauce, Rogede sild\nquery 3: 3",
            },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run of these queries against the course's Northwind copy (average freight 98.52).",
            walkthrough: [
              { lines: [1, 6], md: "Scalar subquery with `AVG`." },
              { lines: [8, 12], md: "`IN` list from `order_details`." },
              { lines: [14, 16], md: "Inner counts per customer, outer `MAX`." },
            ],
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 44 (INSERT, UPDATE, DELETE)",
          md: "Statements that change data, with `RETURNING`. In the course every statement runs in a transaction that is rolled back. Think: what would an `UPDATE` without `WHERE` do?",
        },
      ],
    },
  ],
  takeaways: [
    "A subquery is a `SELECT` in parentheses: scalar returns one value, `IN` a column, a derived table a table.",
    "A scalar subquery with an aggregate lets `WHERE` compare with an average, maximum or count.",
    "A correlated subquery refers to the outer row and is logically evaluated per row; give both tables aliases.",
    "A derived table in `FROM` lets you aggregate an aggregate; name it with an alias.",
    "Use `IN` to test membership; a join repeats rows, `IN` does not.",
  ],
});
