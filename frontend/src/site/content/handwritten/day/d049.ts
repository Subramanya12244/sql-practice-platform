import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d049.md (Daily day 49). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d049",
  sourceHash: "519faae45ea9",
  title: "Day 49: Window functions: OVER and PARTITION BY",
  summary: "A window function such as SUM, AVG or COUNT with OVER computes a value over a window of related rows and attaches it to every row without collapsing them: OVER () uses the whole result, OVER (PARTITION BY g) one window per group; windows run after WHERE, GROUP BY and HAVING and before ORDER BY and LIMIT, so WHERE changes what they see and filtering on a window result needs a subquery or CTE, and share of total is 100.0 * x / SUM(x) OVER (...).",
  author: "TC06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC06", notes: ["Content: passed. Read side by side with d049.md in full. All 14 printed fences found verbatim in the note; every ##/### heading in covers. The note's own pglite examples re-run in fresh PGlite 0.5.10 (PostgreSQL 18): all match the stored output exactly. Verified: category 1 has 12 products, sum 455.75 (LIMIT-after-window margin correct); category 8 has 12 products averaging 20.68; category averages 37.98 / 23.06; `window functions are not allowed in WHERE` word for word; revision output all 11 rows exactly. Logical-order diagram matches the lesson's order; partition diagram values from Example 3.", "Visual (text evidence only): passed. Diagram specs read for edge direction, labels and tones; annotation and walkthrough line numbers checked mechanically. dualQaPdfTn (daily-common-06): PDF renders and reads back, every heading present, 0 code lines missing, 0 out-of-page, 0 overlaps, 0 blank pages. dualQaStaticTn: 0 broken ids, 0 long labels, 0 crowded.", "Limitation: the lead's DOM scan (qa/tn or qa/dl daily-common-06-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from DOM evidence. No screenshots taken (round rule)."] },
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
            "Explain what a window function is and how `OVER` differs from `GROUP BY`.",
            "Write `SUM`, `AVG` or `COUNT` as a windowed aggregate with `OVER ()` and `OVER (PARTITION BY ...)`.",
            "Compare each row with a group total or average without losing any rows.",
            "Compute a row's share of its group total, and explain why a window function cannot appear in `WHERE`.",
          ],
        },
      ],
    },
    {
      id: "group-by-problem",
      heading: "The problem GROUP BY cannot solve",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "The problem GROUP BY cannot solve"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "`GROUP BY category_id`",
            tone: "graphite",
            blocks: [
              {
                type: "dataframe",
                name: "one row per category",
                columns: ["category_id", "avg_price"],
                rows: [[1, "37.98"], [2, "23.06"]],
                caption: "Example 3's first two rows: the products are gone.",
              },
            ],
          },
          right: {
            title: "`AVG(...) OVER (PARTITION BY category_id)`",
            tone: "result",
            blocks: [
              {
                type: "dataframe",
                name: "every product kept",
                columns: ["category_id", "product_id", "unit_price", "category_avg"],
                rows: [[1, 1, "18.00", "37.98"], [1, 2, "19.00", "37.98"], [1, 24, "4.50", "37.98"], [2, "...", "...", "23.06"]],
                caption: "Rows from Example 2: each product with its category's average. Category 2's average from Example 3.",
              },
            ],
          },
        },
        {
          type: "callout",
          tone: "definition",
          title: "Window function",
          md: "Calculates a value from a set of related rows, the **window**, and attaches it to **each** row. No rows are collapsed: a query over the 77 products returns 77 rows, each with extra columns. With `GROUP BY` alone you would compute the summary in a subquery and join it back.",
        },
      ],
    },
    {
      id: "over",
      heading: "What OVER means",
      kicker: "3",
      layout: "wide",
      covers: ["What OVER means"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "PARTITION BY splits, OVER () does not",
            desc: "In AVG(unit_price) OVER (), the window definition is empty, so the window is the whole result and every row gets the same value. With PARTITION BY category_id the rows are split into partitions, and the function is evaluated inside the partition of the current row. Rows from different partitions never mix.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "rows", label: "result rows", sub: "after WHERE", shape: "db" },
              { id: "all", label: "OVER ()", sub: "one window: all rows", tone: "definition" },
              { id: "p1", label: "partition: cat 1", sub: "avg 37.98", tone: "result" },
              { id: "p2", label: "partition: cat 2", sub: "avg 23.06", tone: "result" },
              { id: "same", label: "same value", sub: "on every row" },
              { id: "own", label: "own group's value", sub: "on each row" },
            ],
            edges: [
              { from: "rows", to: "all" },
              { from: "rows", to: "p1", label: "PARTITION BY" },
              { from: "rows", to: "p2", label: "PARTITION BY" },
              { from: "all", to: "same" },
              { from: "p1", to: "own" },
              { from: "p2", to: "own" },
            ],
            caption: "A class photo: `GROUP BY` keeps one representative per class and sends the rest home; `PARTITION BY` keeps every child and writes the class average under each picture. Averages from Example 3.",
          },
        },
      ],
    },
    {
      id: "windowed-aggregates",
      heading: "Windowed aggregates",
      kicker: "4",
      layout: "wide",
      covers: ["Windowed aggregates"],
      blocks: [
        {
          type: "comparison",
          title: "Any aggregate + OVER",
          columns: [{ title: "Returns on each row" }],
          rows: [
            { label: "`SUM(x) OVER ()`", cells: ["total of `x` over all rows"] },
            { label: "`AVG(x) OVER (PARTITION BY g)`", cells: ["average of `x` within the row's group"] },
            { label: "`COUNT(*) OVER (PARTITION BY g)`", cells: ["number of rows in the row's group, repeated on each row"] },
            { label: "`MIN(x)` / `MAX(x) OVER (PARTITION BY g)`", cells: ["smallest / largest `x` in the row's group"] },
          ],
          note: "Same calculation as before; only where the result goes changes. Windowed aggregates with different `OVER` definitions can sit side by side with ordinary columns in one `SELECT`.",
        },
      ],
    },
    {
      id: "when-computed",
      heading: "When windows are computed",
      kicker: "5",
      layout: "wide",
      covers: ["When windows are computed"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Logical order with windows",
            desc: "The database does FROM, WHERE, GROUP BY and HAVING, then calculates the window functions, then the SELECT output, ORDER BY and LIMIT. WHERE therefore changes what the window sees, and a window function cannot be used in WHERE, GROUP BY or HAVING, which run before the window exists.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "f", label: "FROM", shape: "db" },
              { id: "w", label: "WHERE", sub: "shrinks the window", tone: "warning" },
              { id: "g", label: "GROUP BY" },
              { id: "h", label: "HAVING" },
              { id: "win", label: "window functions", tone: "definition" },
              { id: "s", label: "SELECT" },
              { id: "o", label: "ORDER BY" },
              { id: "l", label: "LIMIT", sub: "does not shrink it", tone: "result" },
            ],
            edges: [
              { from: "f", to: "w" },
              { from: "w", to: "g" },
              { from: "g", to: "h" },
              { from: "h", to: "win" },
              { from: "win", to: "s" },
              { from: "s", to: "o" },
              { from: "o", to: "l" },
            ],
            caption: "A window function in `WHERE` fails: `window functions are not allowed in WHERE` (reproduced in PGlite). Compute it in a subquery (day 43) or CTE (day 46) and filter outside: Example 5.",
          },
        },
        {
          type: "example",
          example: {
            title: "WHERE runs before the window",
            lang: "sql",
            setup: "CREATE TABLE products (product_id INTEGER PRIMARY KEY, category_id INTEGER, unit_price NUMERIC(6, 2));\nINSERT INTO products VALUES (1, 1, 18.00), (2, 1, 19.00), (3, 2, 10.00), (4, 2, 22.00);",
            code: "SELECT product_id, unit_price,\n       SUM(unit_price) OVER () AS window_total,\n       (SELECT SUM(unit_price) FROM products) AS table_total\nFROM products\nWHERE category_id = 1\nORDER BY product_id;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["product_id", "unit_price", "window_total", "table_total"],
              rows: [["1", "18.00", "37.00", "69.00"], ["2", "19.00", "37.00", "69.00"]],
            },
            walkthrough: [
              { lines: [2, 2], md: "`SUM(...) OVER ()` sees only the rows that survived `WHERE`: 18 + 19 = 37." },
              { lines: [3, 3], md: "A scalar subquery reads the whole table: 69." },
              { lines: [5, 5], md: "Useful when intended, a silent bug when not." },
            ],
          },
        },
        {
          type: "margin",
          md: "`LIMIT` runs after the windows: Example 1 shows 5 rows, but `products_in_list` is 12, the whole of category 1 (PGlite check: 12 products, sum 455.75).",
          tone: "definition",
        },
      ],
    },
    {
      id: "windows-group-by",
      heading: "Windows and GROUP BY together",
      kicker: "6",
      layout: "wide",
      covers: ["Windows and GROUP BY together"],
      blocks: [
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              columns: ["ship_country", "freight_total"],
              rows: [["Germany", "1455.01"], ["France", "1436.84"], ["Brazil", "1247.26"], ["...", "..."]],
            },
          ],
          op: "SUM(SUM(freight)) OVER ()",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["ship_country", "pct_of_all_freight"],
            rows: [["Germany", "14.8"], ["France", "14.6"], ["Brazil", "12.7"], ["...", "..."]],
          },
          caption: "With `GROUP BY`, windows run on the grouped rows: the inner `SUM` is each country's total, the outer `SUM ... OVER ()` adds the group totals. Values from Example 6.",
        },
        { type: "margin", md: "Over grouped rows a window may use only grouped columns and aggregates." },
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
          left: {
            title: "\"`PARTITION BY x` is another `GROUP BY x`\"",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "`GROUP BY` returns one row per group; a window function returns the original rows. `PARTITION BY` does **not** sort: add `ORDER BY` at the end. `ORDER BY` **inside** `OVER` means something else (days 50 to 52), so today every `OVER` has only `PARTITION BY` or nothing.",
              },
            ],
          },
          right: {
            title: "Why it matters",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "Share of total, comparison with a group average, group size next to each row, difference from the best in the group: everyday questions, answered in one pass without a self join.",
              },
            ],
          },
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
        {
          type: "code",
          lang: "sql",
          code: "aggregate_function(expression) OVER ()\naggregate_function(expression) OVER (PARTITION BY column_1 [, column_2 ...])",
          caption: "The general form, as printed. Leave out `PARTITION BY` to treat all rows as one partition.",
          annotations: [{ line: 1, note: "whole result: one window" }, { line: 2, note: "one window per group" }],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT column,\n       value,\n       value - AVG(value) OVER (PARTITION BY column) AS diff_from_group_avg,\n       100.0 * value / SUM(value) OVER (PARTITION BY column) AS pct_of_group\nFROM table_name;",
          caption: "A windowed aggregate is an ordinary select-list expression, so you can compute with it.",
          annotations: [{ line: 3, note: "distance from the group average" }, { line: 4, note: "`100.0` avoids integer division" }],
        },
        {
          type: "comparison",
          title: "Expressions",
          columns: [{ title: "Returns" }],
          rows: [
            { label: "`SUM(x) OVER ()`", cells: ["total of `x` over all rows, on every row"] },
            { label: "`AVG(x) OVER (PARTITION BY g)`", cells: ["average of `x` within the row's group"] },
            { label: "`COUNT(*) OVER (PARTITION BY g)`", cells: ["number of rows in the row's group"] },
            { label: "`MIN(x) OVER (PARTITION BY g)`", cells: ["smallest `x` in the row's group"] },
            { label: "`MAX(x) OVER (PARTITION BY g)`", cells: ["largest `x` in the row's group"] },
          ],
        },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: OVER (), PARTITION BY",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: OVER () attaches one overall value to every row", "Example 2: PARTITION BY compares a row with its own group"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_id, product_name, unit_price,\n       ROUND(AVG(unit_price) OVER (), 2) AS avg_price,\n       COUNT(*) OVER () AS products_in_list\nFROM products\nWHERE category_id = 1\nORDER BY product_id\nLIMIT 5;",
          caption: "Example 1: category 1 only.",
          annotations: [
            { line: 2, note: "average of the rows after `WHERE`" },
            { line: 3, note: "the window size" },
            { line: 5, note: "shrinks the window to category 1" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "product_id | product_name | unit_price | avg_price | products_in_list\n1 | Chai | 18.00 | 37.98 | 12\n2 | Chang | 19.00 | 37.98 | 12\n24 | Guaraná Fantástica | 4.50 | 37.98 | 12\n34 | Sasquatch Ale | 14.00 | 37.98 | 12\n35 | Steeleye Stout | 18.00 | 37.98 | 12",
          caption: "Output shown in the lesson (re-run in PGlite on the course's Northwind copy: same).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT category_id, product_id, unit_price,\n       ROUND(AVG(unit_price) OVER (PARTITION BY category_id), 2) AS category_avg,\n       ROUND(unit_price - AVG(unit_price) OVER (PARTITION BY category_id), 2) AS diff_from_avg\nFROM products\nWHERE category_id IN (1, 2)\nORDER BY category_id, product_id\nLIMIT 6;",
          caption: "Example 2: categories 1 and 2, one window each.",
          annotations: [{ line: 2, note: "a different average per category" }, { line: 3, note: "how far from it" }],
        },
        {
          type: "code",
          lang: "text",
          code: "category_id | product_id | unit_price | category_avg | diff_from_avg\n1 | 1 | 18.00 | 37.98 | -19.98\n1 | 2 | 19.00 | 37.98 | -18.98\n1 | 24 | 4.50 | 37.98 | -33.48\n1 | 34 | 14.00 | 37.98 | -23.98\n1 | 35 | 18.00 | 37.98 | -19.98\n1 | 38 | 263.50 | 37.98 | 225.52",
          caption: "Output shown in the lesson (re-run: same). Product 38 is 225.52 above its category average.",
        },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: the GROUP BY contrast, share of an order",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: the same question with GROUP BY", "Example 4: share of an order's total"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT category_id, COUNT(*) AS products, ROUND(AVG(unit_price), 2) AS avg_price\nFROM products\nGROUP BY category_id\nORDER BY category_id\nLIMIT 4;",
          caption: "Example 3: one row per category.",
          annotations: [{ line: 3, note: "collapses the products" }],
        },
        {
          type: "code",
          lang: "text",
          code: "category_id | products | avg_price\n1 | 12 | 37.98\n2 | 12 | 23.06\n3 | 13 | 25.16\n4 | 10 | 28.73",
          caption: "Output shown in the lesson (re-run: same).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id, product_id,\n       unit_price * quantity AS line_value,\n       SUM(unit_price * quantity) OVER (PARTITION BY order_id) AS order_value,\n       ROUND(100.0 * unit_price * quantity / SUM(unit_price * quantity) OVER (PARTITION BY order_id), 1) AS pct_of_order\nFROM order_details\nWHERE order_id IN (10248, 10249)\nORDER BY order_id, product_id;",
          caption: "Example 4: line value over the order's total (discount ignored).",
          annotations: [{ line: 3, note: "window per order" }, { line: 4, note: "share of the order, one decimal" }],
        },
        {
          type: "code",
          lang: "text",
          code: "order_id | product_id | line_value | order_value | pct_of_order\n10248 | 8 | 360.00 | 360.00 | 100.0\n10249 | 16 | 191.95 | 1161.95 | 16.5\n10249 | 29 | 970.00 | 1161.95 | 83.5",
          caption: "Output shown in the lesson (re-run: same).",
        },
        {
          type: "dataframe",
          name: "Example 4: two partitions",
          columns: ["order_id", "product_id", "line_value", "order_value", "pct_of_order"],
          rows: [[10248, 8, "360.00", "360.00", "100.0"], [10249, 16, "191.95", "1161.95", "16.5"], [10249, 29, "970.00", "1161.95", "83.5"]],
          highlight: { rows: [1, 2], tone: "result" },
          caption: "The printed rows. Order 10248 is its own window (100 percent); order 10249's two lines (highlighted) share one `order_value` and add up to 100.",
        },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: filtering on a window, windows after GROUP BY",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: filtering on a window result needs a subquery", "Example 6: windows after GROUP BY, share of total freight by country"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT category_id, product_id, product_name, unit_price, category_avg\nFROM (\n  SELECT category_id, product_id, product_name, unit_price,\n         ROUND(AVG(unit_price) OVER (PARTITION BY category_id), 2) AS category_avg\n  FROM products\n) AS p\nWHERE unit_price > category_avg\n  AND category_id = 8\nORDER BY unit_price DESC, product_id;",
          caption: "Example 5: window inside, filter outside.",
          annotations: [
            { line: 4, note: "the window, in the inner query" },
            { line: 6, note: "derived table `p` (day 43)" },
            { line: 7, note: "now an ordinary column" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "category_id | product_id | product_name | unit_price | category_avg\n8 | 18 | Carnarvon Tigers | 62.50 | 20.68\n8 | 10 | Ikura | 31.00 | 20.68\n8 | 37 | Gravad lax | 26.00 | 20.68\n8 | 30 | Nord-Ost Matjeshering | 25.89 | 20.68",
          caption: "Output shown in the lesson (re-run: same). Category 8 has 12 products averaging 20.68 (PGlite).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT ship_country,\n       SUM(freight) AS freight_total,\n       ROUND(100.0 * SUM(freight) / SUM(SUM(freight)) OVER (), 1) AS pct_of_all_freight\nFROM orders\nGROUP BY ship_country\nORDER BY freight_total DESC, ship_country\nLIMIT 5;",
          caption: "Example 6: group first, then a window over the groups.",
          annotations: [{ line: 2, note: "group total" }, { line: 3, note: "total of the group totals" }],
        },
        {
          type: "code",
          lang: "text",
          code: "ship_country | freight_total | pct_of_all_freight\nGermany | 1455.01 | 14.8\nFrance | 1436.84 | 14.6\nBrazil | 1247.26 | 12.7\nUSA | 1225.61 | 12.4\nUK | 759.19 | 7.7",
          caption: "Output shown in the lesson (re-run: same).",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        {
          type: "comparison",
          title: "Where windowed aggregates appear",
          columns: [{ title: "Form" }, { title: "Use" }],
          rows: [
            {
              label: "Benchmarking against a peer group",
              cells: ["row vs `AVG ... PARTITION BY` (Example 2)", "pay vs department average, store vs region, delivery vs carrier"],
            },
            {
              label: "Contribution analysis",
              cells: ["share of parent total (Examples 4, 6)", "revenue by region, invoice by line, sessions by channel"],
            },
            { label: "Context on detail rows", cells: ["`COUNT(*) OVER (PARTITION BY ...)`", "list rows in unexpectedly large groups in one query"] },
            { label: "Outlier screening", cells: ["value vs partition `AVG`, `MIN`, `MAX`", "freight far above its country's average"] },
          ],
        },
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
          left: {
            title: "Wrong",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "`AVG(price) OVER` without parentheses: a syntax error.",
                  "A plain column next to an aggregate without `OVER` or `GROUP BY`: `column \"...\" must appear in the GROUP BY clause or be used in an aggregate function`.",
                  "A window function in `WHERE`: `window functions are not allowed in WHERE`.",
                  "Filtering with `WHERE`, then surprised the \"total\" is smaller.",
                  "`100 * x / SUM(x) OVER ()` on whole numbers: truncated.",
                  "Expecting `PARTITION BY` to sort the result.",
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
                  "`OVER (...)`, even if empty.",
                  "Add `OVER (...)` to keep the rows.",
                  "Compute in a subquery or CTE, filter outside.",
                  "The window sees only rows that survived `WHERE`.",
                  "Multiply by `100.0` first.",
                  "Add `ORDER BY` at the end.",
                ],
              },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Integer division truncates",
            lang: "sql",
            setup: "CREATE TABLE lines (line_id INTEGER PRIMARY KEY, quantity INTEGER);\nINSERT INTO lines VALUES (1, 1), (2, 1), (3, 1);",
            code: "SELECT line_id, quantity,\n       100 * quantity / SUM(quantity) OVER () AS whole_number_pct,\n       ROUND(100.0 * quantity / SUM(quantity) OVER (), 1) AS pct\nFROM lines\nORDER BY line_id;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["line_id", "quantity", "whole_number_pct", "pct"],
              rows: [["1", "1", "33", "33.3"], ["2", "1", "33", "33.3"], ["3", "1", "33", "33.3"]],
            },
            walkthrough: [
              { lines: [2, 2], md: "`quantity` and its `SUM` are whole numbers: 100 / 3 is 33, and the three shares add up to 99." },
              { lines: [3, 3], md: "`100.0` makes the division exact before rounding: 33.3." },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Scope", md: "`fn(x) OVER ()` is whole-table; `fn(x) OVER (PARTITION BY g)` is per group" },
            { term: "Rows", md: "windows keep every row; `GROUP BY` returns one row per group" },
            { term: "Order", md: "FROM, WHERE, GROUP BY, HAVING, window functions, SELECT, ORDER BY, LIMIT" },
            { term: "Share", md: "`100.0 * x / SUM(x) OVER (...)`" },
          ],
        },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 50 preview",
      kicker: "14",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Query",
              md: "On `order_details`, orders 10248 to 10252: `order_id`, `product_id`, `quantity`, the order's line count as `lines_in_order`, and `quantity` as a percentage of the order's total quantity (one decimal) as `pct_of_order_qty`, by `order_id`, `product_id`.",
            },
            { title: "Check", md: "Per order the percentages add up to about 100, and `lines_in_order` is the same on every row of one order." },
            { title: "Contrast", md: "Write the `GROUP BY` version, one row per order, and compare the shapes." },
          ],
        },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "SELECT order_id, product_id, quantity,\n       COUNT(*) OVER (PARTITION BY order_id) AS lines_in_order,\n       ROUND(100.0 * quantity / SUM(quantity) OVER (PARTITION BY order_id), 1) AS pct_of_order_qty\nFROM order_details\nWHERE order_id BETWEEN 10248 AND 10252\nORDER BY order_id, product_id;",
            run: "none",
            output: {
              kind: "text",
              text: "order_id | product_id | quantity | lines_in_order | pct_of_order_qty\n10248 | 8 | 9 | 1 | 100.0\n10249 | 16 | 11 | 2 | 52.4\n10249 | 29 | 10 | 2 | 47.6\n10250 | 10 | 11 | 3 | 30.6\n10250 | 24 | 13 | 3 | 36.1\n10250 | 29 | 12 | 3 | 33.3\n10251 | 11 | 12 | 4 | 22.2\n10251 | 18 | 13 | 4 | 24.1\n10251 | 25 | 14 | 4 | 25.9\n10251 | 32 | 15 | 4 | 27.8\n10252 | 12 | 13 | 1 | 100.0",
            },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Output of a PGlite run against the course's Northwind copy. Each order's percentages add up to 100.0 here.",
            walkthrough: [
              { lines: [2, 2], md: "Lines per order, on every line." },
              { lines: [3, 3], md: "`100.0` first, then divide by the order's total quantity." },
              { lines: [5, 6], md: "Five orders, ordered for reading." },
            ],
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 50 (ranking)",
          md: "`ROW_NUMBER`, `RANK`, `DENSE_RANK` need `ORDER BY` inside `OVER`. Run `SELECT product_id, unit_price FROM products WHERE category_id = 1 ORDER BY unit_price DESC;` and decide by hand who is first and how to number ties.",
        },
      ],
    },
  ],
  takeaways: [
    "A window function calculates over a window of related rows and returns one result per input row; nothing is collapsed.",
    "`OVER ()` uses all rows as one window; `OVER (PARTITION BY g)` makes one window per distinct value of `g`.",
    "Aggregates (`SUM`, `AVG`, `COUNT`, `MIN`, `MAX`) become window functions by adding `OVER`.",
    "`WHERE` runs before windows, so it changes the window's contents; a window result cannot be filtered in the same query's `WHERE`.",
    "`GROUP BY` for a summary only; windows when detail rows and group figures are needed together.",
  ],
});
