import { defineConceptNote } from "../../../lib/klib/types";

const EMPLOYEES = `CREATE TABLE employees (emp_id int PRIMARY KEY, name text NOT NULL, department text NOT NULL, salary int NOT NULL);
INSERT INTO employees VALUES
  (1, 'Asha', 'Sales', 52000), (2, 'Ben', 'Sales', 61000), (3, 'Chen', 'Eng', 95000),
  (4, 'Dara', 'Eng', 88000), (5, 'Eli', 'Eng', 47000), (6, 'Fay', 'Support', 45000),
  (7, 'Gus', 'Support', 51000), (8, 'Hana', 'Sales', 58000);`;
const ORDERS = `CREATE TABLE customers (customer_id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id int, amount numeric(8,2) NOT NULL);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben'), (3, 'Chen');
INSERT INTO orders VALUES (101, 1, 50.00), (102, 1, 20.00), (103, 2, 75.00), (104, NULL, 30.00);`;

/** Visual entry note (C1). Long-form theory: notes correlated-subqueries, exists-not-exists, in-not-in; guides correlated-subquery, exists-vs-in. */
export default defineConceptNote({
  version: 1,
  id: "sql-correlated-subquery",
  subject: "sql",
  category: "CTEs and subqueries",
  title: "Correlated subqueries and EXISTS",
  difficulty: "Intermediate",
  summary: "A correlated subquery refers to a column of the outer query, so its result depends on the current outer row; EXISTS and NOT EXISTS use this to test for matching rows.",
  keywords: ["correlated subquery", "exists", "not exists", "not in null", "per-row subquery", "semi join", "anti join", "lateral"],
  tags: ["subqueries", "correlated-subqueries", "exists"],
  estMinutes: 15,
  topics: ["sql-correlated-subqueries", "sql-subqueries"],
  prerequisites: ["note:scalar-subqueries", "note:group-by", "klib:sql-joins"],
  related: ["note:exists-not-exists", "note:in-not-in", "note:join-vs-subquery", "pattern:anti-join", "klib:sql-window-functions"],
  status: "published",
  covers: {
    tags: ["Correlated subquery", "Correlated Subquery", "NOT EXISTS", "Anti-join", "NOT IN NULL trap", "Scalar Subquery", "correlated-subqueries"],
    learningTopics: ["sql:correlated-subqueries"],
    notes: ["correlated-subqueries", "exists-not-exists", "in-not-in", "scalar-subqueries"],
  },

  learn: [
    "How a correlated subquery differs from an ordinary (uncorrelated) subquery.",
    "How to read one as \"for each outer row, compute this\".",
    "When to use EXISTS / NOT EXISTS, and why NOT IN breaks when the subquery returns NULL.",
    "How PostgreSQL usually executes them (semi-joins and anti-joins), so they are not automatically slow.",
  ],
  definition:
    "A **correlated subquery** is a subquery that references a column of a table in the enclosing query (for example `WHERE i.department = e.department`). Logically it is evaluated once for each candidate row of the outer query, using that row's values. `EXISTS (subquery)` is true when the subquery returns at least one row.",
  why:
    "Many questions compare a row with *its own group*: employees paid above **their department's** average, customers with at least one large order, the latest order **per customer**. A correlated subquery states that per-row dependency directly, without building and joining an intermediate aggregate table.",
  analogy:
    "A teacher grading each essay against the average of that student's own class: the comparison number changes with every essay, because it is looked up using the essay's class.",
  howItWorks: [
    {
      heading: "Uncorrelated vs correlated",
      blocks: [
        {
          type: "compare",
          left: { title: "Uncorrelated: runs once", blocks: [{ type: "code", lang: "sql", code: "WHERE salary > (SELECT AVG(salary)\n                FROM employees)" }, { type: "prose", md: "One company-wide average, reused for every row." }] },
          right: { title: "Correlated: depends on the row", tone: "definition", blocks: [{ type: "code", lang: "sql", code: "WHERE e.salary > (SELECT AVG(i.salary)\n                  FROM employees i\n                  WHERE i.department = e.department)" }, { type: "prose", md: "`e.department` comes from the outer row, so each department gets its own average." }] },
        },
      ],
    },
    {
      heading: "EXISTS, NOT EXISTS and the NOT IN trap",
      blocks: [
        { type: "prose", md: "`EXISTS` only asks *is there at least one row?* The select list inside is ignored, so `SELECT 1` is the convention. PostgreSQL plans `EXISTS` as a **semi-join** and `NOT EXISTS` as an **anti-join**, stopping at the first match." },
        { type: "callout", tone: "warning", title: "NOT IN with a NULL", md: "`x NOT IN (1, NULL)` is never true: `x <> NULL` is unknown, so the whole condition is unknown and the row is dropped. If the subquery column can contain NULL, `NOT IN` returns no rows. `NOT EXISTS` does not have this problem." },
      ],
    },
    {
      heading: "Logical model vs execution",
      blocks: [
        { type: "prose", md: "\"Once per outer row\" is the meaning, not necessarily the plan. PostgreSQL turns `EXISTS`/`IN` into joins and can cache repeated inputs (Memoize). A correlated **scalar** subquery in the SELECT list or WHERE usually does run per row (a SubPlan in `EXPLAIN`), so an index on the correlation column matters." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Per-row evaluation of a correlated subquery",
        desc: "For each outer employee row, the subquery computes the average salary of that row's department, then the outer WHERE compares the salary with it.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "outer", label: "outer row e", sub: "Dara, Eng, 88000", shape: "db" },
          { id: "bind", label: "bind e.department", sub: "= 'Eng'", tone: "definition" },
          { id: "inner", label: "inner query", sub: "AVG(salary) WHERE department = 'Eng'", tone: "advanced" },
          { id: "value", label: "76666.67", sub: "Eng average", tone: "definition" },
          { id: "test", label: "88000 > 76666.67 ?", shape: "diamond" },
          { id: "keep", label: "keep Dara", tone: "result" },
        ],
        edges: [
          { from: "outer", to: "bind" },
          { from: "bind", to: "inner" },
          { from: "inner", to: "value" },
          { from: "value", to: "test" },
          { from: "test", to: "keep", label: "true" },
        ],
        steps: [
          { label: "1. Take one outer row", show: ["outer"] },
          { label: "2. Its department is passed into the subquery", show: ["bind", "inner"] },
          { label: "3. The subquery returns that department's average", show: ["value"] },
          { label: "4. The outer WHERE compares and keeps or drops the row; repeat for the next row", show: ["test", "keep"] },
        ],
      },
    },
    {
      type: "table",
      columns: ["name", "department", "salary", "dept average (subquery)", "kept?"],
      rows: [
        ["Asha", "Sales", 52000, "57000.00", "no"], ["Ben", "Sales", 61000, "57000.00", "yes"], ["Hana", "Sales", 58000, "57000.00", "yes"],
        ["Chen", "Eng", 95000, "76666.67", "yes"], ["Dara", "Eng", 88000, "76666.67", "yes"], ["Eli", "Eng", 47000, "76666.67", "no"],
        ["Fay", "Support", 45000, "48000.00", "no"], ["Gus", "Support", 51000, "48000.00", "yes"],
      ],
      highlightRows: [1, 2, 3, 4, 7],
      caption: "Example 1 row by row. Department averages computed in PGlite from the sample data (rounded to 2 places for display).",
    },
  ],
  syntax: {
    lang: "sql",
    template: "SELECT {cols}\nFROM {outer} AS o\nWHERE {test} (\n  SELECT {inner_cols}\n  FROM {inner} AS i\n  WHERE {correlation}\n)",
    parts: [
      { key: "outer", label: "outer table", md: "The rows being filtered." },
      { key: "test", label: "test", md: "`EXISTS`, `NOT EXISTS`, a comparison with a scalar subquery (`o.x > (…)`), or `IN`." },
      { key: "inner", label: "inner table", md: "Often the same table under another alias." },
      { key: "correlation", label: "correlation", md: "A condition that uses an outer column, such as `i.dept = o.dept`. This is what makes it correlated.", tone: "definition" },
      { key: "inner_cols", label: "inner select list", md: "One value for a scalar comparison; ignored by EXISTS (write `SELECT 1`)." },
      { key: "cols", label: "output columns", md: "Only outer columns are visible here." },
    ],
  },
  examples: [
    {
      title: "Employees paid above their department's average",
      lang: "sql",
      setup: EMPLOYEES,
      code: `SELECT e.name, e.department, e.salary
FROM employees AS e
WHERE e.salary > (
  SELECT AVG(i.salary)
  FROM employees AS i
  WHERE i.department = e.department
)
ORDER BY e.department, e.salary DESC;`,
      run: "pglite",
      output: { kind: "table", columns: ["name", "department", "salary"], rows: [["Chen", "Eng", "95000"], ["Dara", "Eng", "88000"], ["Ben", "Sales", "61000"], ["Hana", "Sales", "58000"], ["Gus", "Support", "51000"]] },
      walkthrough: [
        { lines: [2, 2], md: "`e` is the outer row being tested." },
        { lines: [4, 6], md: "The inner query reads the same table as `i` and keeps only rows of `e`'s department, so the average is per department: Eng 76666.67, Sales 57000, Support 48000." },
        { lines: [3, 3], md: "The outer row survives when its salary beats its own department's average: Eli, Asha and Fay do not." },
        { lines: [8, 8], md: "Sorted by department, then salary." },
      ],
    },
    {
      title: "EXISTS: customers with at least one order of 50 or more",
      lang: "sql",
      setup: ORDERS,
      code: `SELECT c.name
FROM customers AS c
WHERE EXISTS (
  SELECT 1
  FROM orders AS o
  WHERE o.customer_id = c.customer_id
    AND o.amount >= 50
)
ORDER BY c.name;`,
      run: "pglite",
      output: { kind: "table", columns: ["name"], rows: [["Asha"], ["Ben"]] },
      walkthrough: [
        { lines: [3, 8], md: "For each customer, `EXISTS` is true as soon as one matching order is found. Asha has 50.00, Ben has 75.00, Chen has none." },
        { lines: [4, 4], md: "`SELECT 1`: the inner select list is irrelevant to EXISTS." },
        { lines: [1, 1], md: "Asha has two orders but appears once. A JOIN would have needed `DISTINCT` to avoid duplicates." },
      ],
    },
    {
      title: "NOT IN vs NOT EXISTS when the subquery contains NULL",
      lang: "sql",
      setup: ORDERS,
      code: `SELECT
  (SELECT COUNT(*) FROM customers AS c
   WHERE c.customer_id NOT IN (SELECT o.customer_id FROM orders AS o)) AS not_in_rows,
  (SELECT COUNT(*) FROM customers AS c
   WHERE NOT EXISTS (SELECT 1 FROM orders AS o
                     WHERE o.customer_id = c.customer_id)) AS not_exists_rows;`,
      run: "pglite",
      output: { kind: "table", columns: ["not_in_rows", "not_exists_rows"], rows: [["0", "1"]] },
      walkthrough: [
        { lines: [2, 3], md: "The subquery returns 1, 1, 2 and NULL (order 104 has no customer). For Chen, `3 NOT IN (1, 1, 2, NULL)` is unknown, not true, so even Chen is dropped: 0 rows." },
        { lines: [4, 6], md: "`NOT EXISTS` only looks for a row where `o.customer_id = 3`; the NULL row never matches anything, so Chen is correctly counted: 1 row." },
      ],
    },
  ],
  mistakes: [
    {
      title: "NOT IN over a nullable column",
      wrong: { lang: "sql", code: "WHERE c.customer_id NOT IN (SELECT customer_id FROM orders)" },
      right: { lang: "sql", code: "WHERE NOT EXISTS (SELECT 1 FROM orders o\n                  WHERE o.customer_id = c.customer_id)" },
      why: "One NULL in the subquery makes every `NOT IN` test unknown, so no rows are returned (example 3).",
    },
    {
      title: "Forgetting the correlation",
      wrong: { lang: "sql", code: "WHERE EXISTS (SELECT 1 FROM orders o WHERE o.amount >= 50)" },
      right: { lang: "sql", code: "WHERE EXISTS (SELECT 1 FROM orders o\n              WHERE o.customer_id = c.customer_id\n                AND o.amount >= 50)" },
      why: "Without a reference to the outer row the subquery has the same answer for every row: if any order is large, **all** customers are returned.",
    },
    {
      title: "A scalar subquery that returns several rows",
      wrong: { lang: "sql", code: "SELECT c.name,\n  (SELECT o.amount FROM orders o WHERE o.customer_id = c.customer_id)\nFROM customers c;" },
      right: { lang: "sql", code: "SELECT c.name,\n  (SELECT MAX(o.amount) FROM orders o WHERE o.customer_id = c.customer_id)\nFROM customers c;" },
      why: "A subquery used as a value must return at most one row. Asha has two orders, so PostgreSQL raises *more than one row returned by a subquery used as an expression*. Aggregate it, or use `ORDER BY … LIMIT 1`.",
    },
  ],
  whenToUse: [
    "Comparing each row with an aggregate of its own group (above the department average).",
    "Existence tests: EXISTS for semi-joins, NOT EXISTS for anti-joins (never-ordered products).",
    "A per-row lookup of one value, such as the latest order date, when a join would multiply rows.",
  ],
  whenNotToUse: [
    "When you need several columns or a ranking per group: a window function or `JOIN LATERAL` is clearer.",
    "Correlated scalar subqueries over big tables without an index on the correlation column: each outer row repeats the lookup.",
  ],
  interview: [
    { q: "What makes a subquery correlated?", a: "It references a column of the outer query, so its result depends on the current outer row. An uncorrelated subquery can be evaluated once on its own.", level: "Beginner" },
    { q: "EXISTS vs IN: which should you use?", a: "For positive tests both are planned as semi-joins in PostgreSQL and usually perform alike. For negation prefer NOT EXISTS: NOT IN returns no rows if the subquery yields a NULL, and it cannot be planned as an anti-join.", level: "Intermediate" },
    { q: "Are correlated subqueries always slow?", a: "No. EXISTS/NOT EXISTS become semi/anti-joins. Correlated scalar subqueries run as a SubPlan per outer row, which is fine with an index on the correlation column and few outer rows, but can be slow otherwise; rewriting as a join to a grouped CTE or a window function often helps.", level: "Intermediate" },
    { q: "How would you rewrite \"above department average\" without a correlated subquery?", a: "Use a window: `SELECT * FROM (SELECT e.*, AVG(salary) OVER (PARTITION BY department) AS dept_avg FROM employees e) t WHERE salary > dept_avg`, or join to a CTE that groups by department.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:correlated-subqueries", label: "Theory note: correlated subqueries", href: "/notes/correlated-subqueries" },
    { entryId: "note:exists-not-exists", label: "Theory note: EXISTS and NOT EXISTS", href: "/notes/exists-not-exists" },
    { entryId: "note:in-not-in", label: "Theory note: IN and NOT IN", href: "/notes/in-not-in" },
    { entryId: "guide:correlated-subquery", label: "Concept guide: correlated subquery", href: "/concepts/correlated-subquery" },
    { entryId: "guide:exists-vs-in", label: "Concept guide: EXISTS vs IN", href: "/concepts/exists-vs-in" },
    { entryId: "day:d048", label: "Daily lesson: EXISTS, NOT EXISTS and anti-joins", href: "/daily/day/48" },
  ],
  practice: [
    { kind: "sql-question", ref: "q18-customer-revenue-above-employee-average", href: "/questions/q18-customer-revenue-above-employee-average", label: "Q18 Customer revenue above employee average" },
    { kind: "sql-question", ref: "q194-customers-whose-every-order-shipped-on-time", href: "/questions/q194-customers-whose-every-order-shipped-on-time", label: "Q194 Customers whose every order shipped on time" },
    { kind: "sql-question", ref: "q202-second-highest-price-per-category-without-window-functions", href: "/questions/q202-second-highest-price-per-category-without-window-functions", label: "Q202 Second-highest price per category without window functions" },
    { kind: "sql-question", ref: "q207-suppliers-with-no-orders-since-june-1998-not-exists-vs-not-in", href: "/questions/q207-suppliers-with-no-orders-since-june-1998-not-exists-vs-not-in", label: "Q207 NOT EXISTS vs NOT IN" },
    { kind: "daily", ref: "d043", href: "/daily/day/43", label: "Daily day 43: subqueries" },
  ],
  revision: [
    "Correlated = the subquery uses an outer column; meaning: evaluated per outer row.",
    "EXISTS: true at the first matching row; `SELECT 1` inside.",
    "NOT IN + a NULL in the subquery = no rows. Use NOT EXISTS.",
    "Scalar subquery must return ≤ 1 row: aggregate or LIMIT 1.",
    "EXISTS → semi-join, NOT EXISTS → anti-join in the plan; scalar correlated → SubPlan per row.",
  ],
  keyTerms: [
    { term: "Semi-join", md: "Returns each outer row at most once if a match exists (EXISTS / IN)." },
    { term: "Anti-join", md: "Returns outer rows with no match (NOT EXISTS)." },
    { term: "SubPlan", md: "An EXPLAIN node for a subquery re-run for outer rows." },
  ],
  references: ["PostgreSQL 18 documentation: Subquery Expressions (9.24)", "PostgreSQL 18 documentation: Scalar Subqueries (4.2.11)"],
});
