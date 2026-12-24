import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d040.md (Daily day 40). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d040",
  sourceHash: "4dd834b7b505",
  title: "Day 40: INNER JOIN",
  summary: "A join reunites data split across tables: INNER JOIN ... ON pairs each row with the rows of the other table whose key matches, usually foreign key against primary key, and keeps only matched pairs, so unmatched rows and NULL keys silently disappear; aliases and qualified names avoid ambiguous columns, the row count follows the relationship (one row per matched row of the many side), and aggregating a repeated one-side column after a one-to-many join overcounts.",
  author: "TC05",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC05", notes: [
    "Content: passed (HTC05, 2026-12-23). sourceHash matches (gate, 106/106 for the batch); read side by side with daily/days/d040.md in full; all 15 source fences verbatim (script); 6 sql run blocks re-run on the course Northwind in PGlite (all match the printed output); 2 added pglite example(s) re-run by the gate (match); revision solution re-run on Northwind (matches its outputNote summary); 17 annotation and walkthrough refs in range (script) and read against their lines; diagram edges, labels and tones checked against the text. ER tables, types and FKs match public/data/northwind.sql. Verified on Northwind: FISSA and PARIS have no orders (91 customers, 89 ordering), order 10347 is the NULL-employee order, order 10251 has 4 lines and freight 48.53, a JOIN without ON gives a syntax error at the next keyword, and the table name after an alias gives 'invalid reference to FROM-clause entry for table'.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (3 drawn); PDF JSON 12 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 8 or fewer, labels). Limitation: the DOM JSON qa/tn/daily-common-05-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Combine rows of two tables with `INNER JOIN ... ON`, matching a foreign key to a primary key.",
          "Use table aliases and qualified column names; fix \"column reference is ambiguous\".",
          "Predict how many rows a join returns from the relationship (one-to-many, one-to-one).",
          "Explain why rows without a match disappear from an inner join.",
          "Spot row multiplication and the wrong totals it causes when you aggregate after a join.",
        ] },
      ],
    },
    {
      id: "why-split",
      heading: "Why tables are split, and how a join puts them back",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Why tables are split, and how a join puts them back"],
      blocks: [
        { type: "callout", tone: "definition", title: "Join", md: "Each fact is stored once: the company name lives in `customers`; an order stores only the **foreign key** `customer_id`, which points at the **primary key** of `customers` (day 31). A **join** builds result rows by combining a row of one table with the matching row of another. Picture two card files: for each order slip, find the customer card with the same code and clip them together. The matching rule is the **join condition**." },
        {
          type: "er",
          columns: "keys",
          tables: [
            { name: "customers", columns: [{ name: "customer_id", type: "varchar(10)", pk: true }, { name: "company_name", type: "varchar(100)", notNull: true }] },
            { name: "employees", columns: [{ name: "employee_id", type: "integer", pk: true }] },
            { name: "orders", columns: [{ name: "order_id", type: "integer", pk: true }, { name: "customer_id", type: "varchar(10)", fk: { table: "customers", column: "customer_id" } }, { name: "employee_id", type: "integer", fk: { table: "employees", column: "employee_id" } }, { name: "freight", type: "numeric(10,2)" }] },
            { name: "order_details", columns: [{ name: "order_id", type: "integer", pk: true, notNull: true, fk: { table: "orders", column: "order_id" } }, { name: "product_id", type: "integer", pk: true, notNull: true, fk: { table: "products", column: "product_id" } }, { name: "quantity", type: "integer", notNull: true }] },
            { name: "products", columns: [{ name: "product_id", type: "integer", pk: true }, { name: "category_id", type: "integer", fk: { table: "categories", column: "category_id" } }] },
            { name: "categories", columns: [{ name: "category_id", type: "integer", pk: true }, { name: "category_name", type: "varchar(50)", notNull: true }] },
          ],
          relations: [
            { from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" } },
            { from: { table: "orders", column: "employee_id" }, to: { table: "employees", column: "employee_id" } },
            { from: { table: "order_details", column: "order_id" }, to: { table: "orders", column: "order_id" } },
            { from: { table: "order_details", column: "product_id" }, to: { table: "products", column: "product_id" } },
            { from: { table: "products", column: "category_id" }, to: { table: "categories", column: "category_id" } },
          ],
          focus: ["orders", "customers"],
          caption: "Today's join keys, from the course's Northwind DDL. Each arrow is one `ON fk = pk` condition used in the examples.",
        },
      ],
    },
    {
      id: "inner-join-on",
      heading: "INNER JOIN ... ON",
      kicker: "3",
      layout: "wide",
      covers: ["INNER JOIN ... ON"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT o.order_id, c.company_name\nFROM orders o\nINNER JOIN customers c ON o.customer_id = c.customer_id", caption: "For every `orders` row, find the `customers` rows with the same `customer_id`; output one combined row per matching pair.", annotations: [
          { line: 3, note: "the join condition: FK = PK" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "An inner join keeps matched pairs",
            desc: "Each order row is compared with the customer rows on the ON condition. When the condition is true, one combined row goes to the result. When no customer matches, or the order's key is NULL, the order contributes no row. A customer with no orders also contributes no row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ord", label: "orders row", sub: "customer_id", shape: "db" },
              { id: "on", label: "ON keys equal?", shape: "diamond" },
              { id: "cust", label: "customers row", sub: "customer_id", shape: "db" },
              { id: "pair", label: "combined row", sub: "columns of both", tone: "result" },
              { id: "lost", label: "no row", sub: "no match or NULL key", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "ord", to: "on" },
              { from: "cust", to: "on" },
              { from: "on", to: "pair", label: "true" },
              { from: "on", to: "lost", label: "never true" },
            ],
            caption: "`INNER` is optional: `JOIN` alone means `INNER JOIN`. `ON` describes how the tables relate, not which rows you want: keep filters in `WHERE`.",
          },
        },
        { type: "comparison", title: "Standard join keys", columns: [{ title: "Foreign key = primary key" }], rows: [
          { label: "order to customer", cells: ["`orders.customer_id = customers.customer_id`"] },
          { label: "product to category", cells: ["`products.category_id = categories.category_id`"] },
          { label: "line to order", cells: ["`order_details.order_id = orders.order_id`"] },
        ], note: "PostgreSQL also accepts `USING (customer_id)` when both tables use the same column name; the course writes `ON` because it works in every case." },
      ],
    },
    {
      id: "aliases",
      heading: "Aliases and qualified names",
      kicker: "4",
      layout: "wide",
      covers: ["Aliases and qualified names"],
      blocks: [
        { type: "comparison", title: "Two terms", columns: [{ title: "Meaning" }, { title: "Example" }], rows: [
          { label: "table alias", cells: ["a short name for the length of the query", "`FROM orders o`"] },
          { label: "qualified name", cells: ["states which table a column comes from", "`o.order_id`"] },
        ] },
        {
          type: "compare",
          left: { title: "Errors", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["`SELECT customer_id ...` with both tables: \"column reference \"customer_id\" is ambiguous\".", "`orders.order_id` after `FROM orders o`: \"invalid reference to FROM-clause entry for table\"."] }] },
          right: { title: "Habits", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Qualify **every** column in a join query: readable, and safe if a same-named column is added later.", "Once aliased, use only the alias."] }] },
        },
      ],
    },
    {
      id: "row-count",
      heading: "How many rows come back",
      kicker: "5",
      layout: "wide",
      covers: ["How many rows come back"],
      blocks: [
        { type: "comparison", title: "Rows = matching pairs", columns: [{ title: "Rows after the join" }], rows: [
          { label: "`orders` (100) to `customers`", cells: ["100: one per order, each carrying its customer's columns"] },
          { label: "`orders` (100) to `order_details`", cells: ["250: one per line; the order's columns repeat on each of its lines"] },
          { label: "one-to-one partner", cells: ["at most as many as the smaller table"] },
        ], note: "Rule of thumb: one row for every row of the \"many\" side that finds a match." },
      ],
    },
    {
      id: "unmatched",
      heading: "Rows that do not match disappear",
      kicker: "6",
      layout: "wide",
      covers: ["Rows that do not match disappear"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A NULL key and a customer without orders both vanish",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id VARCHAR(5) PRIMARY KEY, company_name VARCHAR(40));\nCREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id VARCHAR(5) REFERENCES customers(customer_id));\nINSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste'), ('ANATR', 'Ana Trujillo'), ('PARIS', 'Paris specialites');\nINSERT INTO orders VALUES (1, 'ALFKI'), (2, 'ALFKI'), (3, 'ANATR'), (4, NULL);",
            code: "SELECT o.order_id, o.customer_id, c.company_name\nFROM orders o\nJOIN customers c ON o.customer_id = c.customer_id\nORDER BY o.order_id;",
            run: "pglite",
            output: {"kind":"table","columns":["order_id","customer_id","company_name"],"rows":[["1","ALFKI","Alfreds Futterkiste"],["2","ALFKI","Alfreds Futterkiste"],["3","ANATR","Ana Trujillo"]]},
            walkthrough: [
              { lines: [3, 3], md: "Order 4's NULL key equals nothing (day 35), so it has no partner. PARIS has no order, so it has no partner either. No error, no warning." },
              { lines: [1, 1], md: "ALFKI's name repeats on both of its orders: one row per matched order." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "In Northwind, order 10347 has no employee: `orders JOIN employees` gives 99 rows, not 100. FISSA and PARIS never ordered. Day 41's outer joins keep such rows. A count lower than expected after a join? Look for rows that lost their partner." },
      ],
    },
    {
      id: "multiplication",
      heading: "Row multiplication: the aggregation trap",
      kicker: "7",
      layout: "wide",
      covers: ["Row multiplication: the aggregation trap"],
      blocks: [
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "freight"], rows: [[10251, "48.53"]] },
            { type: "table", columns: ["order_id", "line"], rows: [[10251, 1], [10251, 2], [10251, 3], [10251, 4]] },
          ],
          op: "JOIN ON order_id",
          opLang: "text",
          output: { type: "table", columns: ["order_id", "freight", "line"], rows: [[10251, "48.53", 1], [10251, "48.53", 2], [10251, "48.53", 3], [10251, "48.53", 4]] },
          caption: "Order 10251 has four lines and freight 48.53 (checked in PGlite against the course's Northwind copy). After the join the freight appears four times, so `SUM(o.freight)` adds it four times. Over all orders: 23554.40 instead of 9851.61 (Example 5).",
        },
        {
          type: "example",
          example: {
            title: "Know the grain: sum line measures, not order columns",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, freight NUMERIC(8, 2));\nCREATE TABLE order_details (order_id INTEGER REFERENCES orders(order_id), product_id INTEGER, quantity INTEGER, PRIMARY KEY (order_id, product_id));\nINSERT INTO orders VALUES (1, 10.00), (2, 20.00);\nINSERT INTO order_details VALUES (1, 11, 5), (1, 42, 2), (1, 72, 1), (2, 14, 4);",
            code: "SELECT (SELECT SUM(freight) FROM orders) AS true_freight,\n       SUM(o.freight) AS freight_over_join,\n       SUM(od.quantity) AS units,\n       COUNT(*) AS joined_rows\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id;",
            run: "pglite",
            output: {"kind":"table","columns":["true_freight","freight_over_join","units","joined_rows"],"rows":[["30.00","50.00","12","4"]]},
            walkthrough: [
              { lines: [1, 1], md: "Freight summed on `orders` alone: 10 + 20." },
              { lines: [2, 2], md: "Order 1's 10.00 repeats on its 3 lines: 30 + 20 = 50.00, wrong." },
              { lines: [3, 4], md: "One joined row is **one order line**, so line measures such as `quantity` sum correctly." },
            ],
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "8",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "\"A join only adds columns\"", tone: "warning", blocks: [{ type: "prose", md: "A join can return **fewer** rows (unmatched rows dropped) or **more** rows (one row matches several). Check the row count before and after." }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Almost every useful query needs more than one table: revenue by customer country, products by category, employees per order. Correct keys and a clear idea of what each result row means separate a trustworthy report from a double-counted one." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT a.column, b.column\nFROM table_a a\nINNER JOIN table_b b ON a.key = b.key\nWHERE row_condition;", caption: "`INNER JOIN` and `JOIN` are the same. The alias follows the table name, with or without `AS`.", annotations: [
          { line: 3, note: "how the tables relate" },
          { line: 4, note: "which rows you want" },
        ] },
        { type: "code", lang: "sql", code: "SELECT b.label, COUNT(*) AS n\nFROM table_a a\nJOIN table_b b ON a.key = b.key\nGROUP BY b.label;", caption: "Combining a join with grouping." },
        { type: "table", columns: ["Part", "Meaning"], rows: [
          ["`table_a a`", "Table with alias `a`; use `a.column` from then on"],
          ["`ON a.key = b.key`", "Pairs rows whose keys are equal; NULL keys never match"],
          ["`JOIN` / `INNER JOIN`", "Keep only matched pairs"],
          ["`a.*`", "All columns of table `a` only"],
          ["`USING (key)`", "Shorthand when both tables have a column of the same name"],
        ] },
        { type: "table", columns: ["Relationship", "Example in Northwind", "Rows after the join"], rows: [
          ["One-to-many", "`customers` to `orders`", "One per order that has a customer"],
          ["One-to-many", "`orders` to `order_details`", "One per order line"],
          ["Many-to-one", "`products` to `categories`", "One per product that has a category"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: orders with customers, products with categories",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Orders with their customer names", "Example 2: Products with their category"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT o.order_id, o.order_date, c.company_name\nFROM orders o\nINNER JOIN customers c ON o.customer_id = c.customer_id\nORDER BY o.order_id\nLIMIT 4;", caption: "Example 1", annotations: [
          { line: 1, note: "every column qualified" },
          { line: 3, note: "aliases `o` and `c`" },
        ] },
        { type: "code", lang: "text", code: "order_id | order_date | company_name\n10248 | 1996-01-01 | Alfreds Futterkiste\n10249 | 1997-02-02 | Ana Trujillo Emparedados\n10250 | 1998-03-03 | Antonio Moreno Taquería\n10251 | 1996-04-04 | Around the Horn", caption: "Output shown in the lesson: the company name now sits next to the order." },
        { type: "code", lang: "sql", code: "SELECT p.product_id, p.product_name, c.category_name, p.unit_price\nFROM products p\nJOIN categories c ON p.category_id = c.category_id\nORDER BY p.product_id\nLIMIT 4;", caption: "Example 2: every product has a category, so one row per product", annotations: [
          { line: 3, note: "FK `products.category_id` = PK" },
        ] },
        { type: "code", lang: "text", code: "product_id | product_name | category_name | unit_price\n1 | Chai | Beverages | 18.00\n2 | Chang | Beverages | 19.00\n3 | Aniseed Syrup | Condiments | 10.00\n4 | Chef Anton's Cajun Seasoning | Condiments | 22.00", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: counting after a join, a row that disappears",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Counting rows after a join", "Example 4: A row that disappears"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS joined_rows,\n       COUNT(DISTINCT o.order_id) AS distinct_orders\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id;", caption: "Example 3: 250 lines for 100 orders" },
        { type: "code", lang: "text", code: "joined_rows | distinct_orders\n250 | 100", caption: "Output shown in the lesson: one row per line; the order columns repeat." },
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS joined_orders,\n       COUNT(*) FILTER (WHERE o.order_id = 10347) AS order_10347\nFROM orders o\nJOIN employees e ON o.employee_id = e.employee_id;", caption: "Example 4: order 10347 has a NULL `employee_id`", annotations: [
          { line: 2, note: "proves 10347 is the missing one" },
        ] },
        { type: "code", lang: "text", code: "joined_orders | order_10347\n99 | 0", caption: "Output shown in the lesson: dropped silently, no error, no warning." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: row multiplication, a correct grouped join",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: Row multiplication in action", "Example 6: Join, group and aggregate correctly"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT SUM(o.freight) AS freight_over_join,\n       COUNT(*) AS joined_rows,\n       COUNT(DISTINCT o.order_id) AS orders\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id;", caption: "Example 5", annotations: [
          { line: 1, note: "an order-level column summed per line" },
        ] },
        { type: "code", lang: "text", code: "freight_over_join | joined_rows | orders\n23554.40 | 250 | 100", caption: "Output shown in the lesson. The real freight of all orders is 9851.61 (day 36)." },
        { type: "code", lang: "sql", code: "SELECT c.category_name,\n       COUNT(*) AS products,\n       ROUND(AVG(p.unit_price), 2) AS avg_price\nFROM products p\nJOIN categories c ON p.category_id = c.category_id\nGROUP BY c.category_name\nORDER BY products DESC, c.category_name;", caption: "Example 6: one joined row is one product", annotations: [
          { line: 2, note: "counts products" },
          { line: 3, note: "product-level column: safe" },
        ] },
        { type: "code", lang: "text", code: "category_name | products | avg_price\nConfections | 13 | 25.16\nBeverages | 12 | 37.98\nCondiments | 12 | 23.06\nSeafood | 12 | 20.68\nDairy Products | 10 | 28.73\nGrains/Cereals | 7 | 20.25\nMeat/Poultry | 6 | 54.01\nProduce | 5 | 32.37", caption: "Output shown in the lesson: day 37's summary by category, now with names." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Joins at work", columns: [{ title: "How" }, { title: "Why" }], rows: [
          { label: "Readable reports", cells: ["join fact tables to lookup tables (Examples 1, 2, 6)", "names instead of codes"] },
          { label: "Line-level analysis", cells: ["`order_details` with `orders` (Example 3)", "revenue needs price and quantity plus dates and customers; grain: one row per line"] },
          { label: "Data validation", cells: ["row counts before and after (Example 4)", "finds orphan rows and missing keys when loading a warehouse"] },
          { label: "Avoiding double counting", cells: ["ask what one joined row is (Example 5)", "before revenue, freight or headcounts across tables; a standard interview question"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Unprefixed `customer_id` in both tables: ambiguous.",
            "`o.order_id = c.customer_id`: runs, returns nothing or nonsense.",
            "No `ON` clause: syntax error at the next keyword.",
            "Table name after giving an alias.",
            "Summing an order-level column over order lines.",
            "Expecting every order to survive NULL keys: 99, not 100.",
            "Filters in `ON` out of habit.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`o.customer_id`.",
            "Foreign key = primary key.",
            "Always write `ON` (day 42 shows the one exception).",
            "Use the alias.",
            "Sum line measures; know the grain.",
            "Check counts before and after.",
            "Filters in `WHERE`: for outer joins it matters (day 41).",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Shape", md: "`FROM a JOIN b ON a.fk = b.pk`, alias both, qualify every column" },
          { term: "Inner join", md: "drops unmatched rows; rows = matched pairs" },
          { term: "Northwind counts", md: "orders to details: 250 rows; orders to employees: 99" },
          { term: "Before summing", md: "ask: what is one row now?" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 41 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Query 1", md: "`order_id`, product name and line quantity for order 10250, joining `order_details` to `products`, by product name." },
          { title: "Query 2", md: "Each shipper's company name with the number of orders it carried, joining `orders` to `shippers`." },
          { title: "Check", md: "Query 1: three lines. Query 2: 34, 33 and 33, adding up to 100." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1) lines of order 10250\nSELECT od.order_id, p.product_name, od.quantity\nFROM order_details od\nJOIN products p ON od.product_id = p.product_id\nWHERE od.order_id = 10250\nORDER BY p.product_name;\n\n-- (2) orders per shipper\nSELECT s.company_name, COUNT(*) AS orders\nFROM orders o\nJOIN shippers s ON o.ship_via = s.shipper_id\nGROUP BY s.company_name\nORDER BY orders DESC, s.company_name;",
            run: "none",
            output: { kind: "text", text: "query 1: 10250 | Guaraná Fantástica | 13; 10250 | Ikura | 11; 10250 | Thüringer Rostbratwurst | 12\nquery 2: Speedy Express 34, Federal Shipping 33, United Package 33" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run of these queries against the course's Northwind copy.",
            walkthrough: [
              { lines: [4, 5], md: "Join on the key; filter in `WHERE`." },
              { lines: [11, 12], md: "`ship_via` is the foreign key to `shippers.shipper_id`; one joined row is one order." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 41 (outer joins)", md: "Run `SELECT COUNT(*) FROM customers;` and `SELECT COUNT(DISTINCT customer_id) FROM orders;` and compare: the difference is the customers an inner join would lose. Day 41: `LEFT`, `RIGHT` and `FULL` joins keep them." },
      ],
    },
  ],
  takeaways: [
    "A join combines rows where the `ON` condition is true; usually foreign key = primary key.",
    "`JOIN` means `INNER JOIN`: unmatched rows and NULL keys are dropped.",
    "Alias tables and qualify columns; an unqualified shared name is ambiguous.",
    "One-to-many joins repeat the \"one\" side on every matched \"many\" row.",
    "Aggregating a repeated column after a join overcounts: know the grain.",
  ],
});
