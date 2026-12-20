import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Five made-up staff: Ada at the top, Ben and Cleo under Ada, Dev and Eve under Ben. */
const STAFF = `DROP TABLE IF EXISTS sr_staff CASCADE;
CREATE TABLE sr_staff (staff_id int PRIMARY KEY, name text, manager_id int REFERENCES sr_staff (staff_id));
INSERT INTO sr_staff VALUES (1, 'Ada', NULL), (2, 'Ben', 1), (3, 'Cleo', 1), (4, 'Dev', 2), (5, 'Eve', 2);`;
/** Bad data on purpose: Ada -> Cleo -> Ben -> Ada is a loop. */
const LOOP = `DROP TABLE IF EXISTS sr_loop CASCADE;
CREATE TABLE sr_loop (staff_id int PRIMARY KEY, name text, manager_id int);
INSERT INTO sr_loop VALUES (1, 'Ada', 3), (2, 'Ben', 1), (3, 'Cleo', 2), (4, 'Dev', 2);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`, including its later `UPDATE` of `reports_to`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/self-referencing.md (/patterns/self-referencing). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:self-referencing",
  sourceHash: "ed88c3505f63",
  title: "Self-referencing tables",
  summary: "A table that refers to itself (employees.reports_to -> employee_id) is queried by giving it two aliases, one per role, and joining the child's foreign key to the parent's primary key: LEFT JOIN keeps the top of the hierarchy, and a < test keeps each pair once.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX10", notes: ["HX10 re-check: pairs caption tie list matches HTP3 text exactly; diff vs pre-fix shows only that caption line and the review block. Re-ran in PGlite on whole northwind.sql (incl. 719-722): 13 pairs; groups with >1 row by manager/employee_a are Janet 3, Margaret 2, Nancy 4, Michael 2 (Steven 1, Robert 1 are single), so the list is exact; shown rows Janet-Steven, Janet-Margaret, Janet-Laura, Margaret-Laura, ... Robert-Anne(5) match the first 4 and last row. Lead static/pdf/visual desktop+mobile JSON clean. Gate re-run passed.", "lead: fixed pairs caption tie list per HTP3 [minor].", "Content: changes-requested [minor]. alternatives / pairs table caption (self-referencing.ts:236) | Rows with the same manager and `employee_a` (Janet x3, Nancy x4) have no fixed order among themselves. | Rows with the same manager and `employee_a` (Janet x3, Margaret x2, Nancy x4, Michael x2) have no fixed order among themselves. Reason: re-run pair counts per employee_a are Janet 3, Margaret 2, Nancy 4, Steven 1, Michael 2, Robert 1; the shown 4th row (Margaret, Laura) is itself one of a tied pair.", "Everything else re-run and correct: 9-row manager table (only Fuller 2 NULL; Nancy 1 reports to 2); Fuller 5 / Buchanan 3; hired-before rows Nancy and Janet, Suyama = Buchanan 1993-10-17; 13 pairs (10 + 3); ER types match northwind.sql; idx_employees_reports_to exists in pg_indexes; CYCLE example ends the loop.", "Visual: passed. Org chart (provenance real, 9 nodes) matches the re-run reports_to: edges 2->1,3,4,5,8 and 5->6,7,9, manager to report.", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: a row that points at another row",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Self-referencing table",
          md: "A table refers to itself: `employees.reports_to` holds the `employee_id` of each employee's **manager**. Show every employee with the manager's name, count each manager's direct reports, and compare employees with their manager.",
        },
        {
          type: "er",
          tables: [
            {
              name: "employees",
              columns: [
                { name: "employee_id", type: "serial", pk: true },
                { name: "first_name", type: "varchar(50)", notNull: true },
                { name: "last_name", type: "varchar(50)", notNull: true },
                { name: "hire_date", type: "date" },
                { name: "reports_to", type: "integer", fk: { table: "employees", column: "employee_id" } },
              ],
            },
          ],
          relations: [{ from: { table: "employees", column: "reports_to" }, to: { table: "employees", column: "employee_id" }, label: "manager" }],
          caption: "Columns from this site's `northwind.sql` (other columns left out). The foreign key points back into the same table.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Employee and manager**, category and parent category, comment and reply.",
            "**One-level lookups.** For all levels, see the [hierarchical queries](/patterns/hierarchical-queries) pattern.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Employees without a manager](/questions/q61-employees-without-a-manager), [Employees who are managers](/questions/q62-employees-who-are-managers), [Employees reporting to the same manager](/questions/q63-employees-reporting-to-the-same-manager), [Employees having the same job title](/questions/q64-employees-having-the-same-job-title).",
            "Notes: [Self join](/notes/self-join), [LEFT JOIN](/notes/left-join), [INNER JOIN](/notes/inner-join), [NULL handling](/notes/null-handling).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: two aliases, one per role",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT e.employee_id,
       e.first_name || ' ' || e.last_name AS employee,
       m.first_name || ' ' || m.last_name AS manager
FROM employees e
LEFT JOIN employees m ON m.employee_id = e.reports_to
ORDER BY e.employee_id;`,
          caption: "Printed solution: every employee with the manager's name.",
          annotations: [
            { line: 3, note: "`||` with a NULL part gives NULL: no manager, NULL name." },
            { line: 4, note: "`e` plays the **employee**." },
            { line: 5, note: "`m` plays the **manager**: child's `reports_to` = parent's key." },
          ],
        },
        {
          type: "table",
          columns: ["employee_id", "employee", "manager"],
          rows: [["1", "Nancy Davolio", "Andrew Fuller"], ["2", "Andrew Fuller", null], ["3", "Janet Leverling", "Andrew Fuller"], ["4", "Margaret Peacock", "Andrew Fuller"], ["5", "Steven Buchanan", "Andrew Fuller"], ["6", "Michael Suyama", "Steven Buchanan"], ["7", "Robert King", "Steven Buchanan"], ["8", "Laura Callahan", "Andrew Fuller"], ["9", "Anne Dodsworth", "Steven Buchanan"]],
          tone: "result",
          caption: `${NW} Only Fuller (2), the Vice President, has no manager; Nancy (1) reports to Fuller.`,
          highlightRows: [1],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The org chart this site's data gives",
            desc: "Andrew Fuller (2) has reports_to NULL and sits at the top. Five employees report to Fuller: Davolio (1), Leverling (3), Peacock (4), Buchanan (5) and Callahan (8). Three report to Buchanan: Suyama (6), King (7) and Dodsworth (9). Arrows point from manager to direct report.",
            provenance: "real",
            direction: "down",
            nodes: [
              { id: "e2", label: "2 Fuller", sub: "reports_to NULL", tone: "definition" },
              { id: "e1", label: "1 Davolio" },
              { id: "e3", label: "3 Leverling" },
              { id: "e4", label: "4 Peacock" },
              { id: "e5", label: "5 Buchanan", tone: "highlight" },
              { id: "e8", label: "8 Callahan" },
              { id: "e6", label: "6 Suyama" },
              { id: "e7", label: "7 King" },
              { id: "e9", label: "9 Dodsworth" },
            ],
            edges: [
              { from: "e2", to: "e1" },
              { from: "e2", to: "e3" },
              { from: "e2", to: "e4" },
              { from: "e2", to: "e5" },
              { from: "e2", to: "e8" },
              { from: "e5", to: "e6" },
              { from: "e5", to: "e7" },
              { from: "e5", to: "e9" },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works, step by step",
      kicker: "3",
      covers: ["How it works", "Execution walkthrough"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Two aliases",
          md: "Give the same table **two aliases, one per role** (`e` for employee, `m` for manager). Join the **child's foreign key** to the **parent's primary key**. Each alias then behaves like a separate table.",
        },
        {
          type: "steps",
          items: [
            { title: "1. Scan e", md: "`e` scans all 9 employees." },
            { title: "2. Look up m", md: "For each one, `m` is looked up by `m.employee_id = e.reports_to`." },
            { title: "3. Top of the tree", md: "The Vice President has `reports_to` NULL, so `LEFT JOIN` returns NULL for the manager." },
            { title: "4. NULL name", md: "`||` gives NULL when any part is NULL, so the manager column is NULL." },
          ],
        },
        {
          type: "example",
          example: {
            title: "LEFT JOIN keeps the top manager, INNER JOIN drops her",
            lang: "sql",
            setup: STAFF,
            code: `SELECT 'LEFT JOIN' AS join_type, COUNT(*) AS rows_out, COUNT(m.staff_id) AS with_manager
FROM sr_staff e LEFT JOIN sr_staff m ON m.staff_id = e.manager_id
UNION ALL
SELECT 'INNER JOIN', COUNT(*), COUNT(m.staff_id)
FROM sr_staff e JOIN sr_staff m ON m.staff_id = e.manager_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["join_type", "rows_out", "with_manager"], rows: [["LEFT JOIN", "5", "4"], ["INNER JOIN", "4", "4"]] },
            walkthrough: [
              { lines: [2, 2], md: "All 5 staff come out; Ada's manager columns are NULL." },
              { lines: [5, 5], md: "`INNER JOIN` keeps only rows **with a parent**: Ada is gone." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: counts, comparisons, pairs",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT m.employee_id, m.first_name, m.last_name, COUNT(e.employee_id) AS direct_reports
FROM employees m
JOIN employees e ON e.reports_to = m.employee_id
GROUP BY m.employee_id, m.first_name, m.last_name
ORDER BY direct_reports DESC;`,
          caption: "Printed: managers with their number of direct reports. Northwind re-run: **Fuller 5, Buchanan 3** (no other managers).",
          annotations: [{ line: 3, note: "Inner join: employees without reports do not appear." }],
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT e.first_name || ' ' || e.last_name AS employee, e.hire_date,
       m.first_name || ' ' || m.last_name AS manager,  m.hire_date AS manager_hired
FROM employees e
JOIN employees m ON m.employee_id = e.reports_to
WHERE e.hire_date < m.hire_date;`,
          caption: "Printed: employees hired before their manager (compare a row with its parent).",
          annotations: [{ line: 5, note: "Compare a column of the child with the same column of the parent." }],
        },
        {
          type: "table",
          columns: ["employee", "hire_date", "manager", "manager_hired"],
          rows: [["Nancy Davolio", "1992-05-01", "Andrew Fuller", "1992-08-14"], ["Janet Leverling", "1992-04-01", "Andrew Fuller", "1992-08-14"]],
          tone: "result",
          caption: `${NW} No ORDER BY, so the row order is not guaranteed. Michael Suyama was hired the **same day** as Buchanan (1993-10-17), so the strict \`<\` leaves him out.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT a.first_name AS employee_a, b.first_name AS employee_b, a.reports_to AS manager_id
FROM employees a
JOIN employees b ON b.reports_to = a.reports_to
               AND a.employee_id < b.employee_id
ORDER BY manager_id, employee_a;`,
          caption: "Printed: pairs of colleagues with the same manager (`<` keeps each pair once).",
          annotations: [
            { line: 3, note: "Same manager. NULL `reports_to` never matches, so Fuller has no pair." },
            { line: 4, note: "`<`: (Nancy, Janet) but not also (Janet, Nancy), and never (Nancy, Nancy)." },
          ],
        },
        {
          type: "table",
          columns: ["employee_a", "employee_b", "manager_id"],
          rows: [["Janet", "Steven", "2"], ["Janet", "Margaret", "2"], ["Janet", "Laura", "2"], ["Margaret", "Laura", "2"], ["…", "…", "…"], ["Robert", "Anne", "5"]],
          totalRows: 13,
          tone: "result",
          caption: `${NW} 13 pairs: 10 among Fuller's 5 reports and 3 among Buchanan's 3. Rows with the same manager and \`employee_a\` (Janet x3, Margaret x2, Nancy x4, Michael x2) have no fixed order among themselves.`,
        },
        {
          type: "comparison",
          title: "LEFT or INNER",
          rowHeader: "Join",
          columns: [{ title: "Keeps" }, { title: "Use for" }],
          rows: [
            { label: "LEFT JOIN parent", cells: ["the top manager (`reports_to` NULL)", "lists of every employee"], verdict: "good" },
            { label: "INNER JOIN parent", cells: ["only rows with a parent", "counts, comparisons with the parent"], verdict: "neutral" },
            { label: "Recursive CTE (added)", cells: ["every level", "whole chains or trees: see hierarchical queries"], verdict: "neutral" },
          ],
        },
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
          type: "example",
          example: {
            title: "Reversed join: reports instead of the manager",
            lang: "sql",
            setup: STAFF,
            code: `SELECT e.name AS employee,
       m.name AS manager_right,
       string_agg(r.name, ', ' ORDER BY r.name) AS reversed_join_gives
FROM sr_staff e
LEFT JOIN sr_staff m ON m.staff_id = e.manager_id
LEFT JOIN sr_staff r ON r.manager_id = e.staff_id
GROUP BY e.staff_id, e.name, m.name
ORDER BY e.staff_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee", "manager_right", "reversed_join_gives"], rows: [["Ada", null, "Ben, Cleo"], ["Ben", "Ada", "Dev, Eve"], ["Cleo", "Ada", null], ["Dev", "Ben", null], ["Eve", "Ben", null]] },
            walkthrough: [
              { lines: [5, 5], md: "Parent's key = child's `manager_id`: the manager." },
              { lines: [6, 6], md: "Reversed (`r.manager_id = e.staff_id`): the employee's **reports**." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Pairs with <> count every pair twice",
            lang: "sql",
            setup: STAFF,
            code: `SELECT '<>' AS pair_test, COUNT(*) AS pairs
FROM sr_staff a JOIN sr_staff b ON b.manager_id = a.manager_id AND a.staff_id <> b.staff_id
UNION ALL
SELECT '<', COUNT(*)
FROM sr_staff a JOIN sr_staff b ON b.manager_id = a.manager_id AND a.staff_id < b.staff_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["pair_test", "pairs"], rows: [["<>", "4"], ["<", "2"]] },
            walkthrough: [
              { lines: [2, 2], md: "(Ben, Cleo) and (Cleo, Ben), (Dev, Eve) and (Eve, Dev): 4." },
              { lines: [5, 5], md: "`<` keeps each pair once: 2." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Reversing the join** (`m.reports_to = e.employee_id`): lists reports instead of managers.",
            "**`INNER JOIN`** when the top of the hierarchy must appear.",
            "**Pair queries with `<>`** instead of `<`: each pair twice.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Edge case (added): walking up a looped chain stops with CYCLE",
            lang: "sql",
            setup: LOOP,
            code: `WITH RECURSIVE chain AS (
  SELECT staff_id, name, manager_id, 1 AS depth
  FROM sr_loop WHERE staff_id = 4
  UNION ALL
  SELECT s.staff_id, s.name, s.manager_id, c.depth + 1
  FROM sr_loop s
  JOIN chain c ON s.staff_id = c.manager_id
) CYCLE staff_id SET is_cycle USING path
SELECT depth, name, is_cycle
FROM chain
ORDER BY depth;`,
            run: "pglite",
            output: { kind: "table", columns: ["depth", "name", "is_cycle"], rows: [["1", "Dev", false], ["2", "Ben", false], ["3", "Ada", false], ["4", "Cleo", false], ["5", "Ben", true]] },
            walkthrough: [
              { lines: [5, 7], md: "Each step moves to the current row's manager." },
              { lines: [8, 8], md: "`CYCLE` (PostgreSQL 14+) marks the first repeated `staff_id` and stops there; without it this loop never ends." },
            ],
            outputNote: `${SAMPLE} One-level self-joins are never affected by a loop; only recursion over the table is.`,
          },
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "6",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "**Index the self-referencing column** (`reports_to`).",
            "PostgreSQL **does not index foreign-key columns automatically**: the `REFERENCES` clause adds no index.",
            "This site's `northwind.sql` creates `idx_employees_reports_to` explicitly (checked in `pg_indexes`).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Two aliases of one table, one per role: `e` (employee) and `m` (manager).",
    "Join child's foreign key to parent's key: `m.employee_id = e.reports_to`.",
    "`LEFT JOIN` keeps the top (`reports_to` NULL); `INNER JOIN` drops it.",
    "Pairs: `a.id < b.id` keeps each pair once.",
    "One level only; for all levels use a recursive CTE with a cycle guard.",
    "Index `reports_to`; foreign keys are not indexed automatically.",
  ],
});
