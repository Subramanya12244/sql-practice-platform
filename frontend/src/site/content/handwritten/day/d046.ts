import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d046.md (Daily day 46). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d046",
  sourceHash: "7dc6ca7dc772",
  title: "Day 46: Common table expressions (WITH)",
  summary: "A common table expression names an intermediate result with WITH name AS (query) so a multi-step query reads top to bottom; several CTEs share one WITH separated by commas and each may use the ones before it, one CTE can be referenced several times instead of repeating a subquery, it exists only for one statement and cannot see the main query's columns, and in PostgreSQL 12+ it is mainly about readability (MATERIALIZED and NOT MATERIALIZED force the plan).",
  author: "TC06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC06", notes: ["Content: passed. Read side by side with d046.md in full. All 13 printed fences found verbatim in the note; every ##/### heading in covers. The note's own pglite examples re-run in fresh PGlite 0.5.10 (PostgreSQL 18): all match the stored output exactly. Verified: referencing a later CTE gives `relation \"a\" does not exist`; 34 + 33 + 33 orders; revision summary 75 products, average units 67.73, 38 above, first Thüringer Rostbratwurst 192, Inlagd Sill 162, Mascarpone Fabioli 138; 8 categories. Diagrams: pipeline per_order -> yearly / overall -> final matches Example 4; one CTE used twice matches Example 3 (30 customers). The Example 6 dataframe repeats the printed output with the share column highlighted: redundant but correct.", "Visual (text evidence only): passed. Diagram specs read for edge direction, labels and tones; annotation and walkthrough line numbers checked mechanically. dualQaPdfTn (daily-common-06): PDF renders and reads back, every heading present, 0 code lines missing, 0 out-of-page, 0 overlaps, 0 blank pages. dualQaStaticTn: 0 broken ids, 0 long labels, 0 crowded.", "Limitation: the lead's DOM scan (qa/tn or qa/dl daily-common-06-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from DOM evidence. No screenshots taken (round rule)."] },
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
            "Write a `WITH` clause that names an intermediate result and use it in the main query.",
            "Chain several CTEs, each able to use the ones defined before it.",
            "Reference one CTE more than once, and say why that beats repeating a subquery.",
            "Rewrite a nested subquery from day 43 as a CTE, and decide when a CTE is the better choice.",
            "State what a CTE is not: not a stored table, and alive for one statement only.",
          ],
        },
      ],
    },
    {
      id: "inside-out",
      heading: "The problem: queries that read inside out",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "The problem: queries that read inside out"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Nested: read inside out",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "`FROM (SELECT ...) t` (day 43) works, but you must find the innermost parenthesis first and work outwards. Every extra level makes it harder, even for its author two weeks later.",
              },
            ],
          },
          right: {
            title: "CTE: read top to bottom",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "A **common table expression** names each step and lists the steps in the order you think of them: this table, then one built from it, then the answer.",
              },
            ],
          },
        },
        {
          type: "callout",
          tone: "definition",
          title: "CTE",
          md: "`WITH order_counts AS (SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id) SELECT ... FROM order_counts`. Inside the main query `order_counts` behaves like a table with columns `customer_id` and `n`. It is a temporary, named result for this **one statement**: nothing is stored, and the name disappears when the statement ends. A sticky note with a title.",
        },
      ],
    },
    {
      id: "cte-syntax",
      heading: "Syntax",
      kicker: "3",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "comparison",
          title: "Parts of a WITH clause",
          columns: [{ title: "Rule" }],
          rows: [
            { label: "`WITH`", cells: ["comes first, once"] },
            { label: "`name AS ( query )`", cells: ["the step; its columns come from the inner query"] },
            { label: "expressions inside", cells: ["need aliases: `COUNT(*) AS n`"] },
            { label: "`name (col1, col2)`", cells: ["optional column list that renames the output"] },
            { label: "main `SELECT`", cells: ["uses the CTE in `FROM`, joins and subqueries, exactly like a table"] },
          ],
        },
        {
          type: "example",
          example: {
            title: "A column list after the CTE name",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id TEXT, amount NUMERIC(8, 2));\nINSERT INTO orders VALUES (1, 'A', 100), (2, 'A', 50), (3, 'B', 30), (4, 'C', 200), (5, 'C', 40);",
            code: "WITH order_counts (customer_id, n) AS (\n  SELECT customer_id, COUNT(*)\n  FROM orders\n  GROUP BY customer_id\n)\nSELECT customer_id, n\nFROM order_counts\nORDER BY customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "n"], rows: [["A", "2"], ["B", "1"], ["C", "2"]] },
            walkthrough: [
              { lines: [1, 1], md: "`(customer_id, n)` names the CTE's columns, so `COUNT(*)` needs no alias inside." },
              { lines: [2, 4], md: "The step: orders per customer." },
              { lines: [6, 8], md: "The main query uses `n` like any column." },
            ],
          },
        },
      ],
    },
    {
      id: "several-ctes",
      heading: "Several CTEs",
      kicker: "4",
      layout: "wide",
      covers: ["Several CTEs"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Each step may use the steps above it",
            desc: "Several CTEs are separated by commas under one WITH. A later CTE may use any CTE defined before it, but not one defined after it. Raw rows feed a per-customer summary, the summary feeds an average, and the final query combines summary and average.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "raw", label: "orders + lines", sub: "raw rows", shape: "db" },
              { id: "s1", label: "customer_revenue", sub: "1st CTE", tone: "definition" },
              { id: "s2", label: "avg_rev", sub: "2nd CTE: uses 1st", tone: "definition" },
              { id: "main", label: "main SELECT", sub: "uses both", tone: "result" },
            ],
            edges: [{ from: "raw", to: "s1" }, { from: "s1", to: "s2" }, { from: "s1", to: "main" }, { from: "s2", to: "main", label: "CROSS JOIN" }],
            caption: "`WITH first AS (...), second AS (...) SELECT ...`. Debug step by step: run the main `SELECT` against the first CTE only, then add the next. Referencing a later CTE fails: `relation \"a\" does not exist` (reproduced in PGlite).",
          },
        },
      ],
    },
    {
      id: "cte-twice",
      heading: "Using one CTE twice",
      kicker: "5",
      layout: "wide",
      covers: ["Using one CTE twice"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Defined once, used twice",
            desc: "customer_revenue is defined once. The main query reads it in FROM for the list of customers, and again inside a scalar subquery for the average revenue. With plain subqueries the revenue calculation would be written twice and could drift apart.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "cr", label: "customer_revenue", sub: "defined once", tone: "definition" },
              { id: "from", label: "FROM customer_revenue", sub: "the list" },
              { id: "avg", label: "(SELECT AVG(revenue)", sub: "FROM customer_revenue)" },
              { id: "w", label: "revenue > average?", shape: "diamond" },
              { id: "r", label: "30 customers", sub: "Example 3", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "cr", to: "from", label: "use 1" },
              { from: "cr", to: "avg", label: "use 2" },
              { from: "from", to: "w" },
              { from: "avg", to: "w" },
              { from: "w", to: "r", label: "true" },
            ],
            caption: "Shorter, and the two uses cannot drift apart.",
          },
        },
        {
          type: "comparison",
          title: "How PostgreSQL 12+ runs a CTE",
          columns: [{ title: "Default" }],
          rows: [
            { label: "used once, no side effects", cells: ["folded into the main query like a subquery, optimised as one query"] },
            { label: "used several times", cells: ["may be calculated once and reused"] },
            { label: "`AS MATERIALIZED`", cells: ["force: calculate once"] },
            { label: "`AS NOT MATERIALIZED`", cells: ["force: fold into the main query"] },
          ],
          note: "You rarely need to force either.",
        },
        {
          type: "example",
          example: {
            title: "AS MATERIALIZED, used twice",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id TEXT, amount NUMERIC(8, 2));\nINSERT INTO orders VALUES (1, 'A', 100), (2, 'A', 50), (3, 'B', 30), (4, 'C', 200), (5, 'C', 40);",
            code: "WITH totals AS MATERIALIZED (\n  SELECT customer_id, SUM(amount) AS total\n  FROM orders\n  GROUP BY customer_id\n)\nSELECT customer_id, total\nFROM totals\nWHERE total > (SELECT AVG(total) FROM totals)\nORDER BY customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "total"], rows: [["A", "150.00"], ["C", "240.00"]] },
            walkthrough: [
              { lines: [1, 5], md: "`AS MATERIALIZED` asks for one calculation of `totals`: A 150, B 30, C 240." },
              { lines: [6, 8], md: "`totals` is read twice: as the list, and for its average (140)." },
              { lines: [9, 9], md: "A and C are above the average; the keyword changes the plan, not the rows." },
            ],
          },
        },
      ],
    },
    {
      id: "cte-or-subquery",
      heading: "CTE or subquery?",
      kicker: "6",
      layout: "wide",
      covers: ["CTE or subquery?"],
      blocks: [
        {
          type: "comparison",
          title: "Same result, different reading",
          columns: [{ title: "Choose" }],
          rows: [
            { label: "more than one step", cells: ["a CTE"], verdict: "good" },
            { label: "a step used more than once", cells: ["a CTE"], verdict: "good" },
            { label: "a step that deserves a name", cells: ["a CTE"], verdict: "good" },
            { label: "a short scalar test: `WHERE x > (SELECT AVG(x) FROM t)`", cells: ["often clearer as a subquery"] },
            {
              label: "a condition on the outer row (correlated)",
              cells: ["a subquery: a CTE cannot refer to a column of the main query"],
              verdict: "bad",
            },
          ],
          note: "A CTE and a subquery in `FROM` usually return the same result: the difference is **readability and reuse**.",
        },
      ],
    },
    {
      id: "cte-not",
      heading: "What a CTE is not",
      kicker: "7",
      layout: "wide",
      covers: ["What a CTE is not"],
      blocks: [
        {
          type: "comparison",
          title: "A CTE compared with a table or view",
          columns: [{ title: "Table or view" }, { title: "CTE" }],
          rows: [
            { label: "stored, indexed, visible to other statements", cells: ["yes", "no"] },
            { label: "usable after the semicolon", cells: ["yes", "no: one statement only"] },
            { label: "automatically faster", cells: ["n/a", "no: mostly a way of writing"] },
            { label: "two with the same name in one `WITH`", cells: ["n/a", "not allowed"] },
          ],
          note: "Recursive CTEs, met later in the course, are a different feature; today is non-recursive only.",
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
            title: "\"A CTE runs first, once, and is cached\"",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "Not in every case: what runs when depends on how the planner treats the CTE (see the table above). A filter inside a CTE is not automatically efficient. Write CTEs for clarity; check performance separately.",
              },
            ],
          },
          right: {
            title: "Why it matters",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "Real analytical queries have four or five steps: clean, aggregate, compare, rank, format. CTEs make them readable and reviewable, and they are the standard query shape in data teams and in tools such as dbt.",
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
          code: "WITH step_one AS (\n  SELECT key, COUNT(*) AS n\n  FROM table_name\n  GROUP BY key\n),\nstep_two AS (\n  SELECT AVG(n) AS avg_n FROM step_one\n)\nSELECT s.key, s.n\nFROM step_one s\nCROSS JOIN step_two t\nWHERE s.n > t.avg_n;",
          caption: "As printed in the lesson.",
          annotations: [
            { line: 1, note: "`WITH` once" },
            { line: 5, note: "comma, no second `WITH`" },
            { line: 7, note: "uses the earlier CTE" },
            { line: 11, note: "one-row CTE attached to every row" },
          ],
        },
        {
          type: "comparison",
          title: "Parts",
          columns: [{ title: "Meaning" }],
          rows: [
            { label: "`WITH name AS ( query )`", cells: ["defines a named temporary result for this statement"] },
            { label: "`, name2 AS ( query )`", cells: ["another CTE; may use CTEs defined before it"] },
            { label: "`name (col1, col2)`", cells: ["optional list that renames the output columns"] },
            {
              label: "`AS MATERIALIZED` / `AS NOT MATERIALIZED`",
              cells: ["forces calculating once, or folding into the main query (PostgreSQL 12+)"],
            },
            { label: "Main query", cells: ["uses CTEs like tables in `FROM`, joins and subqueries"] },
          ],
        },
        {
          type: "comparison",
          title: "Use a CTE when, use a plain subquery when",
          columns: [{ title: "CTE" }, { title: "Plain subquery" }],
          rows: [
            { label: "naming", cells: ["a step has a meaningful name", "the step is short and used once"] },
            { label: "reuse", cells: ["the same result is needed twice", "a correlated condition refers to the outer row"] },
            { label: "size", cells: ["three or more steps", "a single `IN` or scalar value is enough"] },
          ],
        },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: name the first step, two chained CTEs",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Name the first step", "Example 2: Two chained CTEs"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "WITH order_counts AS (\n  SELECT customer_id, COUNT(*) AS n\n  FROM orders\n  GROUP BY customer_id\n)\nSELECT n AS orders_per_customer, COUNT(*) AS customers\nFROM order_counts\nGROUP BY n\nORDER BY n;",
          caption: "Example 1: day 43's distribution query with a named step.",
          annotations: [{ line: 1, note: "the step, defined at the top" }, { line: 7, note: "read like a table" }],
        },
        {
          type: "code",
          lang: "text",
          code: "orders_per_customer | customers\n1 | 79\n2 | 9\n3 | 1",
          caption: "Output shown in the lesson (re-run in PGlite on the course's Northwind copy: same). Identical to day 43's derived table.",
        },
        {
          type: "code",
          lang: "sql",
          code: "WITH customer_revenue AS (\n  SELECT o.customer_id,\n         ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount::numeric)), 2) AS revenue\n  FROM orders o\n  JOIN order_details od ON od.order_id = o.order_id\n  GROUP BY o.customer_id\n),\navg_rev AS (\n  SELECT AVG(revenue) AS avg_revenue FROM customer_revenue\n)\nSELECT cr.customer_id, cr.revenue, ROUND(a.avg_revenue, 2) AS average\nFROM customer_revenue cr\nCROSS JOIN avg_rev a\nWHERE cr.revenue > a.avg_revenue\nORDER BY cr.revenue DESC\nLIMIT 5;",
          caption: "Example 2: revenue per customer, then its average.",
          annotations: [
            { line: 3, note: "`::numeric`: exact arithmetic on the `real` discount" },
            { line: 9, note: "builds on `customer_revenue`" },
            { line: 13, note: "one row: no change in row count" },
            { line: 14, note: "keep customers above average" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "customer_id | revenue | average\nFOLKO | 12905.32 | 1554.16\nGOURL | 9578.85 | 1554.16\nBOLID | 8095.04 | 1554.16\nALFKI | 4703.69 | 1554.16\nBONAP | 4509.46 | 1554.16",
          caption: "Output shown in the lesson (re-run: same).",
        },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: one CTE used twice, a pipeline of three",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: One CTE used twice", "Example 4: A pipeline of three CTEs"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "WITH customer_revenue AS (\n  SELECT o.customer_id,\n         ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount::numeric)), 2) AS revenue\n  FROM orders o\n  JOIN order_details od ON od.order_id = o.order_id\n  GROUP BY o.customer_id\n)\nSELECT COUNT(*) AS above_average_customers,\n       ROUND(AVG(revenue), 2) AS their_average_revenue\nFROM customer_revenue\nWHERE revenue > (SELECT AVG(revenue) FROM customer_revenue);",
          caption: "Example 3",
          annotations: [{ line: 10, note: "use 1: the list" }, { line: 11, note: "use 2: the benchmark" }],
        },
        {
          type: "code",
          lang: "text",
          code: "above_average_customers | their_average_revenue\n30 | 3192.32",
          caption: "Output shown in the lesson (re-run: same).",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Example 4's pipeline",
            desc: "Order lines are summed into per_order, one row per order with its value. per_order feeds yearly, one row per year with count and average, and also overall, one row with the grand average. The final query cross joins yearly with overall and subtracts.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "od", label: "orders + order_details", shape: "db" },
              { id: "po", label: "per_order", sub: "one row per order", tone: "definition" },
              { id: "y", label: "yearly", sub: "one row per year", tone: "definition" },
              { id: "ov", label: "overall", sub: "one row", tone: "definition" },
              { id: "f", label: "final SELECT", sub: "year vs overall", tone: "result" },
            ],
            edges: [
              { from: "od", to: "po", label: "SUM per order" },
              { from: "po", to: "y", label: "GROUP BY year" },
              { from: "po", to: "ov", label: "AVG" },
              { from: "y", to: "f" },
              { from: "ov", to: "f", label: "CROSS JOIN" },
            ],
            caption: "Every step has a name that says what it holds, and each can be run on its own to check it.",
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "WITH per_order AS (\n  SELECT o.order_id, o.order_date, SUM(od.unit_price * od.quantity) AS value\n  FROM orders o\n  JOIN order_details od ON od.order_id = o.order_id\n  GROUP BY o.order_id, o.order_date\n),\nyearly AS (\n  SELECT EXTRACT(year FROM order_date)::int AS yr,\n         COUNT(*) AS orders,\n         AVG(value) AS avg_value\n  FROM per_order\n  GROUP BY 1\n),\noverall AS (\n  SELECT AVG(value) AS avg_value FROM per_order\n)\nSELECT y.yr, y.orders,\n       ROUND(y.avg_value, 2) AS avg_order_value,\n       ROUND(y.avg_value - o.avg_value, 2) AS diff_from_overall\nFROM yearly y\nCROSS JOIN overall o\nORDER BY y.yr;",
          caption: "Example 4",
          annotations: [
            { line: 1, note: "step 1: order values" },
            { line: 7, note: "step 2: per year" },
            { line: 14, note: "step 3: grand average" },
            { line: 21, note: "one-row CTE on every year" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "yr | orders | avg_order_value | diff_from_overall\n1996 | 34 | 1659.35 | 181.04\n1997 | 33 | 1289.24 | -189.06\n1998 | 33 | 1480.84 | 2.53",
          caption: "Output shown in the lesson (re-run: same). 34 + 33 + 33 = 100 orders; only 1997 is below the overall average.",
        },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: filter before joining, share of total",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: A CTE that filters before joining", "Example 6: Share of total revenue by category"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "WITH heavy AS (\n  SELECT customer_id, freight\n  FROM orders\n  WHERE freight > 150\n)\nSELECT c.country,\n       COUNT(*) AS heavy_orders,\n       ROUND(AVG(h.freight), 2) AS avg_freight\nFROM heavy h\nJOIN customers c ON c.customer_id = h.customer_id\nGROUP BY c.country\nORDER BY heavy_orders DESC, c.country\nLIMIT 5;",
          caption: "Example 5: the filter step gets a name.",
          annotations: [{ line: 4, note: "only heavy orders" }, { line: 10, note: "join just those rows" }],
        },
        {
          type: "code",
          lang: "text",
          code: "country | heavy_orders | avg_freight\nBrazil | 4 | 179.31\nFrance | 3 | 177.30\nGermany | 3 | 187.98\nSpain | 2 | 182.31\nUK | 2 | 175.86",
          caption: "Output shown in the lesson (re-run: same). A plain `WHERE` on the join would give the same rows: the CTE is for readability.",
        },
        {
          type: "code",
          lang: "sql",
          code: "WITH cat_rev AS (\n  SELECT p.category_id,\n         SUM(od.unit_price * od.quantity * (1 - od.discount::numeric)) AS revenue\n  FROM order_details od\n  JOIN products p ON p.product_id = od.product_id\n  GROUP BY p.category_id\n)\nSELECT c.category_name,\n       ROUND(cr.revenue, 2) AS revenue,\n       ROUND(100 * cr.revenue / (SELECT SUM(revenue) FROM cat_rev), 1) AS share_pct\nFROM cat_rev cr\nJOIN categories c ON c.category_id = cr.category_id\nORDER BY cr.revenue DESC\nLIMIT 3;",
          caption: "Example 6: `cat_rev` used twice.",
          annotations: [{ line: 3, note: "revenue per category" }, { line: 10, note: "divided by the total from the same CTE" }],
        },
        {
          type: "code",
          lang: "text",
          code: "category_name | revenue | share_pct\nBeverages | 29335.53 | 21.2\nConfections | 20511.84 | 14.8\nMeat/Poultry | 18705.28 | 13.5",
          caption: "Output shown in the lesson (re-run: same). Top three categories.",
        },
        {
          type: "dataframe",
          name: "Example 6 output",
          columns: ["category_name", "revenue", "share_pct"],
          rows: [["Beverages", "29335.53", "21.2"], ["Confections", "20511.84", "14.8"], ["Meat/Poultry", "18705.28", "13.5"]],
          highlight: { cols: [2], tone: "result" },
          caption: "The three rows of Example 6 as printed. `share_pct` = 100 x revenue / SUM over all categories of `cat_rev`; the other five categories make up the rest.",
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
          title: "Where CTEs appear",
          columns: [{ title: "Shape" }, { title: "Use" }],
          rows: [
            {
              label: "Readable analytical pipelines",
              cells: ["one CTE per step (Example 4)", "reviewers check each step; newcomers follow top to bottom"],
            },
            {
              label: "Benchmarks computed once",
              cells: ["detail + benchmark from one CTE (Examples 2 to 4)", "every customer, product or year against an average"],
            },
            { label: "Shares and ratios", cells: ["group value / total from the same CTE (Example 6)", "percentage of revenue by category"] },
            { label: "Refactoring legacy SQL", cells: ["nested queries rewritten as CTEs", "each step named; bugs easier to find"] },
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
                  "`WITH` before each CTE.",
                  "Referencing a CTE defined later: `relation does not exist`.",
                  "An unaliased expression inside the CTE, then no way to refer to it.",
                  "Using a CTE name in a second statement after the semicolon.",
                  "Assuming a CTE is stored, indexed or always faster.",
                  "A semicolon inside the CTE's parentheses: syntax error.",
                  "Expecting a CTE to see columns of the main query.",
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
                  "`WITH a AS (...), b AS (...)`.",
                  "Dependencies first.",
                  "`COUNT(*) AS n`, or a column list.",
                  "It exists for one statement.",
                  "It is a readable subquery, not a table.",
                  "One semicolon, at the end of the statement.",
                  "Use a correlated subquery instead.",
                ],
              },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Shape", md: "`WITH a AS (...), b AS (...) SELECT ...`: one `WITH`, commas between steps" },
            { term: "Habit", md: "name the steps; alias every expression" },
            { term: "Reuse", md: "one CTE can feed the main query several times" },
            { term: "Nature", md: "CTE = readable subquery, not a table" },
          ],
        },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 47 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "CTE 1", md: "`product_sales`: `product_id` and units sold (sum of `quantity`) from `order_details`." },
            { title: "CTE 2", md: "`avg_sales`: the average of those units." },
            { title: "Main query", md: "Product names (join `products`) with units above the average, by units descending then `product_id`." },
            { title: "Check", md: "Run the first CTE alone first (75 products); every listed product must be above the average from the second CTE." },
          ],
        },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "WITH product_sales AS (\n  SELECT product_id, SUM(quantity) AS units\n  FROM order_details\n  GROUP BY product_id\n),\navg_sales AS (\n  SELECT AVG(units) AS avg_units FROM product_sales\n)\nSELECT p.product_name, ps.units\nFROM product_sales ps\nJOIN products p ON p.product_id = ps.product_id\nCROSS JOIN avg_sales a\nWHERE ps.units > a.avg_units\nORDER BY ps.units DESC, ps.product_id;",
            run: "none",
            output: {
              kind: "text",
              text: "product_sales: 75 rows; average units 67.73\nresult: 38 products, first Thüringer Rostbratwurst 192, Inlagd Sill 162, Mascarpone Fabioli 138",
            },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run against the course's Northwind copy.",
            walkthrough: [
              { lines: [1, 5], md: "Step 1: units per product." },
              { lines: [6, 8], md: "Step 2 uses step 1." },
              { lines: [9, 14], md: "Join for names; the one-row CTE gives the benchmark." },
            ],
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 47 (set operators)",
          md: "Run `SELECT country FROM customers` and `SELECT country FROM suppliers` separately. How would you get one list of every country in either?",
        },
      ],
    },
  ],
  takeaways: [
    "`WITH name AS (query)` defines a named temporary result for one statement; the main query uses it like a table.",
    "Several CTEs share one `WITH`, separated by commas; later ones can use earlier ones.",
    "A CTE can be referenced more than once, which avoids repeating a subquery.",
    "CTEs are mainly about readability; in PostgreSQL 12+ a CTE used once is optimised like a subquery.",
    "A CTE exists for one statement only and cannot be correlated with the main query.",
  ],
});
