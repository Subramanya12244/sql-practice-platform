import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/joins/self-join.md (/notes/self-join). Converter TS4. */
const EMPH = "DROP TABLE IF EXISTS employees CASCADE;\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, title text,\n  hire_date date, reports_to int REFERENCES employees(employee_id));\nINSERT INTO employees VALUES\n  (2, 'Andrew', 'Fuller', 'Vice President, Sales', '1992-08-14', NULL),\n  (1, 'Nancy', 'Davolio', 'Sales Representative', '1992-05-01', 2),\n  (3, 'Janet', 'Leverling', 'Sales Representative', '1992-04-01', 2),\n  (4, 'Margaret', 'Peacock', 'Sales Representative', '1993-05-03', 2),\n  (5, 'Steven', 'Buchanan', 'Sales Manager', '1993-10-17', 2),\n  (6, 'Michael', 'Suyama', 'Sales Representative', '1993-10-17', 5),\n  (7, 'Robert', 'King', 'Sales Representative', '1994-01-02', 5),\n  (8, 'Laura', 'Callahan', 'Inside Sales Coordinator', '1994-03-05', 2),\n  (9, 'Anne', 'Dodsworth', 'Sales Representative', '1994-11-15', 5);";
const CITY = "DROP TABLE IF EXISTS customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, city text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Berlin'), ('AROUT', 'Around the Horn', 'London'),\n  ('BSBEV', 'B''s Beverages', 'London'), ('CONSH', 'Consolidated Holdings', 'London'),\n  ('BOLID', 'Bolido Comidas preparadas', 'Madrid'), ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Madrid');";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:self-join",
  sourceHash: "76e5f43af77b",
  title: "SELF JOIN: a table joined to itself",
  summary: "How a self join reads one table under two aliases to look up managers, count direct reports, find unique pairs with a.id < b.id and compare rows, and when a recursive CTE or LAG/LEAD is the better tool.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX4", notes: ["lead: reversed diagram edges to manager to report, dropped labels, new caption per HTS4 [minor].", "Content: passed. EMPH = the 9 northwind.sql employees (names, titles, hire dates, reports_to after the 719-722 UPDATE); Fuller 5 / Buchanan 3 reports, 13 same-manager pairs (10+3), LIMIT 8 rows, Davolio+Leverling hired before Fuller all re-run on whole data.", "Visual: changes-requested [minor]. how-it-works / diagram 'reports_to points inside the table' (self-join.ts:106-115): every edge points from a later node to an earlier one (d->f, s->b ...), and flow.ts ranks only forward edges, so all 9 nodes land in ONE layer, wrapped into ~3 rows at 390 px, with 6-7 of the 8 identically labelled 'reports_to' edges drawn as back/outside loops or across a node in between; the hierarchy is not visible. | edges as written | edges: [{ from: \"f\", to: \"d\" }, { from: \"f\", to: \"l\" }, { from: \"f\", to: \"p\" }, { from: \"f\", to: \"b\" }, { from: \"f\", to: \"c\" }, { from: \"b\", to: \"s\" }, { from: \"b\", to: \"k\" }, { from: \"b\", to: \"a\" }] (no edge labels; node order unchanged gives layers Fuller / 5 reports / 3 reports), and caption: \"Each arrow runs from a manager to an employee whose `reports_to` holds that manager's id. One self join follows **one** arrow; deeper levels need another join, or `WITH RECURSIVE`.\"", "Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only.", "HX4 re-check: passed. Diff vs pre-fix = 8 edges reversed, labels dropped, caption replaced; all identical to HTS4 requested text. Edges 2->1,3,4,5,8 and 5->6,7,9 match employees.reports_to in whole northwind.sql (PGlite; only Fuller NULL; Nancy 1 -> 2). Node list and desc agree. Lead visual desktop/mobile + static + PDF JSONs clean (bad: [])."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: one table, two aliases",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "A self join is an **ordinary join** where both sides are **the same table under different aliases**: `employees e JOIN employees m ON m.employee_id = e.reports_to`. Use it when rows relate to other rows of the same table, such as an employee and their manager.",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "employees e",
              columns: ["employee_id", "last_name", "reports_to"],
              rows: [
                ["1", "Davolio", "2"],
                ["2", "Fuller", null],
                ["3", "Leverling", "2"],
                ["4", "Peacock", "2"],
                ["5", "Buchanan", "2"],
                ["6", "Suyama", "5"],
                ["7", "King", "5"],
                ["8", "Callahan", "2"],
                ["9", "Dodsworth", "5"],
              ],
              highlightRows: [1],
            },
            {
              type: "table",
              caption: "employees m (same table)",
              columns: ["employee_id", "last_name"],
              rows: [["1", "Davolio"], ["2", "Fuller"], ["3", "Leverling"], ["4", "Peacock"], ["5", "Buchanan"], ["6", "Suyama"], ["7", "King"], ["8", "Callahan"], ["9", "Dodsworth"]],
            },
          ],
          op: "e LEFT JOIN m ON m.employee_id = e.reports_to",
          opLang: "sql",
          output: {
            type: "table",
            caption: "Fuller has no manager: NULL",
            columns: ["employee_id", "last_name", "manager"],
            rows: [
              ["1", "Davolio", "Fuller"],
              ["2", "Fuller", null],
              ["3", "Leverling", "Fuller"],
              ["4", "Peacock", "Fuller"],
              ["5", "Buchanan", "Fuller"],
              ["6", "Suyama", "Buchanan"],
              ["7", "King", "Buchanan"],
              ["8", "Callahan", "Fuller"],
              ["9", "Dodsworth", "Buchanan"],
            ],
            highlightRows: [1],
          },
          caption: "The printed text picture, re-run in PGlite on all nine Northwind employees (the site's data). Each `reports_to` value is looked up in the **same table** under alias `m`. Fuller's `reports_to` is NULL, so only `LEFT JOIN` keeps him.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: aliases are separate inputs",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "reports_to points inside the table",
            provenance: "conceptual",
            direction: "down",
            desc: "The Northwind hierarchy: Davolio, Leverling, Peacock, Buchanan and Callahan report to Fuller; Suyama, King and Dodsworth report to Buchanan. Each arrow is one reports_to value that a self join follows one level.",
            nodes: [
              { id: "f", label: "2 Fuller", sub: "reports_to NULL", tone: "definition" },
              { id: "d", label: "1 Davolio" },
              { id: "l", label: "3 Leverling" },
              { id: "p", label: "4 Peacock" },
              { id: "b", label: "5 Buchanan" },
              { id: "c", label: "8 Callahan" },
              { id: "s", label: "6 Suyama" },
              { id: "k", label: "7 King" },
              { id: "a", label: "9 Dodsworth" },
            ],
            edges: [
              { from: "f", to: "d" },
              { from: "f", to: "l" },
              { from: "f", to: "p" },
              { from: "f", to: "b" },
              { from: "f", to: "c" },
              { from: "b", to: "s" },
              { from: "b", to: "k" },
              { from: "b", to: "a" },
            ],
            caption: "Each arrow runs from a manager to an employee whose `reports_to` holds that manager's id. One self join follows **one** arrow; deeper levels need another join, or `WITH RECURSIVE`.",
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "PostgreSQL treats **each alias as a separate input**; any join type works.",
            "For pairs, `a.id < b.id` keeps **each unordered pair once** and excludes a row pairing with itself.",
            "Why it matters: hierarchies and \"pairs of rows sharing X\" are common interview problems. Key skills: **aliasing** and **removing mirrored pairs**.",
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT a.col, b.col\nFROM table_name a\nJOIN table_name b ON b.parent_id = a.id;\n\n-- unique pairs sharing a value\nSELECT a.id, b.id\nFROM table_name a\nJOIN table_name b ON b.shared_col = a.shared_col AND a.id < b.id;",
          caption: "Syntax, as printed.",
          annotations: [{ line: 3, note: "Parent lookup: `b` is a child of `a`." }, { line: 8, note: "`a.id < b.id`: each pair once, no self-pairs.", tone: "result" }],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples: manager lookups",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Each employee with their manager",
            lang: "sql",
            setup: EMPH,
            code: "SELECT e.employee_id,\n       e.first_name || ' ' || e.last_name AS employee,\n       m.first_name || ' ' || m.last_name AS manager\nFROM employees e\nLEFT JOIN employees m ON m.employee_id = e.reports_to\nORDER BY e.employee_id;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 3], md: "Same columns from two aliases: `e` is the employee, `m` the manager." },
              { lines: [5, 5], md: "`LEFT JOIN` keeps the top manager, whose `reports_to` is NULL." },
            ],
            outputNote: "Source query as printed, run on Northwind's nine employees (the same rows and reports_to values as the site data).",
            output: {
              kind: "table",
              columns: ["employee_id", "employee", "manager"],
              rows: [
                ["1", "Nancy Davolio", "Andrew Fuller"],
                ["2", "Andrew Fuller", null],
                ["3", "Janet Leverling", "Andrew Fuller"],
                ["4", "Margaret Peacock", "Andrew Fuller"],
                ["5", "Steven Buchanan", "Andrew Fuller"],
                ["6", "Michael Suyama", "Steven Buchanan"],
                ["7", "Robert King", "Steven Buchanan"],
                ["8", "Laura Callahan", "Andrew Fuller"],
                ["9", "Anne Dodsworth", "Steven Buchanan"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Employees with no manager",
            lang: "sql",
            setup: EMPH,
            code: "SELECT employee_id, first_name, last_name, title\nFROM employees\nWHERE reports_to IS NULL;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "No join needed: the root of the hierarchy has `reports_to` NULL." }],
            output: { kind: "table", columns: ["employee_id", "first_name", "last_name", "title"], rows: [["2", "Andrew", "Fuller", "Vice President, Sales"]] },
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: counting reports and finding pairs",
      kicker: "4",
      layout: "wide",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Managers and their direct reports",
            lang: "sql",
            setup: EMPH,
            code: "SELECT m.employee_id, m.first_name || ' ' || m.last_name AS manager,\n       COUNT(e.employee_id) AS direct_reports\nFROM employees m\nJOIN employees e ON e.reports_to = m.employee_id\nGROUP BY m.employee_id, manager\nORDER BY direct_reports DESC;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 4], md: "`m` is the manager side; each employee `e` whose `reports_to` points at `m` is one direct report." },
              { lines: [4, 4], md: "Inner join: employees with no reports do not appear." },
            ],
            output: { kind: "table", columns: ["employee_id", "manager", "direct_reports"], rows: [["2", "Andrew Fuller", "5"], ["5", "Steven Buchanan", "3"]] },
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT a.customer_id, b.customer_id, a.city\nFROM customers a\nJOIN customers b ON b.city = a.city AND a.customer_id < b.customer_id\nORDER BY a.city, a.customer_id\nLIMIT 8;",
          caption: "Pairs of customers in the same city (each pair once), as printed. Both output columns are named `customer_id`; alias them (`AS customer_a`) when a tool needs unique names.",
          annotations: [{ line: 3, note: "Same city, and `<` keeps one of (A,B) and (B,A).", tone: "result" }],
        },
        {
          type: "table",
          caption: "The pairs query on six sample customers (run in PGlite, with the two columns aliased so both show)",
          columns: ["customer_a", "customer_b", "city"],
          rows: [["AROUT", "BSBEV", "London"], ["AROUT", "CONSH", "London"], ["BSBEV", "CONSH", "London"], ["BOLID", "FISSA", "Madrid"]],
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: three aliases and row-to-row comparisons",
      kicker: "5",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Colleagues with the same manager, and the manager's name",
            lang: "sql",
            setup: EMPH,
            code: "SELECT m.last_name AS manager, a.last_name AS employee_1, b.last_name AS employee_2\nFROM employees a\nJOIN employees b ON b.reports_to = a.reports_to AND a.employee_id < b.employee_id\nJOIN employees m ON m.employee_id = a.reports_to\nORDER BY manager, employee_1, employee_2\nLIMIT 8;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 3], md: "`a` and `b` share a manager; `a.employee_id < b.employee_id` lists each pair once." },
              { lines: [4, 4], md: "A third alias `m` looks up the shared manager's name." },
              { lines: [6, 6], md: "Northwind has 13 such pairs (10 under Fuller, 3 under Buchanan); `LIMIT 8` shows the first 8." },
            ],
            output: {
              kind: "table",
              columns: ["manager", "employee_1", "employee_2"],
              rows: [
                ["Buchanan", "King", "Dodsworth"],
                ["Buchanan", "Suyama", "Dodsworth"],
                ["Buchanan", "Suyama", "King"],
                ["Fuller", "Buchanan", "Callahan"],
                ["Fuller", "Davolio", "Buchanan"],
                ["Fuller", "Davolio", "Callahan"],
                ["Fuller", "Davolio", "Leverling"],
                ["Fuller", "Davolio", "Peacock"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Employees hired before their own manager",
            lang: "sql",
            setup: EMPH,
            code: "SELECT e.last_name, e.hire_date, m.last_name AS manager, m.hire_date AS manager_hired\nFROM employees e\nJOIN employees m ON m.employee_id = e.reports_to\nWHERE e.hire_date < m.hire_date;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "Join each employee to their manager." },
              { lines: [4, 4], md: "Compare two rows of the same table: Davolio and Leverling were hired before Fuller." },
            ],
            outputNote: "Northwind's nine employees and hire dates; only Davolio and Leverling were hired before their manager.",
            output: {
              kind: "table",
              columns: ["last_name", "hire_date", "manager", "manager_hired"],
              rows: [["Davolio", "1992-05-01", "Fuller", "1992-08-14"], ["Leverling", "1992-04-01", "Fuller", "1992-08-14"]],
            },
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "6",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Why `<` and not `<>`",
            lang: "sql",
            setup: CITY,
            code: "SELECT\n  (SELECT COUNT(*) FROM customers a\n     JOIN customers b ON b.city = a.city AND a.customer_id <> b.customer_id) AS pairs_with_ne,\n  (SELECT COUNT(*) FROM customers a\n     JOIN customers b ON b.city = a.city AND a.customer_id < b.customer_id) AS pairs_with_lt,\n  (SELECT COUNT(*) FROM customers a\n     JOIN customers b ON b.city = a.city) AS pairs_no_filter;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 3], md: "`<>` drops self-pairs but keeps both (A,B) and (B,A): every pair twice." },
              { lines: [4, 5], md: "`<` keeps one orientation: 3 London pairs + 1 Madrid pair." },
              { lines: [6, 7], md: "No filter: every row also pairs with itself." },
            ],
            output: { kind: "table", columns: ["pairs_with_ne", "pairs_with_lt", "pairs_no_filter"], rows: [["8", "4", "14"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Forgetting aliases**, so column references are ambiguous.",
            "Using `a.id <> b.id` for pairs: **each pair appears twice**. Use `<`.",
            "`INNER JOIN` for the manager lookup **loses the top of the hierarchy**.",
            "Chaining many self joins for deep hierarchies instead of a **recursive CTE**.",
          ],
        },
      ],
    },
    {
      id: "in-practice",
      heading: "Real world, PostgreSQL and performance",
      kicker: "7",
      covers: ["Real-world scenarios", "PostgreSQL specifics", "Performance"],
      blocks: [
        {
          type: "comparison",
          title: "Self join or something else?",
          rowHeader: "Task",
          columns: [{ title: "Use" }, { title: "Why" }],
          rows: [
            { label: "Org chart, approval chain (fixed levels)", cells: ["Self join", "One level per self join"], verdict: "good" },
            {
              label: "Product or category hierarchy, duplicates (same email)",
              cells: ["Self join", "Rows related to rows of the same table"],
              verdict: "good",
            },
            { label: "Hierarchy of unknown depth", cells: ["`WITH RECURSIVE`", "No chain of self joins"], verdict: "neutral" },
            { label: "Compare with the previous order", cells: ["`LAG` / `LEAD`", "Scans the table once"], verdict: "neutral" },
          ],
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Index** the self-referencing column (`reports_to`) and the matching column for pair searches.",
            "Pair queries grow **quadratically** with group size: **filter first**.",
            "Prefer window functions for \"previous/next row\" comparisons.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "What is a self join?",
        "How do you list each employee with their manager's name?",
        "How do you avoid duplicate pairs in a self join?",
        "When should you not use a self join?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "What is a self join?",
              md: "A join of a table with itself using **two aliases**, used when rows reference other rows in the same table.",
            },
            {
              title: "Each employee with their manager's name?",
              md: "`employees e LEFT JOIN employees m ON m.employee_id = e.reports_to`. `LEFT` keeps the employee without a manager.",
            },
            { title: "Avoid duplicate pairs?", md: "Add `a.id < b.id`. It removes **self-pairs and mirrored pairs**." },
            { title: "When not to use one?", md: "Hierarchies of unknown depth (**recursive CTE**) and previous/next-row comparisons (**`LAG`/`LEAD`**)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Same table, two aliases.",
    "`LEFT JOIN` for parent lookups to keep root rows.",
    "`a.id < b.id` for unique pairs.",
    "Recursive CTE for arbitrary depth.",
    "`LAG`/`LEAD` often replace row-comparison self joins.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 7,
      reason: "Plain-text picture of employees matched to managers; redrawn natively as the self-join transform in section 1 (re-run on real rows) and the reports_to diagram in section 2.",
    },
  ],
});
