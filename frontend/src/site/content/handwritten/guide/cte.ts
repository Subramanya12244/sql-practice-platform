import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Exemplar handwritten note (lead). Printed source: content/concepts/cte.md (/concepts/cte). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:cte",
  sourceHash: "2e0a525e7212",
  title: "CTEs: the WITH clause, step by step",
  summary: "A CTE names a temporary result with WITH so a hard question becomes a chain of small, readable steps inside one statement.",
  author: "lead",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Content: passed. Both source SQL blocks verbatim with correct line annotations; syntax rules, inlining vs MATERIALIZED, three CTE patterns, WITH RECURSIVE, all six mistakes, alternatives table and four interview answers match. Every printed and added Northwind value re-run in PGlite against the whole of public/data/northwind.sql (H2 pattern 1 checked). The 'illustrative' Michael Suyama 32276.55 row is the real result.", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "CTE = common table expression", md: "A **named, temporary result set** defined with `WITH` at the top of a query and read **like a table** by the query that follows. It lives for **one statement** only." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A CTE query reads top to bottom: each step feeds the next",
            desc: "Base tables feed step one; step one feeds step two; step two feeds the main SELECT, which is the only part that returns rows.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "base", label: "base tables", sub: "orders, order_details", shape: "db" },
              { id: "s1", label: "step_one", sub: "aggregate", tone: "definition" },
              { id: "s2", label: "step_two", sub: "filter / rank", tone: "definition" },
              { id: "main", label: "main SELECT", sub: "returns the rows", tone: "result" },
            ],
            edges: [
              { from: "base", to: "s1", label: "FROM" },
              { from: "s1", to: "s2", label: "FROM step_one" },
              { from: "s2", to: "main", label: "FROM step_two" },
            ],
            steps: [
              { label: "Aggregate first", show: ["base", "s1"] },
              { label: "Then filter, rank or join the aggregate", show: ["s2"] },
              { label: "Only the main query returns rows", show: ["main"] },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "Gone after the statement ends: a second query that says `FROM step_one` fails." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "WITH step_one AS (\n    SELECT ...\n),\nstep_two AS (\n    SELECT ... FROM step_one ...\n)\nSELECT ...\nFROM step_two;",
          annotations: [
            { line: 1, note: "`WITH` appears once, at the very top." },
            { line: 3, note: "A comma separates CTEs." },
            { line: 5, note: "A later CTE may read an earlier one." },
            { line: 7, note: "No comma before the main SELECT." },
          ],
        },
        { type: "bullets", style: "check", items: ["One `WITH`, many CTEs, commas between them.", "Order matters: a CTE can only read the ones **above** it.", "The main statement after the list produces the result."] },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: top employee by revenue",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** who is the top employee by net revenue, **including ties**?" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three CTEs turn order lines into a ranked employee list",
            desc: "orders joined to order_details give line_revenue; grouping by employee gives employee_revenue; RANK over total_revenue gives ranked; the main query joins employees and keeps rank 1.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "src", label: "orders ⋈ order_details", sub: "one row per order line", shape: "db" },
              { id: "lr", label: "line_revenue", sub: "price × qty × (1 − discount)", tone: "definition" },
              { id: "er", label: "employee_revenue", sub: "SUM(revenue) GROUP BY employee_id", tone: "definition" },
              { id: "rk", label: "ranked", sub: "RANK() OVER (ORDER BY total DESC)", tone: "advanced" },
              { id: "out", label: "main query", sub: "JOIN employees · WHERE rnk = 1", tone: "result" },
            ],
            edges: [
              { from: "src", to: "lr" },
              { from: "lr", to: "er", label: "many lines → 1 row per employee" },
              { from: "er", to: "rk", label: "add a rank" },
              { from: "rk", to: "out", label: "keep ties at rank 1" },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "WITH line_revenue AS (\n    SELECT o.employee_id,\n           od.unit_price * od.quantity * (1 - od.discount) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n),\nemployee_revenue AS (\n    SELECT employee_id, SUM(revenue) AS total_revenue\n    FROM line_revenue\n    GROUP BY employee_id\n),\nranked AS (\n    SELECT employee_id, total_revenue,\n           RANK() OVER (ORDER BY total_revenue DESC) AS rnk\n    FROM employee_revenue\n)\nSELECT e.employee_id,\n       e.first_name || ' ' || e.last_name AS employee_name,\n       ROUND(r.total_revenue::numeric, 2) AS total_revenue\nFROM ranked r\nJOIN employees e ON e.employee_id = r.employee_id\nWHERE r.rnk = 1;",
          annotations: [
            { line: 1, note: "Step 1: net revenue of every order line." },
            { line: 7, note: "Step 2: one total per employee." },
            { line: 12, note: "Step 3: rank the totals; ties share a rank." },
            { line: 22, note: "Filter the rank outside the CTE that computed it." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (as given in the printed guide, not re-run here):", tone: "warning" },
        { type: "table", columns: ["employee_id", "employee_name", "total_revenue"], rows: [[6, "Michael Suyama", "32276.55"]] },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "4",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "Inlined or materialized? (PostgreSQL 12+)",
          columns: [{ title: "Default behaviour" }, { title: "Override" }],
          rows: [
            { label: "Referenced once, no side effects", cells: ["**Inlined** into the main query: costs no more than a subquery.", "`AS MATERIALIZED` forces compute-once."] },
            { label: "Referenced more than once", cells: ["**Materialized**: computed once and reused.", "`AS NOT MATERIALIZED` forces inlining."] },
          ],
        },
        { type: "prose", md: "**Three interview patterns where CTEs shine:**" },
        {
          type: "steps",
          items: [
            { title: "Aggregate, then compare to the aggregate's average", md: "Build per-customer revenue once; use it for the rows **and** for `(SELECT AVG(...) FROM cte)`." },
            { title: "Top N per group", md: "Rank inside a CTE with `RANK() OVER (PARTITION BY ...)`, filter `rnk = 1` outside. A window function cannot be filtered in `WHERE` at the same level." },
            { title: "Two-level aggregation", md: "Total each order, then average the order totals per customer." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Top product per category: rank inside, filter outside",
            desc: "product_revenue sums revenue per product; ranked restarts the rank for every category; the main query joins categories and keeps rank 1.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "pr", label: "product_revenue", sub: "SUM per product", tone: "definition" },
              { id: "rk", label: "ranked", sub: "PARTITION BY category_id", tone: "advanced" },
              { id: "out", label: "WHERE rnk = 1", sub: "one winner (or tied winners) per category", tone: "result" },
            ],
            edges: [{ from: "pr", to: "rk", label: "rank restarts per category" }, { from: "rk", to: "out" }],
          },
        },
        {
          type: "code", lang: "sql",
          code: "WITH product_revenue AS (\n    SELECT p.category_id, p.product_name,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM products p\n    JOIN order_details od ON od.product_id = p.product_id\n    GROUP BY p.category_id, p.product_id, p.product_name\n),\nranked AS (\n    SELECT *, RANK() OVER (PARTITION BY category_id ORDER BY revenue DESC) AS rnk\n    FROM product_revenue\n)\nSELECT c.category_name, r.product_name, ROUND(r.revenue::numeric, 2) AS revenue\nFROM ranked r\nJOIN categories c ON c.category_id = r.category_id\nWHERE r.rnk = 1\nORDER BY c.category_name;",
        },
        { type: "margin", tone: "definition", md: "`WITH RECURSIVE` is a separate form for hierarchies, e.g. walking `employees.reports_to` from the top manager down." },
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
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WITH a AS (...) WITH b AS (...)" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WITH a AS (...), b AS (...)" }] },
          verdict: "Repeating `WITH` is a syntax error: one `WITH`, then commas.",
        },
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "ORDER BY total_revenue DESC LIMIT 1" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "RANK() OVER (ORDER BY total_revenue DESC) ... WHERE rnk = 1" }] },
          verdict: "`LIMIT 1` silently drops ties; `RANK()` keeps every tied winner.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Losing the join key**: a CTE that computes a global `SUM` without keeping `order_id` or `customer_id` leaves nothing to join or group on. Keep the key at the grain you need.",
            "**Filtering a window function in `WHERE`**: `WHERE RANK() OVER (...) = 1` is not allowed. Compute the rank in a CTE first.",
            "**`UNION` inside a counting CTE**: it can merge identical rows and corrupt counts. Use `UNION ALL`.",
            "**Trailing comma before the main `SELECT`**: the last CTE has no comma after its `)`.",
          ],
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use it vs alternatives",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Pick the right tool",
          columns: [{ title: "Choose when", tone: "result" }],
          rows: [
            { label: "CTE", cells: ["Multiple steps, a result referenced more than once, or readability matters"], verdict: "good" },
            { label: "Subquery / derived table", cells: ["A small, one-off step used once"], verdict: "neutral" },
            { label: "Correlated subquery", cells: ["A per-row comparison with its own group"], verdict: "neutral" },
            { label: "Temporary table", cells: ["Results must persist across several statements or need indexes"], verdict: "neutral" },
            { label: "View", cells: ["The logic is reused across many queries"], verdict: "neutral" },
          ],
          note: "In interviews CTEs are usually preferred for clarity: name each step for what it means, such as `customer_revenue`.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the difference between a CTE and a subquery?",
        "Can you reference one CTE from another?",
        "How do you get the top record per group with ties?",
        "Is a CTE materialized in PostgreSQL?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "CTE vs subquery?", md: "Both build a temporary result. A CTE is named up front, can be referenced several times and can be recursive; a subquery is inline and used once. Simple CTEs are inlined in PostgreSQL 12+, so performance is usually similar." },
            { title: "Can one CTE reference another?", md: "Yes: CTEs in one `WITH` list are evaluated in order, and each can read any CTE defined before it (line revenue → employee totals → ranking)." },
            { title: "Top record per group, with ties?", md: "`RANK() OVER (PARTITION BY group ORDER BY metric DESC)` in a CTE, then `WHERE rnk = 1`. `RANK` keeps tied winners; `ROW_NUMBER` picks exactly one, arbitrarily among ties." },
            { title: "Is a CTE materialized in PostgreSQL?", md: "Since 12: a non-recursive, side-effect-free CTE referenced once is inlined; one referenced more than once is materialized. Override with `AS MATERIALIZED` / `AS NOT MATERIALIZED`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`WITH name AS (query)` names a result for one statement only.",
    "One `WITH`, commas between CTEs; each may read the ones above it.",
    "Rank inside a CTE, filter `rnk = 1` outside; `RANK` keeps ties, `LIMIT 1` drops them.",
    "Referenced once → inlined; more than once → materialized (PostgreSQL 12+).",
    "Across several statements, use a temp table or a view instead.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
