import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/joins/multiple-joins.md (/notes/multiple-joins). Converter TS4. */
const MJ = "DROP TABLE IF EXISTS customers, orders, categories, shippers, products, order_details CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Germany'),\n  ('ANATR', 'Ana Trujillo Emparedados', 'Mexico'),\n  ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Spain'),\n  ('PARIS', 'Paris specialites', 'France');\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, ship_via int, freight numeric);\nINSERT INTO orders VALUES (10643, 'ALFKI', 6, 1, 29.46), (10692, 'ALFKI', 4, 2, 61.02), (10308, 'ANATR', 7, 3, 1.61);\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (8, 'Seafood');\nCREATE TABLE shippers (shipper_id int PRIMARY KEY, company_name text);\nINSERT INTO shippers VALUES (1, 'Speedy Express'), (2, 'United Package'), (3, 'Federal Shipping');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric);\nINSERT INTO products VALUES\n  (1, 'Chai', 1, 18), (2, 'Chang', 1, 19), (3, 'Aniseed Syrup', 2, 10), (4, 'Ikura', 8, 31);\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric, quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18, 15, 0.25), (10643, 2, 19, 21, 0.25), (10692, 3, 10, 20, 0), (10308, 1, 18, 1, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:multiple-joins",
  sourceHash: "8fe32874dc44",
  title: "Multiple joins: chaining tables along their keys",
  summary: "How several joins chain left to right along the foreign-key path, why outer joins must stay outer down the optional chain, and how to avoid fan-out and double counting by joining many-to-one or pre-aggregating.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS4", notes: ["Content: passed. ER key path matches northwind.sql (suppliers/supplier_id exist); sample examples 5-6 (double count, pre-aggregate) carry sample outputNotes; no whole-data figure quoted.","Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: follow the foreign keys",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "How it works", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "A multi-join query applies joins **left to right**: `A JOIN B ON ... JOIN C ON ...` joins `C` to the result of `A JOIN B`. Each `ON` can reference **any table already joined**.",
        },
        {
          type: "prose",
          md: "\"Revenue by category per customer\" touches customers, orders, order_details, products and categories. Multiple joins chain them **along their keys**.",
        },
        {
          type: "er",
          columns: "keys",
          tables: [
            { name: "customers", columns: [{ name: "customer_id", type: "text", pk: true }] },
            {
              name: "orders",
              columns: [
                { name: "order_id", type: "int", pk: true },
                { name: "customer_id", type: "text", fk: { table: "customers", column: "customer_id" } },
                { name: "employee_id", type: "int", fk: { table: "employees", column: "employee_id" } },
                { name: "ship_via", type: "int", fk: { table: "shippers", column: "shipper_id" } },
              ],
            },
            {
              name: "order_details",
              note: "fact: 1 row per line",
              columns: [
                { name: "order_id", type: "int", fk: { table: "orders", column: "order_id" } },
                { name: "product_id", type: "int", fk: { table: "products", column: "product_id" } },
              ],
            },
            {
              name: "products",
              columns: [
                { name: "product_id", type: "int", pk: true },
                { name: "category_id", type: "int", fk: { table: "categories", column: "category_id" } },
                { name: "supplier_id", type: "int", fk: { table: "suppliers", column: "supplier_id" } },
              ],
            },
            { name: "categories", columns: [{ name: "category_id", type: "int", pk: true }] },
            { name: "suppliers", columns: [{ name: "supplier_id", type: "int", pk: true }] },
            { name: "employees", columns: [{ name: "employee_id", type: "int", pk: true }] },
            { name: "shippers", columns: [{ name: "shipper_id", type: "int", pk: true }] },
          ],
          relations: [
            { from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" } },
            { from: { table: "orders", column: "employee_id" }, to: { table: "employees", column: "employee_id" } },
            { from: { table: "orders", column: "ship_via" }, to: { table: "shippers", column: "shipper_id" } },
            { from: { table: "order_details", column: "order_id" }, to: { table: "orders", column: "order_id" } },
            { from: { table: "order_details", column: "product_id" }, to: { table: "products", column: "product_id" } },
            { from: { table: "products", column: "category_id" }, to: { table: "categories", column: "category_id" } },
            { from: { table: "products", column: "supplier_id" }, to: { table: "suppliers", column: "supplier_id" } },
          ],
          focus: ["order_details"],
          caption: "The printed key-path pictures, redrawn: Northwind's foreign keys. Every arrow from `order_details` upwards is **many-to-one**, so joining upwards from the fact table keeps one row per order line and never fans out.",
        },
        {
          type: "margin",
          tone: "definition",
          md: "Logical model: left to right. The planner can **reorder inner joins** freely; **outer joins restrict** reordering.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Why it matters and the syntax",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Each join extends the result",
            provenance: "conceptual",
            direction: "right",
            desc: "FROM a, then JOIN b gives a result; JOIN c is joined to that result; LEFT JOIN d is joined last and keeps every row so far.",
            nodes: [
              { id: "a", label: "a" },
              { id: "ab", label: "a JOIN b" },
              { id: "abc", label: "... JOIN c", sub: "ON may use a, b" },
              { id: "d", label: "... LEFT JOIN d", sub: "keeps rows so far", tone: "result" },
            ],
            edges: [{ from: "a", to: "ab" }, { from: "ab", to: "abc" }, { from: "abc", to: "d" }],
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT ...\nFROM a\nJOIN b ON b.a_id = a.id\nJOIN c ON c.b_id = b.id\nLEFT JOIN d ON d.c_id = c.id;",
          caption: "Syntax, as printed.",
          annotations: [{ line: 4, note: "`c` joins to the result of `a JOIN b`." }, { line: 5, note: "Outer join last: keeps every row so far.", tone: "result" }],
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "Most interview problems need **three to five tables**.",
            "Skills tested: finding the **key path**, keeping **outer joins outer**, avoiding **fan-out** when aggregating.",
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Simple and intermediate examples",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Order lines with customer and product names",
            lang: "sql",
            setup: MJ,
            code: "SELECT o.order_id, c.company_name, p.product_name, od.quantity\nFROM orders o\nJOIN customers c      ON c.customer_id = o.customer_id\nJOIN order_details od ON od.order_id   = o.order_id\nJOIN products p       ON p.product_id  = od.product_id\nORDER BY o.order_id, p.product_name\nLIMIT 6;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 5], md: "Three joins along the key path: orders to customers, orders to lines, lines to products." },
              { lines: [6, 7], md: "One row per order line." },
            ],
            outputNote: "Source queries as printed, run on a few Northwind-shaped rows (3 orders, 4 lines), not the full dataset.",
            output: {
              kind: "table",
              columns: ["order_id", "company_name", "product_name", "quantity"],
              rows: [
                ["10308", "Ana Trujillo Emparedados", "Chai", "1"],
                ["10643", "Alfreds Futterkiste", "Chai", "15"],
                ["10643", "Alfreds Futterkiste", "Chang", "21"],
                ["10692", "Alfreds Futterkiste", "Aniseed Syrup", "20"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Revenue by category",
            lang: "sql",
            setup: MJ,
            code: "SELECT cat.category_name,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\nFROM order_details od\nJOIN products p     ON p.product_id = od.product_id\nJOIN categories cat ON cat.category_id = p.category_id\nGROUP BY cat.category_name\nORDER BY revenue DESC;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 5], md: "order_details to products to categories: each step many-to-one, so no fan-out." },
              { lines: [2, 2], md: "Line revenue = price x quantity x (1 - discount)." },
            ],
            output: { kind: "table", columns: ["category_name", "revenue"], rows: [["Beverages", "519.75"], ["Condiments", "200.00"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Revenue by shipper",
            lang: "sql",
            setup: MJ,
            code: "SELECT s.company_name,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\nFROM order_details od\nJOIN orders o   ON o.order_id = od.order_id\nJOIN shippers s ON s.shipper_id = o.ship_via\nGROUP BY s.company_name\nORDER BY revenue DESC;",
            run: "pglite",
            walkthrough: [{ lines: [4, 5], md: "order_details to orders to shippers, via `ship_via`." }],
            output: {
              kind: "table",
              columns: ["company_name", "revenue"],
              rows: [["Speedy Express", "501.75"], ["United Package", "200.00"], ["Federal Shipping", "18.00"]],
            },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: stay LEFT, and aggregate before joining",
      kicker: "4",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Distinct categories bought, keeping customers with none",
            lang: "sql",
            setup: MJ,
            code: "SELECT c.customer_id,\n       COUNT(DISTINCT p.category_id) AS categories_bought\nFROM customers c\nLEFT JOIN orders o         ON o.customer_id = c.customer_id\nLEFT JOIN order_details od ON od.order_id   = o.order_id\nLEFT JOIN products p       ON p.product_id  = od.product_id\nGROUP BY c.customer_id\nORDER BY categories_bought DESC, c.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [4, 6], md: "After the first `LEFT JOIN`, every join stays `LEFT`; an inner join here would drop FISSA and PARIS." },
              { lines: [2, 2], md: "`COUNT(DISTINCT ...)` ignores NULLs: customers with no orders get 0." },
            ],
            output: { kind: "table", columns: ["customer_id", "categories_bought"], rows: [["ALFKI", "2"], ["ANATR", "1"], ["FISSA", "0"], ["PARIS", "0"]] },
          },
        },
        {
          type: "compare",
          left: {
            title: "Sum freight after joining lines",
            tone: "warning",
            blocks: [{ type: "prose", md: "Order 10643 has **two** lines, so its freight is added **twice**." }],
          },
          right: {
            title: "Aggregate lines per order first",
            tone: "result",
            blocks: [{ type: "prose", md: "`order_rev` has one row per order; joining it to `orders` is one-to-one, so freight counts once." }],
          },
          verdict: "`freight` lives on `orders`, revenue on `order_details`: bring both to the **order grain** before combining.",
        },
        {
          type: "example",
          example: {
            title: "The double count, shown",
            lang: "sql",
            setup: MJ,
            code: "SELECT o.employee_id, SUM(o.freight) AS freight\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id\nGROUP BY o.employee_id\nORDER BY o.employee_id;",
            run: "pglite",
            outputNote: "Run on the few Northwind-shaped rows above (3 orders), not the full dataset.",
            walkthrough: [
              { lines: [3, 3], md: "Joining child lines repeats each order once per line." },
              { lines: [1, 1], md: "Employee 6's only order (freight 29.46) has two lines: 58.92." },
            ],
            output: { kind: "table", columns: ["employee_id", "freight"], rows: [["4", "61.02"], ["6", "58.92"], ["7", "1.61"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Pre-aggregate, then join (as printed)",
            lang: "sql",
            setup: MJ,
            code: "WITH order_rev AS (\n  SELECT order_id, SUM(unit_price * quantity * (1 - discount)) AS revenue\n  FROM order_details\n  GROUP BY order_id\n)\nSELECT o.employee_id,\n       ROUND(SUM(r.revenue)::numeric, 2) AS revenue,\n       SUM(o.freight)                    AS freight\nFROM orders o\nJOIN order_rev r ON r.order_id = o.order_id\nWHERE o.employee_id IS NOT NULL\nGROUP BY o.employee_id\nORDER BY revenue DESC\nLIMIT 5;",
            run: "pglite",
            outputNote: "Run on the few Northwind-shaped rows above (3 orders), not the full dataset.",
            walkthrough: [
              { lines: [1, 5], md: "One revenue row per order." },
              { lines: [10, 10], md: "One-to-one join: each order's freight counted once." },
              { lines: [11, 11], md: "Drop orders with no employee." },
            ],
            output: {
              kind: "table",
              columns: ["employee_id", "revenue", "freight"],
              rows: [["6", "501.75", "29.46"], ["4", "200.00", "61.02"], ["7", "18.00", "1.61"]],
            },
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
          type: "bullets",
          style: "cross",
          items: [
            "An `INNER JOIN` **after a `LEFT JOIN`** on the optional side: silently drops the unmatched rows.",
            "**Summing a parent-level column** (`freight`) after joining child rows.",
            "Joining **two independent child tables** of the same parent: rows multiply (many x many).",
            "**Skipping a table** in the path (joining `orders` to `products` directly).",
            "**Missing aliases** in long queries.",
          ],
        },
      ],
    },
    {
      id: "in-practice",
      heading: "Real world, PostgreSQL and performance",
      kicker: "6",
      covers: ["Real-world scenarios", "PostgreSQL specifics", "Performance"],
      blocks: [
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Star-schema reports**: one fact table joined to several dimensions.",
            "**Customer 360 views** combining orders, payments and support tickets.",
            "**Data exports** that denormalise many tables.",
          ],
        },
        {
          type: "glossary",
          items: [
            {
              term: "join_collapse_limit (8)",
              md: "With more explicit joins than this, the planner stops searching all join orders and follows the **written order** more closely.",
              tone: "advanced",
            },
            { term: "from_collapse_limit (8)", md: "Controls flattening of subqueries in `FROM`.", tone: "advanced" },
            { term: "FK indexes", md: "PostgreSQL does **not** create indexes on foreign-key columns automatically.", tone: "warning" },
          ],
        },
        {
          type: "steps",
          items: [
            { title: "Start from the most selective filter" },
            { title: "Index every foreign key" },
            { title: "Pre-aggregate child tables", md: "In a CTE or subquery, when you only need totals." },
            { title: "Check EXPLAIN ANALYZE row estimates", md: "Bad estimates on long chains cause poor join orders." },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "In what order are multiple joins evaluated?",
        "Why does a LEFT JOIN followed by an INNER JOIN lose rows?",
        "How do you avoid double counting across joins?",
        "What happens when you join two child tables of the same parent?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "In what order are joins evaluated?",
              md: "**Logically left to right.** The planner may reorder inner joins for speed, but the result is the same.",
            },
            {
              title: "Why does LEFT then INNER lose rows?",
              md: "The inner join needs a match on the **NULL-extended columns**, which fails, so those rows are removed.",
            },
            {
              title: "How do you avoid double counting?",
              md: "Aggregate each child table to the **parent's grain** before joining, or join only **many-to-one** from the fact table.",
            },
            { title: "Two child tables of the same parent?", md: "Rows multiply: each parent gives **(children in A) x (children in B)** rows." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Follow the foreign-key path; do not skip tables.",
    "Once `LEFT`, stay `LEFT` along the optional chain.",
    "Join many-to-one from the fact table to avoid fan-out.",
    "Pre-aggregate before joining parent-level measures.",
    "Index every join key.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    { index: 0, reason: "Plain-text foreign-key path; redrawn natively as the Northwind ER diagram in section 1 (same tables and keys)." },
    { index: 7, reason: "Plain-text many-to-one picture; its point is drawn as the ER diagram (focus on order_details) and its caption in section 1." },
  ],
});
