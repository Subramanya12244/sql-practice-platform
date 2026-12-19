import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data: a slice of Northwind with its real column names (frontend/public/data/northwind.sql). */
const NW = `CREATE TABLE categories (category_id integer PRIMARY KEY, category_name text NOT NULL);
CREATE TABLE products (product_id integer PRIMARY KEY, product_name text NOT NULL,
  category_id integer REFERENCES categories, unit_price numeric(10,2));
CREATE TABLE customers (customer_id varchar(10) PRIMARY KEY, company_name text NOT NULL, city text, country text);
CREATE TABLE orders (order_id integer PRIMARY KEY, customer_id varchar(10) REFERENCES customers, order_date date);
CREATE TABLE order_details (order_id integer REFERENCES orders, product_id integer REFERENCES products,
  unit_price numeric(10,2) NOT NULL, quantity integer NOT NULL, PRIMARY KEY (order_id, product_id));
INSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (7, 'Produce');
INSERT INTO products VALUES (1, 'Chai', 1, 18), (2, 'Chang', 1, 19), (3, 'Aniseed Syrup', 2, 10),
  (14, 'Tofu', 7, 23.25), (39, 'Chartreuse verte', 1, 18);
INSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste', 'Berlin', 'Germany'),
  ('ANATR', 'Ana Trujillo Emparedados', 'México D.F.', 'Mexico'), ('BONAP', 'Bon app''', 'Marseille', 'France');
INSERT INTO orders VALUES (10248, 'BONAP', '1996-07-04'), (10249, 'ALFKI', '1996-07-05'),
  (10250, 'BONAP', '1996-07-08'), (10251, 'ANATR', '1996-07-08');
INSERT INTO order_details VALUES (10248, 1, 14.40, 12), (10248, 14, 18.60, 10), (10248, 2, 15.20, 5),
  (10249, 39, 14.40, 9), (10249, 3, 8.00, 40), (10250, 1, 14.40, 35), (10250, 3, 8.00, 6), (10251, 2, 15.20, 6);`;

