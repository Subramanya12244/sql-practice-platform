import { defineHandwrittenNote } from "../../../lib/dual/types";

const CO_SETUP =
  "CREATE TABLE customers (customer_id text, company_name text);\nCREATE TABLE orders (order_id int, customer_id text);\nINSERT INTO customers VALUES ('ALFKI', 'Alfreds'), ('BONAP', 'Bon app'), ('FISSA', 'FISSA');\nINSERT INTO orders VALUES (10, 'ALFKI'), (11, 'ALFKI'), (12, 'BONAP'), (13, 'WOLZA');";

/** Handwritten counterpart of content/lessons/07-joins.md (/learn/joins). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:joins",
  sourceHash: "7f354a504847",
  title: "Joins: combine rows from two tables",
  summary: "A join pairs rows of two tables that satisfy a condition, usually a foreign key matching a primary key; the join type decides what happens to rows that find no partner.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL1", notes: ["HL1 re-check 2026-12-18: content passed. Node `on` now reads \"ON category_id match?\" / \"c.category_id = p.category_id\", which matches the lesson join. Visual of the changed block passed at 390 px (dark) and 1440 px: bad: [] in qa/hl1-visual-*.json. PDF page 4 renders the label cleanly; 8 pages, no findings.", "lead: fixed HL1 [minor] (2026-12-18): ON node is now 'ON category_id match?' with sub 'c.category_id = p.category_id'.", "Content: changes-requested [minor]. sourceHash matches; read side by side with lessons/07-joins.md in full; code blocks verbatim (gate: 78 passed for the 7 HL1 ids); every annotation and walkthrough line checked against the code line it names; every re-run count, value and error message re-run on the site's Northwind (public/data/northwind.sql) in PGlite: match; all links resolve to built routes. Checked: FULL JOIN sample, 77 rows, FISSA/PARIS, self-join managers, 13 vs 91, 616 = 77 × 8, `JOIN` without `ON` is a syntax error (SOURCE_ISSUES lesson:joins: stated correctly), exercises 77/2/9/24.", "syntax / diagram \"How an ON condition pairs rows\", node `on` (joins.ts line 92) | label \"ON c.id = p.id?\": reads as categories.id = products.id, i.e. matching the two primary keys, which is the wrong join key (and neither table has an `id` column); the lesson's join is `c.category_id = p.category_id` | label \"ON category_id match?\", sub \"c.category_id = p.category_id\" [minor]", "Visual: passed. 1440 and 390 px, light and dark: HTTP 200, 0 console errors, 0 horizontal overflow, 0 clipped SVG text, 0 SVG overlaps, 0 contrast failures, one h1, no heading skips (qa/hl1-visual-desktop.json, qa/hl1-visual-mobile.json); figures sampled from qa/screens/HL1. PDF 8 pages: every section heading present, no text outside the page, no blank pages (qa/hl1-pdf.json)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: which rows survive",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Join", md: "Combines rows from two tables based on a **condition**, usually a **foreign key** matching a **primary key** (`orders.customer_id` → `customers.customer_id`)." },
        {
          type: "comparison",
          title: "The join types and what each keeps",
          columns: [{ title: "Keeps", tone: "definition" }],
          rows: [
            { label: "`INNER JOIN`", cells: ["only matching pairs"] },
            { label: "`LEFT JOIN`", cells: ["all left rows, NULLs where no right match"] },
            { label: "`RIGHT JOIN`", cells: ["all right rows"] },
            { label: "`FULL OUTER JOIN`", cells: ["all rows from both sides"] },
            { label: "`CROSS JOIN`", cells: ["every combination (no condition)"] },
            { label: "self join", cells: ["a table joined to itself under two aliases"] },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customer_id"], rows: [["ALFKI"], ["BONAP"], ["FISSA"]], highlightRows: [2], caption: "customers (FISSA: no orders)" },
            { type: "table", columns: ["order_id", "customer_id"], rows: [["10", "ALFKI"], ["11", "ALFKI"], ["12", "BONAP"], ["13", "WOLZA"]], highlightRows: [3], caption: "orders (13: unknown customer)" },
          ],
          op: "FULL JOIN orders o ON o.customer_id = c.customer_id",
          opLang: "sql",
          output: { type: "table", columns: ["customer_id", "order_id", "order_customer"], rows: [["ALFKI", "10", "ALFKI"], ["ALFKI", "11", "ALFKI"], ["BONAP", "12", "BONAP"], [null, "13", "WOLZA"], ["FISSA", null, null]], highlightRows: [3, 4], tone: "result" },
          caption: "Real PGlite output of the FULL JOIN on these sample rows. The first 3 rows are the INNER JOIN; LEFT adds the FISSA row, RIGHT adds the order-13 row, FULL adds both.",
        },
        {
          type: "example",
          example: {
            title: "Same two tables, five join types",
            lang: "sql",
            setup: CO_SETUP,
            code: "SELECT 'INNER' AS join_type, COUNT(*) AS result_rows FROM customers c INNER JOIN orders o ON o.customer_id = c.customer_id\nUNION ALL\nSELECT 'LEFT', COUNT(*) FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id\nUNION ALL\nSELECT 'RIGHT', COUNT(*) FROM customers c RIGHT JOIN orders o ON o.customer_id = c.customer_id\nUNION ALL\nSELECT 'FULL', COUNT(*) FROM customers c FULL JOIN orders o ON o.customer_id = c.customer_id\nUNION ALL\nSELECT 'CROSS', COUNT(*) FROM customers c CROSS JOIN orders o;",
            run: "pglite",
            output: { kind: "table", columns: ["join_type", "result_rows"], rows: [["INNER", "3"], ["LEFT", "4"], ["RIGHT", "4"], ["FULL", "5"], ["CROSS", "12"]] },
            walkthrough: [
              { lines: [1, 1], md: "3 matching pairs: ALFKI twice (two orders), BONAP once." },
              { lines: [3, 5], md: "LEFT keeps FISSA with NULL order columns (+1); RIGHT keeps order 13 with NULL customer columns (+1)." },
              { lines: [7, 9], md: "FULL keeps both unmatched rows (3 + 2 = 5); CROSS pairs every customer with every order: 3 × 4 = 12." },
            ],
          },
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
          code: "SELECT a.col, b.col\nFROM table_a a\n[INNER | LEFT | RIGHT | FULL] JOIN table_b b ON b.key = a.key;",
          annotations: [
            { line: 2, note: "`a` is the **left** table; short aliases keep column references readable." },
            { line: 3, note: "Pick one join type (plain `JOIN` means `INNER`); `ON` states the match condition." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How an ON condition pairs rows",
            desc: "Each row of the left table is compared with rows of the right table using the ON condition. Matching pairs become one combined output row. Rows without a partner are dropped by an inner join or kept with NULLs by an outer join.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "left row", sub: "products p", shape: "db" },
              { id: "b", label: "right rows", sub: "categories c", shape: "db" },
              { id: "on", label: "ON category_id match?", sub: "c.category_id = p.category_id", shape: "diamond", tone: "definition" },
              { id: "pair", label: "combined row", sub: "p columns + c columns", tone: "result" },
              { id: "none", label: "no partner", sub: "INNER drops · OUTER pads NULL", tone: "warning" },
            ],
            edges: [
              { id: "e1", from: "a", to: "on" },
              { id: "e2", from: "b", to: "on" },
              { id: "e3", from: "on", to: "pair", label: "match" },
              { id: "e4", from: "on", to: "none", label: "no match" },
            ],
            steps: [
              { label: "Bring a left row and the right rows together", show: ["a", "b", "e1", "e2"] },
              { label: "Each match becomes one output row", show: ["on", "pair", "e3"] },
              { label: "The join type decides the unmatched rows", show: ["none", "e4"] },
            ],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**Inner join: products with their category:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT p.product_name, c.category_name\nFROM products p\nJOIN categories c ON c.category_id = p.category_id;",
          annotations: [{ line: 3, note: "Foreign key `p.category_id` matches primary key `c.category_id`. Re-run: 77 rows, every product has a category (Chai → Beverages, Chang → Beverages, Aniseed Syrup → Condiments, ...)." }],
        },
        { type: "prose", md: "**Left join to find customers with no orders:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT c.customer_id, c.company_name\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_id IS NULL;",
          annotations: [
            { line: 3, note: "Every customer is kept; one with no orders gets NULL in all `o` columns." },
            { line: 4, note: "Keep only those padded rows: the anti join (see [LEFT JOIN](/concepts/left-join))." },
          ],
        },
        { type: "table", columns: ["customer_id", "company_name"], rows: [["FISSA", "FISSA Fabrica Inter. Salchichas"], ["PARIS", "Paris spécialités"]], tone: "result", caption: "Re-run on this site's Northwind data in PGlite: 2 of 91 customers have no orders." },
        { type: "prose", md: "**Self join: employee and manager names:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT e.first_name || ' ' || e.last_name AS employee,\n       m.first_name || ' ' || m.last_name AS manager\nFROM employees e\nLEFT JOIN employees m ON m.employee_id = e.reports_to;",
          annotations: [
            { line: 3, note: "`e` = the employee's copy of the table." },
            { line: 4, note: "`m` = the same table again, as the manager. `LEFT` keeps the employee whose `reports_to` is NULL." },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["employee_id", "name", "reports_to"], rows: [["1", "Nancy Davolio", "2"], ["2", "Andrew Fuller", null], ["5", "Steven Buchanan", "2"], ["6", "Michael Suyama", "5"]], caption: "employees e: 4 of 9 rows" },
          ],
          op: "LEFT JOIN employees m ON m.employee_id = e.reports_to",
          opLang: "sql",
          output: { type: "table", columns: ["employee", "manager"], rows: [["Nancy Davolio", "Andrew Fuller"], ["Andrew Fuller", null], ["Steven Buchanan", "Andrew Fuller"], ["Michael Suyama", "Steven Buchanan"]], highlightRows: [1], tone: "result" },
          caption: "Re-run on this site's data (4 of the 9 rows, by employee_id): each `reports_to` is looked up in the second copy. Andrew Fuller reports to no one, so his manager is NULL.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "4",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Becomes an inner join", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "LEFT JOIN orders o ON ... WHERE o.ship_country = 'USA'" }] },
          right: { title: "Filter in ON", tone: "result", blocks: [{ type: "code", lang: "sql", code: "ON o.customer_id = c.customer_id AND o.ship_country = 'USA'" }] },
          verdict: "Unmatched rows have NULL `ship_country`, so the `WHERE` test is not true and they vanish. Re-run on this site's data: the `WHERE` form returns 13 rows; the `ON` form keeps all 91 customers.",
        },
        {
          type: "example",
          example: {
            title: "Joining a one-to-many table, then summing",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, customer_id text, freight numeric(10,2));\nCREATE TABLE order_details (order_id int, product_name text);\nINSERT INTO orders VALUES (10, 'ALFKI', 30.00), (11, 'ALFKI', 20.00);\nINSERT INTO order_details VALUES (10, 'Chai'), (10, 'Chang'), (11, 'Tofu');",
            code: "SELECT 'join, then sum' AS approach, SUM(o.freight) AS freight, COUNT(*) AS order_lines\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id\nUNION ALL\nSELECT 'aggregate first', SUM(o.freight), SUM(l.lines)\nFROM orders o\nJOIN (SELECT order_id, COUNT(*) AS lines\n      FROM order_details GROUP BY order_id) l ON l.order_id = o.order_id;",
            run: "pglite",
            output: { kind: "table", columns: ["approach", "freight", "order_lines"], rows: [["join, then sum", "80.00", "3"], ["aggregate first", "50.00", "3"]] },
            walkthrough: [
              { lines: [1, 3], md: "Order 10 has two lines, so its 30.00 freight appears twice: 30 + 30 + 20 = 80. Wrong." },
              { lines: [7, 8], md: "Collapse the lines to one row per order first; the join is then one-to-one and freight is summed once: 50." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "No condition", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT count(*) FROM products p, categories c;" }] },
          right: { title: "With the key", tone: "result", blocks: [{ type: "code", lang: "sql", code: "... JOIN categories c ON c.category_id = p.category_id" }] },
          verdict: "A missing join condition pairs every row with every row: 77 × 8 = 616 rows instead of 77 (re-run). In PostgreSQL a `JOIN` with no `ON` is a syntax error; the Cartesian product appears with comma joins or `CROSS JOIN`.",
        },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's four practice prompts, each with its solution as printed in the lesson. Try them at [/learn/joins](/learn/joins) first." },
        { type: "steps", items: [{ title: "1. Each product with its supplier's company name." }] },
        { type: "code", lang: "sql", code: "SELECT p.product_name, s.company_name AS supplier FROM products p JOIN suppliers s ON s.supplier_id = p.supplier_id;", caption: "Solution (from the lesson). Re-run: 77 rows." },
        { type: "steps", items: [{ title: "2. Products that have never been ordered." }] },
        { type: "code", lang: "sql", code: "SELECT p.product_id, p.product_name FROM products p LEFT JOIN order_details od ON od.product_id = p.product_id WHERE od.order_id IS NULL;", caption: "Solution (from the lesson). Re-run: 2 rows, Mishi Kobe Niku (9) and Alice Mutton (17)." },
        { type: "steps", items: [{ title: "3. Every employee with the manager's last name." }] },
        { type: "code", lang: "sql", code: "SELECT e.employee_id, e.last_name, m.last_name AS manager_last_name FROM employees e LEFT JOIN employees m ON m.employee_id = e.reports_to;", caption: "Solution (from the lesson). Re-run: 9 rows, Fuller's manager NULL." },
        { type: "steps", items: [{ title: "4. Every shipper and category combination." }] },
        { type: "code", lang: "sql", code: "SELECT s.company_name AS shipper, c.category_name FROM shippers s CROSS JOIN categories c;", caption: "Solution (from the lesson). Re-run: 3 × 8 = 24 rows." },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [Customers and orders](/questions/q41-customers-and-orders), [Customers with no orders](/questions/q28-customers-with-no-orders), [Customers and orders (full outer join)](/questions/q51-customers-and-orders-full-outer-join), [Employees without a manager](/questions/q61-employees-without-a-manager), [Employee-category combinations](/questions/q71-employee-category-combinations).",
            "**Concept guides:** [INNER JOIN](/concepts/inner-join), [LEFT JOIN](/concepts/left-join), [RIGHT JOIN](/concepts/right-join), [FULL OUTER JOIN](/concepts/full-outer-join), [CROSS JOIN](/concepts/cross-join), [Self join](/concepts/self-join).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "A join pairs rows that satisfy `ON`, usually foreign key = primary key.",
    "`INNER` keeps matches; `LEFT`/`RIGHT` also keep one side's unmatched rows with NULLs; `FULL` keeps both; `CROSS` pairs everything.",
    "A self join reads one table twice under two aliases.",
    "Right-table filters of a `LEFT JOIN` go in `ON`, not `WHERE`.",
    "Joining one-to-many then summing double counts: aggregate first.",
    "No join condition = Cartesian product.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 7, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
