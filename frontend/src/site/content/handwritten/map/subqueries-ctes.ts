import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten study version of the mind map content/mindmaps/subqueries-ctes.json (/mindmaps/subqueries-ctes). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "map:subqueries-ctes",
  sourceHash: "74346d73b1ce",
  title: "Subqueries and CTEs: the mind map, drawn out",
  summary: "The whole Subqueries and CTEs map on paper: scalar, correlated, EXISTS and IN subqueries, derived tables, CTEs, recursive CTEs and how to choose between them, with every node explained and the key behaviours run in PGlite.",
  author: "E2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content (H2r): changes-requested. (1) The overview caption said \"20 leaves\"; a tree walk of the JSON gives 26 nodes and 19 leaves. (2) The Recursive callout said the recursive term \"reads the rows found so far\"; recursive-cte.md:32,198 says it runs \"against the working table only\" and \"sees only the previous iteration's rows\". (3) Derived tables \"needs an alias\" (callout and takeaway) contradicts the sheet's own walkthrough; PostgreSQL 16+ (PGlite 18 checked) accepts a FROM subquery without an alias. Source issue: the JSON derived.detail has the same outdated wording. (4) \"PG12+ inlines single-use CTEs\" (sub, glossary, takeaway) dropped the qualifiers; cte-vs-subquery.md:149 says \"non-recursive, side-effect free and referenced once\". (5) The placement conceptmap had unlabelled arrows SELECT -> FROM -> WHERE -> HAVING that read as execution order. (6) The NOT IN glossary said \"One NULL makes every test unknown\"; matched values give FALSE (in-not-in.md:32). Nit: the DML sub narrowed the source to DELETE only.", "Checked: labels, hierarchy and prereqs against the JSON; 9 PGlite examples re-run and matching; 49 question links exist.", "fixed by H2r: Caption is now \"26 nodes, 19 leaves\". Recursive callout: the term runs only on the previous iteration's rows (the working table). Alias: required before PostgreSQL 16, optional after, in the callout and takeaway. Inlining qualifiers are added to the sub, glossary and takeaway. Placement arrows are dashed and labelled \"written order\", and the desc says FROM runs first. The NOT IN glossary gives FALSE for matches and UNKNOWN for the rest. The DML sub reads INSERT/UPDATE/DELETE RETURNING. Gate handwrittenNotes.test.ts -t map:subqueries-ctes green. Needs an independent re-check of content and visual (fix author H2r cannot publish it).", "HP1 full independent review: 26 nodes / 19 leaves verified by tree walk; labels, hierarchy and prereqs match JSON; 18 glossary terms' links match; NOT IN, recursive working-table, PG16 alias and PG12 inlining wording correct; 7 PGlite examples gate-verified, walkthrough lines correct; placement map arrows dashed 'written order'. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: 200, no overflow, switcher present, no clipped or overlapping SVG text, headings, contrast and console clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "overview",
      heading: "The map at a glance",
      kicker: "0",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Subqueries & CTEs", md: "**Queries nested inside or before other queries.** A subquery sits inside a clause; a CTE is named up front with `WITH`. Start with [scalar subqueries](/notes/scalar-subqueries)." },
        {
          type: "mindmap",
          center: "Subqueries & CTEs",
          branches: [
            { label: "Scalar subqueries", tone: "definition", children: ["Compare to overall avg", "In HAVING", "More than one row"] },
            { label: "Correlated subqueries", tone: "definition", children: ["Compare to peer group", "Cost & rewrites"] },
            { label: "EXISTS / NOT EXISTS", tone: "result", children: ["Semi-join", "Anti-join"] },
            { label: "IN / NOT IN", tone: "warning", children: ["IN (subquery)", "NOT IN with NULLs"] },
            { label: "Derived tables" },
            { label: "CTEs (WITH)", tone: "result", children: ["Single CTE", "Multiple / chained", "MATERIALIZED hint", "Data-modifying CTEs"] },
            { label: "Recursive CTEs", tone: "advanced", children: ["Org charts / trees", "Generate series", "Cycle protection"] },
            { label: "Which to use?", tone: "graphite", children: ["CTE vs subquery", "Subquery vs join"] },
          ],
          caption: "Eight first-level branches, 26 nodes, 19 leaves. Derived tables is a leaf branch with no children.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Learn-first order from the map's prerequisites",
            desc: "Scalar subqueries come before correlated subqueries, which come before EXISTS / NOT EXISTS. CTEs (WITH) come before recursive CTEs.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "scalar", label: "Scalar subqueries", tone: "definition" },
              { id: "corr", label: "Correlated subqueries", tone: "definition" },
              { id: "exists", label: "EXISTS / NOT EXISTS", tone: "result" },
              { id: "cte", label: "CTEs (WITH)", tone: "result" },
              { id: "rec", label: "Recursive CTEs", tone: "advanced" },
            ],
            edges: [
              { from: "scalar", to: "corr", label: "learn first" },
              { from: "corr", to: "exists" },
              { from: "cte", to: "rec" },
            ],
            caption: "IN / NOT IN, Derived tables and Which to use? have no prerequisite in the map.",
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Where each kind of subquery lives in a statement",
            desc: "A CTE sits before the main SELECT. A scalar subquery can sit in SELECT, WHERE or HAVING. A derived table sits in FROM. EXISTS and IN subqueries sit in WHERE. The dashed arrows follow the order the clauses are written, not the order they run: FROM runs first.",
            provenance: "conceptual",
            nodes: [
              { id: "with", label: "WITH name AS (...)", sub: "CTEs (WITH), Recursive CTEs", tone: "result" },
              { id: "sel", label: "SELECT", sub: "scalar subquery as a column" },
              { id: "from", label: "FROM (...) AS t", sub: "Derived tables", tone: "definition" },
              { id: "where", label: "WHERE", sub: "scalar, EXISTS, IN" },
              { id: "having", label: "HAVING", sub: "scalar vs a global value" },
            ],
            edges: [
              { from: "with", to: "sel", label: "read like a table" },
              { from: "sel", to: "from", label: "written order", style: "dashed" },
              { from: "from", to: "where", style: "dashed" },
              { from: "where", to: "having", style: "dashed" },
            ],
          },
        },
      ],
    },
    {
      id: "scalar-subqueries",
      heading: "Scalar subqueries",
      kicker: "1",
      tone: "definition",
      covers: ["Scalar subqueries"],
      blocks: [
        { type: "callout", tone: "definition", title: "Scalar subqueries", md: "**Must return at most one row and one column**: a single value you can compare with. ([note](/notes/scalar-subqueries))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Scalar subqueries: two uses, one runtime error",
            provenance: "conceptual",
            nodes: [
              { id: "sc", label: "Scalar subqueries", sub: "one row, one column", tone: "definition", shape: "pill" },
              { id: "avg", label: "Compare to overall avg", sub: "WHERE x > (SELECT AVG(x) ...)", tone: "result" },
              { id: "hav", label: "In HAVING", sub: "group total vs a global value" },
              { id: "many", label: "More than one row", sub: "error at runtime", tone: "warning" },
            ],
            edges: [
              { from: "sc", to: "avg", kind: "relates" },
              { from: "sc", to: "hav", kind: "relates" },
              { from: "sc", to: "many", kind: "relates" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Compare each row to the overall average",
            lang: "sql",
            setup: "CREATE TABLE products (name text, category text, price int);\nINSERT INTO products VALUES ('Tea', 'Drinks', 18), ('Coffee', 'Drinks', 46), ('Cake', 'Bakery', 10), ('Pie', 'Bakery', 30);",
            code: "SELECT name, price,\n       ROUND((SELECT AVG(price) FROM products), 1) AS overall_avg\nFROM products\nWHERE price > (SELECT AVG(price) FROM products)\nORDER BY price DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["name", "price", "overall_avg"], rows: [["Coffee", "46", "26.0"], ["Pie", "30", "26.0"]] },
            walkthrough: [
              { lines: [4, 4], md: "The subquery returns one value (26), computed once; every row is compared with it." },
              { lines: [2, 2], md: "The same scalar subquery can also be shown as a column." },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Compare to overall avg", tone: "result", md: "`WHERE x > (SELECT AVG(x) ...)`. [Note](/notes/scalar-subqueries) · [Q6](/questions/q06-customers-above-average-revenue), [Q7](/questions/q07-employees-above-average-revenue)" },
            { term: "In HAVING", md: "**Compare a group total to a global value**: `HAVING SUM(x) > (SELECT ...)`. [HAVING note](/notes/having) · [Q15](/questions/q15-customers-above-average-orders-correlated-subquery), [Q17](/questions/q17-employees-above-average-revenue-correlated-subquery)" },
            { term: "More than one row", tone: "warning", md: "A scalar subquery that returns 2+ rows **raises an error at runtime** (not at parse time). [Note](/notes/scalar-subqueries)" },
          ],
        },
      ],
    },
    {
      id: "correlated-subqueries",
      heading: "Correlated subqueries",
      kicker: "2",
      tone: "definition",
      covers: ["Correlated subqueries"],
      blocks: [
        { type: "callout", tone: "definition", title: "Correlated subqueries", md: "The inner query **refers to the outer row**, so it is **re-evaluated per outer row (logically)**. Learn first: scalar subqueries. ([note](/notes/correlated-subqueries))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Correlated subquery: the outer row's value goes in, a per-row answer comes out",
            desc: "For each product p, the inner query averages the prices of products q in the same category as p, and the outer WHERE compares p.price with that average.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "outer", label: "outer row p", sub: "p.category = 'Bakery'", shape: "db" },
              { id: "inner", label: "inner query", sub: "AVG(q.price) WHERE q.category = p.category", tone: "definition" },
              { id: "cmp", label: "p.price > avg?", shape: "diamond" },
              { id: "keep", label: "keep row", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "outer", to: "inner", label: "p.category" },
              { from: "inner", to: "cmp", label: "peer avg" },
              { from: "cmp", to: "keep", label: "true" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Compare to the peer group (same category)",
            lang: "sql",
            setup: "CREATE TABLE products (name text, category text, price int);\nINSERT INTO products VALUES ('Tea', 'Drinks', 18), ('Coffee', 'Drinks', 46), ('Cake', 'Bakery', 10), ('Pie', 'Bakery', 30);",
            code: "SELECT p.name, p.category, p.price\nFROM products p\nWHERE p.price > (SELECT AVG(q.price)\n                 FROM products q\n                 WHERE q.category = p.category)\nORDER BY p.category;",
            run: "pglite",
            output: { kind: "table", columns: ["name", "category", "price"], rows: [["Pie", "Bakery", "30"], ["Coffee", "Drinks", "46"]] },
            walkthrough: [
              { lines: [5, 5], md: "`p.category` comes from the outer row: Bakery's average is 20, Drinks' is 32." },
              { lines: [3, 3], md: "Pie (30 > 20) and Coffee (46 > 32) beat their own category's average." },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Compare to peer group", md: "**Average of the same employee or category** as the outer row. [Note](/notes/correlated-subqueries) · [Q18](/questions/q18-customer-revenue-above-employee-average), [Q13](/questions/q13-products-sold-above-category-average-quantity)" },
            { term: "Cost & rewrites", tone: "warning", md: "Logically one run per outer row, so it is **often rewritten as a join or a window** (`AVG(price) OVER (PARTITION BY category)`). [Join vs subquery note](/notes/join-vs-subquery)" },
          ],
        },
      ],
    },
    {
      id: "exists-not-exists",
      heading: "EXISTS / NOT EXISTS",
      kicker: "3",
      tone: "result",
      covers: ["EXISTS / NOT EXISTS"],
      blocks: [
        { type: "callout", tone: "definition", title: "EXISTS / NOT EXISTS", md: "**True if the subquery returns any row.** The select list does not matter (`SELECT 1`). Learn first: correlated subqueries. ([note](/notes/exists-not-exists))" },
        {
          type: "comparison",
          title: "Semi-join vs anti-join",
          columns: [{ title: "Keeps" }, { title: "Written as" }, { title: "Duplicates?" }],
          rows: [
            { label: "Semi-join", cells: ["rows that **have** a match", "`WHERE EXISTS (...)`", "no: one row per outer row"], verdict: "good" },
            { label: "Anti-join", cells: ["rows with **no** match", "`WHERE NOT EXISTS (...)`", "no; NULL-safe"], verdict: "good" },
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "Semi-join", tone: "result", md: "**Rows that have a match, no duplicates**: a customer with 5 orders still appears once. [Note](/notes/exists-not-exists)" },
            { term: "Anti-join", tone: "result", md: "**Rows with no match; NULL-safe.** [Note](/notes/exists-not-exists) · [anti-join pattern](/patterns/anti-join) · [Q28](/questions/q28-customers-with-no-orders), [Q29](/questions/q29-products-never-ordered)" },
          ],
        },
      ],
    },
    {
      id: "in-not-in",
      heading: "IN / NOT IN",
      kicker: "4",
      tone: "warning",
      covers: ["IN / NOT IN"],
      blocks: [
        { type: "callout", tone: "definition", title: "IN / NOT IN", md: "**Membership in a subquery list**: `x IN (SELECT col ...)`. ([note](/notes/in-not-in))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why one NULL empties NOT IN",
            desc: "x NOT IN (1, NULL) expands to x <> 1 AND x <> NULL. x <> NULL is unknown, so the whole AND is never true and no row is kept.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "3 NOT IN (1, NULL)", tone: "warning" },
              { id: "exp", label: "3 <> 1 AND 3 <> NULL", sub: "true AND unknown" },
              { id: "res", label: "unknown", sub: "row dropped", tone: "warning", shape: "pill" },
            ],
            edges: [
              { from: "q", to: "exp", label: "expands to" },
              { from: "exp", to: "res" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Semi-join, anti-join and the NOT IN trap on the same data",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id int, name text);\nCREATE TABLE orders (order_id int, customer_id int);\nINSERT INTO customers VALUES (1, 'Ann'), (2, 'Bob'), (3, 'Cy');\nINSERT INTO orders VALUES (10, 1), (11, 1), (12, NULL);",
            code: "SELECT\n  (SELECT COUNT(*) FROM customers c\n    WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)) AS semi_join,\n  (SELECT COUNT(*) FROM customers c\n    WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)) AS anti_join,\n  (SELECT COUNT(*) FROM customers c\n    WHERE c.customer_id NOT IN (SELECT customer_id FROM orders)) AS not_in_rows;",
            run: "pglite",
            output: { kind: "table", columns: ["semi_join", "anti_join", "not_in_rows"], rows: [["1", "2", "0"]] },
            walkthrough: [
              { lines: [2, 3], md: "Semi-join: Ann has two orders but is counted **once**." },
              { lines: [4, 5], md: "Anti-join: Bob and Cy have no orders: 2." },
              { lines: [6, 7], md: "The order list holds a NULL, so `NOT IN` keeps **nothing**." },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "IN (subquery)", md: "**Equivalent to a semi-join**: keeps rows whose value is in the list. [Note](/notes/in-not-in)" },
            { term: "NOT IN with NULLs", tone: "warning", md: "**One NULL in the list makes `x <> NULL` UNKNOWN**: a value in the list gives FALSE, any other value gives UNKNOWN, so no row passes. Use `NOT EXISTS`. [Note](/notes/in-not-in) · [missing records pattern](/patterns/missing-records)" },
          ],
        },
      ],
    },
    {
      id: "derived-tables",
      heading: "Derived tables",
      kicker: "5",
      covers: ["Derived tables"],
      blocks: [
        { type: "callout", tone: "definition", title: "Derived tables", md: "A **subquery in FROM**, read like a table. PostgreSQL before 16 **requires an alias** (`AS t`); from 16 it is optional but still good style. ([note](/notes/scalar-subqueries) · [Q96](/questions/q96-countries-with-the-highest-customer-count-above-the-overall-average))" },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "customer", "amount"], rows: [[1, "Ann", 50], [2, "Ann", 70], [3, "Bob", 40]] }],
          op: "(SELECT customer, SUM(amount) AS total FROM orders GROUP BY customer) AS t",
          opLang: "sql",
          output: { type: "table", columns: ["customer", "total"], rows: [["Ann", 120], ["Bob", 40]] },
          caption: "The derived table `t` is an intermediate result with its own columns. Same data as the example below.",
        },
        {
          type: "example",
          example: {
            title: "Filter an aggregate through a derived table",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, customer text, amount int);\nINSERT INTO orders VALUES (1, 'Ann', 50), (2, 'Ann', 70), (3, 'Bob', 40);",
            code: "SELECT t.customer, t.total\nFROM (SELECT customer, SUM(amount) AS total\n      FROM orders\n      GROUP BY customer) AS t\nWHERE t.total > 100;",
            run: "pglite",
            output: { kind: "table", columns: ["customer", "total"], rows: [["Ann", "120"]] },
            walkthrough: [
              { lines: [2, 4], md: "The subquery in FROM builds one row per customer; `AS t` is required in PostgreSQL before 16 and good style in every version." },
              { lines: [5, 5], md: "`total` is now an ordinary column, so `WHERE` can filter it." },
            ],
          },
        },
      ],
    },
    {
      id: "ctes",
      heading: "CTEs (WITH)",
      kicker: "6",
      tone: "result",
      layout: "wide",
      covers: ["CTEs (WITH)"],
      blocks: [
        { type: "callout", tone: "definition", title: "CTEs (WITH)", md: "**Named subqueries for readability**: `WITH name AS (...)` at the top, read top to bottom. ([note](/notes/cte))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "CTEs (WITH): four forms",
            provenance: "conceptual",
            nodes: [
              { id: "cte", label: "CTEs (WITH)", sub: "named subqueries", tone: "result", shape: "pill" },
              { id: "single", label: "Single CTE", sub: "compute once, query after" },
              { id: "multi", label: "Multiple / chained", sub: "each can use earlier ones" },
              { id: "mat", label: "MATERIALIZED hint", sub: "PG12+ may inline it", tone: "advanced" },
              { id: "dml", label: "Data-modifying CTEs", sub: "INSERT/UPDATE/DELETE RETURNING", tone: "warning" },
            ],
            edges: [
              { from: "cte", to: "single", kind: "relates" },
              { from: "cte", to: "multi", kind: "relates" },
              { from: "cte", to: "mat", kind: "relates" },
              { from: "cte", to: "dml", kind: "relates" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Multiple / chained: a CTE can read only the ones above it",
            desc: "orders feed customer_totals; customer_totals feeds avg_total; the main SELECT reads both customer_totals and avg_total.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "o", label: "orders", shape: "db" },
              { id: "ct", label: "customer_totals", sub: "GROUP BY customer", tone: "definition" },
              { id: "av", label: "avg_total", sub: "AVG(total) FROM customer_totals", tone: "definition" },
              { id: "main", label: "main SELECT", sub: "total > avg", tone: "result" },
            ],
            edges: [
              { from: "o", to: "ct" },
              { from: "ct", to: "av" },
              { from: "ct", to: "main" },
              { from: "av", to: "main" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Data-modifying CTE: delete and report in one statement",
            lang: "sql",
            setup: "CREATE TABLE order_lines (order_id int, quantity int);\nINSERT INTO order_lines VALUES (1, 2), (1, 10), (2, 3), (3, 25);",
            code: "WITH d AS (\n  DELETE FROM order_lines\n  WHERE quantity < 5\n  RETURNING order_id, quantity\n)\nSELECT COUNT(*) AS deleted_lines, SUM(quantity) AS units\nFROM d;",
            run: "pglite",
            output: { kind: "table", columns: ["deleted_lines", "units"], rows: [["2", "5"]] },
            walkthrough: [
              { lines: [1, 5], md: "The `DELETE` runs inside `WITH`; `RETURNING` hands the deleted rows to the CTE `d`." },
              { lines: [6, 7], md: "The outer query reads `d`: two lines (2 + 3 units) were removed." },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Single CTE", md: "**Compute once, query after.** [Note](/notes/cte) · [Q20](/questions/q20-top-5-customers-by-revenue-using-cte), [Q8](/questions/q08-customers-above-average-order-count)" },
            { term: "Multiple / chained", md: "One `WITH`, commas between; **each CTE can use earlier ones**. [Note](/notes/multiple-ctes) · [Q19](/questions/q19-customers-above-average-revenue-using-cte), [Q22](/questions/q22-top-employee-by-revenue-using-3-ctes)" },
            { term: "MATERIALIZED hint", tone: "advanced", md: "**PostgreSQL 12+ inlines CTEs that are non-recursive, side-effect free and referenced once**; force one evaluation with `AS MATERIALIZED`. [CTE vs subquery note](/notes/cte-vs-subquery)" },
            { term: "Data-modifying CTEs", tone: "warning", md: "**`INSERT` / `UPDATE` / `DELETE ... RETURNING` inside `WITH`** (PostgreSQL). [Note](/notes/cte) · [Q187](/questions/q187-delete-small-order-lines-with-returning), [Q189](/questions/q189-create-order-and-lines-with-chained-cte-inserts)" },
          ],
        },
      ],
    },
    {
      id: "recursive-ctes",
      heading: "Recursive CTEs",
      kicker: "7",
      tone: "advanced",
      layout: "wide",
      covers: ["Recursive CTEs"],
      blocks: [
        { type: "callout", tone: "advanced", title: "Recursive CTEs", md: "**Anchor `UNION ALL` recursive term.** The recursive term runs only on the rows the previous iteration produced (the working table) and stops when it returns nothing. Learn first: CTEs (WITH). ([note](/notes/recursive-cte))" },
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "How WITH RECURSIVE iterates",
            desc: "The anchor query produces the first rows. The recursive term runs on the rows from the previous step and adds new rows. When a step returns no rows, iteration stops and all rows are returned.",
            provenance: "conceptual",
            nodes: [
              { id: "anchor", label: "anchor", sub: "WHERE reports_to IS NULL", tone: "definition", shape: "pill" },
              { id: "step", label: "recursive term", sub: "JOIN previous rows", tone: "advanced" },
              { id: "check", label: "new rows?", shape: "diamond" },
              { id: "done", label: "return all rows", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "anchor", to: "step", label: "UNION ALL" },
              { from: "step", to: "check" },
              { from: "check", to: "step", label: "yes: next level" },
              { from: "check", to: "done", label: "no" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Org chart with depth and a path array (cycle protection)",
            lang: "sql",
            setup: "CREATE TABLE employees (employee_id int, name text, reports_to int);\nINSERT INTO employees VALUES (1, 'Andrew', NULL), (2, 'Nancy', 1), (3, 'Steven', 1), (4, 'Michael', 3);",
            code: "WITH RECURSIVE org AS (\n  SELECT employee_id, name, 1 AS depth, ARRAY[employee_id] AS path\n  FROM employees\n  WHERE reports_to IS NULL\n  UNION ALL\n  SELECT e.employee_id, e.name, org.depth + 1, org.path || e.employee_id\n  FROM employees e\n  JOIN org ON e.reports_to = org.employee_id\n  WHERE e.employee_id <> ALL (org.path)\n)\nSELECT name, depth, array_to_string(path, ' > ') AS id_path\nFROM org\nORDER BY path;",
            run: "pglite",
            output: { kind: "table", columns: ["name", "depth", "id_path"], rows: [["Andrew", "1", "1"], ["Nancy", "2", "1 > 2"], ["Steven", "2", "1 > 3"], ["Michael", "3", "1 > 3 > 4"]] },
            walkthrough: [
              { lines: [2, 4], md: "Anchor: the top of the tree (no manager), depth 1." },
              { lines: [6, 8], md: "Recursive term: employees whose manager is already in `org`, one level deeper." },
              { lines: [9, 9], md: "**Path array** cycle protection: never revisit an id already on the path." },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Org charts / trees", md: "**Walk `reports_to` chains to any depth.** [Note](/notes/recursive-cte) · [hierarchical queries pattern](/patterns/hierarchical-queries)" },
            { term: "Generate series", md: "**Fill date gaps**: recurse `d + 1` until the end date, **or use `generate_series()`**. [Note](/notes/recursive-cte) · [consecutive dates pattern](/patterns/consecutive-dates)" },
            { term: "Cycle protection", tone: "warning", md: "A loop in the data recurses forever: use the **`CYCLE` clause (PostgreSQL 14+)** or a **path array** as above. [Note](/notes/recursive-cte)" },
          ],
        },
      ],
    },
    {
      id: "which-to-use",
      heading: "Which to use?",
      kicker: "8",
      covers: ["Which to use?"],
      blocks: [
        { type: "callout", tone: "definition", title: "Which to use?", md: "**Readability vs performance.** In PostgreSQL the choice is mostly about readability. ([CTE vs subquery note](/notes/cte-vs-subquery))" },
        {
          type: "comparison",
          title: "Pick by what you need back",
          columns: [{ title: "Choose" }, { title: "Why" }],
          rows: [
            { label: "CTE vs subquery", cells: ["CTE for named, multi-step or reused logic", "**Usually the same plan once inlined**"], verdict: "neutral" },
            { label: "Subquery vs join", cells: ["JOIN when you need the other table's columns; EXISTS for a yes/no filter", "**Joins return columns; EXISTS avoids duplicates**"], verdict: "neutral" },
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "CTE vs subquery", md: "**Usually the same plan once inlined** (PostgreSQL 12+). [Note](/notes/cte-vs-subquery) · [Q16](/questions/q16-customers-above-average-revenue-correlated-subquery), [Q19](/questions/q19-customers-above-average-revenue-using-cte)" },
            { term: "Subquery vs join", md: "**Joins return columns; EXISTS avoids duplicates.** [Note](/notes/join-vs-subquery)" },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "A scalar subquery must return one value; more than one row is a runtime error.",
    "A correlated subquery reads the outer row; it is often rewritten as a join or a window.",
    "EXISTS / NOT EXISTS are semi- and anti-joins: no duplicates, NULL-safe.",
    "`NOT IN` against a list holding a NULL returns nothing.",
    "A derived table is a subquery in FROM; PostgreSQL before 16 requires an alias.",
    "CTEs name steps; each can read the ones above; PG12+ inlines non-recursive, side-effect-free, single-use CTEs unless `MATERIALIZED`.",
    "WITH RECURSIVE = anchor UNION ALL recursive term; guard cycles with CYCLE or a path array.",
  ],
});
