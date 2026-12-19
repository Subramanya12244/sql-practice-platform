import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Four employees with 4, 3, 2 and 1 orders (revenue 1000, 900, 600, 400), one order without an employee, six months of sales. */
const SETUP = `CREATE TABLE employees (employee_id int, first_name text, last_name text);
CREATE TABLE orders (order_id int, employee_id int, order_date date);
CREATE TABLE order_details (order_id int, unit_price numeric(10, 2), quantity int, discount real);
INSERT INTO employees VALUES (1, 'Nancy', 'Davolio'), (2, 'Andrew', 'Fuller'), (3, 'Janet', 'Leverling'), (4, 'Margaret', 'Peacock');
INSERT INTO orders VALUES
  (10248, 4, '1996-07-04'), (10249, 3, '1996-07-05'), (10250, 4, '1996-08-08'), (10251, 1, '1996-08-08'),
  (10252, 2, '1996-09-09'), (10253, 3, '1996-10-10'), (10254, NULL, '1996-10-11'), (10255, 2, '1996-11-12'),
  (10257, 4, '1996-11-16'), (10258, 4, '1996-12-17'), (10259, 3, '1996-12-18');
INSERT INTO order_details VALUES
  (10248, 30.00, 10, 0), (10249, 40.00, 10, 0), (10250, 30.00, 10, 0), (10251, 40.00, 10, 0),
  (10252, 30.00, 10, 0), (10253, 30.00, 10, 0), (10254, 10.00, 10, 0), (10255, 30.00, 10, 0),
  (10257, 20.00, 10, 0), (10258, 20.00, 10, 0), (10259, 20.00, 10, 0);`;

/** The same sample plus one extra line that lifts Janet Leverling to 1000, tying her with Margaret Peacock. */
const TIE_SETUP = `${SETUP}
INSERT INTO order_details VALUES (10259, 10.00, 10, 0);`;

