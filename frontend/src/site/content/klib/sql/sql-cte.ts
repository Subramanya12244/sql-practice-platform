import { defineConceptNote } from "../../../lib/klib/types";

/** Exemplar concept note (lead). Other notes follow this depth and structure. */
export default defineConceptNote({
  version: 1,
  id: "sql-cte",
  subject: "sql",
  category: "CTEs and subqueries",
  title: "Common Table Expressions (WITH)",
  difficulty: "Intermediate",
  summary: "A CTE names a query with WITH so the main query can read it like a table, turning nested subqueries into readable, top-to-bottom steps.",
  keywords: ["cte", "with clause", "common table expression", "named subquery", "with query", "readability"],
  tags: ["ctes", "subqueries", "query-structure"],
  estMinutes: 15,
  topics: ["sql-ctes"],
  prerequisites: ["note:intro-to-sql", "note:group-by"],
  related: ["note:cte-vs-subquery", "note:multiple-ctes", "note:recursive-cte", "note:scalar-subqueries"],
  status: "published",
  covers: { tags: ["CTE"], learningTopics: ["sql:cte"], notes: ["cte", "multiple-ctes", "cte-vs-subquery"] },

  learn: [
    "What a CTE is and how `WITH name AS (...)` creates a query-scoped, named result.",
    "How to chain several CTEs so each step reads the one before it.",
    "When a CTE beats a nested subquery, and when PostgreSQL inlines or materializes it.",
    "The mistakes that make CTE queries fail or return the wrong rows.",
  ],
  definition:
    "A **Common Table Expression** is a named, temporary result defined with `WITH name AS (query)` at the start of a statement. It exists only while that one statement runs, and the main query (and any later CTE in the same `WITH` list) can select from it as if it were a table.",
  why:
    "Real questions are multi-step: *total each customer's orders, then keep customers above the average total*. Written as nested subqueries, the steps read inside-out and the same derived table is often repeated. A CTE gives every step a name and puts them in reading order, so the query documents its own logic and each step can be tested on its own.",
  analogy:
    "A CTE is like the working on a maths exam: you write `subtotal = ...` on one line, then use `subtotal` on the next, instead of cramming the whole calculation into one bracketed expression.",
  howItWorks: [
    {
      heading: "One statement, several named steps",
      blocks: [
        { type: "prose", md: "The `WITH` list defines names in order. Each CTE may read tables **and** any CTE defined before it. The final `SELECT` (or `INSERT`/`UPDATE`/`DELETE`) after the list is the only part that returns rows." },
        { type: "bullets", style: "number", items: ["`WITH a AS (...)` — first step, reads base tables.", "`, b AS (... FROM a ...)` — second step, reads `a`.", "`SELECT ... FROM b` — the main query uses the last step."] },
      ],
    },
    {
      heading: "Scope: the name disappears after the statement",
      blocks: [
        { type: "callout", tone: "warning", title: "Not a temporary table", md: "A CTE is not stored and cannot be used by the next statement. Run a second query that says `FROM customer_totals` and PostgreSQL reports *relation \"customer_totals\" does not exist*." },
      ],
    },
    {
      heading: "Inlined or materialized?",
      blocks: [
        { type: "prose", md: "Since PostgreSQL 12 a non-recursive CTE that is referenced **once** and has no side effects is inlined into the main query, so the planner optimizes it like a subquery. A CTE referenced twice or more is computed once and its result reused. You can force either behaviour with `AS MATERIALIZED` or `AS NOT MATERIALIZED`." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Data flowing through a two-step CTE query",
        desc: "Base table orders feeds CTE customer_totals, which feeds CTE above_average, which feeds the final SELECT.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "orders", label: "orders", sub: "base table", shape: "db" },
          { id: "totals", label: "customer_totals", sub: "CTE 1: SUM per customer", tone: "definition" },
          { id: "avg", label: "above_average", sub: "CTE 2: total > AVG(total)", tone: "definition" },
          { id: "final", label: "SELECT … ORDER BY", sub: "main query", tone: "result" },
        ],
        edges: [
          { from: "orders", to: "totals", label: "GROUP BY customer" },
          { from: "totals", to: "avg", label: "filter" },
          { from: "avg", to: "final", label: "rows returned" },
        ],
        steps: [
          { label: "Step 1: aggregate orders into one row per customer", show: ["orders", "totals"] },
          { label: "Step 2: keep customers above the average total", show: ["avg"] },
          { label: "Step 3: the main query returns the result", show: ["final"] },
        ],
      },
    },
  ],
  interactive: [{ widget: "sql-logical-order", caption: "See where the CTE runs relative to FROM, WHERE and SELECT in the logical processing order." }],
  syntax: {
    lang: "sql",
    template: "WITH {name} [({columns})] AS [{materialized}] (\n  {query}\n)[, {more}]\n{main}",
    parts: [
      { key: "name", label: "name", md: "The name the rest of the statement uses, like a table name." },
      { key: "columns", label: "column list", md: "Optional names for the CTE's output columns.", optional: true },
      { key: "materialized", label: "MATERIALIZED", md: "Optional `MATERIALIZED` / `NOT MATERIALIZED` hint (PostgreSQL 12+).", optional: true, tone: "advanced" },
      { key: "query", label: "defining query", md: "Any SELECT; it may read earlier CTEs." },
      { key: "more", label: "more CTEs", md: "Further `, name AS (...)` steps, separated by commas. Only one `WITH` keyword.", optional: true },
      { key: "main", label: "main statement", md: "The SELECT / INSERT / UPDATE / DELETE that produces the result.", tone: "result" },
    ],
  },
  examples: [
    {
      title: "Customers who spend more than average",
      lang: "sql",
      setup: `CREATE TABLE orders (order_id int PRIMARY KEY, customer text NOT NULL, amount numeric(8,2) NOT NULL);
INSERT INTO orders VALUES
  (1, 'Asha', 120.00), (2, 'Asha', 80.00), (3, 'Ben', 40.00),
  (4, 'Chen', 300.00), (5, 'Ben', 35.00), (6, 'Dara', 90.00);`,
      code: `WITH customer_totals AS (
  SELECT customer, SUM(amount) AS total
  FROM orders
  GROUP BY customer
),
above_average AS (
  SELECT customer, total
  FROM customer_totals
  WHERE total > (SELECT AVG(total) FROM customer_totals)
)
SELECT customer, total
FROM above_average
ORDER BY total DESC;`,
      run: "pglite",
      output: { kind: "table", columns: ["customer", "total"], rows: [["Chen", "300.00"], ["Asha", "200.00"]] },
      walkthrough: [
        { lines: [1, 5], md: "`customer_totals` groups the six orders into four rows: Asha 200.00, Ben 75.00, Chen 300.00, Dara 90.00." },
        { lines: [6, 10], md: "`above_average` reads the first CTE twice: once as its row source and once inside the scalar subquery, whose average is (200 + 75 + 300 + 90) / 4 = 166.25." },
        { lines: [9, 9], md: "Only Asha (200.00) and Chen (300.00) are above 166.25." },
        { lines: [11, 13], md: "The main query returns the surviving rows, highest total first." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Repeating WITH for the second CTE",
      wrong: { lang: "sql", code: "WITH a AS (SELECT 1 AS x)\nWITH b AS (SELECT x FROM a)\nSELECT * FROM b;" },
      right: { lang: "sql", code: "WITH a AS (SELECT 1 AS x),\n     b AS (SELECT x FROM a)\nSELECT * FROM b;" },
      why: "One statement has one `WITH`; further CTEs are separated by commas. The second `WITH` is a syntax error.",
    },
    {
      title: "Using the CTE in a later statement",
      wrong: { md: "Running `WITH t AS (...) SELECT ...;` and then a separate `SELECT * FROM t;`." },
      right: { md: "Put every use inside the same statement, or create a view / temporary table if several statements need it." },
      why: "The CTE's name only exists while its own statement runs.",
    },
    {
      title: "Referencing a CTE before it is defined",
      wrong: { lang: "sql", code: "WITH b AS (SELECT x FROM a),\n     a AS (SELECT 1 AS x)\nSELECT * FROM b;" },
      right: { lang: "sql", code: "WITH a AS (SELECT 1 AS x),\n     b AS (SELECT x FROM a)\nSELECT * FROM b;" },
      why: "A non-recursive CTE can only read CTEs listed before it.",
    },
  ],
  whenToUse: [
    "A query has two or more logical steps (aggregate, then filter, then rank).",
    "The same derived result is needed more than once in a statement.",
    "You want each step to be readable and testable on its own (run the CTE body alone).",
  ],
  whenNotToUse: [
    "A single simple filter or join: a CTE only adds lines.",
    "Several separate statements need the result: use a view or a temporary table.",
    "You rely on a CTE as an optimization fence: since PostgreSQL 12 it is inlined unless referenced more than once or marked MATERIALIZED.",
  ],
  interview: [
    { q: "What is the difference between a CTE and a subquery?", a: "Both define a derived result inside one statement. A CTE is named and declared up front, so it reads top-down and can be referenced several times; a subquery is written inline where it is used. Non-recursive CTEs referenced once are usually optimized the same way as the equivalent subquery.", level: "Beginner" },
    { q: "Is a CTE materialized in PostgreSQL?", a: "Since PostgreSQL 12, a side-effect-free, non-recursive CTE referenced once is inlined; one referenced more than once is materialized. `AS MATERIALIZED` / `AS NOT MATERIALIZED` override the default.", level: "Intermediate" },
    { q: "CTE vs temporary table?", a: "A CTE lives for one statement and is not stored; a temporary table persists for the session, can be indexed and analyzed, and is visible to later statements.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:cte", label: "Theory note: CTE (WITH), full reference", href: "/notes/cte" },
    { entryId: "note:multiple-ctes", label: "Theory note: chaining multiple CTEs", href: "/notes/multiple-ctes" },
    { entryId: "guide:cte", label: "Concept guide: CTEs with worked examples", href: "/concepts/cte" },
  ],
  practice: [
    { kind: "sql-question", ref: "q06-customers-above-average-revenue", href: "/questions/q06-customers-above-average-revenue", label: "Q06 Customers above average revenue" },
    { kind: "sql-question", ref: "q14-highest-revenue-product-per-category", href: "/questions/q14-highest-revenue-product-per-category", label: "Q14 Highest-revenue product per category" },
  ],
  revision: [
    "`WITH name AS (query)` names a result for one statement only.",
    "One `WITH`, CTEs separated by commas; each may read the ones before it.",
    "Referenced once → usually inlined; referenced twice → computed once (PostgreSQL 12+).",
    "Use for multi-step logic and reuse; use a view/temp table across statements.",
  ],
  keyTerms: [
    { term: "CTE", md: "Common Table Expression: a named query defined in a WITH clause." },
    { term: "Inlining", md: "The planner substitutes the CTE body into the main query instead of computing it separately." },
  ],
  references: ["PostgreSQL 18 documentation: WITH Queries (Common Table Expressions)"],
});
