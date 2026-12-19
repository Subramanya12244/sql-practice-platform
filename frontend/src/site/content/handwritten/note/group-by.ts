import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Eight customers (PARIS has no orders), eight orders (one without an employee) and nine products. */
const SETUP = `CREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);
CREATE TABLE orders (order_id int, customer_id text, employee_id int, order_date date, ship_via int);
CREATE TABLE products (product_id int, category_id int, unit_price numeric);
INSERT INTO customers VALUES
  ('VINET', 'Vins et alcools Chevalier', 'France'), ('TOMSP', 'Toms Spezialitaten', 'Germany'),
  ('HANAR', 'Hanari Carnes', 'Brazil'), ('VICTE', 'Victuailles en stock', 'France'),
  ('SUPRD', 'Supremes delices', 'Belgium'), ('CHOPS', 'Chop-suey Chinese', 'Switzerland'),
  ('RICSU', 'Richter Supermarkt', 'Switzerland'), ('PARIS', 'Paris specialites', 'France');
INSERT INTO orders VALUES
  (10248, 'VINET', 5,    '1996-07-04', 3), (10249, 'TOMSP', 6, '1996-07-05', 1),
  (10250, 'HANAR', 4,    '1996-07-08', 2), (10251, 'VICTE', 3, '1996-07-08', 1),
  (10252, 'SUPRD', 4,    '1996-08-09', 2), (10253, 'HANAR', 3, '1996-08-10', 2),
  (10254, 'CHOPS', NULL, '1997-01-11', 2), (10255, 'RICSU', 4, '1997-01-12', 3);
INSERT INTO products VALUES
  (1, 1, 18.00), (2, 1, 19.00), (3, 2, 46.00), (4, 1, 263.50), (5, 1, 4.50),
  (6, 2, 10.00), (7, 2, 21.35), (8, 2, 40.00), (9, 3, 17.45);`;

