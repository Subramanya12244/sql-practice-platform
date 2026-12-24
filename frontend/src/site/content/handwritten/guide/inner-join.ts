import { defineHandwrittenNote } from "../../../lib/dual/types";

const MATCH_SETUP =
  "CREATE TABLE customers (customer_id text PRIMARY KEY, company_name text);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text);\nINSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste'), ('BONAP', 'Bon app'''), ('CACTU', 'Cactus Comidas');\nINSERT INTO orders VALUES (10, 'ALFKI'), (11, 'ALFKI'), (12, 'BONAP'), (13, NULL);";

/** Handwritten counterpart of content/concepts/inner-join.md (/concepts/inner-join). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:inner-join",
  sourceHash: "e7965106f8ca",
  title: "INNER JOIN: keep only the rows that match",
  summary: "An INNER JOIN pairs rows from two tables where the ON condition is true and drops every row without a partner, so chained joins walk foreign keys but silently lose zero-activity rows and multiply one-to-many rows.",
  author: "C2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. Shipper query re-run on northwind.sql in PGlite: Speedy Express 34 / 52325.26, Federal Shipping 33 / 45935.76, United Package 33 / 40058.78, identical, order deterministic (by revenue). ER column types match northwind.sql; join-matching, fan-out and non-equi examples correct; pglite examples pass the gate; code verbatim. Optional: walkthroughs at :73 and :211 about the result sit on line 1 (SELECT), listed after line 3.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 10 pages, title and all 9 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-D join-matching figure bundles all ON edges into one trunk at 390 px."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "INNER JOIN", md: "Combines rows from two tables **where the join condition is true** and discards every row with **no match on the other side**. It is the default join: `JOIN` alone means `INNER JOIN`." },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Join matching: which rows survive an inner join",
            desc: "Customers ALFKI, BONAP and CACTU; orders 10 and 11 for ALFKI, 12 for BONAP, 13 with a NULL customer. ALFKI pairs with orders 10 and 11, BONAP with 12. CACTU has no order and order 13 matches nobody, so both are dropped.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "left", label: "customers c", style: "dashed" },
              { id: "right", label: "orders o", style: "dashed" },
              { id: "out", label: "result: matched pairs only", tone: "result" },
              { id: "gone", label: "dropped", tone: "warning", style: "dashed" },
            ],
            nodes: [
              { id: "alfki", label: "ALFKI", group: "left" },
              { id: "bonap", label: "BONAP", group: "left" },
              { id: "cactu", label: "CACTU", sub: "no orders", tone: "warning", group: "left" },
              { id: "o10", label: "order 10", sub: "ALFKI", group: "right" },
              { id: "o11", label: "order 11", sub: "ALFKI", group: "right" },
              { id: "o12", label: "order 12", sub: "BONAP", group: "right" },
              { id: "o13", label: "order 13", sub: "customer_id NULL", tone: "warning", group: "right" },
              { id: "p1", label: "ALFKI · 10", tone: "result", group: "out" },
              { id: "p2", label: "ALFKI · 11", tone: "result", group: "out" },
              { id: "p3", label: "BONAP · 12", tone: "result", group: "out" },
              { id: "drop", label: "CACTU, order 13", sub: "no partner → not in the result", tone: "warning", shape: "note", group: "gone" },
            ],
            edges: [
              { from: "alfki", to: "p1" }, { from: "o10", to: "p1", label: "ON =" },
              { from: "alfki", to: "p2" }, { from: "o11", to: "p2", label: "ON =" },
              { from: "bonap", to: "p3" }, { from: "o12", to: "p3", label: "ON =" },
              { from: "cactu", to: "drop", style: "dashed", tone: "warning" },
              { from: "o13", to: "drop", label: "NULL = x is never true", style: "dashed", tone: "warning" },
            ],
            caption: "ALFKI appears **twice**: one output row per matching order (fan-out).",
          },
        },
        {
          type: "example",
          example: {
            title: "The diagram, executed",
            lang: "sql",
            setup: MATCH_SETUP,
            code: "SELECT c.customer_id, c.company_name, o.order_id\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id\nORDER BY o.order_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "company_name", "order_id"], rows: [["ALFKI", "Alfreds Futterkiste", "10"], ["ALFKI", "Alfreds Futterkiste", "11"], ["BONAP", "Bon app'", "12"]] },
            walkthrough: [
              { lines: [3, 3], md: "Keep a pair only where `ON` is true. CACTU has no order; order 13's NULL key equals nothing." },
              { lines: [1, 1], md: "3 customers × 4 orders → 3 surviving pairs; ALFKI repeats once per order." },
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
          code: "SELECT a.col, b.col\nFROM table_a a\n[INNER] JOIN table_b b\n  ON b.a_id = a.id;\n\n-- Chain through bridge tables\nSELECT ...\nFROM a\nJOIN b ON b.a_id = a.id\nJOIN c ON c.b_id = b.id;",
          annotations: [
            { line: 3, note: "`INNER` is optional: `JOIN` = `INNER JOIN`." },
            { line: 4, note: "The match rule; usually foreign key = primary key." },
            { line: 9, note: "Each extra `JOIN` walks one more foreign key." },
          ],
        },
        { type: "margin", tone: "definition", md: "Alias every table (`a`, `b`) and qualify every column: shared names like `customer_id` are otherwise ambiguous." },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: net revenue by shipper",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** what is net revenue by shipper?" },
        {
          type: "er",
          tables: [
            { name: "shippers", columns: [{ name: "shipper_id", type: "serial", pk: true }, { name: "company_name", type: "varchar(100)", notNull: true }] },
            { name: "orders", columns: [{ name: "order_id", type: "serial", pk: true }, { name: "ship_via", type: "integer", fk: { table: "shippers", column: "shipper_id" } }] },
            { name: "order_details", columns: [{ name: "order_id", type: "integer", pk: true, fk: { table: "orders", column: "order_id" } }, { name: "product_id", type: "integer", pk: true }, { name: "unit_price", type: "numeric(10,2)" }, { name: "quantity", type: "integer" }, { name: "discount", type: "numeric" }] },
          ],
          relations: [
            { from: { table: "orders", column: "ship_via" }, to: { table: "shippers", column: "shipper_id" }, label: "names differ" },
            { from: { table: "order_details", column: "order_id" }, to: { table: "orders", column: "order_id" }, label: "1 order → many lines" },
          ],
          caption: "`orders.ship_via` is the foreign key to `shippers.shipper_id`: the names differ, which is common in real schemas.",
        },
        {
          type: "code", lang: "sql",
          code: "SELECT s.company_name AS shipper,\n       COUNT(DISTINCT o.order_id) AS orders,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\nFROM shippers s\nJOIN orders o         ON o.ship_via  = s.shipper_id\nJOIN order_details od ON od.order_id = o.order_id\nGROUP BY s.shipper_id, s.company_name\nORDER BY revenue DESC;",
          annotations: [
            { line: 2, note: "`DISTINCT`: each order repeats once per line after the next join." },
            { line: 3, note: "Net line revenue = price × qty × (1 − discount)." },
            { line: 5, note: "`ship_via`, not `shipper_id`." },
            { line: 6, note: "One-to-many: fan-out starts here." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (the guide labels it illustrative; re-running it on the site's Northwind data gave the same rows):", tone: "warning" },
        { type: "table", columns: ["shipper", "orders", "revenue"], rows: [["Speedy Express", 34, "52325.26"], ["Federal Shipping", 33, "45935.76"], ["United Package", 33, "40058.78"]] },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        { type: "prose", md: "Conceptually the database pairs **each left row with each right row** and keeps only the pairs where `ON` is true. Four consequences:" },
        {
          type: "steps",
          items: [
            { title: "Unmatched rows disappear from both sides", md: "A customer with no orders is not in `customers JOIN orders`. Neither is an order with a NULL `customer_id`: `NULL = anything` is never true." },
            { title: "One-to-many joins multiply rows", md: "Each order appears once per line in `order_details`. This **fan-out** is why the example uses `COUNT(DISTINCT o.order_id)`." },
            { title: "Table order does not change the result", md: "`a JOIN b` equals `b JOIN a`. The planner picks the physical order." },
            { title: "Bridge tables connect tables with no shared key", md: "`categories` and `customers` share no key: route through `orders → order_details → products`." },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "ship_via"], rows: [[1, 1], [2, 1], [3, 2]], caption: "orders: 3 rows" },
            { type: "table", columns: ["order_id", "product_id", "quantity"], rows: [[1, 11, 5], [1, 42, 2], [1, 72, 1], [2, 11, 3], [3, 42, 4]], caption: "order_details: order 1 has 3 lines" },
          ],
          op: "JOIN ... GROUP BY ship_via: COUNT(*) vs COUNT(DISTINCT order_id)",
          opLang: "sql",
          output: { type: "table", columns: ["ship_via", "joined_rows", "orders"], rows: [["1", "4", "2"], ["2", "1", "1"]], highlightCols: [1], tone: "warning" },
          caption: "Real result of the example below (PGlite). Shipper 1 has 2 orders but 4 joined rows: `COUNT(*)` counts line items.",
        },
        {
          type: "example",
          example: {
            title: "Fan-out: line rows vs orders",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int PRIMARY KEY, ship_via int);\nCREATE TABLE order_details (order_id int, product_id int, quantity int);\nINSERT INTO orders VALUES (1, 1), (2, 1), (3, 2);\nINSERT INTO order_details VALUES (1, 11, 5), (1, 42, 2), (1, 72, 1), (2, 11, 3), (3, 42, 4);",
            code: "SELECT o.ship_via,\n       COUNT(*)                   AS joined_rows,\n       COUNT(DISTINCT o.order_id) AS orders\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id\nGROUP BY o.ship_via\nORDER BY o.ship_via;",
            run: "pglite",
            output: { kind: "table", columns: ["ship_via", "joined_rows", "orders"], rows: [["1", "4", "2"], ["2", "1", "1"]] },
            walkthrough: [
              { lines: [5, 5], md: "Order 1 becomes 3 rows, one per line item." },
              { lines: [2, 3], md: "`COUNT(*)` = line items (4); `COUNT(DISTINCT ...)` = orders (2)." },
            ],
          },
        },
        {
          type: "flow",
          direction: "right",
          nodes: [
            { id: "c", label: "customers", sub: "customer_id", shape: "db" },
            { id: "o", label: "orders", sub: "customer_id → order_id", shape: "db" },
            { id: "od", label: "order_details", sub: "order_id → product_id", shape: "db" },
            { id: "p", label: "products", sub: "category_id", shape: "db", tone: "result" },
          ],
          edges: [
            { from: "c", to: "o", label: "o.customer_id = c.customer_id" },
            { from: "o", to: "od", label: "od.order_id = o.order_id" },
            { from: "od", to: "p", label: "p.product_id = od.product_id" },
          ],
          caption: "Bridge route: no direct key between customers and categories, so walk three foreign keys to reach `category_id`.",
        },
        {
          type: "code", lang: "sql",
          code: "SELECT c.company_name,\n       COUNT(DISTINCT p.category_id) AS categories_bought\nFROM customers c\nJOIN orders o         ON o.customer_id = c.customer_id\nJOIN order_details od ON od.order_id   = o.order_id\nJOIN products p       ON p.product_id  = od.product_id\nGROUP BY c.customer_id, c.company_name\nORDER BY categories_bought DESC\nLIMIT 10;",
          annotations: [
            { line: 2, note: "`DISTINCT`: the same category arrives once per line bought." },
            { line: 6, note: "The last hop reaches `category_id`." },
          ],
        },
        { type: "callout", tone: "advanced", title: "ON does not have to be equality", md: "A join on `>` or `BETWEEN` (a **non-equi join**) is valid, for example joining each employee to the employees with higher revenue." },
        {
          type: "example",
          example: {
            title: "A non-equi join: who earns more than whom",
            lang: "sql",
            setup: "CREATE TABLE emp_revenue (employee text, revenue numeric);\nINSERT INTO emp_revenue VALUES ('Davolio', 500), ('Fuller', 800), ('King', 300);",
            code: "SELECT a.employee, a.revenue, b.employee AS earns_more\nFROM emp_revenue a\nJOIN emp_revenue b ON b.revenue > a.revenue\nORDER BY a.revenue, b.revenue;",
            run: "pglite",
            output: { kind: "table", columns: ["employee", "revenue", "earns_more"], rows: [["King", "300", "Davolio"], ["King", "300", "Fuller"], ["Davolio", "500", "Fuller"]] },
            walkthrough: [
              { lines: [3, 3], md: "The condition is `>`, not `=`: each row pairs with every higher earner." },
              { lines: [1, 1], md: "Fuller (top earner) matches nobody, so the inner join drops Fuller as a left row." },
            ],
          },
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
          type: "compare",
          left: { title: "Wrong: counts line items", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "COUNT(*)  -- after joining order_details" }] },
          right: { title: "Right: counts orders", tone: "result", blocks: [{ type: "code", lang: "sql", code: "COUNT(DISTINCT o.order_id)" }] },
          verdict: "**Counting after fan-out**: once `order_details` is joined, every row is a line item.",
        },
        {
          type: "compare",
          left: { title: "Wrong: no such column", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "ON o.shipper_id = s.shipper_id" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "ON o.ship_via = s.shipper_id" }] },
          verdict: "**Joining on the wrong column**: there is no `orders.shipper_id`. Check the schema for differently named foreign keys.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Dropping zero-activity rows without noticing**: an inner join to `orders` silently removes employees or customers with no orders. \"All customers\" → `LEFT JOIN`.",
            "**Ambiguous columns**: `customer_id` exists in both `customers` and `orders`. Qualify every column with an alias.",
            "**Using the wrong name column**: `suppliers.contact_name` is a person; `suppliers.company_name` is the supplier. A recorded mistake on this site returned the contact when \"supplier name\" was asked.",
            "**Join conditions in `WHERE` with comma joins**: `FROM a, b WHERE ...` works, but a forgotten condition creates a Cartesian product. Prefer explicit `JOIN ... ON`.",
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
          title: "What each join keeps",
          columns: [{ title: "Keeps", tone: "result" }],
          rows: [
            { label: "`INNER JOIN`", cells: ["Only matching rows"], verdict: "good" },
            { label: "`LEFT JOIN`", cells: ["All left rows + matches (NULLs if none)"] },
            { label: "`RIGHT JOIN`", cells: ["All right rows + matches"] },
            { label: "`FULL OUTER JOIN`", cells: ["All rows from both sides"] },
            { label: "`EXISTS`", cells: ["Left rows with a match, no duplication"] },
          ],
          note: "Only filtering (customers who ordered in 1998) and need no columns from the other table? `EXISTS` avoids fan-out duplicates entirely.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the difference between INNER JOIN and LEFT JOIN?",
        "Is JOIN the same as INNER JOIN?",
        "Why did my row count increase after a join?",
        "Does the order of tables matter in an INNER JOIN?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "INNER JOIN vs LEFT JOIN?", md: "`INNER JOIN` returns only rows that match in both tables. `LEFT JOIN` returns every left row and fills the right table's columns with NULL when there is no match. Use `LEFT JOIN` when the question needs all entities, including zero activity." },
            { title: "Is JOIN the same as INNER JOIN?", md: "Yes. In PostgreSQL and standard SQL, `JOIN` without a qualifier is an inner join. `INNER` is optional; some teams write it for clarity." },
            { title: "Why did my row count increase?", md: "The join is one-to-many: each \"one\" row repeats once per matching \"many\" row. Expected, but aggregates must account for it: `COUNT(DISTINCT key)` or aggregate before joining." },
            { title: "Does table order matter?", md: "Not for the result. Inner joins are commutative and associative, so the planner can reorder them. Order **does** matter for outer joins." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`JOIN` = `INNER JOIN`: only pairs where `ON` is true survive.",
    "No partner → gone, from **both** sides; a NULL key never matches.",
    "One-to-many joins fan out: count with `COUNT(DISTINCT key)`.",
    "Check foreign key names: `orders.ship_via = shippers.shipper_id`.",
    "\"All customers\" → `LEFT JOIN`; filter only → `EXISTS`.",
    "Inner join order never changes the result; outer join order does.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
