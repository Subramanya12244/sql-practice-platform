import { defineConceptNote } from "../../../lib/klib/types";

const SETUP = `CREATE TABLE customers (customer_id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE orders (order_id int PRIMARY KEY, customer_id int, amount numeric(8,2) NOT NULL);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben'), (3, 'Chen');
INSERT INTO orders VALUES (101, 1, 50.00), (102, 1, 20.00), (103, 2, 75.00), (104, 9, 30.00);`;

/** Visual entry note (C1). Long-form theory: notes/joins/*, guides inner-join … cross-join, Daily d040-d042. */
export default defineConceptNote({
  version: 1,
  id: "sql-joins",
  subject: "sql",
  category: "Joins",
  title: "SQL joins at a glance",
  difficulty: "Beginner",
  summary: "A join combines rows of two tables that satisfy a condition; the join type decides what happens to rows that have no match on the other side.",
  keywords: ["join", "inner join", "left join", "right join", "full outer join", "cross join", "self join", "anti join", "on vs where"],
  tags: ["joins", "inner-join", "left-join", "outer-join"],
  estMinutes: 15,
  topics: ["sql-joins"],
  prerequisites: ["note:select", "note:where", "note:primary-foreign-keys"],
  related: ["note:join-cardinality", "note:multiple-joins", "note:join-vs-subquery", "pattern:anti-join", "klib:sql-correlated-subquery"],
  status: "published",
  covers: {
    tags: ["INNER JOIN", "LEFT JOIN", "RIGHT JOIN", "FULL OUTER JOIN", "CROSS JOIN", "SELF JOIN", "JOIN", "left-join", "right-join", "full-outer-join", "self-join", "cross-join"],
    learningTopics: ["sql:left-join", "sql:right-join", "sql:full-outer-join", "sql:self-join", "sql:cross-join"],
    notes: ["inner-join", "left-join", "right-join", "full-outer-join", "cross-join", "self-join", "join-cardinality", "multiple-joins"],
  },

  learn: [
    "How a join pairs rows using the `ON` condition.",
    "What INNER, LEFT, RIGHT, FULL OUTER, CROSS and self joins keep, on one shared pair of sample tables.",
    "Why a condition in `ON` and the same condition in `WHERE` give different results for outer joins.",
    "How to spot row multiplication and unmatched rows (anti-join).",
  ],
  definition:
    "A **join** combines each row of one table with the rows of another table for which the join condition (`ON …`) is true. **Inner** joins return only matched pairs. **Outer** joins (`LEFT`, `RIGHT`, `FULL`) also return unmatched rows from one or both sides, filling the other side's columns with `NULL`. A **cross** join returns every combination.",
  why:
    "Normalized databases store each fact once: customers in one table, orders in another, linked by `customer_id`. Almost every report (revenue per customer, products never ordered, each employee's manager) needs rows from several tables, and the join type decides whether customers without orders appear with zero or silently disappear.",
  analogy:
    "Two guest lists matched by name: an inner join lists only people on both lists; a left join lists everyone on the first list and leaves a blank where the second list has no entry.",
  howItWorks: [
    {
      heading: "Pair rows, then decide about the unmatched",
      blocks: [
        { type: "steps", items: [
          { title: "Pair", md: "Each row on the left is compared with rows on the right; pairs where `ON` is true are kept. One customer with two orders produces **two** rows." },
          { title: "Keep unmatched (outer joins only)", md: "`LEFT` adds left rows that found no partner, `RIGHT` adds right rows, `FULL` adds both, with `NULL` for the missing side." },
          { title: "Then WHERE", md: "`WHERE` runs after the join, on the combined rows (see the logical processing order)." },
        ] },
      ],
    },
    {
      heading: "The join types",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Keeps matched pairs" }, { title: "Keeps unmatched left rows" }, { title: "Keeps unmatched right rows" }],
          rows: [
            { label: "INNER JOIN", cells: ["Yes", "No", "No"] },
            { label: "LEFT [OUTER] JOIN", cells: ["Yes", "Yes, right columns NULL", "No"] },
            { label: "RIGHT [OUTER] JOIN", cells: ["Yes", "No", "Yes, left columns NULL"] },
            { label: "FULL [OUTER] JOIN", cells: ["Yes", "Yes", "Yes"] },
            { label: "CROSS JOIN", cells: ["Every combination, no ON", "n/a", "n/a"] },
            { label: "Self join", cells: ["A table joined to itself under two aliases; any type above", "", ""] },
          ],
          note: "`A RIGHT JOIN B` returns the same rows as `B LEFT JOIN A`; most teams write LEFT joins only.",
        },
      ],
    },
  ],
  visual: [
    {
      type: "transform",
      inputs: [
        { type: "table", columns: ["customer_id", "name"], rows: [[1, "Asha"], [2, "Ben"], [3, "Chen"]], caption: "customers" },
        { type: "table", columns: ["order_id", "customer_id", "amount"], rows: [[101, 1, "50.00"], [102, 1, "20.00"], [103, 2, "75.00"], [104, 9, "30.00"]], highlightRows: [3], caption: "orders (104 has no customer)" },
      ],
      op: "customers LEFT JOIN orders ON o.customer_id = c.customer_id",
      opLang: "sql",
      output: { type: "table", columns: ["name", "order_id", "amount"], rows: [["Asha", 101, "50.00"], ["Asha", 102, "20.00"], ["Ben", 103, "75.00"], ["Chen", null, null]], highlightRows: [3], tone: "result" },
      caption: "Real result of example 2: Asha appears twice (two orders), Chen is kept with NULLs, order 104 is dropped because it is on the right side.",
    },
  ],
  interactive: [{ widget: "sql-join", caption: "Switch the join type on two small tables and see which rows survive and where NULLs appear." }],
  syntax: {
    lang: "sql",
    template: "SELECT {columns}\nFROM {left} AS {a}\n{type} JOIN {right} AS {b}\n  ON {condition}",
    parts: [
      { key: "left", label: "left table", md: "The table written first. LEFT joins keep all of its rows." },
      { key: "type", label: "join type", md: "`INNER` (default for plain `JOIN`), `LEFT`, `RIGHT`, `FULL`, or `CROSS` (no ON)." , tone: "definition" },
      { key: "right", label: "right table", md: "The table being attached." },
      { key: "condition", label: "ON condition", md: "Which pairs match, usually foreign key = primary key. For outer joins, conditions here decide matching, not filtering.", tone: "warning" },
      { key: "a", label: "aliases", md: "Short names; required to join a table to itself.", optional: true },
    ],
  },
  examples: [
    {
      title: "INNER JOIN: only matched pairs",
      lang: "sql",
      setup: SETUP,
      code: `SELECT c.name, o.order_id, o.amount
FROM customers AS c
INNER JOIN orders AS o ON o.customer_id = c.customer_id
ORDER BY o.order_id;`,
      run: "pglite",
      output: { kind: "table", columns: ["name", "order_id", "amount"], rows: [["Asha", "101", "50.00"], ["Asha", "102", "20.00"], ["Ben", "103", "75.00"]] },
      walkthrough: [
        { lines: [2, 3], md: "Each customer is paired with orders whose `customer_id` equals theirs." },
        { lines: [1, 1], md: "Asha matches two orders, so she appears twice. Chen has no order and order 104 points to customer 9, which does not exist: both are dropped." },
        { lines: [4, 4], md: "Sorted by order id for a stable result." },
      ],
    },
    {
      title: "LEFT JOIN: keep every customer",
      lang: "sql",
      setup: SETUP,
      code: `SELECT c.name, o.order_id, o.amount
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.customer_id
ORDER BY c.customer_id, o.order_id;`,
      run: "pglite",
      output: { kind: "table", columns: ["name", "order_id", "amount"], rows: [["Asha", "101", "50.00"], ["Asha", "102", "20.00"], ["Ben", "103", "75.00"], ["Chen", null, null]] },
      walkthrough: [
        { lines: [3, 3], md: "Same matching as the inner join, plus every unmatched row of the left table (`customers`)." },
        { lines: [1, 1], md: "Chen is kept; the order columns are `NULL` because no order matched. Order 104 is still missing: it is on the right side." },
      ],
    },
    {
      title: "FULL OUTER JOIN: find mismatches on both sides",
      lang: "sql",
      setup: SETUP,
      code: `SELECT c.name, o.order_id,
       CASE WHEN c.customer_id IS NULL THEN 'order only'
            WHEN o.order_id IS NULL THEN 'customer only'
            ELSE 'matched' END AS match_status
FROM customers AS c
FULL OUTER JOIN orders AS o ON o.customer_id = c.customer_id
ORDER BY match_status, c.name, o.order_id;`,
      run: "pglite",
      output: { kind: "table", columns: ["name", "order_id", "match_status"], rows: [["Chen", null, "customer only"], ["Asha", "101", "matched"], ["Asha", "102", "matched"], ["Ben", "103", "matched"], [null, "104", "order only"]] },
      walkthrough: [
        { lines: [5, 6], md: "`FULL OUTER JOIN` keeps matched pairs, unmatched customers and unmatched orders." },
        { lines: [2, 4], md: "A `NULL` key on one side tells you which side was missing. Primary key columns are never NULL in their own table, so they are a safe test." },
        { lines: [7, 7], md: "The result is a reconciliation report: Chen has no orders, order 104 has no customer." },
      ],
    },
    {
      title: "Filter in ON vs WHERE for a LEFT JOIN",
      lang: "sql",
      setup: SETUP,
      code: `SELECT c.name,
       COUNT(o.order_id) AS big_orders
FROM customers AS c
LEFT JOIN orders AS o
       ON o.customer_id = c.customer_id
      AND o.amount >= 40
GROUP BY c.customer_id, c.name
ORDER BY c.customer_id;`,
      run: "pglite",
      output: { kind: "table", columns: ["name", "big_orders"], rows: [["Asha", "1"], ["Ben", "1"], ["Chen", "0"]] },
      walkthrough: [
        { lines: [4, 6], md: "The amount test is part of the **matching** rule: an order of 20.00 simply does not match, but its customer is still kept." },
        { lines: [2, 2], md: "`COUNT(o.order_id)` counts non-NULL order ids, so Chen gets 0 instead of 1." },
        { lines: [7, 8], md: "Moving `o.amount >= 40` to a `WHERE` clause would remove Chen's NULL row and return only Asha and Ben (checked in PGlite): the LEFT JOIN would behave like an INNER JOIN." },
      ],
    },
    {
      title: "Self join: each employee's manager",
      lang: "sql",
      setup: `CREATE TABLE staff (emp_id int PRIMARY KEY, name text NOT NULL, manager_id int REFERENCES staff(emp_id));
INSERT INTO staff VALUES (1, 'Mira', NULL), (2, 'Noah', 1), (3, 'Omar', 1), (4, 'Pia', 2);`,
      code: `SELECT e.name AS employee, m.name AS manager
FROM staff AS e
LEFT JOIN staff AS m ON m.emp_id = e.manager_id
ORDER BY e.emp_id;`,
      run: "pglite",
      output: { kind: "table", columns: ["employee", "manager"], rows: [["Mira", null], ["Noah", "Mira"], ["Omar", "Mira"], ["Pia", "Noah"]] },
      walkthrough: [
        { lines: [2, 3], md: "The same table appears twice: `e` is the employee row, `m` is the manager row it points to." },
        { lines: [1, 1], md: "LEFT keeps Mira, who has no manager (`manager_id` is NULL)." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Filtering the right table in WHERE after a LEFT JOIN",
      wrong: { lang: "sql", code: "FROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.amount >= 40" },
      right: { lang: "sql", code: "FROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\n                  AND o.amount >= 40" },
      why: "Unmatched rows have `o.amount = NULL`, and `NULL >= 40` is not true, so `WHERE` removes them. Put conditions on the right table in `ON` when unmatched left rows must stay.",
    },
    {
      title: "Counting with COUNT(*) after an outer join",
      wrong: { lang: "sql", code: "SELECT c.name, COUNT(*) FROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.name;" },
      right: { lang: "sql", code: "SELECT c.name, COUNT(o.order_id) FROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.name;" },
      why: "`COUNT(*)` counts the NULL-filled row, so a customer with no orders gets 1. Count a column from the right table.",
    },
    {
      title: "Joining two one-to-many tables at once",
      wrong: { md: "Joining customers to orders **and** to support tickets, then `SUM(o.amount)`: each order is repeated once per ticket." },
      right: { md: "Aggregate each child table first (in a CTE or subquery) and join the one-row-per-customer results." },
      why: "Join cardinality multiplies: 2 orders × 3 tickets = 6 rows per customer, inflating sums and counts.",
    },
  ],
  whenToUse: [
    "INNER JOIN when only rows with a partner matter (orders with their customer).",
    "LEFT JOIN when every row of the main table must appear, including those with no match (customers and their order count).",
    "FULL OUTER JOIN for reconciliation between two sources.",
    "CROSS JOIN to generate every combination on purpose (dates × stores); self join for hierarchies and pairs.",
  ],
  whenNotToUse: [
    "To test only whether a match exists: `EXISTS` / `NOT EXISTS` never multiplies rows.",
    "CROSS JOIN by accident: a missing `ON` on large tables produces rows × rows.",
  ],
  interview: [
    { q: "What is the difference between INNER JOIN and LEFT JOIN?", a: "INNER JOIN returns only matched pairs. LEFT JOIN returns those pairs plus every left row that had no match, with NULLs in the right table's columns.", level: "Beginner" },
    { q: "How do you find customers who have never ordered?", a: "Either `LEFT JOIN orders o ON … WHERE o.order_id IS NULL` (test a right-side column that is never NULL when matched, such as its primary key) or `WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)`. Avoid `NOT IN` when the subquery column can be NULL.", level: "Beginner" },
    { q: "Why does a LEFT JOIN sometimes behave like an INNER JOIN?", a: "A `WHERE` condition on a right-table column rejects the NULL-filled rows of unmatched left rows. Move that condition into the `ON` clause.", level: "Intermediate" },
    { q: "Why did my SUM double after adding a join?", a: "The new join is one-to-many, so each original row is repeated once per match. Aggregate the child table before joining, or join on a key that is unique on that side.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:inner-join", label: "Theory note: INNER JOIN", href: "/notes/inner-join" },
    { entryId: "note:left-join", label: "Theory note: LEFT JOIN", href: "/notes/left-join" },
    { entryId: "note:full-outer-join", label: "Theory note: FULL OUTER JOIN", href: "/notes/full-outer-join" },
    { entryId: "note:self-join", label: "Theory note: SELF JOIN", href: "/notes/self-join" },
    { entryId: "note:join-cardinality", label: "Theory note: join cardinality", href: "/notes/join-cardinality" },
    { entryId: "map:joins", label: "Mind map: joins", href: "/mindmaps/joins" },
    { entryId: "day:d041", label: "Daily lesson: LEFT, RIGHT and FULL joins", href: "/daily/day/41" },
  ],
  practice: [
    { kind: "sql-question", ref: "q25-customers-and-order-count", href: "/questions/q25-customers-and-order-count", label: "Q25 Customers and order count" },
    { kind: "sql-question", ref: "q28-customers-with-no-orders", href: "/questions/q28-customers-with-no-orders", label: "Q28 Customers with no orders" },
    { kind: "sql-question", ref: "q51-customers-and-orders-full-outer-join", href: "/questions/q51-customers-and-orders-full-outer-join", label: "Q51 Customers and orders (FULL OUTER JOIN)" },
    { kind: "sql-question", ref: "q61-employees-without-a-manager", href: "/questions/q61-employees-without-a-manager", label: "Q61 Employees without a manager" },
    { kind: "sql-question", ref: "q71-employee-category-combinations", href: "/questions/q71-employee-category-combinations", label: "Q71 Employee-category combinations (CROSS JOIN)" },
    { kind: "daily", ref: "d040", href: "/daily/day/40", label: "Daily day 40: INNER JOIN" },
  ],
  revision: [
    "INNER = matched only; LEFT/RIGHT = plus unmatched rows of one side; FULL = both sides; CROSS = every combination.",
    "Unmatched side's columns are NULL.",
    "Outer join: right-table conditions go in ON; WHERE on them turns it into an inner join.",
    "COUNT(right.column), not COUNT(*), after a LEFT JOIN.",
    "One-to-many joins multiply rows: aggregate first.",
  ],
  keyTerms: [
    { term: "Join condition", md: "The `ON` predicate that decides which pairs match." },
    { term: "Anti-join", md: "Rows of one table with no match in another (`LEFT JOIN … IS NULL` or `NOT EXISTS`)." },
    { term: "Cardinality", md: "How many rows on one side match a row on the other: one-to-one, one-to-many, many-to-many." },
  ],
  references: ["PostgreSQL 18 documentation: Table Expressions, Joined Tables (7.2.1.1)"],
});