const SAMPLE_NOTE = "Run in PGlite on the small sample above (made-up rows), not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/ctes/multiple-ctes.md (/notes/multiple-ctes). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:multiple-ctes",
  sourceHash: "8b3ac8f48fe5",
  title: "Multiple CTEs: one WITH, a chain of steps",
  summary: "One WITH clause can define several comma-separated CTEs, each able to read the ones above it, which turns multi-step analytics (aggregate, benchmark, compare, rank) into a readable, debuggable chain.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. Tie example: printed query kept verbatim as code; executed copy adds only a labelled `ORDER BY e.last_name` (line 20). Errors re-run: `syntax error at or near \"WITH\"`, `syntax error at or near \"SELECT\"`, `relation \"b\" does not exist`. Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: steps that build on earlier steps",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters", "How it works"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Multiple CTEs",
          md: "A **comma-separated list** of `name AS (query)` entries after **one `WITH`** keyword. **Later CTEs may reference earlier ones**; the final `SELECT` can read any of them.",
        },
        {
          type: "steps",
          items: [
            { title: "Write WITH once." },
            { title: "Define CTEs in dependency order, separated by commas." },
            { title: "The final SELECT reads any of them." },
          ],
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Each step has one job:** aggregate, compute a benchmark, rank, filter.",
            "**Easy to debug:** run the chain up to any step with `SELECT * FROM step_n`.",
            "Common interview shape: **\"revenue per X, then average, then those above average\"**.",
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `WITH step1 AS (
    SELECT ...
),
step2 AS (
    SELECT ... FROM step1
),
step3 AS (
    SELECT ... FROM step2 JOIN step1 ON ...
)
SELECT ... FROM step3;`,
          annotations: [
            { line: 1, note: "`WITH` appears **once**." },
            { line: 3, note: "A comma separates CTEs; **no comma** after the last one (line 9)." },
            { line: 8, note: "A step may read **any earlier** step, not only the one just above." },
          ],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples: two independent CTEs",
      kicker: "3",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Orders per employee, with names from a second CTE",
            lang: "sql",
            setup: SETUP,
            code: `WITH orders_per_employee AS (
    SELECT employee_id, COUNT(*) AS n_orders
    FROM orders
    WHERE employee_id IS NOT NULL
    GROUP BY employee_id
),
employee_names AS (
    SELECT employee_id, first_name || ' ' || last_name AS full_name
    FROM employees
)
SELECT n.full_name, o.n_orders
FROM orders_per_employee o
JOIN employee_names n ON n.employee_id = o.employee_id
ORDER BY o.n_orders DESC;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["full_name", "n_orders"],
              rows: [["Margaret Peacock", "4"], ["Janet Leverling", "3"], ["Andrew Fuller", "2"], ["Nancy Davolio", "1"]],
            },
            walkthrough: [
              { lines: [1, 6], md: "CTE 1 counts orders; the order with no employee is filtered out." },
              { lines: [7, 10], md: "CTE 2 builds full names. Neither CTE reads the other." },
              { lines: [11, 14], md: "The final query joins the two steps." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: a chained benchmark",
      kicker: "4",
      covers: ["Intermediate examples", "Visual explanation"],
      blocks: [
        {
          type: "code",
          lang: "text",
          code: `employee_revenue --> avg_revenue
       |                 |
       +-------+---------+
               v
      final SELECT (revenue > avg_rev)`,
          caption: "The printed note's visual explanation: `avg_revenue` reads `employee_revenue`, and the final query reads both.",
        },
        {
          type: "example",
          example: {
            title: "Per-employee revenue, then the average, then those above it",
            lang: "sql",
            setup: SETUP,
            code: `WITH employee_revenue AS (
    SELECT o.employee_id,
           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
    FROM orders o
    JOIN order_details od ON od.order_id = o.order_id
    WHERE o.employee_id IS NOT NULL
    GROUP BY o.employee_id
),
avg_revenue AS (
    SELECT AVG(revenue) AS avg_rev FROM employee_revenue
)
SELECT e.employee_id, ROUND(e.revenue::numeric, 2) AS revenue,
       ROUND(a.avg_rev::numeric, 2) AS avg_rev
FROM employee_revenue e
CROSS JOIN avg_revenue a
WHERE e.revenue > a.avg_rev
ORDER BY e.revenue DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "revenue", "avg_rev"], rows: [["4", "1000.00", "725.00"], ["3", "900.00", "725.00"]] },
            walkthrough: [
              { lines: [9, 11], md: "CTE 2 reads CTE 1 and returns **one row**: the average, 725." },
              { lines: [15, 15], md: "`CROSS JOIN` the one-row benchmark onto every employee row." },
              { lines: [16, 16], md: "Then filter: employees 2 (600) and 1 (400) are below it." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: three-step winners, month over month",
      kicker: "5",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Tie-safe winner: CTE chain",
            desc: "employee_revenue aggregates orders and order lines per employee. max_revenue reads it and returns the top value. top_employees reads both, keeping every employee whose revenue equals the top value. The final SELECT joins top_employees to employees for the names.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "orders + details", shape: "db" },
              { id: "rev", label: "employee_revenue", sub: "SUM per employee", tone: "definition" },
              { id: "max", label: "max_revenue", sub: "one row: top_rev" },
              { id: "top", label: "top_employees", sub: "revenue = top_rev" },
              { id: "emp", label: "employees", shape: "db" },
              { id: "final", label: "final SELECT", sub: "names of all ties", tone: "result" },
            ],
            edges: [
              { from: "src", to: "rev" },
              { from: "rev", to: "max" },
              { from: "rev", to: "top" },
              { from: "max", to: "top" },
              { from: "top", to: "final" },
              { from: "emp", to: "final" },
            ],
            caption: "`employee_revenue` is read twice, so PostgreSQL 12+ materializes it by default.",
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH employee_revenue AS (
    SELECT o.employee_id,
           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
    FROM orders o
    JOIN order_details od ON od.order_id = o.order_id
    WHERE o.employee_id IS NOT NULL
    GROUP BY o.employee_id
),
max_revenue AS (
    SELECT MAX(revenue) AS top_rev FROM employee_revenue
),
top_employees AS (
    SELECT r.employee_id, r.revenue
    FROM employee_revenue r
    JOIN max_revenue m ON r.revenue = m.top_rev
)
SELECT e.first_name, e.last_name, ROUND(t.revenue::numeric, 2) AS revenue
FROM top_employees t
JOIN employees e ON e.employee_id = t.employee_id;`,
          caption: "Tie-safe top employee with three CTEs (printed example).",
          annotations: [
            { line: 15, note: "Join back on **equality** with the max: every tied employee survives." },
          ],
        },
        {
          type: "example",
          example: {
            title: "The same chain, run with a tie at the top",
            lang: "sql",
            setup: TIE_SETUP,
            code: `WITH employee_revenue AS (
    SELECT o.employee_id,
           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
    FROM orders o
    JOIN order_details od ON od.order_id = o.order_id
    WHERE o.employee_id IS NOT NULL
    GROUP BY o.employee_id
),
max_revenue AS (
    SELECT MAX(revenue) AS top_rev FROM employee_revenue
),
top_employees AS (
    SELECT r.employee_id, r.revenue
    FROM employee_revenue r
    JOIN max_revenue m ON r.revenue = m.top_rev
)
SELECT e.first_name, e.last_name, ROUND(t.revenue::numeric, 2) AS revenue
FROM top_employees t
JOIN employees e ON e.employee_id = t.employee_id
ORDER BY e.last_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["first_name", "last_name", "revenue"], rows: [["Janet", "Leverling", "1000.00"], ["Margaret", "Peacock", "1000.00"]] },
            walkthrough: [
              { lines: [15, 15], md: "Both employees at 1000 match `top_rev`, so both are returned. `LIMIT 1` would drop one." },
              { lines: [20, 20], md: "Added line (not in the printed query) so the tied rows come back in a fixed order." },
            ],
            outputNote: "Run in PGlite on the sample plus one extra order line that creates the tie; not on Northwind.",
          },
        },
        {
          type: "example",
          example: {
            title: "Monthly revenue, then month-over-month change",
            lang: "sql",
            setup: SETUP,
            code: `WITH monthly AS (
    SELECT DATE_TRUNC('month', o.order_date)::date AS month,
           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
    FROM orders o
    JOIN order_details od ON od.order_id = o.order_id
    GROUP BY 1
),
with_prev AS (
    SELECT month, revenue, LAG(revenue) OVER (ORDER BY month) AS prev_revenue
    FROM monthly
)
SELECT month, ROUND(revenue::numeric, 2) AS revenue,
       ROUND((100 * (revenue - prev_revenue) / NULLIF(prev_revenue, 0))::numeric, 1) AS pct_change
FROM with_prev
ORDER BY month
LIMIT 6;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["month", "revenue", "pct_change"],
              rows: [["1996-07-01", "700.00", null], ["1996-08-01", "700.00", "0.0"], ["1996-09-01", "300.00", "-57.1"], ["1996-10-01", "400.00", "33.3"], ["1996-11-01", "500.00", "25.0"], ["1996-12-01", "400.00", "-20.0"]],
            },
            walkthrough: [
              { lines: [1, 7], md: "Step 1: one revenue row per month." },
              { lines: [8, 11], md: "Step 2: `LAG` brings the previous month's revenue onto each row." },
              { lines: [13, 13], md: "Step 3: percent change. The first month has no previous one, so it is NULL." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "6",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "bullets",
          style: "dot",
          items: [
            "A CTE **referenced more than once** is **materialized** by default in PostgreSQL 12+; single-use CTEs are **inlined**.",
            "Each CTE can carry its own **`MATERIALIZED`** or **`NOT MATERIALIZED`** hint.",
            "All CTEs see the **same snapshot** of the data.",
          ],
        },
        {
          type: "comparison",
          title: "Chains in real reports",
          rowHeader: "Use",
          columns: [{ title: "Chain shape" }],
          rows: [
            { label: "Dashboards", cells: ["Base facts → metrics → comparisons"] },
            { label: "Funnels", cells: ["One CTE per stage, joined at the end"] },
            { label: "Tie-safe winners", cells: ["Aggregate → find max → join back"] },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "comparison",
          title: "Three syntax slips and what PostgreSQL says",
          rowHeader: "Mistake",
          columns: [{ title: "Error (checked in PGlite)", tone: "warning" }],
          rows: [
            { label: "`WITH` before every CTE", cells: ["`syntax error at or near \"WITH\"`"], verdict: "bad" },
            { label: "Trailing comma after the last CTE", cells: ["`syntax error at or near \"SELECT\"`"], verdict: "bad" },
            { label: "Reading a CTE defined later in the list", cells: ["`relation \"b\" does not exist` (non-recursive CTEs see only earlier ones)"], verdict: "bad" },
          ],
        },
        {
          type: "bullets",
          style: "cross",
          items: ["**Over-splitting** trivial logic into many CTEs that add noise."],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "8",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "**Multiple references cause materialization**: fine for small aggregates, costly for large row sets that need index use.",
            "**Filter as early as possible**, in the first CTE, to shrink everything downstream.",
            "Use **`EXPLAIN ANALYZE`** to see `CTE Scan` nodes and their row counts.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "9",
      covers: [
        "Interview questions",
        "How do you define more than one CTE?",
        "Can a CTE reference another CTE?",
        "How do you compare each row to an overall average with CTEs?",
        "How do you return all ties for the top value?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How do you define more than one CTE?", md: "One `WITH`, then `name AS (...)` entries separated by **commas**." },
            { title: "Can a CTE reference another CTE?", md: "Yes: any CTE defined **earlier** in the same `WITH` list." },
            { title: "Compare each row to an overall average?", md: "Aggregate per entity in one CTE, `AVG` over it in a second, then **`CROSS JOIN` the one-row result** and filter (section 4)." },
            { title: "Return all ties for the top value?", md: "Compute `MAX` in a CTE and **join back on equality**, or use `RANK() = 1`. Avoid `LIMIT 1`, which drops ties." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "One `WITH`, comma-separated CTEs.",
    "Order matters: a CTE sees only earlier CTEs.",
    "Debug by selecting from intermediate steps.",
    "One-row benchmark CTE plus `CROSS JOIN` is a common pattern.",
    "Join back on `MAX` for tie-safe winners.",
    "No trailing comma before the final `SELECT`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