const SAMPLE_NOTE = "Run in PGlite on the small sample above, not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/aggregations/group-by.md (/notes/group-by). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:group-by",
  sourceHash: "0dcac9db03f0",
  title: "GROUP BY: one output row per group",
  summary: "GROUP BY partitions the rows that pass WHERE into groups of equal key values and returns one row per group, so aggregates are computed per customer, category or month; every selected column must be grouped, aggregated or functionally dependent on a grouped key.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. Select-list error `column \"orders.ship_via\" must appear in the GROUP BY clause or be used in an aggregate function` re-run; ROLLUP GROUPING() levels 0/1/3 explained correctly. Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: many rows in, one row per group out",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Why it matters", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "GROUP BY",
          md: "Partitions the rows that **pass `WHERE`** into groups with **equal values** of the grouping expressions. **Each group returns one output row**, so `SUM`, `COUNT` and friends run per customer, category or month.",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              columns: ["order_id", "employee_id"],
              rows: [[10248, 5], [10249, 6], [10250, 4], [10251, 3], [10252, 4], [10253, 3], [10254, null], [10255, 4]],
              highlightRows: [2, 4, 7],
              caption: "orders: 8 sample rows (employee 4 highlighted)",
            },
          ],
          op: "GROUP BY employee_id · COUNT(*)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["employee_id", "orders"],
            rows: [[null, "1"], ["3", "2"], ["4", "3"], ["5", "1"], ["6", "1"]],
            highlightRows: [2],
            tone: "result",
          },
          caption: "8 rows in, 5 groups out. The NULL employee is a group of its own. Real output of the executed example in section 4.",
        },
        {
          type: "code",
          lang: "text",
          code: `orders                         GROUP BY ship_via
order_id | ship_via            ship_via | COUNT(*)
10248    | 3          ──┐      1        | n1
10249    | 1            ├──►   2        | n2
10250    | 2            │      3        | n3
10251    | 1          ──┘`,
          caption: "The printed note's visual explanation: n1, n2, n3 stand for the counts per shipper.",
        },
        {
          type: "margin",
          tone: "highlight",
          md: "**Why it matters:** almost every report is **\"metric per something\"**. Interviewers test the **select-list rule** and **WHERE vs HAVING**.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: logical order and the select-list rule",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Logical processing order",
            desc: "FROM and joins build the rows, WHERE filters rows, GROUP BY forms groups, aggregates are computed per group, HAVING filters groups, SELECT picks the output columns, then ORDER BY and LIMIT shape the result.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM + joins", shape: "db" },
              { id: "where", label: "WHERE", sub: "filters rows" },
              { id: "group", label: "GROUP BY", sub: "forms groups", tone: "definition" },
              { id: "agg", label: "aggregates", sub: "one per group" },
              { id: "having", label: "HAVING", sub: "filters groups" },
              { id: "select", label: "SELECT" },
              { id: "order", label: "ORDER BY, LIMIT", tone: "result" },
            ],
            edges: [
              { from: "from", to: "where" },
              { from: "where", to: "group" },
              { from: "group", to: "agg" },
              { from: "agg", to: "having" },
              { from: "having", to: "select" },
              { from: "select", to: "order" },
            ],
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "The select-list rule",
          md: "Every selected column must be **in `GROUP BY`** or **inside an aggregate** (or functionally dependent on a grouped primary key, section 5). PostgreSQL rejects anything else: `column \"orders.ship_via\" must appear in the GROUP BY clause or be used in an aggregate function` (checked in PGlite).",
        },
        { type: "margin", tone: "highlight", md: "All **NULLs** in a grouping column form **one group**." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT group_col1, group_col2, AGG(expr)
FROM table_name
WHERE row_condition
GROUP BY group_col1, group_col2
HAVING group_condition
ORDER BY ...;`,
          annotations: [
            { line: 1, note: "Only grouped columns and aggregates." },
            { line: 3, note: "Filters **rows**, before grouping." },
            { line: 4, note: "One group per distinct `(group_col1, group_col2)` pair." },
            { line: 5, note: "Filters **groups**, after aggregation." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Simple and intermediate examples",
      kicker: "4",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT category_id, COUNT(*) AS products
FROM products
GROUP BY category_id
ORDER BY category_id;`,
          caption: "Products per category (printed example).",
        },
        {
          type: "example",
          example: {
            title: "Orders per employee, including the NULL-employee group",
            lang: "sql",
            setup: SETUP,
            code: `SELECT employee_id, COUNT(*) AS orders
FROM orders
GROUP BY employee_id
ORDER BY employee_id NULLS FIRST;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "orders"], rows: [[null, "1"], ["3", "2"], ["4", "3"], ["5", "1"], ["6", "1"]] },
            walkthrough: [
              { lines: [3, 3], md: "Order 10254 has no employee: it forms the NULL group." },
              { lines: [4, 4], md: "`NULLS FIRST` puts that group at the top (PostgreSQL sorts NULLs last by default in ascending order)." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Group by an expression: orders per year and month",
            lang: "sql",
            setup: SETUP,
            code: `SELECT EXTRACT(YEAR FROM order_date)::int  AS yr,
       EXTRACT(MONTH FROM order_date)::int AS mon,
       COUNT(*) AS orders
FROM orders
GROUP BY yr, mon
ORDER BY yr, mon
LIMIT 6;`,
            run: "pglite",
            output: { kind: "table", columns: ["yr", "mon", "orders"], rows: [["1996", "7", "4"], ["1996", "8", "2"], ["1997", "1", "2"]] },
            walkthrough: [
              { lines: [1, 2], md: "The grouping keys are **expressions**, not stored columns." },
              { lines: [5, 5], md: "PostgreSQL lets `GROUP BY` use the output aliases `yr`, `mon` (standard SQL does not)." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT e.employee_id, e.first_name, e.last_name,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue
FROM employees e
JOIN orders o         ON o.employee_id = e.employee_id
JOIN order_details od ON od.order_id = o.order_id
GROUP BY e.employee_id, e.first_name, e.last_name
ORDER BY revenue DESC
LIMIT 5;`,
          caption: "Top 5 employees by revenue, grouping by several columns (printed example, Northwind).",
          annotations: [
            { line: 6, note: "Group by the **id** plus the name columns you select; two employees with the same name stay apart." },
          ],
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: buckets, ROLLUP, functional dependency",
      kicker: "5",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Group by a CASE bucket",
            lang: "sql",
            setup: SETUP,
            code: `SELECT CASE WHEN unit_price < 20 THEN 'low'
            WHEN unit_price < 50 THEN 'mid'
            ELSE 'high' END AS band,
       COUNT(*) AS products,
       ROUND(AVG(unit_price), 2) AS avg_price
FROM products
GROUP BY band
ORDER BY MIN(unit_price);`,
            run: "pglite",
            output: { kind: "table", columns: ["band", "products", "avg_price"], rows: [["low", "5", "13.79"], ["mid", "3", "35.78"], ["high", "1", "263.50"]] },
            walkthrough: [
              { lines: [1, 3], md: "The `CASE` turns each price into a band label; the first matching `WHEN` wins." },
              { lines: [8, 8], md: "Sort bands by their cheapest product, not alphabetically." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Subtotals and a grand total with ROLLUP",
            lang: "sql",
            setup: SETUP,
            code: `SELECT EXTRACT(YEAR FROM order_date)::int AS yr,
       ship_via,
       COUNT(*) AS orders,
       GROUPING(EXTRACT(YEAR FROM order_date)::int, ship_via) AS level
FROM orders
GROUP BY ROLLUP (EXTRACT(YEAR FROM order_date)::int, ship_via)
ORDER BY yr NULLS LAST, ship_via NULLS LAST;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["yr", "ship_via", "orders", "level"],
              rows: [["1996", "1", "2", "0"], ["1996", "2", "3", "0"], ["1996", "3", "1", "0"], ["1996", null, "6", "1"], ["1997", "2", "1", "0"], ["1997", "3", "1", "0"], ["1997", null, "2", "1"], [null, null, "8", "3"]],
            },
            walkthrough: [
              { lines: [6, 6], md: "`ROLLUP (yr, ship_via)` groups by `(yr, ship_via)`, then `(yr)`, then `()`: detail, subtotal per year, grand total." },
              { lines: [4, 4], md: "`GROUPING()` is a bit mask of the rolled-up columns: **0** detail, **1** year subtotal (ship_via rolled up), **3** grand total." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Group by a primary key, select its other columns",
            lang: "sql",
            setup: SETUP,
            code: `SELECT c.customer_id, c.company_name, c.country, COUNT(o.order_id) AS orders
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
GROUP BY c.customer_id
ORDER BY orders DESC, c.customer_id
LIMIT 5;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["customer_id", "company_name", "country", "orders"],
              rows: [["HANAR", "Hanari Carnes", "Brazil", "2"], ["CHOPS", "Chop-suey Chinese", "Switzerland", "1"], ["RICSU", "Richter Supermarkt", "Switzerland", "1"], ["SUPRD", "Supremes delices", "Belgium", "1"], ["TOMSP", "Toms Spezialitaten", "Germany", "1"]],
            },
            walkthrough: [
              { lines: [4, 4], md: "`customer_id` is the **primary key**, so `company_name` and `country` are functionally dependent on it and may be selected ungrouped." },
              { lines: [1, 1], md: "`COUNT(o.order_id)` gives PARIS 0 instead of 1 (it is cut by `LIMIT 5` here)." },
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
          type: "comparison",
          title: "What PostgreSQL allows in GROUP BY",
          rowHeader: "Feature",
          columns: [{ title: "PostgreSQL" }, { title: "Elsewhere" }],
          rows: [
            { label: "Output aliases, positions (`GROUP BY 1`)", cells: ["Allowed", "Aliases not allowed in standard SQL"] },
            { label: "Ungrouped columns of a grouped primary key", cells: ["Allowed", "Depends on the database"] },
            { label: "Non-grouped, non-aggregated columns", cells: ["**Error**", "Older MySQL accepted them"] },
            { label: "`ROLLUP`, `CUBE`, `GROUPING SETS`", cells: ["Supported, with `GROUPING()`", "Not compared in the printed note"] },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Monthly revenue trend:** group by `DATE_TRUNC('month', order_date)`.",
            "**Duplicate check:** group by the natural key, keep `COUNT(*) > 1`.",
            "**Segment summaries:** group by a `CASE` band.",
            "**Finance reports with subtotals:** `ROLLUP` or `GROUPING SETS`.",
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
          type: "compare",
          left: {
            title: "Group by name",
            tone: "warning",
            blocks: [{ type: "prose", md: "Two different customers called \"Smith\" merge into **one** group." }],
          },
          right: {
            title: "Group by ID",
            tone: "result",
            blocks: [{ type: "prose", md: "Group by the **id** (and the name if you select it): each entity stays its own group." }],
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Selecting a column that is **neither grouped nor aggregated**.",
            "Filtering aggregates in **`WHERE`** instead of **`HAVING`**.",
            "Expecting `GROUP BY` to **sort**: add `ORDER BY`.",
          ],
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
            "PostgreSQL uses **HashAggregate** or sort-based **GroupAggregate**; an index on the grouping columns can enable the sorted plan.",
            "Filter in **`WHERE` before grouping** so fewer rows are aggregated.",
            "**Aggregate detail rows before joining** to dimension tables when the join only adds labels.",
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
        "What is the rule for columns in the SELECT list with GROUP BY?",
        "What is the difference between WHERE and HAVING?",
        "How are NULLs grouped?",
        "What does ROLLUP do?",
        "Is GROUP BY output sorted?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "The rule for SELECT-list columns with GROUP BY?", md: "Each must be **in `GROUP BY`**, **inside an aggregate**, or **functionally dependent on a grouped primary key**." },
            { title: "WHERE vs HAVING?", md: "`WHERE` filters **rows before** grouping. `HAVING` filters **groups after** aggregation." },
            { title: "How are NULLs grouped?", md: "All NULLs in the grouping column fall into **one group**." },
            { title: "What does ROLLUP do?", md: "Adds **subtotal rows for each prefix** of the grouping list plus a **grand total**." },
            { title: "Is GROUP BY output sorted?", md: "**No.** Order is not guaranteed without `ORDER BY`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "One output row per distinct grouping key.",
    "Non-aggregated columns must be grouped.",
    "`WHERE` before grouping, `HAVING` after.",
    "NULLs form a single group.",
    "Group by IDs, not just names.",
    "`ROLLUP`/`GROUPING SETS` give subtotals.",
    "Add `ORDER BY`; grouping does not sort.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
