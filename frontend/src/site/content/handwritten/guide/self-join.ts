import { defineHandwrittenNote } from "../../../lib/dual/types";

const PAIR_SETUP = "CREATE TABLE products (product_id int, product_name text, supplier_id int);\nINSERT INTO products VALUES (1, 'Chai', 1), (2, 'Chang', 1), (3, 'Syrup', 1), (4, 'Tofu', 2);";

/** Handwritten counterpart of content/concepts/self-join.md (/concepts/self-join). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:self-join",
  sourceHash: "e2f7224f3de7",
  title: "Self join: one table, two roles",
  summary: "A self join joins a table to itself under two aliases, so one copy can play the employee and the other the manager, or two copies can form pairs of rows that share a value; the join direction and the `<` condition decide what you get.",
  author: "C3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Content: passed. All 4 source SQL blocks verbatim; annotations checked. Every printed and added Northwind value re-run in PGlite against the whole of public/data/northwind.sql (H2 pattern 1 checked). Reporting tree matches northwind.sql line 720 (Andrew top; Nancy, Janet, Margaret, Steven, Laura under Andrew; Michael, Robert, Anne under Steven); 8 vs 9 rows, managers Steven and Andrew, 67/134/2926 pairs on 77 products all verified.", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Self join", md: "A join of a table **with itself**, using two different aliases so each copy plays a different role. There is **no `SELF JOIN` keyword**: it is an ordinary `INNER` or `LEFT JOIN` where both sides are the same table." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Two aliases, one table",
            desc: "The employees table is read twice. Alias e plays the employee, alias m plays the manager. The ON clause links a row of e to the row of m whose employee_id equals e.reports_to.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "e", label: "employees AS e", sub: "role: the employee", shape: "db", tone: "definition" },
              { id: "on", label: "ON m.employee_id", sub: "= e.reports_to", shape: "diamond" },
              { id: "m", label: "employees AS m", sub: "role: the manager", shape: "db", tone: "result" },
            ],
            edges: [
              { id: "e1", from: "e", to: "on", label: "e.reports_to" },
              { id: "e2", from: "on", to: "m", label: "finds my manager's row" },
            ],
          },
        },
        {
          type: "bullets", style: "arrow",
          items: [
            "**Hierarchies stored in one table**: an employee and their manager.",
            "**Pairs of rows that share a value**: two customers in the same city, two products from the same supplier.",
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
          type: "code", lang: "sql",
          code: "-- Hierarchy\nSELECT child.col, parent.col\nFROM t AS child\nLEFT JOIN t AS parent ON parent.id = child.parent_id;\n\n-- Pairs sharing a value (each pair once)\nSELECT t1.id, t2.id\nFROM t AS t1\nJOIN t AS t2\n  ON t1.shared_col = t2.shared_col\n AND t1.id < t2.id;",
          annotations: [
            { line: 4, note: "`LEFT` keeps rows with no parent (the top of the tree)." },
            { line: 10, note: "Equality: only rows that share the value pair up." },
            { line: 11, note: "`<` drops self-pairs and mirrored duplicates." },
          ],
        },
      ],
    },
    {
      id: "example",
      heading: "Example: each employee with their manager",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** list each employee with the name of the manager they report to. `employees.reports_to` holds the `employee_id` of the manager." },
        {
          type: "code", lang: "sql",
          code: "SELECT e.employee_id,\n       e.first_name || ' ' || e.last_name AS employee,\n       m.first_name || ' ' || m.last_name AS manager\nFROM employees e\nLEFT JOIN employees m ON m.employee_id = e.reports_to\nORDER BY e.employee_id;",
          annotations: [
            { line: 3, note: "Columns read from the **manager** copy `m`." },
            { line: 5, note: "`LEFT JOIN`: the top manager (`reports_to` NULL) still appears." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (as labelled in the guide; re-running it on the site's Northwind data gave the same first four rows):", tone: "warning" },
        { type: "table", columns: ["employee_id", "employee", "manager"], rows: [["1", "Nancy Davolio", "Andrew Fuller"], ["2", "Andrew Fuller", null], ["3", "Janet Leverling", "Andrew Fuller"], ["4", "Margaret Peacock", "Andrew Fuller"]], highlightRows: [1] },
        { type: "margin", tone: "warning", md: "With `INNER JOIN`, Andrew Fuller (no manager) would disappear: 8 rows instead of 9 on the site's data." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Northwind reporting tree",
            desc: "Andrew Fuller (id 2) has reports_to NULL and sits at the top. Nancy, Janet, Margaret, Steven and Laura report to Andrew. Michael, Robert and Anne report to Steven Buchanan (id 5). Read from the site's Northwind employees table.",
            provenance: "real",
            direction: "down",
            nodes: [
              { id: "andrew", label: "Andrew Fuller (2)", sub: "reports_to NULL", tone: "highlight", shape: "pill" },
              { id: "nancy", label: "Nancy (1)" },
              { id: "janet", label: "Janet (3)" },
              { id: "margaret", label: "Margaret (4)" },
              { id: "laura", label: "Laura (8)" },
              { id: "steven", label: "Steven Buchanan (5)", tone: "definition" },
              { id: "michael", label: "Michael (6)" },
              { id: "robert", label: "Robert (7)" },
              { id: "anne", label: "Anne (9)" },
            ],
            edges: [
              { from: "andrew", to: "nancy", label: "manages" },
              { from: "andrew", to: "janet" },
              { from: "andrew", to: "margaret" },
              { from: "andrew", to: "laura" },
              { from: "andrew", to: "steven" },
              { from: "steven", to: "michael", label: "manages" },
              { from: "steven", to: "robert" },
              { from: "steven", to: "anne" },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: direction and pairs",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        { type: "prose", md: "The two aliases act like **two separate tables with the same columns**. The `ON` clause defines the relationship between a row in `e` and a row in `m`." },
        {
          type: "compare",
          left: { title: "m.employee_id = e.reports_to", tone: "definition", blocks: [{ type: "prose", md: "\"Find the row whose id is **my manager's** id.\" Each employee gets **their manager**." }] },
          right: { title: "m.reports_to = e.employee_id", tone: "result", blocks: [{ type: "prose", md: "\"Find the rows whose manager is **me**.\" Each employee gets **their direct reports**." }] },
          verdict: "Same two aliases; swapping which side holds `reports_to` reverses the hierarchy direction.",
        },
        {
          type: "example",
          example: {
            title: "Both directions on a four-person tree",
            lang: "sql",
            setup: "CREATE TABLE employees (employee_id int, first_name text, reports_to int);\nINSERT INTO employees VALUES (2, 'Andrew', NULL), (1, 'Nancy', 2), (5, 'Steven', 2), (6, 'Michael', 5);",
            code: "SELECT 'my manager' AS direction, e.first_name AS employee, m.first_name AS other\nFROM employees e\nJOIN employees m ON m.employee_id = e.reports_to\nUNION ALL\nSELECT 'my direct reports', e.first_name, m.first_name\nFROM employees e\nJOIN employees m ON m.reports_to = e.employee_id\nORDER BY 1, 2, 3;",
            run: "pglite",
            output: { kind: "table", columns: ["direction", "employee", "other"], rows: [["my direct reports", "Andrew", "Nancy"], ["my direct reports", "Andrew", "Steven"], ["my direct reports", "Steven", "Michael"], ["my manager", "Michael", "Steven"], ["my manager", "Nancy", "Andrew"], ["my manager", "Steven", "Andrew"]] },
            walkthrough: [
              { lines: [3, 3], md: "Manager direction: Nancy and Steven get Andrew, Michael gets Steven." },
              { lines: [7, 7], md: "Reversed: Andrew gets Nancy and Steven, Steven gets Michael." },
            ],
          },
        },
        { type: "callout", tone: "definition", title: "Pair pattern", md: "To find **products from the same supplier**, join `products` to itself on the shared value and keep one ordering of each pair." },
        {
          type: "code", lang: "sql",
          code: "SELECT p1.supplier_id,\n       p1.product_name AS product_a,\n       p2.product_name AS product_b\nFROM products p1\nJOIN products p2\n  ON p1.supplier_id = p2.supplier_id\n AND p1.product_id  < p2.product_id\nORDER BY p1.supplier_id, product_a, product_b;",
          annotations: [
            { line: 6, note: "Restricts pairs to the **same supplier**." },
            { line: 7, note: "Removes (A, A) and the mirror (B, A). `<>` would keep both (A, B) and (B, A)." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["product_id", "product_name", "supplier_id"], rows: [["1", "Chai", "1"], ["2", "Chang", "1"], ["3", "Syrup", "1"], ["4", "Tofu", "2"]], caption: "p1 and p2 are both this table" }],
          op: "ON p1.supplier_id = p2.supplier_id AND p1.product_id < p2.product_id",
          opLang: "sql",
          output: { type: "table", columns: ["product_a", "product_b"], rows: [["Chai", "Chang"], ["Chai", "Syrup"], ["Chang", "Syrup"]], tone: "result" },
          caption: "Real PGlite result of the example below. Supplier 1's three products give 3 pairs, each once; Tofu has no partner.",
        },
        {
          type: "example",
          example: {
            title: "Same-supplier pairs, each once",
            lang: "sql",
            setup: PAIR_SETUP,
            code: "SELECT p1.product_name AS product_a, p2.product_name AS product_b\nFROM products p1\nJOIN products p2\n  ON p1.supplier_id = p2.supplier_id\n AND p1.product_id  < p2.product_id\nORDER BY p1.product_id, p2.product_id;",
            run: "pglite",
            output: { kind: "table", columns: ["product_a", "product_b"], rows: [["Chai", "Chang"], ["Chai", "Syrup"], ["Chang", "Syrup"]] },
            walkthrough: [{ lines: [4, 5], md: "Both conditions: same supplier, and only the lower id on the left." }],
          },
        },
        { type: "callout", tone: "result", title: "Managers only", md: "Employees who have at least one report: inner join from employee to manager, then `DISTINCT` so a manager with many reports appears once." },
        {
          type: "code", lang: "sql",
          code: "SELECT DISTINCT m.employee_id, m.first_name, m.last_name\nFROM employees e\nJOIN employees m ON m.employee_id = e.reports_to;",
          annotations: [{ line: 3, note: "Inner join: only employees that some row reports to. On the site's data: Steven Buchanan and Andrew Fuller." }],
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
            title: "What each pair condition returns",
            lang: "sql",
            setup: PAIR_SETUP,
            code: "SELECT 'equality AND <' AS join_condition, COUNT(*) AS pairs\nFROM products p1 JOIN products p2\n  ON p1.supplier_id = p2.supplier_id AND p1.product_id < p2.product_id\nUNION ALL\nSELECT 'equality AND <>', COUNT(*)\nFROM products p1 JOIN products p2\n  ON p1.supplier_id = p2.supplier_id AND p1.product_id <> p2.product_id\nUNION ALL\nSELECT 'equality only', COUNT(*)\nFROM products p1 JOIN products p2\n  ON p1.supplier_id = p2.supplier_id\nUNION ALL\nSELECT '< only (no equality)', COUNT(*)\nFROM products p1 JOIN products p2\n  ON p1.product_id < p2.product_id;",
            run: "pglite",
            output: { kind: "table", columns: ["join_condition", "pairs"], rows: [["equality AND <", "3"], ["equality AND <>", "6"], ["equality only", "10"], ["< only (no equality)", "6"]] },
            walkthrough: [
              { lines: [1, 3], md: "Correct: 3 same-supplier pairs, each once." },
              { lines: [5, 7], md: "`<>` doubles it: (A, B) and (B, A)." },
              { lines: [9, 11], md: "No `<`: self-pairs (A, A) and mirrors are added." },
              { lines: [13, 15], md: "No equality: Tofu pairs with everything too (every product with every later one)." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "On the site's 77 Northwind products: 67 pairs with `=` and `<`, 134 with `<>`, 2,926 with `<` alone (every product with every later product)." },
        {
          type: "bullets", style: "cross",
          items: [
            "**Missing the equality condition.** A recorded mistake on this site (Q68, Q69): writing only `p1.product_id < p2.product_id` without `p1.supplier_id = p2.supplier_id` paired every product with every later product, a near-Cartesian product. Both conditions are required.",
            "**Joining on the wrong column for the hierarchy.** Another recorded slip: joining the manager alias on `e1.employee_id` instead of `e1.reports_to`, which walked the hierarchy in the wrong direction.",
            "**Using `<>` instead of `<`.** Each pair appears twice.",
            "**Copy-paste column errors.** Changing the join to `city` but still selecting `country` (a recorded slip on the same-city question) gives a plausible-looking but wrong report. Check that `SELECT` matches the question.",
            "**Extra joins.** Joining the table a third time just to read a column already available on an existing alias adds cost and risk.",
            "**Using `INNER JOIN` for \"all employees with their manager\".** It drops the top of the hierarchy.",
          ],
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use it vs alternatives",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Pick by the question",
          columns: [{ title: "Use" }],
          rows: [
            { label: "One level of hierarchy (employee → manager)", cells: ["Self join"], verdict: "good" },
            { label: "Full chain to the top", cells: ["`WITH RECURSIVE` CTE"], verdict: "neutral" },
            { label: "Pairs sharing a value", cells: ["Self join with `t1.id < t2.id`"], verdict: "good" },
            { label: "Just the groups that have duplicates", cells: ["`GROUP BY col HAVING COUNT(*) > 1`"], verdict: "neutral" },
            { label: "Every combination of two different tables", cells: ["`CROSS JOIN`"], verdict: "neutral" },
          ],
          note: "\"Which cities have more than one customer?\" is simpler with `GROUP BY`. Use the self join when you must list the **actual pairs**.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is a self join in SQL?",
        "How do you avoid duplicate pairs in a self join?",
        "How do you find employees who have no manager?",
        "When should you use a recursive CTE instead of a self join?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What is a self join?", md: "A join of a table with itself using two aliases, so one copy can represent employees and the other managers. Normal `JOIN` syntax, no special keyword. Common for hierarchies and for related rows within one table." },
            { title: "How do you avoid duplicate pairs?", md: "Add `t1.id < t2.id` to the join condition along with the shared-value equality. That removes self-pairs and keeps one ordering of each pair. `<>` would return each pair twice." },
            { title: "Employees who have no manager?", md: "`WHERE reports_to IS NULL`. To show everyone with their manager's name, `LEFT JOIN` from employee to manager so employees without one still appear with NULL." },
            { title: "Recursive CTE instead of a self join?", md: "When the depth is unknown and you need every level, such as all indirect reports. A self join handles one fixed level per join; `WITH RECURSIVE` walks the tree until no more rows match." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Self join = an ordinary join of a table to itself, with two aliases playing two roles.",
    "Manager of each row: `m.employee_id = e.reports_to`; swap sides to get direct reports.",
    "Use `LEFT JOIN` to keep the top of the hierarchy (NULL manager).",
    "Pairs: shared-value equality **and** `t1.id < t2.id`; `<>` doubles, no equality explodes.",
    "Only need the duplicate groups? `GROUP BY ... HAVING COUNT(*) > 1` is simpler.",
    "Unknown depth: `WITH RECURSIVE`, not more self joins.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
