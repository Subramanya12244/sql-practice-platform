import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/patterns/hierarchical-queries.md (/patterns/hierarchical-queries). Converter TP2. */
const EMP =
  "DROP TABLE IF EXISTS employees CASCADE;\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name varchar(50), last_name varchar(50), reports_to int);\nINSERT INTO employees VALUES\n  (1, 'Nancy', 'Davolio', 2), (2, 'Andrew', 'Fuller', NULL), (3, 'Janet', 'Leverling', 2),\n  (4, 'Margaret', 'Peacock', 2), (5, 'Steven', 'Buchanan', 2), (6, 'Michael', 'Suyama', 5),\n  (7, 'Robert', 'King', 5), (8, 'Laura', 'Callahan', 2), (9, 'Anne', 'Dodsworth', 5);";
const LOOP =
  "DROP TABLE IF EXISTS employees CASCADE;\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name varchar(50), reports_to int);\nINSERT INTO employees VALUES\n  (1, 'Nancy', 2), (2, 'Andrew', 9), (3, 'Janet', 2), (4, 'Margaret', 2), (5, 'Steven', 2),\n  (6, 'Michael', 5), (7, 'Robert', 5), (8, 'Laura', 2), (9, 'Anne', 5);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:hierarchical-queries",
  sourceHash: "2c3e1c57b769",
  title: "Hierarchical queries",
  summary: "How WITH RECURSIVE walks an org chart of any depth: an anchor plus a recursive join that tracks level and path, listing all descendants or all ancestors, and how CYCLE or a depth guard stops loops on bad data.",
  author: "TP2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX9", notes: ["lead: fixed quoted error text (column 5) per HTP2 [minor].", "Content: changes-requested [minor]. Read side by side with patterns/hierarchical-queries.md; 4/4 printed code verbatim; all brief items present (problem, WITH RECURSIVE PostgreSQL, the 9 employees checked against northwind.sql after the 719-722 UPDATE, gate-run outputs, anchor/recursive logic, real org-chart and iteration diagrams, performance, mistakes, added CYCLE-on-loop example with depth-guard note, self join vs recursive). Whole-site re-run in PGlite: only Fuller (2) has NULL reports_to, Nancy reports to 2; solution returns the same 9 rows; levels 1/5/3 and step 3 empty, so both provenance-real diagrams are right; descendants of 2 = 8 rows; ancestors of 9 = 9, 5, 2; missing RECURSIVE gives `relation \"org\" does not exist`. Recursive termination (empty step, CYCLE, depth guard) is taught; the unordered CYCLE output is labelled.", "[minor] mistakes / bullets item 2 | wrong: \"… fails with \\\"column 4 has type character varying(50) in non-recursive term but type character varying overall\\\".\" | right: \"… fails with \\\"recursive query \\\"org\\\" column 5 has type character varying(50) in non-recursive term but type character varying overall\\\".\" (PGlite 0.5.10 on the whole data, printed solution without `::text`: `path` is column 5, after employee_id, first_name, reports_to, level.)", "Visual: passed. Static 0 broken/long/crowded (9-node org chart under the 12-node limit); PDF 9 pages, 0 missing headings or code lines, 0 out-of-page/overlap/blank; DOM scan 390/1280 light/dark clean. Org-chart edges run manager to report (accepted convention, caption says so); iteration diagram edges follow the recursion. Limitation: no screenshot, so the 9-node chart layout at 390 px is judged from spec and DOM text only.","HX9 re-check: passed. Diff vs pre-fix copy shows only the mistakes error quote and the review block; text matches HTP2 right-text. Reproduced in PGlite 0.5.10 on whole northwind.sql: recursive query \"org\" column 5 has type character varying(50) in non-recursive term but type character varying overall. Lead evidence clean; gate 64/64."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: a tree of unknown depth",
      kicker: "1",
      layout: "two-col",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Problem",
          md: "Walk a hierarchy of **unknown depth**: list every employee with their level in the org chart and the full reporting chain, or find everyone under a given manager. A self join follows one level; `WITH RECURSIVE` follows all of them.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Northwind org chart",
            provenance: "real",
            direction: "down",
            desc: "The site's employees after the reports_to UPDATE in northwind.sql: Andrew Fuller (2) has no manager; Nancy, Janet, Margaret, Steven and Laura report to him; Michael, Robert and Anne report to Steven (5). Three levels.",
            nodes: [
              { id: "a", label: "2 Andrew", sub: "level 1", tone: "definition" },
              { id: "n", label: "1 Nancy", sub: "level 2" },
              { id: "j", label: "3 Janet", sub: "level 2" },
              { id: "m", label: "4 Margaret", sub: "level 2" },
              { id: "s", label: "5 Steven", sub: "level 2" },
              { id: "l", label: "8 Laura", sub: "level 2" },
              { id: "mi", label: "6 Michael", sub: "level 3" },
              { id: "r", label: "7 Robert", sub: "level 3" },
              { id: "an", label: "9 Anne", sub: "level 3" },
            ],
            edges: [
              { from: "a", to: "n" },
              { from: "a", to: "j" },
              { from: "a", to: "m" },
              { from: "a", to: "s" },
              { from: "a", to: "l" },
              { from: "s", to: "mi" },
              { from: "s", to: "r" },
              { from: "s", to: "an" },
            ],
            caption: "Each arrow runs from a manager to an employee whose `reports_to` holds that manager's id. Levels from the solution's PGlite run on the whole site data (only Fuller has a NULL `reports_to`).",
          },
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "Org charts, category trees, bill of materials, folder structures.",
            "Any question that needs **\"all levels\"**, not just the direct parent.",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: level and path with WITH RECURSIVE",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Every employee with level and reporting path",
            lang: "sql",
            setup: EMP,
            code: "WITH RECURSIVE org AS (\n  SELECT employee_id, first_name, reports_to,\n         1 AS level,\n         first_name::text AS path\n  FROM employees\n  WHERE reports_to IS NULL\n  UNION ALL\n  SELECT e.employee_id, e.first_name, e.reports_to,\n         org.level + 1,\n         org.path || ' > ' || e.first_name\n  FROM employees e\n  JOIN org ON e.reports_to = org.employee_id\n)\nSELECT employee_id, level, path\nFROM org\nORDER BY path;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 6], md: "**Anchor**: the root (no manager), level 1. `::text` so the growing path keeps one type." },
              { lines: [7, 7], md: "`UNION ALL` appends each step's rows." },
              { lines: [8, 12], md: "**Recursive part**: employees whose manager is a row found in the previous step; level + 1, path extended." },
              { lines: [16, 16], md: "Sorting by the path text puts each manager right before their reports." },
            ],
            outputNote: "Printed solution on the nine Northwind employees (same names and `reports_to` as the whole site data, where it returns the same nine rows).",
            output: {
              kind: "table",
              columns: ["employee_id", "level", "path"],
              rows: [
                ["2", "1", "Andrew"],
                ["3", "2", "Andrew > Janet"],
                ["8", "2", "Andrew > Laura"],
                ["4", "2", "Andrew > Margaret"],
                ["1", "2", "Andrew > Nancy"],
                ["5", "2", "Andrew > Steven"],
                ["9", "3", "Andrew > Steven > Anne"],
                ["6", "3", "Andrew > Steven > Michael"],
                ["7", "3", "Andrew > Steven > Robert"],
              ],
            },
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: down, up, and cycle-safe",
      kicker: "3",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "example",
          example: {
            title: "All descendants of employee 2",
            lang: "sql",
            setup: EMP,
            code: "WITH RECURSIVE reports AS (\n  SELECT employee_id, first_name FROM employees WHERE reports_to = 2\n  UNION ALL\n  SELECT e.employee_id, e.first_name\n  FROM employees e\n  JOIN reports r ON e.reports_to = r.employee_id\n)\nSELECT * FROM reports ORDER BY employee_id;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "Anchor = the **direct reports**, so the manager himself is excluded." },
              { lines: [4, 6], md: "Then their reports, and so on down." },
            ],
            output: {
              kind: "table",
              columns: ["employee_id", "first_name"],
              rows: [["1", "Nancy"], ["3", "Janet"], ["4", "Margaret"], ["5", "Steven"], ["6", "Michael"], ["7", "Robert"], ["8", "Laura"], ["9", "Anne"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "All ancestors of employee 9",
            lang: "sql",
            setup: EMP,
            code: "WITH RECURSIVE chain AS (\n  SELECT employee_id, first_name, reports_to, 0 AS steps_up\n  FROM employees WHERE employee_id = 9\n  UNION ALL\n  SELECT m.employee_id, m.first_name, m.reports_to, c.steps_up + 1\n  FROM employees m\n  JOIN chain c ON m.employee_id = c.reports_to\n)\nSELECT * FROM chain ORDER BY steps_up;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 3], md: "Start at the employee (0 steps up)." },
              { lines: [7, 7], md: "Reversed join: find the row whose id is my `reports_to`. It stops at Andrew, whose `reports_to` is NULL." },
            ],
            output: {
              kind: "table",
              columns: ["employee_id", "first_name", "reports_to", "steps_up"],
              rows: [["9", "Anne", "5", "0"], ["5", "Steven", "2", "1"], ["2", "Andrew", null, "2"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Cycle protection with CYCLE (PostgreSQL 14+)",
            lang: "sql",
            setup: EMP,
            code: "WITH RECURSIVE org AS (\n  SELECT employee_id, reports_to FROM employees WHERE reports_to IS NULL\n  UNION ALL\n  SELECT e.employee_id, e.reports_to\n  FROM employees e JOIN org ON e.reports_to = org.employee_id\n) CYCLE employee_id SET is_cycle USING visited\nSELECT employee_id, reports_to, is_cycle FROM org;",
            run: "pglite",
            walkthrough: [
              { lines: [6, 6], md: "`CYCLE` tracks the visited `employee_id`s per path in `visited` and sets `is_cycle` when one repeats; that row is not expanded further." },
            ],
            outputNote: "Printed query on the clean org chart: no cycle, so every `is_cycle` is false. No `ORDER BY`, so the row order is not fixed.",
            output: {
              kind: "table",
              columns: ["employee_id", "reports_to", "is_cycle"],
              rows: [
                ["2", null, "false"],
                ["1", "2", "false"],
                ["3", "2", "false"],
                ["4", "2", "false"],
                ["5", "2", "false"],
                ["8", "2", "false"],
                ["6", "5", "false"],
                ["7", "5", "false"],
                ["9", "5", "false"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Bad data with a loop: CYCLE stops it",
            lang: "sql",
            setup: LOOP,
            code: "WITH RECURSIVE org AS (\n  SELECT employee_id, reports_to, 1 AS depth FROM employees WHERE employee_id = 2\n  UNION ALL\n  SELECT e.employee_id, e.reports_to, org.depth + 1\n  FROM employees e JOIN org ON e.reports_to = org.employee_id\n) CYCLE employee_id SET is_cycle USING visited\nSELECT employee_id, reports_to, depth, is_cycle\nFROM org\nORDER BY depth, employee_id;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "Andrew now reports to Anne (9), so there is no root: start from employee 2 instead." },
              { lines: [6, 6], md: "2 → 5 → 9 → 2: the second visit to 2 is marked `is_cycle` and not followed." },
            ],
            outputNote: "Added example (not in the source): the nine employees with one wrong `reports_to` (2 → 9). Without `CYCLE` (or a depth guard such as `WHERE org.depth < 10`) this query never stops.",
            output: { kind: "table", columns: ["employee_id", "reports_to", "depth", "is_cycle"], rows: [["2", "9", "1", "false"], ["1", "2", "2", "false"], ["3", "2", "2", "false"], ["4", "2", "2", "false"], ["5", "2", "2", "false"], ["8", "2", "2", "false"], ["6", "5", "3", "false"], ["7", "5", "3", "false"], ["9", "5", "3", "false"], ["2", "9", "4", "true"]] },
          },
        },
        {
          type: "margin",
          md: "Self joins handle a **fixed** number of levels; `WITH RECURSIVE` handles any depth. Oracle's `CONNECT BY` does not exist in PostgreSQL.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works and the execution walkthrough",
      kicker: "4",
      layout: "two-col",
      covers: ["How it works", "Execution walkthrough"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Iterations of the solution",
            provenance: "real",
            direction: "down",
            desc: "Anchor returns Andrew (level 1). Step 1 joins employees to it: Nancy, Janet, Margaret, Steven, Laura (level 2). Step 2 joins to those: Michael, Robert, Anne (level 3). Step 3 finds nobody, so the recursion stops and all 9 rows are returned.",
            nodes: [
              { id: "a", label: "Anchor: 1 row", sub: "Andrew, level 1", tone: "definition" },
              { id: "s1", label: "Step 1: 5 rows", sub: "level 2" },
              { id: "s2", label: "Step 2: 3 rows", sub: "level 3" },
              { id: "s3", label: "Step 3: 0 rows", sub: "stop", tone: "warning" },
              { id: "out", label: "UNION ALL: 9 rows", tone: "result" },
            ],
            edges: [
              { from: "a", to: "s1", label: "join previous" },
              { from: "s1", to: "s2", label: "join previous" },
              { from: "s2", to: "s3", label: "join previous" },
              { from: "s3", to: "out", label: "empty: done" },
            ],
            caption: "Each step joins the table only to the rows the **previous** step produced. Row counts per level from the PGlite run of the solution.",
          },
        },
        {
          type: "steps",
          items: [
            { title: "1. Anchor", md: "The employee with no manager (level 1, path \"Andrew\")." },
            { title: "2. Step 1", md: "Employees whose `reports_to` is that employee get level 2." },
            { title: "3. Step 2", md: "Employees reporting to level-2 employees get level 3, with the path extended." },
            { title: "4. Step 3", md: "Finds nobody, so recursion stops and all rows are returned.", tone: "result" },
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
          type: "bullets",
          style: "cross",
          items: [
            "Forgetting `RECURSIVE`. PostgreSQL then reports `relation \"org\" does not exist` for the self-reference (checked in PGlite).",
            "Type mismatch between anchor and recursive parts: without `::text`, the anchor's `varchar(50)` path fails with \"recursive query \"org\" column 5 has type character varying(50) in non-recursive term but type character varying overall\". Cast the anchor to `text`.",
            "No stop condition on cyclic data, which loops forever. Use `CYCLE`, a path array check, or a depth limit.",
            "Using `UNION` instead of `UNION ALL` to hide cycles. It is slower and does not fix wrong data.",
            "`ORDER BY path` is a text sort of names; for strict tree order with duplicate or oddly sorted names, build the path as an array of ids.",
          ],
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
            "Each step is a join with the previous step's rows, so **index the parent column** (`reports_to`).",
            "**Depth**, not table size, sets the number of iterations.",
            "A known, small number of levels? A self join is simpler.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`WITH RECURSIVE` = anchor `UNION ALL` recursive join.",
    "Recursion stops when a step returns no rows.",
    "Track `level` and a `::text` path in the anchor.",
    "Descendants: join `e.reports_to = r.employee_id`; ancestors: `m.employee_id = c.reports_to`.",
    "Guard loops with `CYCLE` or a depth limit.",
    "Index the parent column.",
  ],
});
