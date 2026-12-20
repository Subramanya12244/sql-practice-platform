import { defineHandwrittenNote } from "../../../lib/dual/types";

/** The nine employees and reports_to links exactly as in the site's Northwind (public/data/northwind.sql); names keep varchar(50). */
const EMP_SETUP = `CREATE TABLE employees (employee_id int PRIMARY KEY, first_name varchar(50), last_name varchar(50), reports_to int);
INSERT INTO employees VALUES
  (1, 'Nancy', 'Davolio', 2),      (2, 'Andrew', 'Fuller', NULL),    (3, 'Janet', 'Leverling', 2),
  (4, 'Margaret', 'Peacock', 2),   (5, 'Steven', 'Buchanan', 2),     (6, 'Michael', 'Suyama', 5),
  (7, 'Robert', 'King', 5),        (8, 'Laura', 'Callahan', 2),      (9, 'Anne', 'Dodsworth', 5);`;

const EMP_NOTE = "Run in PGlite on a copy of the site's Northwind employees (ids, names, reports_to); the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/ctes/recursive-cte.md (/notes/recursive-cte). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:recursive-cte",
  sourceHash: "6863d5cd9b5b",
  title: "Recursive CTE: repeat until no new rows",
  summary: "WITH RECURSIVE runs an anchor query, then repeatedly runs a recursive term against only the previous round's rows, appending results until a round returns nothing; it walks trees of any depth (org charts, paths) and generates sequences, with depth limits or CYCLE as guards.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HRC", notes: ["TR1 rework: fixed the wrong claim that Nancy (1) has reports_to NULL on the site (northwind.sql:719-722 sets it to 2). (1) EMP_SETUP row 1 is now (1, 'Nancy', 'Davolio', 2). (2) The intermediate text-block caption now says the list matches the site's Northwind, where Nancy (1) reports to Andrew (2). (3) Deleted the callout 'On this site\'s Northwind, Nancy has no manager'. (4) Levels diagram redrawn from re-run values: node e1 dropped; l2 label '1, 3, 4, 8'; desc and caption updated (provenance real kept). (5) Org output: first rows [2 Andrew NULL 1], [1 Nancy 2 2], then 3, 4, 5, 8, 6, 7, 9. (6) Path output: [1, 'Nancy -> Andrew']. (7) CYCLE output: [1, 2, false]. (8) Found beyond HTS2: the reports-of-5 walkthrough said 'For manager 2 the same query returns 3 to 9'; with Nancy under Andrew it returns 1 and 3 to 9, so it now reads '1 and 3 to 9: Nancy (1) reports to Andrew too'. All other statements, diagram values, walkthrough line numbers and outputs re-checked in PGlite with the whole northwind.sql and the fixed EMP_SETUP: unchanged. Code blocks verbatim. Details in docs/dual-format/qa/tn/TR1_REWORK.md.", "Content: changes-requested [major]. The converter's source issue is wrong: the site's Northwind does NOT have Nancy's reports_to NULL. frontend/public/data/northwind.sql:719-722 ('Org chart (as in the original Northwind)') runs a second UPDATE that sets employee 1 reports_to = 2, after the :169-176 UPDATE the converter read. Loading the full northwind.sql in PGlite gives reports_to(1) = 2, so the printed iteration list (anchor 2; then 1, 3, 4, 5, 8; then 6, 7, 9) is correct for this site. The note contradicts it in a callout, a provenance-real diagram and three example outputs labelled as a copy of the site's employees. Major because the fix changes the setup, three executed outputs and redraws a diagram.", "1. EMP_SETUP (recursive-cte.ts:6) | (1, 'Nancy', 'Davolio', NULL) | (1, 'Nancy', 'Davolio', 2) ; and the comment at :3 then becomes true.", "2. intermediate / text block caption (:146) | The printed note's visual explanation (classic Northwind, where Nancy, id 1, reports to Andrew). | The printed note's visual explanation; it matches the site's Northwind, where Nancy (1) reports to Andrew (2).", "3. intermediate / callout 'On this site's Northwind, Nancy has no manager' (:149-153) | whole callout | delete it.", "4. intermediate / diagram 'Levels found by the org query' (:155-175) | nodes e1 '1 Nancy' level 1 and l2 '3, 4, 8'; desc 'Level 1, the anchor rows with no manager: Nancy (1) and Andrew (2). Level 2, found in iteration 1, reports to Andrew: 3, 4, 5 and 8.'; caption '...; Nancy has no reports.' | drop node e1; l2 label '1, 3, 4, 8'; desc 'Level 1, the anchor row with no manager: Andrew (2). Level 2, found in iteration 1, reports to Andrew: 1, 3, 4, 5 and 8.'; caption 'Levels are the real output of the next example.'", "5. intermediate / example 'Org chart from the top down' output (:199-203) | first rows [1 Nancy Davolio NULL 1], [2 Andrew Fuller NULL 1] | [\"2\",\"Andrew\",\"Fuller\",null,\"1\"], [\"1\",\"Nancy\",\"Davolio\",\"2\",\"2\"], then 3, 4, 5, 8 (level 2) and 6, 7, 9 (level 3) unchanged (run in PGlite on the full site northwind.sql).", "6. advanced / example 'Full management path' output (:268) | [\"1\", \"Nancy\"] | [\"1\", \"Nancy -> Andrew\"] (other 8 rows unchanged).", "7. advanced / example 'Cycle protection with CYCLE' output (:326) | [\"1\", null, \"false\"] | [\"1\", \"2\", \"false\"] (other rows unchanged).", "Verified and fine: count-to-5, reports-of-5 (6, 7, 9), varchar/text error message, both recursive-term errors, the made-up 3-row loop really sets is_cycle = true on the 4th row, January-2024 calendar outputNote (site orders span 1996-01-01..1998-12-28). All 8 printed blocks verbatim.", "Visual: changes-requested, only because the provenance-real diagram (item 4) must be redrawn; static/PDF/DOM evidence otherwise clean (0 broken/long/crowded; 0 PDF issues; DOM bad: []). Limitation: no screenshots by rule.", "Content: passed (HRC, whole-note review after TR1 rework). Read side by side with content/notes/ctes/recursive-cte.md: all 15 printed headings taught (Quick revision verbatim as takeaways), all 8 printed code blocks verbatim (checked programmatically). In PGlite 18.6 with the WHOLE public/data/northwind.sql loaded: site employees match EMP_SETUP exactly (Nancy reports_to 2, only Andrew NULL, Andrew 'Vice President, Sales'); all 7 pglite outputs equal a fresh run on their setup, and the 4 EMP_SETUP examples also equal a run on the site data. Levels diagram (provenance real) equals a real per-iteration run: 0 -> 2; 1 -> 1,3,4,5,8; 2 -> 6,7,9; edges point manager -> reports. Reports-of-2 = 1,3..9 (TR1 walkthrough fix true). Three quoted error messages reproduced verbatim. Site orders 1996-01-01..1998-12-28, 0 rows in 2024 (outputNote true). Walkthrough/annotation line numbers all re-counted. Recursion semantics checked: count-to-5 and calendar terminate by WHERE; CYCLE marks the repeated row and stops; on the 3-row loop UNION alone stops (3 rows) but UNION with a level column does not dedupe (only the depth limit stops it), so 'prevents some cycles' is accurate; SEARCH BREADTH FIRST runs. No defects.", "Visual: passed (HRC, text evidence only). Static TN_LABEL=recursive-cte-hrc: 2 diagrams, 0 broken, 0 long lines, 0 crowded (levels diagram 4 nodes). PDF: 12 pages, 12 sections, 0 missing headings/code lines, 0 out-of-page, 0 overlaps, 0 blank. Lead's DOM scan recursive-cte-rework-visual-{desktop,mobile}.json: bad [], overflow 0, 2 SVGs not empty, 0 clipped/overlaps, no heading skips, 0 contrast, 0 console errors, light and dark. Limitation: no screenshots by rule; pixel label fit of the redrawn diagram is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: feed each round into the next",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Recursive CTE",
          md: "`WITH RECURSIVE name AS (anchor UNION [ALL] recursive_term)`, where the **recursive term references `name`**. Each round's output feeds the next; execution **stops when the recursive term returns no rows**.",
        },
        {
          type: "compare",
          left: { title: "Self-joins", tone: "warning", blocks: [{ type: "prose", md: "Reach a **fixed** number of levels: one join per level." }] },
          right: { title: "Recursion", tone: "result", blocks: [{ type: "prose", md: "Handles **any depth**: management chains, all reports under a manager, number sequences, date gaps." }] },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: the working table loop",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Anchor, then loop on new rows",
            desc: "The anchor query runs once; its rows go into the result and form the first working table. The recursive term runs against the working table only. If it returns rows, they are appended to the result and become the new working table, and the loop repeats. When it returns zero rows, recursion stops and the result is returned.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "anchor", label: "1. run anchor", sub: "starting rows", tone: "definition" },
              { id: "wt", label: "working table", sub: "last round's rows only", shape: "db" },
              { id: "rec", label: "2. recursive term", sub: "joins working table" },
              { id: "any", label: "new rows?", shape: "diamond" },
              { id: "append", label: "3. append to result", sub: "= next working table" },
              { id: "stop", label: "4. stop", sub: "return all rows", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "anchor", to: "wt" },
              { from: "wt", to: "rec" },
              { from: "rec", to: "any" },
              { from: "any", to: "append", label: "yes" },
              { from: "append", to: "wt", label: "repeat", style: "dashed" },
              { from: "any", to: "stop", label: "zero rows" },
            ],
          },
        },
        {
          type: "margin",
          tone: "highlight",
          md: "The recursive term sees **only the previous iteration's rows**, never the whole result so far.",
        },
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
          code: `WITH RECURSIVE cte_name (col1, col2, depth) AS (
    SELECT ...                      -- anchor: starting rows
    UNION ALL
    SELECT ...                      -- recursive term
    FROM source_table t
    JOIN cte_name c ON t.parent_id = c.id
)
SELECT * FROM cte_name;`,
          annotations: [
            { line: 1, note: "`RECURSIVE` is required in PostgreSQL." },
            { line: 3, note: "`UNION ALL` keeps every row; `UNION` drops repeats each round." },
            { line: 6, note: "The self-reference: join children to the rows found in the last round." },
          ],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple example: count to five",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Generate numbers 1 to 5",
            lang: "sql",
            code: `WITH RECURSIVE nums (n) AS (
    SELECT 1
    UNION ALL
    SELECT n + 1 FROM nums WHERE n < 5
)
SELECT n FROM nums;`,
            run: "pglite",
            output: { kind: "table", columns: ["n"], rows: [["1"], ["2"], ["3"], ["4"], ["5"]] },
            walkthrough: [
              { lines: [2, 2], md: "Anchor: the single row 1." },
              { lines: [4, 4], md: "Each round adds 1 to the last row. At n = 5 the `WHERE` returns no row, so recursion stops." },
            ],
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: walk the org chart down",
      kicker: "5",
      covers: ["Intermediate examples", "Visual explanation"],
      blocks: [
        {
          type: "code",
          lang: "text",
          code: `Iteration 0 (anchor):  2 (VP, reports_to NULL)
Iteration 1:           1, 3, 4, 5, 8   (reports_to = 2)
Iteration 2:           6, 7, 9         (reports_to = 5)
Iteration 3:           (no rows) -> stop`,
          caption: "The printed note's visual explanation; it matches the site's Northwind, where Nancy (1) reports to Andrew (2).",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Levels found by the org query",
            desc: "Level 1, the anchor row with no manager: Andrew (2). Level 2, found in iteration 1, reports to Andrew: 1, 3, 4, 5 and 8. Level 3, found in iteration 2, reports to Steven (5): 6, 7 and 9. Iteration 3 finds no rows.",
            provenance: "real",
            direction: "down",
            nodes: [
              { id: "e2", label: "2 Andrew", sub: "level 1", tone: "definition" },
              { id: "l2", label: "1, 3, 4, 8", sub: "level 2" },
              { id: "e5", label: "5 Steven", sub: "level 2" },
              { id: "l3", label: "6, 7, 9", sub: "level 3", tone: "result" },
            ],
            edges: [
              { from: "e2", to: "l2", label: "iteration 1" },
              { from: "e2", to: "e5", label: "iteration 1" },
              { from: "e5", to: "l3", label: "iteration 2" },
            ],
            caption: "Levels are the real output of the next example.",
          },
        },
        {
          type: "example",
          example: {
            title: "Org chart from the top down, with level",
            lang: "sql",
            setup: EMP_SETUP,
            code: `WITH RECURSIVE org AS (
    SELECT employee_id, first_name, last_name, reports_to, 1 AS level
    FROM employees
    WHERE reports_to IS NULL
    UNION ALL
    SELECT e.employee_id, e.first_name, e.last_name, e.reports_to, o.level + 1
    FROM employees e
    JOIN org o ON e.reports_to = o.employee_id
)
SELECT employee_id, first_name, last_name, reports_to, level
FROM org
ORDER BY level, employee_id;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["employee_id", "first_name", "last_name", "reports_to", "level"],
              rows: [
                ["2", "Andrew", "Fuller", null, "1"],
                ["1", "Nancy", "Davolio", "2", "2"],
                ["3", "Janet", "Leverling", "2", "2"], ["4", "Margaret", "Peacock", "2", "2"], ["5", "Steven", "Buchanan", "2", "2"], ["8", "Laura", "Callahan", "2", "2"],
                ["6", "Michael", "Suyama", "5", "3"], ["7", "Robert", "King", "5", "3"], ["9", "Anne", "Dodsworth", "5", "3"],
              ],
            },
            walkthrough: [
              { lines: [2, 4], md: "Anchor: everyone with no manager, at level 1." },
              { lines: [6, 8], md: "Recursive term: employees whose manager was found in the last round, one level deeper." },
              { lines: [12, 12], md: "The CTE's output order is not guaranteed: sort in the outer query." },
            ],
            outputNote: EMP_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "All direct and indirect reports of employee 5",
            lang: "sql",
            setup: EMP_SETUP,
            code: `WITH RECURSIVE reports AS (
    SELECT employee_id, reports_to FROM employees WHERE reports_to = 5
    UNION ALL
    SELECT e.employee_id, e.reports_to
    FROM employees e
    JOIN reports r ON e.reports_to = r.employee_id
)
SELECT employee_id FROM reports ORDER BY employee_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_id"], rows: [["6"], ["7"], ["9"]] },
            walkthrough: [
              { lines: [2, 2], md: "Anchor on the manager's **direct reports**: 6, 7, 9." },
              { lines: [4, 6], md: "Nobody reports to 6, 7 or 9, so the second round is empty and recursion stops. For manager 2 the same query returns 1 and 3 to 9: Nancy (1) reports to Andrew too." },
            ],
            outputNote: EMP_NOTE,
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: paths upward, calendars, cycles",
      kicker: "6",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Full management path, walking upward",
            lang: "sql",
            setup: EMP_SETUP,
            code: `WITH RECURSIVE chain AS (
    SELECT employee_id AS start_id, employee_id, reports_to,
           first_name::text AS path
    FROM employees
    UNION ALL
    SELECT c.start_id, m.employee_id, m.reports_to,
           c.path || ' -> ' || m.first_name
    FROM chain c
    JOIN employees m ON m.employee_id = c.reports_to
)
SELECT start_id, path
FROM chain
WHERE reports_to IS NULL
ORDER BY start_id;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["start_id", "path"],
              rows: [["1", "Nancy -> Andrew"], ["2", "Andrew"], ["3", "Janet -> Andrew"], ["4", "Margaret -> Andrew"], ["5", "Steven -> Andrew"], ["6", "Michael -> Steven -> Andrew"], ["7", "Robert -> Steven -> Andrew"], ["8", "Laura -> Andrew"], ["9", "Anne -> Steven -> Andrew"]],
            },
            walkthrough: [
              { lines: [3, 3], md: "`::text` in the anchor: without it PostgreSQL fails with `recursive query \"chain\" column 4 has type character varying(50) in non-recursive term but type character varying overall` (checked in PGlite)." },
              { lines: [9, 9], md: "Join **upward**: the next row is the current row's manager. `start_id` remembers where the walk began." },
              { lines: [13, 13], md: "Keep only the row that reached the top: the complete path." },
            ],
            outputNote: EMP_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Fill missing days, then count orders per day",
            lang: "sql",
            setup: `CREATE TABLE orders (order_id int, order_date date);
INSERT INTO orders VALUES (1, '2024-01-02'), (2, '2024-01-02'), (3, '2024-01-05'), (4, '2024-01-08'), (5, '2024-01-09'), (6, '2024-01-09'), (7, '2024-01-09');`,
            code: `WITH RECURSIVE days AS (
    SELECT DATE '2024-01-01' AS d
    UNION ALL
    SELECT d + 1 FROM days WHERE d < DATE '2024-01-31'
)
SELECT d, COUNT(o.order_id) AS n_orders
FROM days
LEFT JOIN orders o ON o.order_date = d
GROUP BY d
ORDER BY d
LIMIT 10;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["d", "n_orders"],
              rows: [["2024-01-01", "0"], ["2024-01-02", "2"], ["2024-01-03", "0"], ["2024-01-04", "0"], ["2024-01-05", "1"], ["2024-01-06", "0"], ["2024-01-07", "0"], ["2024-01-08", "1"], ["2024-01-09", "3"], ["2024-01-10", "0"]],
            },
            walkthrough: [
              { lines: [1, 5], md: "One row per day of January 2024, whether or not it had orders." },
              { lines: [8, 8], md: "`LEFT JOIN` keeps empty days; `COUNT(o.order_id)` gives them 0, exposing the gaps." },
            ],
            outputNote: "Run in PGlite on 7 made-up January 2024 orders. The site's Northwind orders are from 1996 to 1998, so there every day would show 0.",
          },
        },
        {
          type: "example",
          example: {
            title: "Cycle protection with CYCLE (PostgreSQL 14+)",
            lang: "sql",
            setup: EMP_SETUP,
            code: `WITH RECURSIVE org AS (
    SELECT employee_id, reports_to FROM employees WHERE reports_to IS NULL
    UNION ALL
    SELECT e.employee_id, e.reports_to
    FROM employees e JOIN org o ON e.reports_to = o.employee_id
) CYCLE employee_id SET is_cycle USING visited
SELECT employee_id, reports_to, is_cycle FROM org ORDER BY employee_id;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["employee_id", "reports_to", "is_cycle"],
              rows: [["1", "2", "false"], ["2", null, "false"], ["3", "2", "false"], ["4", "2", "false"], ["5", "2", "false"], ["6", "5", "false"], ["7", "5", "false"], ["8", "2", "false"], ["9", "5", "false"]],
            },
            walkthrough: [
              { lines: [6, 6], md: "`CYCLE` tracks visited `employee_id`s in `visited` and sets `is_cycle` when one repeats; that row is not expanded further." },
              { lines: [7, 7], md: "The org chart is a tree, so no row is a cycle here." },
            ],
            outputNote: EMP_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "What CYCLE does on cyclic data",
            lang: "sql",
            setup: `CREATE TABLE employees (employee_id int, reports_to int);
INSERT INTO employees VALUES (1, 2), (2, 3), (3, 1);`,
            code: `WITH RECURSIVE up AS (
    SELECT employee_id, reports_to FROM employees WHERE employee_id = 1
    UNION ALL
    SELECT e.employee_id, e.reports_to
    FROM employees e JOIN up u ON e.employee_id = u.reports_to
) CYCLE employee_id SET is_cycle USING visited
SELECT employee_id, reports_to, is_cycle FROM up;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "reports_to", "is_cycle"], rows: [["1", "2", "false"], ["2", "3", "false"], ["3", "1", "false"], ["1", "2", "true"]] },
            walkthrough: [
              { lines: [5, 5], md: "Walk upward 1 → 2 → 3 → 1: a loop with no top." },
              { lines: [6, 6], md: "When 1 comes round again it is marked `is_cycle = true` and not followed: without `CYCLE` this query would never stop." },
            ],
            outputNote: "Run in PGlite on a made-up 3-row loop (not in the printed note), to show the guard firing.",
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "7",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "bullets",
          style: "dot",
          items: [
            "The keyword **`RECURSIVE` is required** in PostgreSQL; SQL Server omits it.",
            "PostgreSQL **14+** supports `SEARCH DEPTH FIRST / BREADTH FIRST BY` and `CYCLE ... SET ... USING`.",
            "For simple number or date ranges, **`generate_series()`** is shorter and faster than a recursive CTE.",
          ],
        },
        {
          type: "comparison",
          title: "Where recursion shows up",
          rowHeader: "Shape",
          columns: [{ title: "Examples" }],
          rows: [
            { label: "Trees", cells: ["Org charts, category trees, bill of materials"] },
            { label: "Graphs", cells: ["Reachability: routes, referrals"] },
            { label: "Calendars", cells: ["Generate every day to expose gaps in data"] },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "8",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets",
          style: "cross",
          items: [
            "**No termination condition**: infinite recursion on cyclic data or counters.",
            "**`UNION` when you need duplicates**, or **`UNION ALL` on cyclic graphs** without a guard.",
            "**Column type mismatch** between anchor and recursive term (e.g. `varchar` vs `text` in a path): **cast in the anchor** (section 6).",
            "Referencing the CTE **more than once** in the recursive term (`recursive reference to query \"r\" must not appear more than once`) or **inside an aggregate** (`aggregate functions are not allowed in a recursive query's recursive term`). Both checked in PGlite.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "9",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Each iteration is a **join against the working table**: index the parent key (`reports_to`).",
            "Add a **depth limit** (`WHERE level < 20`) as a safety net.",
            "**`UNION`** (not `ALL`) removes duplicates each round: it prevents some cycles but costs extra work.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "10",
      covers: [
        "Interview questions",
        "What are the two parts of a recursive CTE?",
        "When does recursion stop?",
        "How do you prevent infinite loops?",
        "How would you find every employee under a given manager?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "The two parts of a recursive CTE?", md: "An **anchor** query giving the starting rows and a **recursive term** that references the CTE, joined with `UNION` or `UNION ALL`." },
            { title: "When does recursion stop?", md: "When the recursive term returns **no new rows**." },
            { title: "How do you prevent infinite loops?", md: "A **depth limit**, tracking **visited ids** in an array, `UNION` to drop repeats, or the PostgreSQL 14+ **`CYCLE`** clause." },
            { title: "Every employee under a given manager?", md: "Anchor on the manager's **direct reports**, then repeatedly join `employees.reports_to` to the CTE's `employee_id` (section 5)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`WITH RECURSIVE` = anchor `UNION ALL` recursive term.",
    "Recursive term sees only the previous iteration's rows.",
    "Stops when no new rows are produced.",
    "Guard against cycles: depth limit, `CYCLE`, or visited array.",
    "Cast text columns in the anchor to avoid type errors.",
    "Prefer `generate_series()` for plain ranges in PostgreSQL.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
