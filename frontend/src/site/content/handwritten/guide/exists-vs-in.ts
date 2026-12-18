import { defineHandwrittenNote } from "../../../lib/dual/types";

const EMPLOYEES_SETUP =
  "CREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, reports_to int REFERENCES employees);\nINSERT INTO employees VALUES\n  (1, 'Nancy', 'Davolio', 2), (2, 'Andrew', 'Fuller', NULL), (3, 'Janet', 'Leverling', 2),\n  (4, 'Margaret', 'Peacock', 2), (5, 'Steven', 'Buchanan', 2), (6, 'Michael', 'Suyama', 5),\n  (7, 'Robert', 'King', 5), (8, 'Laura', 'Callahan', 2), (9, 'Anne', 'Dodsworth', 5);";

/** Handwritten counterpart of content/concepts/exists-vs-in.md (/concepts/exists-vs-in). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:exists-vs-in",
  sourceHash: "f7a08a229986",
  title: "EXISTS vs IN, and the NOT IN NULL trap",
  summary: "IN tests a value against a subquery's list and EXISTS tests whether a correlated subquery returns any row; positive checks agree, but NOT IN returns nothing once the list contains a NULL, while NOT EXISTS stays correct.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. Section not-in-trap claims Nancy's reports_to is NULL in this site's data: prose \"(in this site's Northwind data, Nancy's is NULL too)\", the reporting-lines diagram (node e1 sub \"reports_to NULL\", desc \"Nancy (1) has reports_to NULL and no reports\") and EMPLOYEES_SETUP (Nancy NULL). Wrong: frontend/public/data/northwind.sql line 720 sets Nancy (1) -> 2; re-run in PGlite gives reports_to = 2 for Nancy and NULL only for Andrew (2), matching the source (\"The CEO's reports_to is NULL\"). The converter appears to have read only the first UPDATE (line 169). Fix: drop the parenthesis, give e1 an edge from e2 and no NULL sub, set Nancy's reports_to to 2 in EMPLOYEES_SETUP (outputs 0 / 7 / 7 stay the same; the list is still {2, 5, NULL}).", "Everything else checked: all 5 source code blocks verbatim; IN/NOT IN/EXISTS expansion and three-valued logic, planner note, mistakes, use table and interview answers match. Printed tables re-run on northwind.sql: 1998 customers (first 5 rows, 32 in total), NOT IN count 0, NOT EXISTS 7 rows, NULL-filtered NOT IN 7: all identical. 3 new pglite examples verified by test.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled.", "fixed by H2r: Nancy (1) now reports_to 2 everywhere, per northwind.sql:720. Changed the not-in-trap prose (only Andrew has no manager), the reporting-lines desc, node e1 (no NULL sub, new edge e2 -> e1) and EMPLOYEES_SETUP (Nancy -> 2). The example outputs 0 / 7 / 7 are unchanged and pass the PGlite gate. Needs independent re-check of content and visual.", "HP1 re-check: PGlite on northwind.sql: Nancy (1) reports_to 2, only Andrew (2) NULL; prose, reporting-lines desc, nodes/edges (e2 -> e1) and EMPLOYEES_SETUP all match; outputs 0 / 7 / 7 gate-verified. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: 200, no overflow, switcher present, no clipped or overlapping SVG text, headings, contrast and console clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "IN", md: "Compares a **value** against the **list** a subquery returns.", tone: "definition" },
            { term: "EXISTS", md: "Runs a **correlated** subquery and asks: did it return **any row**?", tone: "definition" },
            { term: "Semi join", md: "Rows of `a` that **have** a match in `b` (`IN`, `EXISTS`).", tone: "result" },
            { term: "Anti join", md: "Rows of `a` with **no** match in `b` (`NOT IN`, `NOT EXISTS`).", tone: "warning" },
          ],
        },
        { type: "callout", tone: "warning", title: "Where they differ", md: "Positive checks usually agree. The **negated** forms do not: `NOT IN` breaks when the subquery contains a **NULL**; `NOT EXISTS` does not." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "-- Semi join: rows of a that have a match in b\nSELECT * FROM a WHERE a.key IN (SELECT b.key FROM b);\nSELECT * FROM a WHERE EXISTS (SELECT 1 FROM b WHERE b.key = a.key);\n\n-- Anti join: rows of a with no match in b\nSELECT * FROM a WHERE a.key NOT IN (SELECT b.key FROM b);              -- NULL-unsafe\nSELECT * FROM a WHERE NOT EXISTS (SELECT 1 FROM b WHERE b.key = a.key); -- NULL-safe",
          annotations: [
            { line: 2, note: "Value-in-list." },
            { line: 3, note: "Row-exists, correlated on `a.key`." },
            { line: 6, note: "One NULL in `b.key` empties the result.", tone: "warning" },
            { line: 7, note: "Safe anti join.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: customers with a 1998 order",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** which customers placed at least one order in 1998?" },
        {
          type: "code", lang: "sql",
          code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE EXISTS (\n    SELECT 1\n    FROM orders o\n    WHERE o.customer_id = c.customer_id\n      AND o.order_date >= DATE '1998-01-01'\n)\nORDER BY c.customer_id\nLIMIT 5;",
          annotations: [
            { line: 4, note: "The select list is ignored: `SELECT 1` is convention." },
            { line: 6, note: "Correlation to the outer customer." },
            { line: 7, note: "Extra conditions are ordinary `AND`s." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (as printed in the guide, not re-run here; 32 customers in total):", tone: "warning" },
        { type: "table", columns: ["customer_id", "company_name"], rows: [["ANATR", "Ana Trujillo Emparedados"], ["ANTON", "Antonio Moreno Taquería"], ["BERGS", "Berglunds snabbköp"], ["BLAUS", "Blauer See Delikatessen"], ["BOLID", "Bólido Comidas preparadas"]] },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customer_id"], rows: [["ANATR"], ["BERGS"], ["CACTU"]], caption: "customers" },
            { type: "table", columns: ["order_id", "customer_id", "order_date"], rows: [[1, "ANATR", "1998-01-05"], [2, "ANATR", "1998-03-11"], [3, "BERGS", "1998-02-20"], [4, "CACTU", "1997-06-01"]], highlightRows: [0, 1], caption: "orders: ANATR has two 1998 orders" },
          ],
          op: "JOIN ... vs WHERE EXISTS (...)",
          opLang: "sql",
          output: { type: "table", columns: ["method", "customer_id"], rows: [["EXISTS", "ANATR"], ["EXISTS", "BERGS"], ["JOIN", "ANATR"], ["JOIN", "ANATR"], ["JOIN", "BERGS"]], highlightRows: [2, 3], tone: "result" },
          caption: "Real result of the example below (PGlite): `EXISTS` returns each customer once; the `JOIN` repeats ANATR once per matching order.",
        },
        {
          type: "example",
          example: {
            title: "EXISTS returns each customer once; JOIN repeats",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text PRIMARY KEY, company_name text);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date);\nINSERT INTO customers VALUES ('ANATR', 'Ana Trujillo Emparedados'), ('BERGS', 'Berglunds snabbköp'), ('CACTU', 'Cactus Comidas');\nINSERT INTO orders VALUES (1, 'ANATR', '1998-01-05'), (2, 'ANATR', '1998-03-11'), (3, 'BERGS', '1998-02-20'), (4, 'CACTU', '1997-06-01');",
            code: "SELECT 'JOIN' AS method, c.customer_id\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id AND o.order_date >= DATE '1998-01-01'\nUNION ALL\nSELECT 'EXISTS', c.customer_id\nFROM customers c\nWHERE EXISTS (SELECT 1 FROM orders o\n              WHERE o.customer_id = c.customer_id\n                AND o.order_date >= DATE '1998-01-01')\nORDER BY method, customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["method", "customer_id"], rows: [["EXISTS", "ANATR"], ["EXISTS", "BERGS"], ["JOIN", "ANATR"], ["JOIN", "ANATR"], ["JOIN", "BERGS"]] },
            walkthrough: [
              { lines: [1, 3], md: "The join emits one row per matching order: ANATR twice." },
              { lines: [5, 9], md: "`EXISTS` is a yes/no test per customer: ANATR once. CACTU has no 1998 order in either form." },
            ],
          },
        },
      ],
    },
    {
      id: "not-in-trap",
      heading: "The NOT IN NULL trap",
      kicker: "4",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "prose", md: "**Question:** which employees are not anyone's manager? The CEO's `reports_to` is NULL: in this site's Northwind data only Andrew (2) has no manager." },
        {
          type: "er",
          columns: "all",
          tables: [{ name: "employees", columns: [{ name: "employee_id", type: "integer", pk: true }, { name: "first_name", type: "varchar(50)" }, { name: "last_name", type: "varchar(50)" }, { name: "reports_to", type: "integer", fk: { table: "employees", column: "employee_id" } }] }],
          relations: [{ from: { table: "employees", column: "reports_to" }, to: { table: "employees", column: "employee_id" }, label: "manager" }],
          caption: "Self-reference: `reports_to` holds the manager's `employee_id`, or NULL at the top.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Northwind reporting lines: only 2 and 5 manage anyone",
            desc: "Andrew (2) has reports_to NULL and manages Nancy 1, Janet 3, Margaret 4, Steven 5 and Laura 8. Steven (5) manages Michael 6, Robert 7 and Anne 9. The list SELECT reports_to returns 2, 5 and NULL.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "e2", label: "2 Andrew", sub: "reports_to NULL · manager", tone: "advanced" },
              { id: "e1", label: "1 Nancy" },
              { id: "e3", label: "3 Janet" },
              { id: "e4", label: "4 Margaret" },
              { id: "e5", label: "5 Steven", sub: "manager", tone: "advanced" },
              { id: "e8", label: "8 Laura" },
              { id: "e6", label: "6 Michael" },
              { id: "e7", label: "7 Robert" },
              { id: "e9", label: "9 Anne" },
            ],
            edges: [
              { from: "e2", to: "e1" }, { from: "e2", to: "e3" }, { from: "e2", to: "e4" }, { from: "e2", to: "e5" }, { from: "e2", to: "e8" },
              { from: "e5", to: "e6" }, { from: "e5", to: "e7" }, { from: "e5", to: "e9" },
            ],
            caption: "`SELECT reports_to FROM employees` = {2, 5, **NULL**}. Non-managers: 1, 3, 4, 6, 7, 8, 9.",
          },
        },
        {
          type: "code", lang: "sql",
          code: "SELECT COUNT(*)\nFROM employees\nWHERE employee_id NOT IN (SELECT reports_to FROM employees);",
          annotations: [{ line: 3, note: "Returns **0**: wrong, most employees manage nobody.", tone: "warning" }],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why 3 NOT IN (2, 5, NULL) is never TRUE",
            desc: "NOT IN expands to an AND chain: 3 not equal 2 is TRUE, 3 not equal 5 is TRUE, 3 not equal NULL is UNKNOWN. TRUE AND TRUE AND UNKNOWN is UNKNOWN, and WHERE keeps only TRUE, so the row is filtered out. The same happens to every row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "expr", label: "3 NOT IN (2, 5, NULL)", shape: "pill" },
              { id: "a", label: "3 <> 2", sub: "TRUE", tone: "result" },
              { id: "b", label: "3 <> 5", sub: "TRUE", tone: "result" },
              { id: "c", label: "3 <> NULL", sub: "UNKNOWN", tone: "warning" },
              { id: "and", label: "TRUE AND TRUE AND UNKNOWN", sub: "= UNKNOWN", shape: "diamond" },
              { id: "drop", label: "WHERE keeps only TRUE", sub: "row filtered out", tone: "warning" },
            ],
            edges: [
              { from: "expr", to: "a" }, { from: "expr", to: "b" }, { from: "expr", to: "c" },
              { from: "a", to: "and" }, { from: "b", to: "and" }, { from: "c", to: "and" },
              { from: "and", to: "drop" },
            ],
            steps: [
              { label: "Expand to an AND chain", show: ["expr", "a", "b", "c"] },
              { label: "One UNKNOWN poisons the chain", show: ["and"] },
              { label: "Every row is dropped", show: ["drop"] },
            ],
          },
        },
        { type: "prose", md: "The `NOT EXISTS` version gives the real answer:" },
        {
          type: "code", lang: "sql",
          code: "SELECT employee_id, first_name, last_name\nFROM employees e\nWHERE NOT EXISTS (\n    SELECT 1 FROM employees r WHERE r.reports_to = e.employee_id\n)\nORDER BY employee_id;",
          annotations: [{ line: 4, note: "Is there anyone whose manager is `e`? NULLs simply fail to match." }],
        },
        { type: "prose", md: "**Result as printed in the guide:**", tone: "warning" },
        { type: "table", columns: ["employee_id", "first_name", "last_name"], rows: [[1, "Nancy", "Davolio"], [3, "Janet", "Leverling"], [4, "Margaret", "Peacock"], [6, "Michael", "Suyama"], [7, "Robert", "King"], [8, "Laura", "Callahan"], [9, "Anne", "Dodsworth"]] },
        {
          type: "example",
          example: {
            title: "Three anti joins on the Northwind reporting lines",
            lang: "sql",
            setup: EMPLOYEES_SETUP,
            code: "SELECT (SELECT COUNT(*) FROM employees\n        WHERE employee_id NOT IN (SELECT reports_to FROM employees)) AS not_in,\n       (SELECT COUNT(*) FROM employees e\n        WHERE NOT EXISTS (SELECT 1 FROM employees r WHERE r.reports_to = e.employee_id)) AS not_exists,\n       (SELECT COUNT(*) FROM employees\n        WHERE employee_id NOT IN (SELECT reports_to FROM employees WHERE reports_to IS NOT NULL)) AS not_in_nulls_removed;",
            run: "pglite",
            output: { kind: "table", columns: ["not_in", "not_exists", "not_in_nulls_removed"], rows: [["0", "7", "7"]] },
            walkthrough: [
              { lines: [1, 2], md: "Plain `NOT IN`: the NULLs in `reports_to` make it 0." },
              { lines: [3, 4], md: "`NOT EXISTS`: the 7 non-managers." },
              { lines: [5, 6], md: "`NOT IN` with NULLs removed from the list: also 7." },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "5",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "What each form really evaluates",
          columns: [{ title: "Expands to" }, { title: "With a NULL in the list" }],
          rows: [
            { label: "`IN`", cells: ["`x = v1 OR x = v2 OR ...`", "A match is still TRUE; no match gives UNKNOWN (row dropped, same as FALSE here)"], verdict: "good" },
            { label: "`NOT IN`", cells: ["`x <> v1 AND x <> v2 AND ...`", "`x <> NULL` is UNKNOWN: the chain is never TRUE, **every row filtered out**"], verdict: "bad" },
            { label: "`EXISTS` / `NOT EXISTS`", cells: ["\"Did the subquery return a row?\"", "Always TRUE or FALSE, never UNKNOWN: NULLs just fail to match"], verdict: "good" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Three-valued logic of IN and NOT IN",
            lang: "sql",
            code: "SELECT x,\n       x NOT IN (2, 5)       AS not_in_clean,\n       x NOT IN (2, 5, NULL) AS not_in_with_null,\n       x IN (2, 5, NULL)     AS in_with_null\nFROM (VALUES (1), (2)) AS t(x);",
            run: "pglite",
            output: { kind: "table", columns: ["x", "not_in_clean", "not_in_with_null", "in_with_null"], rows: [["1", "true", null, null], ["2", "false", "false", "true"]] },
            walkthrough: [
              { lines: [2, 2], md: "Without NULL, 1 is correctly not in (2, 5)." },
              { lines: [3, 3], md: "Add a NULL: for 1 the answer becomes NULL (UNKNOWN), so `WHERE` drops it." },
              { lines: [4, 4], md: "`IN` still finds real matches (2 → true); a non-match is UNKNOWN, which `WHERE` also drops." },
            ],
          },
        },
        { type: "prose", md: "Make `NOT IN` safe by excluding NULLs; this returns the expected 7 rows:" },
        {
          type: "code", lang: "sql",
          code: "SELECT COUNT(*)\nFROM employees\nWHERE employee_id NOT IN (SELECT reports_to FROM employees WHERE reports_to IS NOT NULL);",
          annotations: [{ line: 3, note: "The list is now {2, 5}: no UNKNOWN.", tone: "result" }],
        },
        { type: "margin", tone: "advanced", md: "PostgreSQL plans `EXISTS` / `NOT EXISTS` as **semi / anti joins**, and usually does the same for `IN`. For `NOT IN` it cannot, because of the NULL semantics, which can also make it slower on large tables." },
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
          type: "compare",
          left: { title: "Uncorrelated: TRUE for every row", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE EXISTS (SELECT 1 FROM orders)" }] },
          right: { title: "Correlated", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)" }] },
          verdict: "When `orders` is non-empty, an uncorrelated `EXISTS` keeps everything. The subquery must reference the outer row.",
        },
        {
          type: "compare",
          left: { title: "Multi-column IN", tone: "definition", blocks: [{ type: "code", lang: "sql", code: "(a, b) IN (SELECT x, y ...)" }] },
          right: { title: "Multi-column EXISTS", tone: "definition", blocks: [{ type: "code", lang: "sql", code: "EXISTS (SELECT 1 ... WHERE x = a AND y = b)" }] },
          verdict: "`IN` needs a row constructor; `EXISTS` uses ordinary `AND` conditions.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**`NOT IN` over a nullable column**: one NULL empties the result. Prefer `NOT EXISTS`, or add `WHERE col IS NOT NULL` inside the subquery.",
            "**`JOIN` for a yes/no check**: a join multiplies rows when there are several matches; `EXISTS` returns each outer row once.",
            "**Thinking `SELECT *` in `EXISTS` is slower**: the select list is ignored; `SELECT 1` is just convention.",
          ],
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use it vs alternatives",
      kicker: "7",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Need → recommended",
          columns: [{ title: "Recommended", tone: "result" }],
          rows: [
            { label: "Rows with a match, small fixed list", cells: ["`IN ('A', 'B', 'C')`"] },
            { label: "Rows with a match in another table", cells: ["`EXISTS` or `IN`; both fine"] },
            { label: "Rows with no match", cells: ["`NOT EXISTS`, or `LEFT JOIN ... WHERE b.key IS NULL`"] },
            { label: "Need columns from the other table", cells: ["`JOIN`"] },
            { label: "Set difference of whole rows", cells: ["`EXCEPT`; see [INTERSECT and EXCEPT](/concepts/intersect-except)"] },
          ],
          note: "See [LEFT JOIN](/concepts/left-join) for the anti-join version and [correlated subqueries](/concepts/correlated-subquery) for how `EXISTS` evaluates per row.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "What is the difference between EXISTS and IN?",
        "Why does NOT IN return no rows when the subquery has a NULL?",
        "Is EXISTS faster than IN?",
        "How do you find customers who never placed an order?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "EXISTS vs IN?", md: "`IN` checks whether a value is in the set a subquery returns; `EXISTS` checks whether a correlated subquery returns any row. Positive checks match; the difference shows with NULLs and `NOT`." },
            { title: "Why does NOT IN return no rows with a NULL?", md: "`x NOT IN (1, NULL)` = `x <> 1 AND x <> NULL`; the second part is UNKNOWN, so the whole is never TRUE. Use `NOT EXISTS` or filter NULLs from the subquery." },
            { title: "Is EXISTS faster than IN?", md: "In modern PostgreSQL they usually produce the same semi-join plan. `NOT EXISTS` is often faster than `NOT IN` because it can be planned as an anti join. Write for correctness first." },
            { title: "Customers who never ordered?", md: "`WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)`, or a `LEFT JOIN` filtered on `o.order_id IS NULL`. Both NULL-safe: [Customers with No Orders](/questions/q28-customers-with-no-orders)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`IN` = value in a list; `EXISTS` = correlated subquery returned a row.",
    "Positive checks agree; `EXISTS` never duplicates outer rows, a `JOIN` can.",
    "`NOT IN` + any NULL in the list = zero rows (`x <> NULL` is UNKNOWN).",
    "Use `NOT EXISTS`, or add `WHERE col IS NOT NULL` inside the `NOT IN` subquery.",
    "Always correlate `EXISTS` to the outer row; its select list is ignored.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
