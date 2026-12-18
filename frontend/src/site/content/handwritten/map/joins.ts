import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten study version of the mind map content/mindmaps/joins.json (/mindmaps/joins). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "map:joins",
  sourceHash: "2767d7c943da",
  title: "SQL JOINs: the mind map, drawn out",
  summary: "Every PostgreSQL join type from the JOINs map: inner, outer, self, cross, anti and semi joins, LATERAL, how matching and NULL padding work, and the cardinality traps that inflate totals.",
  author: "E1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. Outer joins conceptmap draws \"Chained LEFT JOINs\", \"ON vs WHERE filter\" and \"COALESCE padded NULLs\" as children of LEFT JOIN. In the source JSON they are direct children of \"Outer joins\", siblings of LEFT/RIGHT/FULL. Draw them from the Outer joins node.", "Checked: all node labels present; both PGlite examples re-run and match; the WHERE-variant claim (returns only Ann) verified.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled.", "fixed by H2r: Outer joins conceptmap: Chained LEFT JOINs, ON vs WHERE filter and COALESCE padded NULLs now hang from the Outer joins node, matching the JSON. Gate handwrittenNotes.test.ts -t map:joins green. Needs an independent re-check of content and visual.", "HP1 re-check: Outer joins conceptmap draws Chained LEFT JOINs, ON vs WHERE filter and COALESCE padded NULLs from the Outer joins node, matching joins.json parents. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: 200, no overflow, switcher present, no clipped or overlapping SVG text, headings, contrast and console clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "overview",
      heading: "The map at a glance",
      kicker: "0",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "JOINs", md: "**Combine rows from two or more tables** by a matching condition. Start with the [INNER JOIN note](/notes/inner-join)." },
        {
          type: "mindmap",
          center: "JOINs",
          branches: [
            { label: "INNER JOIN", tone: "definition", children: ["Equi-join on key", "Bridge tables", "Non-equi joins"] },
            { label: "Outer joins", tone: "result", children: ["LEFT JOIN", "Chained LEFT JOINs", "RIGHT JOIN", "FULL OUTER JOIN", "ON vs WHERE filter", "COALESCE padded NULLs"] },
            { label: "SELF JOIN", children: ["Manager hierarchy", "Pairs: a.id < b.id"] },
            { label: "CROSS JOIN", children: ["All combinations", "Attach a scalar row"] },
            { label: "Anti & semi joins", tone: "advanced", children: ["LEFT JOIN ... IS NULL", "NOT EXISTS", "NOT IN trap"] },
            { label: "Cardinality", tone: "warning", children: ["Fan-out", "Aggregate before join"] },
            { label: "LATERAL", tone: "advanced" },
          ],
          caption: "Seven first-level branches, 18 leaves. LATERAL is a leaf branch with no children.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Learn-first order across the JOINs map",
            desc: "INNER JOIN comes first. Outer joins, SELF JOIN and Cardinality each need INNER JOIN. Anti and semi joins need outer joins.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "inner", label: "INNER JOIN", tone: "definition" },
              { id: "outer", label: "Outer joins", tone: "result" },
              { id: "self", label: "SELF JOIN" },
              { id: "card", label: "Cardinality", tone: "warning" },
              { id: "anti", label: "Anti & semi joins", tone: "advanced" },
            ],
            edges: [
              { from: "inner", to: "outer", label: "learn first" },
              { from: "inner", to: "self" },
              { from: "inner", to: "card" },
              { from: "outer", to: "anti" },
            ],
          },
        },
        {
          type: "comparison",
          title: "Which rows survive each join type",
          columns: [{ title: "Matched pairs" }, { title: "Unmatched left rows" }, { title: "Unmatched right rows" }],
          rows: [
            { label: "INNER JOIN", cells: ["kept", "dropped", "dropped"] },
            { label: "LEFT JOIN", cells: ["kept", "kept, right side NULL", "dropped"] },
            { label: "RIGHT JOIN", cells: ["kept", "dropped", "kept, left side NULL"] },
            { label: "FULL OUTER JOIN", cells: ["kept", "kept (NULL padded)", "kept (NULL padded)"] },
            { label: "CROSS JOIN", cells: ["every pair: |A| x |B| rows", "no ON clause", "no ON clause"] },
            { label: "Anti join", cells: ["dropped", "**only these**", "dropped"] },
          ],
        },
      ],
    },
    {
      id: "inner-join",
      heading: "INNER JOIN",
      kicker: "1",
      tone: "definition",
      covers: ["INNER JOIN"],
      blocks: [
        { type: "callout", tone: "definition", title: "INNER JOIN", md: "**Only rows that match on both sides.** A row without a partner disappears. ([note](/notes/inner-join))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "INNER JOIN: three ways to match",
            provenance: "conceptual",
            nodes: [
              { id: "inner", label: "INNER JOIN", sub: "match on both sides", tone: "definition", shape: "pill" },
              { id: "equi", label: "Equi-join on key", sub: "ON a.id = b.a_id / USING" },
              { id: "bridge", label: "Bridge tables", sub: "through an intermediate table" },
              { id: "nonequi", label: "Non-equi joins", sub: "<, >, BETWEEN", tone: "advanced" },
            ],
            edges: [
              { from: "inner", to: "equi", kind: "relates" },
              { from: "inner", to: "bridge", kind: "relates" },
              { from: "inner", to: "nonequi", kind: "relates" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Bridge table: categories reach order lines through products",
            desc: "categories join products on category_id, and products join order_details on product_id, so revenue can be grouped per category.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cat", label: "categories", shape: "db" },
              { id: "prod", label: "products", sub: "bridge", shape: "db", tone: "definition" },
              { id: "od", label: "order_details", shape: "db" },
            ],
            edges: [
              { from: "cat", to: "prod", label: "category_id" },
              { from: "prod", to: "od", label: "product_id" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Equi-join on key", md: "`ON a.id = b.a_id`; `USING (col)` does the same for a same-named column and **merges** it into one output column. [Note](/notes/inner-join) · [Q1](/questions/q01-product-revenue), [Q11](/questions/q11-revenue-by-shipper)" },
            { term: "Bridge tables", md: "Route through an **intermediate** table to reach the one you need. [Multiple joins note](/notes/multiple-joins) · [Q2](/questions/q02-category-revenue), [Q10](/questions/q10-customers-purchasing-from-most-categories)" },
            { term: "Non-equi joins", tone: "advanced", md: "Join on `<`, `>` or `BETWEEN` instead of `=` (e.g. revenue above an average). [Note](/notes/inner-join) · [Q21](/questions/q21-employees-above-average-revenue-using-multiple-ctes)" },
          ],
        },
      ],
    },
    {
      id: "outer-joins",
      heading: "Outer joins",
      kicker: "2",
      tone: "result",
      covers: ["Outer joins"],
      blocks: [
        { type: "callout", tone: "definition", title: "Outer joins", md: "**Keep unmatched rows, with NULL padding** for the missing side. Learn first: INNER JOIN. ([LEFT JOIN note](/notes/left-join))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Outer joins: three types and three habits",
            provenance: "conceptual",
            groups: [
              { id: "types", label: "join types", tone: "definition" },
              { id: "habits", label: "habits and traps", tone: "warning", style: "dashed" },
            ],
            nodes: [
              { id: "outer", label: "Outer joins", sub: "keep unmatched, pad NULLs", tone: "result", shape: "pill" },
              { id: "left", label: "LEFT JOIN", sub: "all left rows", group: "types" },
              { id: "right", label: "RIGHT JOIN", sub: "mirror; rewrite as LEFT", group: "types" },
              { id: "full", label: "FULL OUTER JOIN", sub: "all rows, both sides", group: "types" },
              { id: "chain", label: "Chained LEFT JOINs", sub: "a later INNER undoes LEFT", tone: "warning", group: "habits" },
              { id: "onw", label: "ON vs WHERE filter", sub: "WHERE on right col = INNER", tone: "warning", group: "habits" },
              { id: "coal", label: "COALESCE padded NULLs", sub: "show 0, not NULL", tone: "result", group: "habits" },
            ],
            edges: [
              { from: "outer", to: "left", kind: "relates" },
              { from: "outer", to: "right", kind: "relates" },
              { from: "outer", to: "full", kind: "relates" },
              { from: "outer", to: "chain", kind: "relates" },
              { from: "outer", to: "onw", kind: "relates" },
              { from: "outer", to: "coal", kind: "relates" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "LEFT JOIN", md: "**All left rows**; NULLs where the right side is missing. [Note](/notes/left-join) · [Q25](/questions/q25-customers-and-order-count), [Q27](/questions/q27-products-and-total-quantity-sold)" },
            { term: "Chained LEFT JOINs", tone: "warning", md: "An **INNER join later** in the chain can undo the LEFT: it drops the NULL-padded rows again. Keep the chain LEFT. [Note](/notes/left-join) · [Q31](/questions/q31-customers-and-total-revenue), [Q32](/questions/q32-customers-and-distinct-products-purchased)" },
            { term: "RIGHT JOIN", md: "The **mirror** of LEFT; usually rewritten as a LEFT JOIN with the tables swapped. [Note](/notes/right-join) · [Q41](/questions/q41-customers-and-orders), [Q44](/questions/q44-products-and-total-quantity-sold-right-join)" },
            { term: "FULL OUTER JOIN", md: "**All rows from both sides**, padded where either is missing. [Note](/notes/full-outer-join) · [Q51](/questions/q51-customers-and-orders-full-outer-join), [Q55](/questions/q55-customers-and-total-orders-full-outer-join)" },
            { term: "ON vs WHERE filter", tone: "warning", md: "A `WHERE` on a **right-side column** turns a LEFT JOIN into an INNER one (padded NULLs fail the test). Put the filter in `ON`. [Note](/notes/left-join) · [Q33](/questions/q33-customers-and-total-orders-shipped)" },
            { term: "COALESCE padded NULLs", tone: "result", md: "Show **0 instead of NULL** for missing totals: `COALESCE(SUM(x), 0)`. [NULL handling note](/notes/null-handling) · [Q27](/questions/q27-products-and-total-quantity-sold), [Q39](/questions/q39-categories-and-total-revenue)" },
          ],
        },
        {
          type: "compare",
          left: { title: "Filter in ON: stays LEFT", tone: "result", blocks: [{ type: "code", lang: "sql", code: "LEFT JOIN orders o ON o.customer_id = c.customer_id AND o.status = 'shipped'" }] },
          right: { title: "Filter in WHERE: becomes INNER", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE o.status = 'shipped'" }] },
          verdict: "Same data, same join: ON returns Ann, Bob and Cy (2 padded); WHERE returns only Ann. The ON version runs below.",
        },
        {
          type: "example",
          example: {
            title: "LEFT JOIN with the filter in ON keeps every customer",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id int PRIMARY KEY, name text);\nCREATE TABLE orders (order_id int, customer_id int, status text);\nINSERT INTO customers VALUES (1, 'Ann'), (2, 'Bob'), (3, 'Cy');\nINSERT INTO orders VALUES (10, 1, 'shipped'), (11, 1, 'pending'), (12, 2, 'pending');",
            code: "SELECT c.name, o.order_id\nFROM customers c\nLEFT JOIN orders o\n       ON o.customer_id = c.customer_id\n      AND o.status = 'shipped'\nORDER BY c.name;",
            run: "pglite",
            output: { kind: "table", columns: ["name", "order_id"], rows: [["Ann", "10"], ["Bob", null], ["Cy", null]] },
            walkthrough: [
              { lines: [3, 5], md: "The status test is part of the match: Bob's pending order simply doesn't match." },
              { lines: [1, 1], md: "Bob and Cy keep a row with `order_id` NULL (NULL padding)." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "Moving `o.status = 'shipped'` to WHERE on the same data returns only Ann's row: NULL = 'shipped' is not true." },
      ],
    },
    {
      id: "self-join",
      heading: "SELF JOIN",
      kicker: "3",
      covers: ["SELF JOIN"],
      blocks: [
        { type: "callout", tone: "definition", title: "SELF JOIN", md: "**Same table, two aliases**: one plays each role. Learn first: INNER JOIN. ([note](/notes/self-join))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Manager hierarchy: employees e joined to employees m",
            desc: "Alias e is the employee, alias m is the manager; the condition e.reports_to = m.id links each employee row to its manager row in the same table.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "e", label: "employees AS e", sub: "the employee", shape: "db" },
              { id: "m", label: "employees AS m", sub: "the manager", shape: "db", tone: "definition" },
            ],
            edges: [{ from: "e", to: "m", label: "e.reports_to = m.id" }],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Manager hierarchy", md: "`employee.reports_to = manager.id`. [Note](/notes/self-join) · [self-referencing pattern](/patterns/self-referencing) · [Q61](/questions/q61-employees-without-a-manager), [Q62](/questions/q62-employees-who-are-managers)" },
            { term: "Pairs: a.id < b.id", tone: "warning", md: "When pairing rows (same country, same title), `a.id < b.id` avoids **self-pairs** (a with a) and **mirrored duplicates** (a,b and b,a). [Note](/notes/self-join) · [Q66](/questions/q66-customers-from-the-same-country), [Q64](/questions/q64-employees-having-the-same-job-title)" },
          ],
        },
        {
          type: "comparison",
          title: "Pair condition for rows 1, 2, 3 joined to themselves",
          columns: [{ title: "Pairs produced" }, { title: "Count" }],
          rows: [
            { label: "a.id <> b.id", cells: ["(1,2) (1,3) (2,1) (2,3) (3,1) (3,2): mirrored duplicates", "6"], verdict: "bad" },
            { label: "a.id < b.id", cells: ["(1,2) (1,3) (2,3)", "3"], verdict: "good" },
          ],
        },
      ],
    },
    {
      id: "cross-join",
      heading: "CROSS JOIN",
      kicker: "4",
      covers: ["CROSS JOIN"],
      blocks: [
        { type: "callout", tone: "definition", title: "CROSS JOIN", md: "**Cartesian product: |A| x |B| rows.** Every row of A paired with every row of B. ([note](/notes/cross-join))" },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["size"], rows: [["S"], ["L"]] },
            { type: "table", columns: ["color"], rows: [["red"], ["blue"], ["green"]] },
          ],
          op: "sizes CROSS JOIN colors",
          opLang: "sql",
          output: { type: "table", columns: ["size", "color"], rows: [["S", "red"], ["S", "blue"], ["S", "green"], ["L", "red"], ["L", "blue"], ["L", "green"]] },
          caption: "2 x 3 = 6 rows, no ON clause. Illustrative tables (not executed); the row count rule is exact.",
        },
        {
          type: "glossary",
          items: [
            { term: "All combinations", md: "**No ON clause**: every pairing, e.g. every employee with every category. [Note](/notes/cross-join) · [Q71](/questions/q71-employee-category-combinations), [Q72](/questions/q72-product-shipper-combinations)" },
            { term: "Attach a scalar row", tone: "result", md: "Join a **1-row CTE** (an overall average) to every row, then compare each row with it. [Note](/notes/cross-join) · [Q19](/questions/q19-customers-above-average-revenue-using-cte), [Q50](/questions/q50-top-customer-s-by-revenue-tie-safe-interview-level)" },
          ],
        },
      ],
    },
    {
      id: "anti-semi-joins",
      heading: "Anti & semi joins",
      kicker: "5",
      tone: "advanced",
      covers: ["Anti & semi joins"],
      blocks: [
        { type: "callout", tone: "definition", title: "Anti & semi joins", md: "Rows **with** a match (semi join) or **without** one (anti join), never duplicated by the other side. Learn first: Outer joins. ([join vs subquery note](/notes/join-vs-subquery))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Anti join: three spellings, one trap",
            provenance: "conceptual",
            nodes: [
              { id: "anti", label: "Anti & semi joins", sub: "rows with / without a match", tone: "advanced", shape: "pill" },
              { id: "left", label: "LEFT JOIN ... IS NULL", sub: "right key IS NULL", tone: "result" },
              { id: "exists", label: "NOT EXISTS", sub: "null-safe", tone: "result" },
              { id: "notin", label: "NOT IN trap", sub: "a NULL in the list = no rows", tone: "warning" },
            ],
            edges: [
              { from: "anti", to: "left", kind: "relates" },
              { from: "anti", to: "exists", kind: "relates" },
              { from: "anti", to: "notin", kind: "relates" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "LEFT JOIN ... IS NULL", md: "LEFT JOIN, then test the **right side's key** `IS NULL`. [LEFT JOIN note](/notes/left-join) · [customers without orders pattern](/patterns/customers-without-orders) · [Q28](/questions/q28-customers-with-no-orders), [Q29](/questions/q29-products-never-ordered)" },
            { term: "NOT EXISTS", tone: "result", md: "**Null-safe**, and usually the same plan as the anti-join. [EXISTS note](/notes/exists-not-exists) · [anti-join pattern](/patterns/anti-join) · [Q30](/questions/q30-products-never-ordered-join-key-filter)" },
            { term: "NOT IN trap", tone: "warning", md: "**Any NULL in the list yields no rows**: `x NOT IN (1, NULL)` is never true. [IN / NOT IN note](/notes/in-not-in) · [unmatched records pattern](/patterns/unmatched-records)" },
          ],
        },
        {
          type: "example",
          example: {
            title: "NOT IN vs NOT EXISTS when the list holds a NULL",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int, name text);\nCREATE TABLE order_lines (order_id int, product_id int);\nINSERT INTO products VALUES (1, 'Tea'), (2, 'Cake'), (3, 'Pie');\nINSERT INTO order_lines VALUES (10, 1), (11, NULL);",
            code: "SELECT\n  (SELECT COUNT(*) FROM products p\n    WHERE p.product_id NOT IN (SELECT product_id FROM order_lines)) AS not_in_rows,\n  (SELECT COUNT(*) FROM products p\n    WHERE NOT EXISTS (SELECT 1 FROM order_lines ol\n                      WHERE ol.product_id = p.product_id)) AS not_exists_rows;",
            run: "pglite",
            output: { kind: "table", columns: ["not_in_rows", "not_exists_rows"], rows: [["0", "2"]] },
            walkthrough: [
              { lines: [2, 3], md: "The subquery returns 1 and NULL. `2 NOT IN (1, NULL)` is unknown, not true: **0 rows**." },
              { lines: [4, 6], md: "`NOT EXISTS` only asks whether a matching row exists: Cake and Pie, **2 rows**." },
            ],
          },
        },
      ],
    },
    {
      id: "cardinality",
      heading: "Cardinality",
      kicker: "6",
      tone: "warning",
      covers: ["Cardinality"],
      blocks: [
        { type: "callout", tone: "warning", title: "Cardinality", md: "**How many rows a join produces.** Know it before you aggregate. Learn first: INNER JOIN. ([join cardinality note](/notes/join-cardinality))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Fan-out, and the fix: aggregate before join",
            desc: "Joining customers to orders and order lines multiplies rows, so a SUM of order amounts counts each order once per line. Pre-aggregating each side in a CTE to one row per key, then joining, avoids the double count.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "c", label: "customer (1 row)", shape: "db" },
              { id: "fan", label: "Fan-out", sub: "1-to-many join: rows multiply", tone: "warning" },
              { id: "bad", label: "SUM inflates", sub: "each value counted per match", tone: "warning" },
              { id: "fix", label: "Aggregate before join", sub: "CTE: one row per key", tone: "result" },
              { id: "ok", label: "join 1 : 1", sub: "totals correct", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "c", to: "fan" },
              { from: "fan", to: "bad" },
              { from: "c", to: "fix", label: "instead", style: "dashed" },
              { from: "fix", to: "ok" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Fan-out", tone: "warning", md: "**1-to-many joins multiply rows**, so `SUM` (and `COUNT`) inflate. [Note](/notes/join-cardinality) · [Q32](/questions/q32-customers-and-distinct-products-purchased), [Q9](/questions/q09-top-categories-by-number-of-orders)" },
            { term: "Aggregate before join", tone: "result", md: "**Pre-aggregate in a CTE** to one row per key, then join: no double counting. [CTE note](/notes/cte) · [Q40](/questions/q40-customers-and-average-order-value)" },
          ],
        },
      ],
    },
    {
      id: "lateral",
      heading: "LATERAL",
      kicker: "7",
      tone: "advanced",
      covers: ["LATERAL"],
      blocks: [
        { type: "callout", tone: "advanced", title: "LATERAL", md: "A **subquery that can reference earlier FROM items**, run once per outer row. Classic use: **top-N per row** (e.g. the 3 latest orders of each customer). ([correlated subqueries note](/notes/correlated-subqueries) · [top-N per group pattern](/patterns/top-n-per-group))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "LATERAL: for each outer row, run the subquery with its values",
            desc: "Each customer row is passed into the lateral subquery, which orders that customer's orders and keeps the top N; the results are joined back to the customer row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "c", label: "customers c", sub: "one row at a time", shape: "db" },
              { id: "lat", label: "LATERAL (subquery)", sub: "WHERE o.customer_id = c.id ... LIMIT N", tone: "advanced" },
              { id: "out", label: "c + its top-N rows", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "c", to: "lat", label: "c.id visible inside" },
              { from: "lat", to: "out" },
            ],
          },
        },
        { type: "margin", tone: "definition", md: "Without `LATERAL`, a subquery in FROM cannot see `c`. `CROSS JOIN LATERAL` drops customers with no rows; `LEFT JOIN LATERAL ... ON true` keeps them." },
      ],
    },
  ],
  takeaways: [
    "INNER keeps matches only; outer joins keep unmatched rows with NULL padding.",
    "RIGHT JOIN is a mirrored LEFT; FULL OUTER keeps both sides.",
    "A WHERE on a right-side column, or a later INNER join, silently turns a LEFT JOIN into an INNER one.",
    "Self join = two aliases; use `a.id < b.id` for unique pairs.",
    "CROSS JOIN gives |A| x |B| rows; handy to attach a one-row CTE.",
    "Anti join: LEFT JOIN ... IS NULL or NOT EXISTS; NOT IN returns nothing if the list holds a NULL.",
    "1-to-many joins fan out and inflate SUM: aggregate before joining.",
    "LATERAL lets a subquery read earlier FROM items: top-N per row.",
  ],
});
