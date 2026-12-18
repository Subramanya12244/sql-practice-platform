import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/sql-vs-pandas.md (/concepts/sql-vs-pandas). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:sql-vs-pandas",
  sourceHash: "af2b2b0eb55f",
  title: "SQL vs pandas, side by side",
  summary: "SQL and pandas solve the same problems (filter, combine, aggregate, reshape): SQL describes the result and lets the database plan it next to the data, pandas runs your method chain step by step in memory; this sheet maps the operations one to one.",
  author: "C3r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Re-check HP2: passed. Walkthrough refs now [14,14] (df[~df.discontinued]) and [17,17] (.query(\"products >= 2\")), confirmed against the code lines; mobile re-scan of the rebuilt dist-site-p2 clean.", "lead: fixed walkthrough refs [15,15]->[14,14] and [18,18]->[17,17] per HP2", "Content: changes-requested [minor]. Translation table, both source code blocks (verbatim), how-it-works, mistakes, alternatives and interview answers are correct. Every printed and added Northwind value re-run in PGlite against the whole of public/data/northwind.sql (H2 pattern 1 checked). Category table and monthly running total match; pandas outputs verified by the gate (pandas 2.3.3 confirmed).", "example / 'The pandas chain, run on a small extract' walkthrough | lines [15,15] describes the discontinued mask, but line 15 is `.groupby(\"category_name\")` | lines [14,14] (`df[~df.discontinued]`) [minor]", "example / 'The pandas chain, run on a small extract' walkthrough | lines [18,18] describes the `products >= 2` threshold, but line 18 is `.round(...)` | lines [17,17] (`.query(\"products >= 2\")`) [minor]", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "Same problems, two engines",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        {
          type: "compare",
          left: { title: "SQL", tone: "definition", blocks: [{ type: "bullets", style: "check", items: ["**Describes the result**", "The database plans the work, **close to the data**", "Clauses run in a fixed logical order"] }] },
          right: { title: "pandas", tone: "advanced", blocks: [{ type: "bullets", style: "check", items: ["**Runs step by step**", "Everything is **in memory** in Python", "Methods run exactly in the order you write them"] }] },
          verdict: "Most data interviews expect you to move between the two: same filter, join, aggregate and reshape, different vocabulary.",
        },
        { type: "margin", tone: "definition", md: "Rule of thumb: SQL to filter and aggregate, pandas for the last mile." },
      ],
    },
    {
      id: "syntax",
      heading: "The translation table",
      kicker: "2",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "comparison",
          title: "One SQL clause, one pandas call",
          columns: [{ title: "SQL", tone: "definition" }, { title: "pandas", tone: "advanced" }],
          rows: [
            { label: "Select columns", cells: ["`SELECT a, b FROM t`", "`df[[\"a\", \"b\"]]`"] },
            { label: "Filter", cells: ["`WHERE a > 5`", "`df[df.a > 5]` or `df.query(\"a > 5\")`"] },
            { label: "Sort", cells: ["`ORDER BY a DESC`", "`df.sort_values(\"a\", ascending=False)`"] },
            { label: "Limit", cells: ["`LIMIT 10`", "`df.head(10)`"] },
            { label: "Distinct", cells: ["`SELECT DISTINCT a`", "`df[\"a\"].drop_duplicates()`"] },
            { label: "Aggregate", cells: ["`GROUP BY k` + `SUM(v)`", "`df.groupby(\"k\")[\"v\"].sum()`"] },
            { label: "Filter groups", cells: ["`HAVING COUNT(*) > 5`", "`.filter(lambda g: len(g) > 5)` or filter after `agg`"] },
            { label: "Join", cells: ["`LEFT JOIN u ON t.k = u.k`", "`t.merge(u, on=\"k\", how=\"left\")`"] },
            { label: "Union", cells: ["`UNION ALL`", "`pd.concat([a, b])`"] },
            { label: "Window", cells: ["`SUM(v) OVER (PARTITION BY k ORDER BY d)`", "`df.sort_values(\"d\").groupby(\"k\")[\"v\"].cumsum()`"] },
            { label: "Previous row", cells: ["`LAG(v) OVER (PARTITION BY k ORDER BY d)`", "`df.groupby(\"k\")[\"v\"].shift(1)`"] },
            { label: "Rank", cells: ["`DENSE_RANK() OVER (...)`", "`.rank(method=\"dense\")`"] },
            { label: "Pivot", cells: ["`SUM(v) FILTER (WHERE c = 'x')`", "`pivot_table(index=, columns=, values=, aggfunc=\"sum\")`"] },
            { label: "NULL handling", cells: ["`COALESCE(v, 0)`", "`df[\"v\"].fillna(0)`"] },
          ],
        },
      ],
    },
    {
      id: "example",
      heading: "Worked example: active products per category",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** average price and product count per category for active products, keeping categories with at least five products." },
        {
          type: "compare",
          left: {
            title: "SQL",
            tone: "definition",
            blocks: [{
              type: "code", lang: "sql",
              code: "SELECT c.category_name,\n       COUNT(*) AS products,\n       ROUND(AVG(p.unit_price), 2) AS avg_price\nFROM products p\nJOIN categories c ON c.category_id = p.category_id\nWHERE NOT p.discontinued\nGROUP BY c.category_name\nHAVING COUNT(*) >= 5\nORDER BY avg_price DESC;",
              annotations: [
                { line: 5, note: "JOIN ... ON" },
                { line: 6, note: "row filter" },
                { line: 8, note: "group filter" },
              ],
            }],
          },
          right: {
            title: "pandas",
            tone: "advanced",
            blocks: [{
              type: "code", lang: "python",
              code: "df = products.merge(categories, on=\"category_id\")\nout = (\n    df[~df.discontinued]\n      .groupby(\"category_name\")\n      .agg(products=(\"product_id\", \"size\"), avg_price=(\"unit_price\", \"mean\"))\n      .query(\"products >= 5\")\n      .round({\"avg_price\": 2})\n      .sort_values(\"avg_price\", ascending=False)\n      .reset_index()\n)",
              annotations: [
                { line: 1, note: "merge = JOIN" },
                { line: 3, note: "boolean mask = WHERE" },
                { line: 6, note: "filter the aggregated frame = HAVING" },
              ],
            }],
          },
          verdict: "Line for line the same pipeline; `size` plays `COUNT(*)` and `.query` after `agg` plays `HAVING`.",
        },
        { type: "table", columns: ["category_name", "products", "avg_price"], rows: [["Beverages", 11, "41.02"], ["Dairy Products", 10, "28.73"], ["Confections", 13, "25.16"], ["Condiments", 11, "23.22"], ["Grains/Cereals", 6, "21.29"], ["Seafood", 12, "20.68"]], caption: "SQL result as printed in the guide (re-running the SQL on the site's Northwind data in PGlite gave the same six rows).", tone: "result" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Clause to method: the same five steps",
            desc: "JOIN maps to merge, WHERE to a boolean mask, GROUP BY with aggregates to groupby and agg, HAVING to a filter on the aggregated frame, ORDER BY to sort_values.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "j", label: "JOIN → merge", sub: "how= inner/left/right/outer", tone: "definition" },
              { id: "w", label: "WHERE → mask", sub: "df[~df.discontinued]" },
              { id: "g", label: "GROUP BY → groupby().agg()", sub: "named aggregations" },
              { id: "h", label: "HAVING → .query()", sub: "on the aggregated frame" },
              { id: "o", label: "ORDER BY → sort_values", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "j", to: "w" },
              { id: "e2", from: "w", to: "g" },
              { id: "e3", from: "g", to: "h" },
              { id: "e4", from: "h", to: "o" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The pandas chain, run on a small extract",
            lang: "python",
            code: "import pandas as pd\n\nproducts = pd.DataFrame({\n    \"product_id\": [1, 2, 3, 4, 5, 6],\n    \"category_id\": [1, 1, 1, 2, 2, 3],\n    \"unit_price\": [18.0, 19.0, 46.0, 10.0, 22.5, 31.0],\n    \"discontinued\": [False, False, True, False, False, False],\n})\ncategories = pd.DataFrame({\"category_id\": [1, 2, 3],\n                           \"category_name\": [\"Beverages\", \"Condiments\", \"Seafood\"]})\n\ndf = products.merge(categories, on=\"category_id\")\nout = (\n    df[~df.discontinued]\n      .groupby(\"category_name\")\n      .agg(products=(\"product_id\", \"size\"), avg_price=(\"unit_price\", \"mean\"))\n      .query(\"products >= 2\")\n      .round({\"avg_price\": 2})\n      .sort_values(\"avg_price\", ascending=False)\n      .reset_index()\n)\nprint(out)",
            run: "cpython",
            output: { kind: "text", text: "  category_name  products  avg_price\n0     Beverages         2      18.50\n1    Condiments         2      16.25" },
            walkthrough: [
              { lines: [14, 14], md: "Product 3 is discontinued: Beverages keeps 2 products (18.0 and 19.0)." },
              { lines: [17, 17], md: "Threshold 2 for this small extract: Seafood (1 product) is dropped, like `HAVING`." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The same extract in SQL",
            lang: "sql",
            setup: "CREATE TABLE categories (category_id int, category_name text);\nCREATE TABLE products (product_id int, category_id int, unit_price numeric, discontinued boolean);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (3, 'Seafood');\nINSERT INTO products VALUES (1, 1, 18.0, false), (2, 1, 19.0, false), (3, 1, 46.0, true), (4, 2, 10.0, false), (5, 2, 22.5, false), (6, 3, 31.0, false);",
            code: "SELECT c.category_name,\n       COUNT(*) AS products,\n       ROUND(AVG(p.unit_price), 2) AS avg_price\nFROM products p\nJOIN categories c ON c.category_id = p.category_id\nWHERE NOT p.discontinued\nGROUP BY c.category_name\nHAVING COUNT(*) >= 2\nORDER BY avg_price DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["category_name", "products", "avg_price"], rows: [["Beverages", "2", "18.50"], ["Condiments", "2", "16.25"]] },
            walkthrough: [
              { lines: [6, 8], md: "Same mask, same group filter: the same two rows as the pandas run." },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works, and where windows differ",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "JOIN ... ON → merge(on=...)", md: "The `how` argument picks inner, left, right or outer." },
            { title: "WHERE → boolean mask before groupby", md: "Rows are filtered before grouping in both." },
            { title: "GROUP BY + aggregates → groupby().agg()", md: "Named aggregations, e.g. `agg(total=(\"revenue\", \"sum\"))`." },
            { title: "HAVING → another filter on the aggregated frame" },
            { title: "Order of evaluation", md: "SQL evaluates clauses in a fixed logical order ([SQL order of execution](/concepts/sql-order-of-execution)); pandas runs your chain **exactly in the order you write it**.", tone: "advanced" },
          ],
        },
        { type: "callout", tone: "advanced", title: "Window functions differ most", md: "SQL **keeps every row** and adds a computed column." },
        {
          type: "code", lang: "sql",
          code: "WITH monthly AS (\n    SELECT DATE_TRUNC('month', o.order_date)::date AS month,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n    GROUP BY 1\n)\nSELECT month,\n       ROUND(revenue::numeric, 2) AS revenue,\n       ROUND(SUM(revenue) OVER (ORDER BY month)::numeric, 2) AS running_total\nFROM monthly\nORDER BY month\nLIMIT 4;",
          annotations: [
            { line: 6, note: "Aggregate to one row per month first." },
            { line: 10, note: "Running total: every month row stays, with a new column." },
          ],
        },
        { type: "table", columns: ["month", "revenue", "running_total"], rows: [["1996-01-01", "5217.41", "5217.41"], ["1996-04-01", "18574.06", "23791.47"], ["1996-07-01", "19336.35", "43127.82"], ["1996-10-01", "9197.44", "52325.26"]], caption: "As printed in the guide (re-running it on the site's Northwind data in PGlite gave the same four rows).", tone: "result" },
        { type: "prose", md: "In pandas: `monthly.sort_values(\"month\").assign(running_total=lambda d: d.revenue.cumsum())`. For partitioned windows use `groupby(...).transform(...)`, which also returns one value per original row." },
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "sales", columns: ["k", "d", "v"], rows: [["A", 3, 30], ["A", 1, 10], ["A", 2, 20], ["B", 2, 7], ["B", 1, 5]] }],
          op: "sort by k, d · groupby(\"k\"): cumsum / shift(1) / transform(\"sum\")",
          opLang: "python",
          output: { type: "dataframe", columns: ["k", "d", "v", "running", "prev_v", "k_total"], rows: [["A", 1, 10, 10, "NaN", 60], ["A", 2, 20, 30, "10.0", 60], ["A", 3, 30, 60, "20.0", 60], ["B", 1, 5, 5, "NaN", 12], ["B", 2, 7, 12, "5.0", 12]], highlight: { cols: [3, 4, 5], tone: "result" } },
          caption: "Real output of the example below (CPython, pandas 2.3.3). Five rows in, five rows out: each window-style call adds a column instead of collapsing the groups.",
        },
        {
          type: "example",
          example: {
            title: "Running total, LAG and partition total in pandas",
            lang: "python",
            code: "import pandas as pd\n\nsales = pd.DataFrame({\n    \"k\": [\"A\", \"A\", \"A\", \"B\", \"B\"],\n    \"d\": [3, 1, 2, 2, 1],\n    \"v\": [30, 10, 20, 7, 5],\n})\ns = sales.sort_values([\"k\", \"d\"])\ns[\"running\"] = s.groupby(\"k\")[\"v\"].cumsum()\ns[\"prev_v\"] = s.groupby(\"k\")[\"v\"].shift(1)\ns[\"k_total\"] = s.groupby(\"k\")[\"v\"].transform(\"sum\")\nprint(s.to_string(index=False))",
            run: "cpython",
            output: { kind: "text", text: "k  d  v  running  prev_v  k_total\nA  1 10       10     NaN       60\nA  2 20       30    10.0       60\nA  3 30       60    20.0       60\nB  1  5        5     NaN       12\nB  2  7       12     5.0       12" },
            walkthrough: [
              { lines: [8, 8], md: "Sort first: pandas has no `ORDER BY` inside the window." },
              { lines: [9, 9], md: "`SUM(v) OVER (PARTITION BY k ORDER BY d)`." },
              { lines: [10, 10], md: "`LAG(v) OVER (PARTITION BY k ORDER BY d)`: first row per group is NaN, like NULL." },
              { lines: [11, 11], md: "`SUM(v) OVER (PARTITION BY k)`: one value per original row." },
            ],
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
          title: "Look-alikes that behave differently",
          columns: [{ title: "SQL", tone: "definition" }, { title: "pandas", tone: "advanced" }],
          rows: [
            { label: "Missing values in aggregates", cells: ["`NULL` skipped", "`NaN` skipped by default"], verdict: "good" },
            { label: "Missing **group key**", cells: ["`NULL` group kept", "`NaN` key dropped unless `dropna=False`"], verdict: "bad" },
            { label: "Count rows", cells: ["`COUNT(*)`", "`size()`"], verdict: "neutral" },
            { label: "Count non-missing", cells: ["`COUNT(col)`", "`count()`"], verdict: "neutral" },
            { label: "Many-to-many join", cells: ["duplicates rows", "duplicates rows; `merge(validate=\"one_to_many\")` catches it early"], verdict: "neutral" },
          ],
        },
        {
          type: "example",
          example: {
            title: "NaN group keys and count() vs size()",
            lang: "python",
            code: "import pandas as pd\n\ndf = pd.DataFrame({\"region\": [\"East\", \"East\", None, None],\n                   \"sales\": [10.0, None, 5.0, 7.0]})\n\nprint(df.groupby(\"region\")[\"sales\"].sum())\nprint(df.groupby(\"region\", dropna=False)[\"sales\"].sum())\nprint(df.groupby(\"region\", dropna=False)[\"sales\"].agg([\"count\", \"size\"]))",
            run: "cpython",
            output: { kind: "text", text: "region\nEast    10.0\nName: sales, dtype: float64\nregion\nEast    10.0\nNaN     12.0\nName: sales, dtype: float64\n        count  size\nregion             \nEast        1     2\nNaN         2     2" },
            walkthrough: [
              { lines: [6, 6], md: "Default: the missing-region group (5 + 7) silently disappears." },
              { lines: [7, 7], md: "`dropna=False` keeps it, like SQL's NULL group." },
              { lines: [8, 8], md: "`count` skips the missing sale (East: 1); `size` counts rows (East: 2)." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "SQL keeps the NULL group",
            lang: "sql",
            setup: "CREATE TABLE sales (region text, sales numeric);\nINSERT INTO sales VALUES ('East', 10), ('East', NULL), (NULL, 5), (NULL, 7);",
            code: "SELECT region, SUM(sales) AS total, COUNT(sales) AS count_col, COUNT(*) AS count_star\nFROM sales\nGROUP BY region\nORDER BY region NULLS LAST;",
            run: "pglite",
            output: { kind: "table", columns: ["region", "total", "count_col", "count_star"], rows: [["East", "10", "1", "2"], [null, "12", "2", "2"]] },
            walkthrough: [
              { lines: [3, 3], md: "The NULL region is its own group, with no option needed." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Join explosion and validate=",
            lang: "python",
            code: "import pandas as pd\n\norders = pd.DataFrame({\"order_id\": [1, 2], \"customer\": [\"ALFKI\", \"BONAP\"]})\nlines = pd.DataFrame({\"order_id\": [1, 1, 1], \"product\": [\"Chai\", \"Tofu\", \"Ikura\"]})\n\nprint(len(orders.merge(lines, on=\"order_id\")))\ntry:\n    lines.merge(lines, on=\"order_id\", validate=\"one_to_many\")\nexcept pd.errors.MergeError as e:\n    print(\"MergeError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "3\nMergeError: Merge keys are not unique in left dataset; not a one-to-many merge" },
            walkthrough: [
              { lines: [6, 6], md: "One order, three lines: the order row is repeated 3 times (inner merge drops order 2)." },
              { lines: [8, 8], md: "Left keys repeat, so a one-to-many promise fails loudly instead of silently multiplying rows." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Pulling everything into pandas", md: "Filtering and aggregating in SQL first moves far less data." },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use which",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Situation → better choice",
          columns: [{ title: "Better choice" }],
          rows: [
            { label: "Data lives in a database, large tables", cells: ["SQL"] },
            { label: "Shared, scheduled reporting logic", cells: ["SQL (views, dbt models)"] },
            { label: "Ad hoc exploration of a file or small extract", cells: ["pandas"] },
            { label: "Statistics, ML features, plotting", cells: ["pandas"] },
            { label: "Complex row-by-row or iterative logic", cells: ["pandas"] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The common workflow: SQL first, pandas last mile",
            desc: "Large tables stay in the database. SQL filters and aggregates there, so only a small result travels to pandas for statistics, ML features or plotting.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "db", label: "database", sub: "large tables", shape: "db" },
              { id: "sql", label: "SQL", sub: "filter + aggregate", tone: "definition" },
              { id: "df", label: "pandas DataFrame", sub: "small result", tone: "advanced" },
              { id: "out", label: "stats · ML · plots", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "db", to: "sql" },
              { from: "sql", to: "df", label: "only what you need" },
              { from: "df", to: "out", label: "last mile" },
            ],
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the pandas equivalent of SQL GROUP BY?",
        "How do you do a LEFT JOIN in pandas?",
        "How do you write a window function in pandas?",
        "When should you use SQL instead of pandas?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "pandas equivalent of GROUP BY?", md: "`df.groupby(\"key\").agg(...)`. Named aggregations such as `agg(total=(\"revenue\", \"sum\"))` map directly to `SUM(revenue) AS total`." },
            { title: "LEFT JOIN in pandas?", md: "`left.merge(right, on=\"key\", how=\"left\")`. Unmatched rows get `NaN` in the right-hand columns, just as SQL fills `NULL`." },
            { title: "Window function in pandas?", md: "`groupby(...).transform(func)` for partitioned aggregates, `cumsum()` for running totals, `shift()` for `LAG`/`LEAD`, `rank()` for ranking. Sort first: no `ORDER BY` inside the window." },
            { title: "When SQL instead of pandas?", md: "Data is large or already in a database, logic must be shared or scheduled, or you only need an aggregated result. Push filtering and aggregation into SQL; bring back only what you need." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "JOIN = `merge(how=...)`, WHERE = mask, GROUP BY = `groupby().agg()`, HAVING = filter after `agg`.",
    "SQL has a fixed logical order; pandas runs the chain in written order.",
    "Windows keep rows: `cumsum`, `shift`, `transform`, after sorting.",
    "`size()` = `COUNT(*)`, `count()` = `COUNT(col)`.",
    "pandas drops `NaN` group keys unless `dropna=False`; SQL keeps the NULL group.",
    "SQL to filter and aggregate near the data, pandas for the last mile.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
