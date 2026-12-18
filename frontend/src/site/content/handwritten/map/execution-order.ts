import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten study version of the mind map content/mindmaps/execution-order.json (/mindmaps/execution-order). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "map:execution-order",
  sourceHash: "f326d9973c08",
  title: "SQL Logical Execution Order, clause by clause",
  summary: "The nine logical steps PostgreSQL uses to evaluate a SELECT, and for each clause what it can and cannot reference: aliases, aggregates and window functions.",
  author: "E1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. Comparison grid and every can/cannot claim verified in PGlite (HAVING alias errors, LATERAL alias errors, GROUP BY alias works, DISTINCT + ORDER BY on an unselected column errors). All node labels present.", "Optional: window example walkthrough `lines [11,11]` (\"RANK keeps ties\") points at the ORDER BY line; RANK is on line 4.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "overview",
      heading: "The map at a glance",
      kicker: "0",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Execution Order", md: "The **logical** order a `SELECT` is evaluated in, **not the physical plan order**: the planner may reorder steps when the results are equal. It decides which aliases and aggregates each clause can see. ([SELECT note](/notes/select))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The nine logical steps of a SELECT",
            desc: "1 FROM / JOIN builds the rows, 2 WHERE filters rows, 3 GROUP BY collapses them into groups, 4 HAVING filters groups, 5 window functions run over what is left, 6 SELECT evaluates output expressions and aliases, 7 DISTINCT removes duplicates, 8 ORDER BY sorts, 9 LIMIT / OFFSET takes a slice.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "1. FROM / JOIN", sub: "build input rows", shape: "db" },
              { id: "where", label: "2. WHERE", sub: "filter rows", tone: "definition" },
              { id: "groupby", label: "3. GROUP BY", sub: "collapse to groups" },
              { id: "having", label: "4. HAVING", sub: "filter groups", tone: "definition" },
              { id: "window", label: "5. Window functions", sub: "over remaining rows", tone: "advanced" },
              { id: "select", label: "6. SELECT", sub: "aliases born here", tone: "result" },
              { id: "distinct", label: "7. DISTINCT", sub: "drop duplicates" },
              { id: "orderby", label: "8. ORDER BY", sub: "sort", tone: "result" },
              { id: "limit", label: "9. LIMIT / OFFSET", sub: "slice", shape: "pill" },
            ],
            edges: [
              { from: "from", to: "where" },
              { from: "where", to: "groupby" },
              { from: "groupby", to: "having" },
              { from: "having", to: "window" },
              { from: "window", to: "select" },
              { from: "select", to: "distinct" },
              { from: "distinct", to: "orderby" },
              { from: "orderby", to: "limit" },
            ],
            steps: [
              { label: "Rows: build and filter", show: ["from", "where"] },
              { label: "Groups: collapse and filter", show: ["groupby", "having"] },
              { label: "Windows, then output expressions", show: ["window", "select"] },
              { label: "Shape the final result", show: ["distinct", "orderby", "limit"] },
            ],
          },
        },
        {
          type: "mindmap",
          center: "Execution Order",
          branches: [
            { label: "1. FROM / JOIN", tone: "definition", children: ["Can: base columns", "Can't: SELECT aliases", "ON vs WHERE in outer"] },
            { label: "2. WHERE", tone: "definition", children: ["Can: input columns", "Can't: aggregates", "Can't: SELECT aliases", "Can't: window funcs"] },
            { label: "3. GROUP BY", children: ["Can: output aliases", "Functional dependency"] },
            { label: "4. HAVING", tone: "definition", children: ["Can: aggregates", "Can't: SELECT aliases"] },
            { label: "5. Window functions", tone: "advanced", children: ["Can: aggregates inside", "Can't be filtered here"] },
            { label: "6. SELECT", tone: "result", children: ["Aliases defined here", "No lateral aliases"] },
            { label: "7. DISTINCT", children: ["DISTINCT ON"] },
            { label: "8. ORDER BY", tone: "result", children: ["Can: aliases & ordinals", "With DISTINCT", "NULLS FIRST/LAST", "CASE in ORDER BY"] },
            { label: "9. LIMIT / OFFSET", children: ["Needs deterministic sort", "FETCH ... WITH TIES"] },
          ],
          caption: "Nine first-level branches (one per step), 22 leaves: mostly what each clause **can** and **can't** reference.",
        },
        {
          type: "comparison",
          title: "Who can see what (PostgreSQL)",
          columns: [{ title: "SELECT aliases" }, { title: "Aggregates" }, { title: "Window functions" }],
          rows: [
            { label: "FROM / JOIN (ON)", cells: ["no", "no", "no"], verdict: "bad" },
            { label: "WHERE", cells: ["no", "no: use HAVING", "no: outer query"], verdict: "bad" },
            { label: "GROUP BY", cells: ["**yes** (extension), ordinals too", "no", "no"], verdict: "neutral" },
            { label: "HAVING", cells: ["no", "**yes**", "no"], verdict: "neutral" },
            { label: "Window functions", cells: ["no", "**yes**, inside", "computed here"], verdict: "neutral" },
            { label: "SELECT", cells: ["defined here; not in the same list", "yes", "yes"], verdict: "neutral" },
            { label: "ORDER BY", cells: ["**yes**, ordinals too", "yes", "yes"], verdict: "good" },
          ],
          note: "Read each row as: can this clause reference that thing? Every cell comes from the branches below.",
        },
      ],
    },
    {
      id: "from-join",
      heading: "1. FROM / JOIN",
      kicker: "1",
      covers: ["1. FROM / JOIN"],
      blocks: [
        { type: "callout", tone: "definition", title: "Step 1", md: "**Build the input row set.** `ON` conditions are applied here. ([INNER JOIN note](/notes/inner-join))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "1. FROM / JOIN: what it can and can't reference",
            provenance: "conceptual",
            nodes: [
              { id: "from", label: "1. FROM / JOIN", sub: "build input rows; ON applied", tone: "definition", shape: "pill" },
              { id: "can", label: "Can: base columns", sub: "of tables joined so far", tone: "result" },
              { id: "cant", label: "Can't: SELECT aliases", sub: "they don't exist yet", tone: "warning" },
              { id: "onw", label: "ON vs WHERE in outer", sub: "keep vs remove unmatched", tone: "advanced" },
            ],
            edges: [
              { from: "from", to: "can", kind: "relates" },
              { from: "from", to: "cant", kind: "relates" },
              { from: "from", to: "onw", kind: "relates" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Can: base columns", tone: "result", md: "`ON` may reference columns of the tables **joined so far**. [Multiple joins note](/notes/multiple-joins) · [Q2](/questions/q02-category-revenue)" },
            { term: "Can't: SELECT aliases", tone: "warning", md: "Output aliases don't exist yet at step 1. [SELECT note](/notes/select)" },
            { term: "ON vs WHERE in outer", tone: "advanced", md: "In an outer join, a filter in `ON` **keeps** unmatched rows (NULL-padded); the same filter in `WHERE` **removes** them. [LEFT JOIN note](/notes/left-join) · [Q28](/questions/q28-customers-with-no-orders)" },
          ],
        },
        {
          type: "compare",
          left: { title: "Filter in ON", tone: "result", blocks: [{ type: "code", lang: "sql", code: "LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'shipped'" }, { type: "prose", md: "Every customer stays; non-matching ones get NULLs." }] },
          right: { title: "Filter in WHERE", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "LEFT JOIN orders o ON o.customer_id = c.id WHERE o.status = 'shipped'" }, { type: "prose", md: "NULL-padded rows fail the test: the LEFT JOIN behaves like INNER." }] },
          verdict: "ON runs at step 1 (during the join); WHERE runs at step 2, after the padding.",
        },
      ],
    },
    {
      id: "where",
      heading: "2. WHERE",
      kicker: "2",
      covers: ["2. WHERE"],
      blocks: [
        { type: "callout", tone: "definition", title: "Step 2", md: "**Row-level filter before grouping.** Learn first: 1. FROM / JOIN. ([WHERE note](/notes/where))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "2. WHERE: one can, three can'ts",
            provenance: "conceptual",
            nodes: [
              { id: "where", label: "2. WHERE", sub: "row filter, before grouping", tone: "definition", shape: "pill" },
              { id: "can", label: "Can: input columns", sub: "FROM items, scalar subqueries", tone: "result" },
              { id: "agg", label: "Can't: aggregates", sub: "use HAVING", tone: "warning" },
              { id: "alias", label: "Can't: SELECT aliases", sub: "repeat or wrap", tone: "warning" },
              { id: "win", label: "Can't: window funcs", sub: "filter in outer query", tone: "warning" },
            ],
            edges: [
              { from: "where", to: "can", kind: "relates" },
              { from: "where", to: "agg", kind: "relates" },
              { from: "where", to: "alias", kind: "relates" },
              { from: "where", to: "win", kind: "relates" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Can: input columns", tone: "result", md: "Any column from the `FROM` items, and **scalar subqueries**. [WHERE note](/notes/where) · [Q161](/questions/q161-late-shipments-with-days-late)" },
            { term: "Can't: aggregates", tone: "warning", md: "`SUM()` in `WHERE` is an **error**: groups don't exist yet. Use `HAVING`. [HAVING note](/notes/having)" },
            { term: "Can't: SELECT aliases", tone: "warning", md: "Repeat the expression, or wrap the query in a subquery/CTE and filter outside. [CTE note](/notes/cte)" },
            { term: "Can't: window funcs", tone: "warning", md: "To filter on a rank, compute it inside, then filter **via an outer query**. [ROW_NUMBER note](/notes/row-number) · [Q147](/questions/q147-latest-order-per-customer)" },
          ],
        },
        {
          type: "compare",
          left: { title: "Error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT price * qty AS line_total FROM items WHERE line_total > 100" }] },
          right: { title: "Works", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT price * qty AS line_total FROM items WHERE price * qty > 100" }] },
          verdict: "WHERE (step 2) runs before SELECT (step 6) defines `line_total`: repeat the expression.",
        },
      ],
    },
    {
      id: "group-by",
      heading: "3. GROUP BY",
      kicker: "3",
      covers: ["3. GROUP BY"],
      blocks: [
        { type: "callout", tone: "definition", title: "Step 3", md: "**Collapse rows into groups.** Learn first: 2. WHERE. ([GROUP BY note](/notes/group-by))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "3. GROUP BY: two PostgreSQL conveniences",
            provenance: "conceptual",
            nodes: [
              { id: "gb", label: "3. GROUP BY", sub: "collapse rows into groups", tone: "definition", shape: "pill" },
              { id: "alias", label: "Can: output aliases", sub: "and ordinals (extension)", tone: "result" },
              { id: "fd", label: "Functional dependency", sub: "group by PK, select its columns", tone: "advanced" },
            ],
            edges: [
              { from: "gb", to: "alias", kind: "relates" },
              { from: "gb", to: "fd", kind: "relates" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Can: output aliases", tone: "result", md: "PostgreSQL allows `SELECT` aliases and ordinals (`GROUP BY 1`) here, as an **extension** to standard SQL. [GROUP BY note](/notes/group-by) · [Q178](/questions/q178-product-count-and-average-price-per-band)" },
            { term: "Functional dependency", tone: "advanced", md: "Grouping by a table's **primary key** lets you select that table's other columns without listing them. [Keys note](/notes/primary-foreign-keys) · [Q1](/questions/q01-product-revenue)" },
          ],
        },
        { type: "margin", tone: "warning", md: "The alias exception is GROUP BY only: HAVING still rejects output aliases (step 4)." },
      ],
    },
    {
      id: "having",
      heading: "4. HAVING",
      kicker: "4",
      covers: ["4. HAVING"],
      blocks: [
        { type: "callout", tone: "definition", title: "Step 4", md: "**Filter groups using aggregates.** Learn first: 3. GROUP BY. ([HAVING note](/notes/having))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "4. HAVING: aggregates yes, aliases no",
            provenance: "conceptual",
            nodes: [
              { id: "hv", label: "4. HAVING", sub: "filter groups", tone: "definition", shape: "pill" },
              { id: "can", label: "Can: aggregates", sub: "HAVING COUNT(*) > 5", tone: "result" },
              { id: "cant", label: "Can't: SELECT aliases", sub: "PostgreSQL rejects them", tone: "warning" },
            ],
            edges: [
              { from: "hv", to: "can", kind: "relates" },
              { from: "hv", to: "cant", kind: "relates" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Can: aggregates", tone: "result", md: "`HAVING COUNT(*) > 5`: the aggregate is computed per group. [Note](/notes/having) · [Q15](/questions/q15-customers-above-average-orders-correlated-subquery), [Q62](/questions/q62-employees-who-are-managers)" },
            { term: "Can't: SELECT aliases", tone: "warning", md: "PostgreSQL **rejects output aliases** in `HAVING`: write `HAVING SUM(x) > 100`, not `HAVING total > 100`. [Note](/notes/having)" },
          ],
        },
      ],
    },
    {
      id: "window-functions",
      heading: "5. Window functions",
      kicker: "5",
      tone: "advanced",
      covers: ["5. Window functions"],
      blocks: [
        { type: "callout", tone: "advanced", title: "Step 5", md: "**Computed over the grouped and filtered rows**, after HAVING and before SELECT finishes. Learn first: 4. HAVING. ([OVER note](/notes/over))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Rank inside, filter outside",
            desc: "Group and aggregate, compute RANK over the aggregate, then an outer query filters rnk = 1 because the window result cannot be filtered at the level where it is computed.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "agg", label: "GROUP BY + SUM(x)", sub: "steps 3-4" },
              { id: "win", label: "5. Window functions", sub: "RANK() OVER (ORDER BY SUM(x))", tone: "advanced" },
              { id: "cant", label: "Can't be filtered here", sub: "no WHERE rnk at this level", tone: "warning" },
              { id: "outer", label: "outer query / CTE", sub: "WHERE rnk = 1", tone: "result" },
            ],
            edges: [
              { from: "agg", to: "win", label: "Can: aggregates inside" },
              { from: "win", to: "cant", style: "dashed" },
              { from: "win", to: "outer", label: "wrap" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Can: aggregates inside", tone: "result", md: "e.g. `RANK() OVER (ORDER BY SUM(x))`: aggregates already exist at step 5. [RANK note](/notes/rank) · [Q14](/questions/q14-highest-revenue-product-per-category)" },
            { term: "Can't be filtered here", tone: "warning", md: "Use a subquery/CTE, then `WHERE` on its result. [Ranking within groups note](/notes/ranking-within-groups) · [Q149](/questions/q149-top-3-products-by-revenue-per-category)" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Top product per category: aggregate, rank, then filter outside",
            lang: "sql",
            setup: "CREATE TABLE sales (product text, category text, amount int);\nINSERT INTO sales VALUES\n  ('Tea', 'Drinks', 30), ('Tea', 'Drinks', 20), ('Coffee', 'Drinks', 50),\n  ('Cake', 'Food', 40), ('Bread', 'Food', 10), ('Pie', 'Food', 40);",
            code: "WITH ranked AS (\n    SELECT category, product,\n           SUM(amount) AS total,\n           RANK() OVER (PARTITION BY category ORDER BY SUM(amount) DESC) AS rnk\n    FROM sales\n    GROUP BY category, product\n)\nSELECT category, product, total\nFROM ranked\nWHERE rnk = 1\nORDER BY category, product;",
            run: "pglite",
            output: { kind: "table", columns: ["category", "product", "total"], rows: [["Drinks", "Coffee", "50"], ["Drinks", "Tea", "50"], ["Food", "Cake", "40"], ["Food", "Pie", "40"]] },
            walkthrough: [
              { lines: [3, 4], md: "Step 5 sees the step-3 groups, so `RANK()` can order by `SUM(amount)` (an aggregate inside a window)." },
              { lines: [6, 6], md: "Step 3: one row per category and product (Tea's two rows become 50)." },
              { lines: [10, 10], md: "Filtering `rnk` needs the outer query: it is a plain column there." },
              { lines: [11, 11], md: "`RANK` keeps ties: both 50s in Drinks, both 40s in Food." },
            ],
          },
        },
      ],
    },
    {
      id: "select",
      heading: "6. SELECT",
      kicker: "6",
      tone: "result",
      covers: ["6. SELECT"],
      blocks: [
        { type: "callout", tone: "definition", title: "Step 6", md: "**Evaluate output expressions and aliases.** Learn first: 5. Window functions. ([SELECT note](/notes/select))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "6. SELECT: where aliases are born and who sees them",
            provenance: "conceptual",
            nodes: [
              { id: "sel", label: "6. SELECT", sub: "output expressions + aliases", tone: "result", shape: "pill" },
              { id: "def", label: "Aliases defined here", sub: "visible to ORDER BY (+ GROUP BY ext)", tone: "result" },
              { id: "nolat", label: "No lateral aliases", sub: "not in the same SELECT list", tone: "warning" },
              { id: "ob", label: "8. ORDER BY", sub: "sees the alias", tone: "graphite" },
            ],
            edges: [
              { from: "sel", to: "def", kind: "relates" },
              { from: "sel", to: "nolat", kind: "relates" },
              { from: "def", to: "ob", label: "visible to" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Aliases defined here", tone: "result", md: "An alias exists from step 6 on, so it is visible **only to ORDER BY** (and to GROUP BY through the PostgreSQL extension). [Note](/notes/select)" },
            { term: "No lateral aliases", tone: "warning", md: "An alias **can't be used in the same SELECT list**: `SELECT a + b AS s, s * 2` fails. [Note](/notes/select)" },
          ],
        },
      ],
    },
    {
      id: "distinct",
      heading: "7. DISTINCT",
      kicker: "7",
      covers: ["7. DISTINCT"],
      blocks: [
        { type: "callout", tone: "definition", title: "Step 7", md: "**Remove duplicate output rows.** Learn first: 6. SELECT. ([DISTINCT note](/notes/distinct))" },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["customer", "order_date"], rows: [["Ann", "2024-03-01"], ["Ann", "2024-01-15"], ["Bob", "2024-02-10"]] }],
          op: "SELECT DISTINCT ON (customer) customer, order_date ... ORDER BY customer, order_date DESC",
          opLang: "sql",
          output: { type: "table", columns: ["customer", "order_date"], rows: [["Ann", "2024-03-01"], ["Bob", "2024-02-10"]] },
          caption: "**DISTINCT ON** keeps the **first row per key** in `ORDER BY` order, so the ORDER BY must start with the same key. Illustrative rows (not executed).",
        },
        {
          type: "glossary",
          items: [
            { term: "DISTINCT ON", tone: "advanced", md: "PostgreSQL only: **first row per key**; needs a matching `ORDER BY` (key first, then the tie-breaker that picks the row). [Note](/notes/distinct) · [latest record per group pattern](/patterns/latest-record-per-group) · [Q147](/questions/q147-latest-order-per-customer)" },
          ],
        },
      ],
    },
    {
      id: "order-by",
      heading: "8. ORDER BY",
      kicker: "8",
      tone: "result",
      covers: ["8. ORDER BY"],
      blocks: [
        { type: "callout", tone: "definition", title: "Step 8", md: "**Sort the final rows.** The only step after SELECT that sees every alias. Learn first: 7. DISTINCT. ([ORDER BY note](/notes/order-by))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "8. ORDER BY: four things to know",
            provenance: "conceptual",
            nodes: [
              { id: "ob", label: "8. ORDER BY", sub: "sort the final rows", tone: "result", shape: "pill" },
              { id: "alias", label: "Can: aliases & ordinals", sub: "ORDER BY total DESC / 2", tone: "result" },
              { id: "dist", label: "With DISTINCT", sub: "sort keys must be selected", tone: "warning" },
              { id: "nulls", label: "NULLS FIRST/LAST", sub: "ASC puts NULLs last", tone: "definition" },
              { id: "case", label: "CASE in ORDER BY", sub: "custom sort order", tone: "advanced" },
            ],
            edges: [
              { from: "ob", to: "alias", kind: "relates" },
              { from: "ob", to: "dist", kind: "relates" },
              { from: "ob", to: "nulls", kind: "relates" },
              { from: "ob", to: "case", kind: "relates" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Can: aliases & ordinals", tone: "result", md: "`ORDER BY total DESC` or `ORDER BY 2`. [Note](/notes/order-by) · [Q3](/questions/q03-top-10-customers-by-revenue)" },
            { term: "With DISTINCT", tone: "warning", md: "`ORDER BY` expressions **must appear in the select list**, because DISTINCT (step 7) already removed the other columns. [DISTINCT note](/notes/distinct)" },
            { term: "NULLS FIRST/LAST", md: "NULLs sort **last in ASC** by default (first in DESC); say `NULLS FIRST` / `NULLS LAST` to choose. [NULL handling note](/notes/null-handling) · [Q26](/questions/q26-customers-and-latest-order-date), [Q167](/questions/q167-customers-inactive-in-last-six-months)" },
            { term: "CASE in ORDER BY", tone: "advanced", md: "Custom sort orders: `ORDER BY CASE country WHEN 'USA' THEN 0 ELSE 1 END, country`. [CASE note](/notes/case) · [Q181](/questions/q181-custom-country-sort-order-with-case)" },
          ],
        },
      ],
    },
    {
      id: "limit-offset",
      heading: "9. LIMIT / OFFSET",
      kicker: "9",
      covers: ["9. LIMIT / OFFSET"],
      blocks: [
        { type: "callout", tone: "definition", title: "Step 9", md: "**Take a slice of the sorted result.** Learn first: 8. ORDER BY. ([LIMIT / OFFSET note](/notes/limit-offset))" },
        {
          type: "comparison",
          title: "LIMIT vs FETCH ... WITH TIES",
          columns: [{ title: "LIMIT n" }, { title: "FETCH FIRST n ROWS WITH TIES" }],
          rows: [
            { label: "Rows returned", cells: ["exactly n (or fewer)", "n plus every row **tied with the last one**"] },
            { label: "Ties at the cut", cells: ["one is dropped, arbitrarily", "all kept"], verdict: "good" },
            { label: "Needs ORDER BY", cells: ["for a stable answer: a **unique** sort", "yes, it defines the ties"] },
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "Needs deterministic sort", tone: "warning", md: "Without a **unique** `ORDER BY`, the rows you get can vary between runs. Add a tie-breaker such as the key. [Note](/notes/limit-offset) · [Q4](/questions/q04-top-5-employees-by-revenue)" },
            { term: "FETCH ... WITH TIES", tone: "result", md: "Include rows **tied with the last one**. [Note](/notes/limit-offset) · [Q22](/questions/q22-top-employee-by-revenue-using-3-ctes)" },
          ],
        },
        {
          type: "example",
          example: {
            title: "FETCH FIRST 1 ROWS WITH TIES keeps both best sellers",
            lang: "sql",
            setup: "CREATE TABLE sales (product text, category text, amount int);\nINSERT INTO sales VALUES\n  ('Tea', 'Drinks', 30), ('Tea', 'Drinks', 20), ('Coffee', 'Drinks', 50),\n  ('Cake', 'Food', 40), ('Bread', 'Food', 10), ('Pie', 'Food', 40);",
            code: "SELECT *\nFROM (\n    SELECT product, SUM(amount) AS total\n    FROM sales\n    GROUP BY product\n    ORDER BY total DESC\n    FETCH FIRST 1 ROWS WITH TIES\n) AS top_sellers\nORDER BY product;",
            run: "pglite",
            output: { kind: "table", columns: ["product", "total"], rows: [["Coffee", "50"], ["Tea", "50"]] },
            walkthrough: [
              { lines: [6, 6], md: "ORDER BY may use the alias `total` (step 8 comes after SELECT)." },
              { lines: [7, 7], md: "Asked for 1 row, got 2: Tea ties Coffee at 50. `LIMIT 1` would drop one of them." },
              { lines: [9, 9], md: "The outer ORDER BY makes the order of the tied rows deterministic." },
            ],
          },
        },
      ],
    },
  ],
  takeaways: [
    "Logical order: FROM/JOIN → WHERE → GROUP BY → HAVING → window → SELECT → DISTINCT → ORDER BY → LIMIT.",
    "Logical, not physical: the planner may reorder when the result is the same.",
    "Aliases are born in SELECT: only ORDER BY (and GROUP BY, as a PostgreSQL extension) can use them.",
    "Aggregates: not in WHERE, yes in HAVING; window functions can wrap aggregates.",
    "A window result cannot be filtered where it is computed: wrap it in a subquery/CTE.",
    "In outer joins, a filter in ON keeps unmatched rows; in WHERE it removes them.",
    "LIMIT needs a unique ORDER BY; `FETCH ... WITH TIES` keeps tied rows.",
  ],
});