/** Handwritten counterpart of content/notes/advanced-sql/normalization.md (/notes/normalization). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:normalization",
  sourceHash: "a40de99582b4",
  title: "Normalization: store each fact once",
  summary: "Functional dependencies and the normal forms 1NF, 2NF, 3NF and BCNF; the update, insert and delete anomalies they prevent; measuring redundancy in a flat table; checking a dependency with SQL; decomposing a flat table to 3NF; and when to denormalise on purpose.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS1", notes: [
    "Content: passed. Converter correction checked: the printed `HAVING COUNT(DISTINCT category_id) <= 1` on the primary key lists rows where the rule holds and proves nothing; the note keeps it verbatim with that walkthrough, adds the violation search (`> 1`, zero rows) and shows the same check catching a planted update anomaly (BONAP Marseille / Paris); the 'inside one transaction' wording is labelled (no BEGIN in the printed code). Checks: side-by-side read of content/notes/advanced-sql/normalization.md; all 7 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; walkthrough counts (Bon app' on 5 lines, Beverages on 5; 8 -> 3/4/8 rows) match the outputs; gate handwrittenNotes -t note:normalization passed (all PGlite outputs re-run); walkthrough and annotation line refs counted.",
    "Visual: diagram specs read: transitive-dependency arrows read 'determines' in the right direction; UNF->1NF->2NF->3NF flow matches the printed sketch; decomposition row counts match the run. Static: 0 broken/long/crowded. PDF (re-run): 16 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so pixel-level rendering is unverified.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: one fact, one place",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Normalization", md: "**Decomposing tables to remove redundancy and update anomalies**, guided by **functional dependencies**: A -> B means a value of A determines exactly one value of B. If a customer's city is stored on every order, changing it means updating hundreds of rows, and missing one leaves the data contradicting itself." },
        {
          type: "glossary",
          items: [
            { term: "1NF", md: "Atomic values, no repeating groups, each row identifiable by a key.", tag: "first" },
            { term: "2NF", md: "1NF, and no non-key column depends on only **part** of a composite key.", tag: "partial" },
            { term: "3NF", md: "2NF, and no non-key column depends on another non-key column (**no transitive dependency**).", tag: "transitive" },
            { term: "BCNF", md: "For every non-trivial dependency A -> B, **A is a superkey**.", tag: "strict", tone: "advanced" },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "Prevents **insert, update and delete anomalies**.",
            "Smaller, consistent tables; constraints become simple.",
            "Interviewers ask you to **normalise a flat table** and explain each normal form.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: dependencies drive the splits",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "List the attributes and the dependencies between them" },
            { title: "Pick the key" },
            { title: "Split", md: "Repeating groups (1NF), partial dependencies (2NF), transitive dependencies (3NF).", tone: "definition" },
            { title: "Link the pieces with foreign keys", md: "Joins reassemble the original view.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A transitive dependency",
            desc: "order_id determines customer_id, and customer_id determines city. So order_id determines city only indirectly, through customer_id. 3NF moves city to the customers table, keyed by customer_id.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "o", label: "order_id", sub: "key of orders", tone: "definition" },
              { id: "c", label: "customer_id", sub: "non-key in orders" },
              { id: "city", label: "city", sub: "belongs to customers", tone: "warning" },
            ],
            edges: [
              { from: "o", to: "c", label: "determines" },
              { from: "c", to: "city", label: "determines" },
            ],
            caption: "Arrows read \"determines\" (A -> B). order_id -> city holds only through customer_id.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: flat versus 3NF",
      kicker: "3",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `-- Unnormalised
orders_flat(order_id, customer_name, customer_city, product_names_csv, ...)

-- 3NF decomposition
customers(customer_id PK, company_name, city, country)
orders(order_id PK, customer_id FK, order_date)
products(product_id PK, product_name, category_id FK, unit_price)
order_details(order_id FK, product_id FK, quantity, unit_price, PRIMARY KEY (order_id, product_id))`,
          caption: "As printed: table outlines, not runnable DDL.",
          annotations: [
            { line: 2, note: "Customer facts repeat per order; products packed into one string.", tone: "warning" },
            { line: 5, note: "City stored **once**, keyed by customer." },
            { line: 6, note: "Order points to its customer." },
            { line: 8, note: "One row per order line; composite key.", tone: "result" },
          ],
        },
        {
          type: "er",
          tables: [
            { name: "customers", columns: [{ name: "customer_id", type: "varchar(10)", pk: true }, { name: "company_name", type: "text" }, { name: "city", type: "text" }, { name: "country", type: "text" }] },
            { name: "orders", columns: [{ name: "order_id", type: "integer", pk: true }, { name: "customer_id", type: "varchar(10)", fk: { table: "customers", column: "customer_id" } }, { name: "order_date", type: "date" }] },
            { name: "products", columns: [{ name: "product_id", type: "integer", pk: true }, { name: "product_name", type: "text" }, { name: "category_id", type: "integer" }, { name: "unit_price", type: "numeric" }] },
            { name: "order_details", columns: [{ name: "order_id", type: "integer", pk: true, fk: { table: "orders", column: "order_id" } }, { name: "product_id", type: "integer", pk: true, fk: { table: "products", column: "product_id" } }, { name: "quantity", type: "integer" }, { name: "unit_price", type: "numeric" }] },
          ],
          relations: [
            { from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" }, label: "N : 1" },
            { from: { table: "order_details", column: "order_id" }, to: { table: "orders", column: "order_id" }, label: "N : 1" },
            { from: { table: "order_details", column: "product_id" }, to: { table: "products", column: "product_id" }, label: "N : 1" },
          ],
          caption: "The 3NF decomposition above, with Northwind's real column types. `category_id` also references `categories` (not drawn).",
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple examples: see and count the redundancy",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Denormalised view: the spreadsheet layout",
            lang: "sql",
            setup: NW,
            code: `SELECT o.order_id, c.company_name, c.city, p.product_name, cat.category_name, od.quantity
FROM orders o
JOIN customers c   ON c.customer_id = o.customer_id
JOIN order_details od ON od.order_id = o.order_id
JOIN products p    ON p.product_id = od.product_id
JOIN categories cat ON cat.category_id = p.category_id
ORDER BY o.order_id
LIMIT 8;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_id", "company_name", "city", "product_name", "category_name", "quantity"],
              rows: [
                ["10248", "Bon app'", "Marseille", "Chai", "Beverages", "12"],
                ["10248", "Bon app'", "Marseille", "Chang", "Beverages", "5"],
                ["10248", "Bon app'", "Marseille", "Tofu", "Produce", "10"],
                ["10249", "Alfreds Futterkiste", "Berlin", "Aniseed Syrup", "Condiments", "40"],
                ["10249", "Alfreds Futterkiste", "Berlin", "Chartreuse verte", "Beverages", "9"],
                ["10250", "Bon app'", "Marseille", "Chai", "Beverages", "35"],
                ["10250", "Bon app'", "Marseille", "Aniseed Syrup", "Condiments", "6"],
                ["10251", "Ana Trujillo Emparedados", "México D.F.", "Chang", "Beverages", "6"],
              ],
            },
            walkthrough: [
              { lines: [3, 6], md: "Four joins reassemble the flat view from the normalised tables." },
              { lines: [1, 1], md: "Bon app' and Marseille appear on **5 lines**; Beverages on 5. A spreadsheet stores each copy." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "How often would each city repeat?",
            lang: "sql",
            setup: NW,
            code: `SELECT c.customer_id, c.city, COUNT(*) AS copies_in_flat_table
FROM customers c
JOIN orders o ON o.customer_id = c.customer_id
JOIN order_details od ON od.order_id = o.order_id
GROUP BY c.customer_id, c.city
ORDER BY copies_in_flat_table DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "city", "copies_in_flat_table"], rows: [["BONAP", "Marseille", "5"], ["ALFKI", "Berlin", "2"], ["ANATR", "México D.F.", "1"]] },
            walkthrough: [{ lines: [1, 5], md: "One flat row per order line, so the city repeats once per line. Normalised, it is stored **once** per customer." }],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: 1NF and checking a dependency",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A comma-separated list: fine to display, not to store",
            lang: "sql",
            setup: NW,
            code: `SELECT o.order_id,
       STRING_AGG(p.product_name, ', ' ORDER BY p.product_name) AS products_csv
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
JOIN products p ON p.product_id = od.product_id
GROUP BY o.order_id
ORDER BY o.order_id
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "products_csv"], rows: [["10248", "Chai, Chang, Tofu"], ["10249", "Aniseed Syrup, Chartreuse verte"], ["10250", "Aniseed Syrup, Chai"], ["10251", "Chang"]] },
            walkthrough: [
              { lines: [2, 2], md: "`STRING_AGG` packs many rows into one string: a **repeating group**, the 1NF violation." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Why not store it", md: "\"Orders containing Chai\" against such a column needs `LIKE '%Chai%'` and breaks on similar names. The normalised `order_details` table answers it with an **exact join**." },
        {
          type: "example",
          example: {
            title: "product_id -> category_id, as printed",
            lang: "sql",
            setup: NW,
            code: `SELECT product_id, COUNT(DISTINCT category_id) AS categories
FROM products
GROUP BY product_id
HAVING COUNT(DISTINCT category_id) <= 1
ORDER BY product_id
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "categories"], rows: [["1", "1"], ["2", "1"], ["3", "1"], ["14", "1"], ["39", "1"]] },
            walkthrough: [
              { lines: [4, 4], md: "`<= 1` lists products where the rule **holds**. That proves little: `product_id` is the primary key, so each group has one row, and `LIMIT 5` shows only five." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Search for violations instead: expect zero rows",
            lang: "sql",
            setup: NW,
            code: `SELECT product_id, COUNT(DISTINCT category_id) AS categories
FROM products
GROUP BY product_id
HAVING COUNT(DISTINCT category_id) > 1;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "categories"], rows: [] },
            walkthrough: [{ lines: [4, 4], md: "A dependency A -> B holds when **no** A has more than one B. Zero rows means it holds." }],
          },
        },
        {
          type: "example",
          example: {
            title: "The same check finds an update anomaly",
            lang: "sql",
            setup: `${NW}
CREATE TABLE flat AS
SELECT o.order_id, c.customer_id, c.city, od.product_id
FROM orders o JOIN customers c USING (customer_id) JOIN order_details od USING (order_id);
UPDATE flat SET city = 'Paris' WHERE order_id = 10250 AND product_id = 1;`,
            code: `SELECT customer_id, COUNT(DISTINCT city) AS cities, STRING_AGG(DISTINCT city, ' / ') AS values_seen
FROM flat
GROUP BY customer_id
HAVING COUNT(DISTINCT city) > 1;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "cities", "values_seen"], rows: [["BONAP", "2", "Marseille / Paris"]] },
            walkthrough: [
              { lines: [1, 4], md: "In the flat copy one of BONAP's five rows was changed to Paris (setup). customer_id -> city no longer holds: the data **contradicts itself**." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-examples",
      heading: "Advanced: decompose a flat table to 3NF",
      kicker: "6",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "flat -> n_customers, n_orders, n_lines",
            lang: "sql",
            setup: `DISCARD TEMP;  -- start without leftover temp tables
${NW}`,
            code: `CREATE TEMP TABLE flat AS
SELECT o.order_id, o.order_date, c.customer_id, c.company_name, c.city, c.country,
       od.product_id, p.product_name, od.quantity, od.unit_price
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
JOIN order_details od ON od.order_id = o.order_id
JOIN products p ON p.product_id = od.product_id;

CREATE TEMP TABLE n_customers AS SELECT DISTINCT customer_id, company_name, city, country FROM flat;
CREATE TEMP TABLE n_orders    AS SELECT DISTINCT order_id, order_date, customer_id FROM flat;
CREATE TEMP TABLE n_lines     AS SELECT order_id, product_id, quantity, unit_price FROM flat;

SELECT 'flat' AS tbl, COUNT(*) FROM flat
UNION ALL SELECT 'n_customers', COUNT(*) FROM n_customers
UNION ALL SELECT 'n_orders', COUNT(*) FROM n_orders
UNION ALL SELECT 'n_lines', COUNT(*) FROM n_lines;`,
            run: "pglite",
            output: { kind: "table", columns: ["tbl", "count"], rows: [["flat", "8"], ["n_customers", "3"], ["n_orders", "4"], ["n_lines", "8"]] },
            walkthrough: [
              { lines: [1, 7], md: "Build the flat staging table: one row per order line, everything repeated." },
              { lines: [9, 10], md: "`DISTINCT` collapses the copies: customer facts once per customer, order facts once per order." },
              { lines: [11, 11], md: "Line facts stay one per line." },
              { lines: [13, 16], md: "8 flat rows become 3 customers, 4 orders, 8 lines." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One flat table, three 3NF tables",
            desc: "The flat table with 8 rows is split by DISTINCT projections into n_customers with 3 rows, n_orders with 4 rows and n_lines with 8 rows.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "flat", label: "flat", sub: "8 rows", tone: "warning", shape: "db" },
              { id: "nc", label: "n_customers", sub: "3 rows", tone: "result", shape: "db" },
              { id: "no", label: "n_orders", sub: "4 rows", tone: "result", shape: "db" },
              { id: "nl", label: "n_lines", sub: "8 rows", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "flat", to: "nc", label: "DISTINCT customer cols" },
              { from: "flat", to: "no", label: "DISTINCT order cols" },
              { from: "flat", to: "nl", label: "line cols" },
            ],
            caption: "Row counts from the run above.",
          },
        },
        { type: "callout", tone: "tip", title: "Not redundancy", md: "`order_details.unit_price` is **not** a 2NF violation: it is the price **at the time of the order**, a fact about the line, not a copy of `products.unit_price`. The source says to decompose \"inside one transaction\"; the printed code has no `BEGIN`, so wrap it in `BEGIN; ... COMMIT;` yourself on a real database." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world scenarios and PostgreSQL specifics",
      kicker: "7",
      layout: "two-col",
      covers: ["Real-world scenarios", "PostgreSQL specifics"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "**OLTP** systems (orders, payments, inventory): normalise to 3NF.",
            "**Analytics warehouses**: deliberately denormalise into star schemas (fact + dimension tables) for fast reads.",
            "**Caching derived values** (order totals) with triggers or materialized views when reads dominate.",
            "**JSONB** for truly variable attributes, while keeping core fields relational.",
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "Normal forms are **database-independent theory**; nothing here is PostgreSQL-specific.",
            "PostgreSQL **arrays and `jsonb`** let you break 1NF on purpose. Use them for data you read as a whole, not data you join or constrain.",
            "**Materialized views** and **generated columns** (`GENERATED ALWAYS AS (...) STORED`) are controlled ways to denormalise.",
          ],
        },
      ],
    },
    {
      id: "visual",
      heading: "Visual: UNF to 3NF, step by step",
      kicker: "8",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "code", lang: "text",
          code: `UNF   order(order_id, customer, city, "Chai, Chang, Tofu")      repeating group
 |  split list into rows
1NF   order_line(order_id, product, customer, city, qty)        key (order_id, product)
 |  customer/city depend only on order_id  (partial dependency)
2NF   orders(order_id, customer, city)  order_line(order_id, product, qty)
 |  city depends on customer, not on order_id  (transitive)
3NF   customers(customer, city)  orders(order_id, customer)  order_line(order_id, product, qty)`,
          caption: "As printed.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Each step removes one problem",
            desc: "UNF has a repeating group of products in one value. Splitting the list into rows gives 1NF with key order_id plus product. Customer and city depend only on order_id, a part of the key, so they move to orders: 2NF. City depends on customer, not on order_id, so it moves to customers: 3NF.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "unf", label: "UNF", sub: "\"Chai, Chang, Tofu\"", tone: "warning" },
              { id: "n1", label: "1NF", sub: "key (order_id, product)" },
              { id: "n2", label: "2NF", sub: "orders + order_line" },
              { id: "n3", label: "3NF", sub: "+ customers(city)", tone: "result" },
            ],
            edges: [
              { from: "unf", to: "n1", label: "split list into rows" },
              { from: "n1", to: "n2", label: "remove partial dep." },
              { from: "n2", to: "n3", label: "remove transitive dep." },
            ],
          },
        },
        {
          type: "comparison",
          title: "Anomalies a flat table invites",
          rowHeader: "Anomaly",
          columns: [{ title: "Flat table symptom", tone: "warning" }, { title: "Fixed by", tone: "result" }],
          rows: [
            { label: "Update", cells: ["city changed in some rows only", "storing city once (3NF)"] },
            { label: "Insert", cells: ["cannot add a customer with no order", "separate customers table"] },
            { label: "Delete", cells: ["deleting last order loses the customer", "separate customers table"] },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "9",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "**Comma-separated IDs** in a column (`tags = '1,4,7'`).",
            "**Over-normalising** lookups that never change into many tiny joins.",
            "Treating **historical snapshot values** (price at order time) as redundancy.",
            "**Denormalising before measuring** a real performance problem.",
            "**Forgetting constraints** after splitting, so the pieces drift apart.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance: reads versus writes",
      kicker: "10",
      covers: ["Performance"],
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Normalised" }, { title: "Denormalised" }],
          rows: [
            { label: "Writes", cells: ["cheap", "expensive and risky"] },
            { label: "Reads", cells: ["more joins; fast with indexed keys", "fast"] },
            { label: "Leans toward", cells: ["OLTP", "OLAP"] },
          ],
          note: "Pick per workload.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "11",
      covers: [
        "Interview questions",
        "Explain 1NF, 2NF and 3NF in one line each.",
        "What is a transitive dependency?",
        "When would you denormalize?",
        "Is storing unit_price in order_details redundant?",
        "3NF vs BCNF?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Explain 1NF, 2NF and 3NF in one line each.", md: "1NF: atomic values, no repeating groups. 2NF: no non-key attribute depends on **part** of a composite key. 3NF: no non-key attribute depends on **another non-key** attribute." },
            { title: "What is a transitive dependency?", md: "A -> B and B -> C, so A -> C indirectly. Example: order_id -> customer_id -> city. Fix by moving city to the customers table." },
            { title: "When would you denormalize?", md: "For read-heavy analytics, reporting tables or caches where join cost matters more than write simplicity, ideally via **materialized views or ETL** so a normalised source of truth remains." },
            { title: "Is storing unit_price in order_details redundant?", md: "**No.** It records the price at sale time. `products.unit_price` is the current price; they are different facts." },
            { title: "3NF vs BCNF?", md: "BCNF is stricter: **every determinant must be a superkey**. 3NF allows a dependency into a key attribute from a non-superkey. Most 3NF schemas are already BCNF." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Goal: each fact stored once.",
    "1NF atomic; 2NF no partial dependency; 3NF no transitive dependency.",
    "BCNF: every determinant is a superkey.",
    "Anomalies: update, insert, delete.",
    "Denormalize deliberately for reads, keep a normalised source.",
    "Historical values are not redundancy.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
