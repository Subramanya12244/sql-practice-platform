import { defineConceptNote } from "../../../lib/klib/types";

/** Visual entry note (C1). Long-form theory: guide sql-order-of-execution, mind map execution-order. */
export default defineConceptNote({
  version: 1,
  id: "sql-logical-order",
  subject: "sql",
  category: "Query structure",
  title: "Logical processing order of a SELECT",
  difficulty: "Beginner",
  summary: "PostgreSQL reads a SELECT in a fixed logical order (FROM, WHERE, GROUP BY, HAVING, window functions, SELECT, DISTINCT, ORDER BY, LIMIT), which explains where aliases, aggregates and window functions may appear.",
  keywords: ["order of execution", "logical query processing", "clause order", "alias in where", "where vs having", "sql evaluation order"],
  tags: ["query-structure", "where", "having", "aliases"],
  estMinutes: 10,
  topics: ["sql-logical-processing-order"],
  prerequisites: ["note:select", "note:where", "note:group-by"],
  related: ["note:having", "note:order-by", "note:limit-offset", "klib:sql-window-functions", "klib:sql-cte"],
  status: "published",
  covers: {
    tags: ["WHERE", "HAVING", "ORDER BY", "LIMIT", "GROUP BY"],
    learningTopics: ["sql:group-by-having", "sql:aggregations"],
    notes: ["select", "where", "having", "order-by", "limit-offset"],
  },

  learn: [
    "The logical order in which the clauses of a SELECT are evaluated, which differs from the order you write them.",
    "Why a SELECT alias works in ORDER BY but not in WHERE.",
    "Why aggregates belong in HAVING and window functions cannot be filtered in the same query level.",
    "That the logical order describes meaning, not the physical plan the optimizer chooses.",
  ],
  definition:
    "The **logical processing order** is the sequence in which the SQL standard defines the meaning of a query: `FROM` (with joins) → `WHERE` → `GROUP BY` → `HAVING` → window functions → `SELECT` list → `DISTINCT` → `UNION`/`INTERSECT`/`EXCEPT` → `ORDER BY` → `LIMIT`/`OFFSET`. Each step receives the rows produced by the step before it.",
  why:
    "Most beginner errors in SQL come from assuming the clauses run top to bottom as written: *column \"x\" does not exist* for an alias used in `WHERE`, *aggregate functions are not allowed in WHERE*, or a `LIMIT` that cuts rows before you expected. Knowing which rows and names exist at each step tells you where an expression is allowed and what it will see.",
  analogy:
    "Cooking from a recipe card: the title (`SELECT`) is written first, but you shop (`FROM`), throw out bad produce (`WHERE`), sort it into bowls (`GROUP BY`), discard small bowls (`HAVING`), plate it (`SELECT`), arrange the plates (`ORDER BY`) and serve the first two (`LIMIT`).",
  howItWorks: [
    {
      heading: "Written order vs logical order",
      blocks: [
        { type: "prose", md: "You **write** `SELECT … FROM … WHERE … GROUP BY … HAVING … ORDER BY … LIMIT`. PostgreSQL **interprets** it starting from `FROM`. A name only exists after the step that creates it: table aliases appear in `FROM`, output aliases appear in `SELECT`." },
        {
          type: "comparison",
          columns: [{ title: "Clause" }, { title: "Logical step" }, { title: "Can use SELECT aliases?" }, { title: "Can use aggregates?" }],
          rows: [
            { label: "FROM / JOIN … ON", cells: ["1", "No", "No"] },
            { label: "WHERE", cells: ["2", "No", "No (filters single rows)"], verdict: "bad" },
            { label: "GROUP BY", cells: ["3", "PostgreSQL extension: yes, an output column name or position", "No"] },
            { label: "HAVING", cells: ["4", "No", "Yes (filters groups)"] },
            { label: "Window functions", cells: ["5", "No", "Yes, over aggregated rows"] },
            { label: "SELECT list", cells: ["6", "Defines them", "Yes"] },
            { label: "DISTINCT", cells: ["7", "n/a", "n/a"] },
            { label: "ORDER BY", cells: ["8 (after set operations)", "Yes", "Yes"], verdict: "good" },
            { label: "LIMIT / OFFSET", cells: ["9", "n/a", "n/a"] },
          ],
          note: "PostgreSQL rejects an output alias inside an expression in `HAVING` or `WHERE`; only `GROUP BY` and `ORDER BY` accept bare output column names.",
        },
      ],
    },
    {
      heading: "Logical, not physical",
      blocks: [
        { type: "callout", tone: "definition", title: "The planner may reorder work", md: "The optimizer is free to push a `WHERE` condition into a join, use an index to read rows already sorted, or stop early for `LIMIT`. It must return the same rows as the logical order would. Use the logical order to reason about **what** a query means, and `EXPLAIN` to see **how** it runs." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Logical processing order of a SELECT statement",
        desc: "Rows flow from FROM through WHERE, GROUP BY, HAVING, window functions, SELECT, DISTINCT, ORDER BY and finally LIMIT.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "from", label: "FROM / JOIN", sub: "build the row set", shape: "db" },
          { id: "where", label: "WHERE", sub: "keep rows", tone: "definition" },
          { id: "group", label: "GROUP BY", sub: "rows → groups", tone: "definition" },
          { id: "having", label: "HAVING", sub: "keep groups", tone: "definition" },
          { id: "window", label: "Window functions", sub: "OVER (…)", tone: "advanced" },
          { id: "select", label: "SELECT", sub: "compute + alias", tone: "definition" },
          { id: "distinct", label: "DISTINCT", sub: "remove duplicates" },
          { id: "order", label: "ORDER BY", sub: "aliases visible", tone: "result" },
          { id: "limit", label: "LIMIT / OFFSET", sub: "cut the result", tone: "result" },
        ],
        edges: [
          { from: "from", to: "where" },
          { from: "where", to: "group" },
          { from: "group", to: "having" },
          { from: "having", to: "window" },
          { from: "window", to: "select" },
          { from: "select", to: "distinct" },
          { from: "distinct", to: "order" },
          { from: "order", to: "limit" },
        ],
        steps: [
          { label: "1. FROM and joins produce the working rows", show: ["from"] },
          { label: "2. WHERE removes rows before any grouping", show: ["where"] },
          { label: "3. GROUP BY folds rows into groups; HAVING filters groups", show: ["group", "having"] },
          { label: "4. Window functions see the grouped, filtered rows", show: ["window"] },
          { label: "5. SELECT computes expressions and creates aliases; DISTINCT de-duplicates", show: ["select", "distinct"] },
          { label: "6. ORDER BY sorts (aliases now exist); LIMIT keeps the first rows", show: ["order", "limit"] },
        ],
      },
    },
    {
      type: "table",
      columns: ["After step", "Rows in example 1", "What happened"],
      rows: [
        ["FROM employees", 8, "all employees"],
        ["WHERE salary >= 50000", 6, "Eli (47000) and Fay (45000) removed"],
        ["GROUP BY department", 3, "Eng 2, Sales 3, Support 1"],
        ["HAVING COUNT(*) >= 2", 2, "Support (1 row) removed"],
        ["ORDER BY avg_salary DESC, LIMIT 2", 2, "Eng first, then Sales"],
      ],
      caption: "Row counts at each step of example 1, counted from its sample data in PGlite.",
    },
  ],
  interactive: [
    { widget: "sql-logical-order", caption: "Step a query through each clause and watch the row set change." },
    { widget: "sql-group-by", caption: "Watch GROUP BY collapse rows into groups and the aggregates build up row by row." },
  ],
  syntax: {
    lang: "sql",
    template: "SELECT {select}\nFROM {from}\nWHERE {where}\nGROUP BY {group}\nHAVING {having}\nORDER BY {order}\nLIMIT {limit}",
    parts: [
      { key: "from", label: "1 FROM", md: "Tables and joins: the first step." },
      { key: "where", label: "2 WHERE", md: "Row filter. No aggregates, no window functions, no output aliases.", optional: true },
      { key: "group", label: "3 GROUP BY", md: "Grouping keys.", optional: true },
      { key: "having", label: "4 HAVING", md: "Group filter; aggregates allowed.", optional: true },
      { key: "select", label: "6 SELECT", md: "Output expressions and aliases (window functions are computed just before, step 5).", tone: "definition" },
      { key: "order", label: "8 ORDER BY", md: "Sort; may use output aliases.", optional: true, tone: "result" },
      { key: "limit", label: "9 LIMIT", md: "Keep the first N rows of the sorted result.", optional: true, tone: "result" },
    ],
  },
  examples: [
    {
      title: "Every clause in one query",
      lang: "sql",
      setup: `CREATE TABLE employees (emp_id int PRIMARY KEY, name text NOT NULL, department text NOT NULL, salary int NOT NULL);
INSERT INTO employees VALUES
  (1, 'Asha', 'Sales', 52000), (2, 'Ben', 'Sales', 61000), (3, 'Chen', 'Eng', 95000),
  (4, 'Dara', 'Eng', 88000), (5, 'Eli', 'Eng', 47000), (6, 'Fay', 'Support', 45000),
  (7, 'Gus', 'Support', 51000), (8, 'Hana', 'Sales', 58000);`,
      code: `SELECT department,
       COUNT(*) AS headcount,
       ROUND(AVG(salary), 2) AS avg_salary
FROM employees
WHERE salary >= 50000
GROUP BY department
HAVING COUNT(*) >= 2
ORDER BY avg_salary DESC
LIMIT 2;`,
      run: "pglite",
      output: { kind: "table", columns: ["department", "headcount", "avg_salary"], rows: [["Eng", "2", "91500.00"], ["Sales", "3", "57000.00"]] },
      walkthrough: [
        { lines: [4, 4], md: "Step 1, `FROM`: all 8 employees." },
        { lines: [5, 5], md: "Step 2, `WHERE`: Eli and Fay earn under 50000, so 6 rows remain. This runs before grouping, so it filters individual salaries." },
        { lines: [6, 6], md: "Step 3, `GROUP BY`: three groups, Eng (Chen, Dara), Sales (Asha, Ben, Hana), Support (Gus)." },
        { lines: [7, 7], md: "Step 4, `HAVING`: Support has one row and is dropped. `COUNT(*)` is repeated here because the alias `headcount` does not exist yet." },
        { lines: [1, 3], md: "Step 6, `SELECT`: computes the count and the rounded average for each remaining group and names them." },
        { lines: [8, 9], md: "Steps 8 and 9: `ORDER BY` can use the alias `avg_salary` because SELECT already ran; `LIMIT 2` keeps both groups." },
      ],
    },
    {
      title: "Filtering on a window function needs an outer query",
      lang: "sql",
      setup: `CREATE TABLE employees (emp_id int PRIMARY KEY, name text NOT NULL, department text NOT NULL, salary int NOT NULL);
INSERT INTO employees VALUES
  (1, 'Asha', 'Sales', 52000), (2, 'Ben', 'Sales', 61000), (3, 'Chen', 'Eng', 95000),
  (4, 'Dara', 'Eng', 88000), (5, 'Eli', 'Eng', 47000), (6, 'Fay', 'Support', 45000),
  (7, 'Gus', 'Support', 51000), (8, 'Hana', 'Sales', 58000);`,
      code: `SELECT department, name, salary
FROM (
  SELECT department, name, salary,
         RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS salary_rank
  FROM employees
) AS ranked
WHERE salary_rank = 1
ORDER BY department;`,
      run: "pglite",
      output: { kind: "table", columns: ["department", "name", "salary"], rows: [["Eng", "Chen", "95000"], ["Sales", "Ben", "61000"], ["Support", "Gus", "51000"]] },
      walkthrough: [
        { lines: [3, 5], md: "The inner query computes `RANK()` per department. Window functions run after `WHERE`, so they cannot be filtered at this level." },
        { lines: [2, 6], md: "Wrapping it in a subquery (or a CTE) turns `salary_rank` into an ordinary column of the derived table `ranked`." },
        { lines: [7, 8], md: "The outer `WHERE` now runs on finished rows and keeps the top earner of each department." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Using a SELECT alias in WHERE",
      wrong: { lang: "sql", code: "SELECT name, salary * 12 AS annual\nFROM employees\nWHERE annual > 600000;" },
      right: { lang: "sql", code: "SELECT name, salary * 12 AS annual\nFROM employees\nWHERE salary * 12 > 600000;" },
      why: "`WHERE` runs before `SELECT`, so `annual` does not exist yet. PostgreSQL reports *column \"annual\" does not exist*. Repeat the expression or move it into a subquery/CTE.",
    },
    {
      title: "Putting an aggregate in WHERE",
      wrong: { lang: "sql", code: "SELECT department\nFROM employees\nWHERE AVG(salary) > 60000\nGROUP BY department;" },
      right: { lang: "sql", code: "SELECT department\nFROM employees\nGROUP BY department\nHAVING AVG(salary) > 60000;" },
      why: "Aggregates are computed per group, and groups only exist after `GROUP BY`. PostgreSQL reports *aggregate functions are not allowed in WHERE*.",
    },
    {
      title: "Filtering a window function in the same query",
      wrong: { lang: "sql", code: "SELECT name\nFROM employees\nWHERE RANK() OVER (ORDER BY salary DESC) = 1;" },
      right: { md: "Compute the rank in a subquery or CTE and filter it in the outer query (example 2)." },
      why: "Window functions are evaluated after `WHERE`, `GROUP BY` and `HAVING`. PostgreSQL reports *window functions are not allowed in WHERE*.",
    },
  ],
  whenToUse: [
    "Debugging *column does not exist* or *not allowed in WHERE* errors.",
    "Deciding whether a condition belongs in `WHERE` (rows) or `HAVING` (groups).",
    "Planning where a window-function filter or a `DISTINCT` must go before writing a multi-step query.",
  ],
  whenNotToUse: [
    "Predicting performance: the physical plan (`EXPLAIN`) can apply steps in a different order as long as the result is the same.",
  ],
  interview: [
    { q: "In what order are the clauses of a SELECT logically processed?", a: "FROM (and joins), WHERE, GROUP BY, HAVING, window functions, SELECT, DISTINCT, set operations, ORDER BY, then LIMIT/OFFSET.", level: "Beginner" },
    { q: "Why can you use a column alias in ORDER BY but not in WHERE?", a: "Aliases are created in the SELECT step. WHERE runs before SELECT, so the alias is unknown there; ORDER BY runs after SELECT, so it can see it.", level: "Beginner" },
    { q: "What is the difference between WHERE and HAVING?", a: "WHERE filters individual rows before grouping and cannot use aggregates. HAVING filters groups after GROUP BY and can use aggregates such as `COUNT(*) >= 2`.", level: "Beginner" },
    { q: "Does PostgreSQL physically execute the clauses in this order?", a: "Not necessarily. The order defines the result. The planner may push filters into joins, read an index in sorted order, or stop early for LIMIT, as long as the rows returned are the same.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "guide:sql-order-of-execution", label: "Concept guide: SQL order of execution", href: "/concepts/sql-order-of-execution" },
    { entryId: "map:execution-order", label: "Mind map: execution order", href: "/mindmaps/execution-order" },
    { entryId: "note:having", label: "Theory note: HAVING", href: "/notes/having" },
    { entryId: "day:d037", label: "Daily lesson: GROUP BY and HAVING", href: "/daily/day/37" },
  ],
  practice: [
    { kind: "sql-question", ref: "q15-customers-above-average-orders-correlated-subquery", href: "/questions/q15-customers-above-average-orders-correlated-subquery", label: "Q15 Customers above average orders (HAVING with a subquery)" },
    { kind: "sql-question", ref: "q147-latest-order-per-customer", href: "/questions/q147-latest-order-per-customer", label: "Q147 Latest order per customer (filter a window result)" },
    { kind: "daily", ref: "d037", href: "/daily/day/37", label: "Daily day 37: GROUP BY and HAVING" },
  ],
  revision: [
    "FROM → WHERE → GROUP BY → HAVING → window → SELECT → DISTINCT → ORDER BY → LIMIT.",
    "WHERE filters rows (no aggregates); HAVING filters groups (aggregates allowed).",
    "SELECT aliases are visible in ORDER BY (and bare in GROUP BY in PostgreSQL), not in WHERE or HAVING.",
    "To filter a window result, compute it in a subquery or CTE first.",
    "Logical order defines meaning; EXPLAIN shows the physical plan.",
  ],
  keyTerms: [
    { term: "Logical processing order", md: "The standard-defined order in which clauses are interpreted." },
    { term: "Derived table", md: "A subquery in `FROM` whose columns the outer query can filter like a table's." },
  ],
  references: ["PostgreSQL 18 documentation: SELECT (Description of processing steps)", "ISO/IEC 9075-2 (SQL/Foundation): query specification"],
});
