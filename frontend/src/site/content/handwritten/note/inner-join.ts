import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/joins/inner-join.md (/notes/inner-join). Converter TS3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:inner-join",
  sourceHash: "7c2195b5f68e",
  title: "INNER JOIN: matched pairs only",
  summary: "How INNER JOIN pairs rows wherever the ON condition is TRUE, why unmatched and NULL-key rows disappear, why one-to-many joins repeat rows, and how USING, composite and non-equi conditions work in PostgreSQL.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed HTS3 [minor] mistakes bullet: comma join without WHERE gives a Cartesian product; JOIN without ON is a syntax error (reviewer's exact text, SOURCE_ISSUES.md:42). Please re-check.", "Content: changes-requested [minor], 1 defect (known source issue, SOURCE_ISSUES.md:42, copied uncorrected). mistakes / cross bullets, item 1 | wrong: \"Forgetting a join condition: a Cartesian product.\" | right: \"Forgetting the join condition in a comma join (`FROM a, b` with no `WHERE` link): a Cartesian product. With `JOIN`, a missing `ON` is a syntax error.\" Verified in PGlite on the full northwind.sql: `SELECT count(*) FROM orders o JOIN customers c;` fails with `syntax error at or near \";\"`. Everything else checked: side-by-side read of the 173-line source; printed fences 1-6 and 8 verbatim; fence 7 (orders-to-customers picture) redrawn as the section-1 transform, whose rows match Northwind (10248 ALFKI, 10249 ANATR, FISSA Fabrica Inter. Salchichas with no order). All 6 NW tables re-run by me and identical: first 5 orders with company names; first 5 products with categories; top-5 revenue (Côte de Blaye 17509.57 ... Mascarpone Fabioli 4185.60); 100 vs 99; freight > 100 top 5 (10334 Federal Shipping 199.52 ...); above-category-average top 5. Syntax annotations on lines 3, 4 and 7 (USING line, blank line 5 counted) match. Repeats/NULL-key, ON-vs-WHERE and USING examples gate-checked. PostgreSQL specifics, Performance and 4 interview answers present.","Visual: passed. Text evidence only: static JSON (2 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (9 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Limitation: the transform op label \"JOIN customers c ON c.customer_id = o.customer_id\" wrapping at 390 px is not screenshot-confirmed.", "HX2 re-check: mistakes bullet now separates comma join (Cartesian product) from JOIN without ON (syntax error). PGlite on full northwind.sql: `select count(*) from orders o join customers c` gives a syntax error. Diff vs pre-fix: only that bullet and review. Vitest green; sql-note-03-fix-static/pdf.json clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: keep the pairs that match",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "transform",
          inputs: [
            { type: "table", caption: "orders", columns: ["order_id", "customer_id"], rows: [["10248", "ALFKI"], ["10249", "ANATR"]] },
            {
              type: "table",
              caption: "customers: FISSA has no order",
              highlightRows: [2],
              columns: ["customer_id", "company_name"],
              rows: [["ALFKI", "Alfreds Futterkiste"], ["ANATR", "Ana Trujillo Emparedados"], ["FISSA", "FISSA Fabrica Inter. Salchichas"]],
            },
          ],
          op: "JOIN customers c ON c.customer_id = o.customer_id",
          opLang: "sql",
          output: {
            type: "table",
            caption: "FISSA dropped",
            columns: ["order_id", "customer_id", "company_name"],
            rows: [["10248", "ALFKI", "Alfreds Futterkiste"], ["10249", "ANATR", "Ana Trujillo Emparedados"]],
          },
          caption: "The printed picture, re-run in PGlite on those rows (Northwind's first two orders and the customer with none). Only pairs that satisfy the `ON` condition reach the result.",
        },
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`A INNER JOIN B ON condition` returns **one row for every pair** `(a, b)` where `condition` is TRUE. Rows without a match on either side are **dropped**. `JOIN` alone means `INNER JOIN`.",
        },
        { type: "prose", md: "Data is split across tables to avoid repetition. `INNER JOIN` puts it back together." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: product, then filter",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "INNER JOIN, conceptually",
            desc: "Conceptually, take every combination of rows from both tables, then keep the pairs where ON is TRUE. FALSE and NULL pairs are dropped, so a NULL key never matches. If one row matches many rows, it appears many times.",
            direction: "right",
            nodes: [
              { id: "prod", label: "every pair (a, b)", sub: "Cartesian product" },
              { id: "on", label: "ON condition", shape: "diamond" },
              { id: "keep", label: "TRUE: kept", sub: "1 row per match", tone: "result" },
              { id: "drop", label: "FALSE / NULL: dropped", sub: "NULL keys never match", tone: "warning" },
            ],
            edges: [{ from: "prod", to: "on" }, { from: "on", to: "keep" }, { from: "on", to: "drop" }],
            caption: "The planner does **not** build the product; it picks nested loop, hash or merge join. The result is the same.",
          },
        },
        {
          type: "example",
          example: {
            title: "Repeats and NULL keys",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text);\nCREATE TABLE orders (order_id int, customer_id text);\nINSERT INTO customers VALUES ('ALFKI'), ('ANATR');\nINSERT INTO orders VALUES (1, 'ALFKI'), (2, 'ALFKI'), (3, NULL);",
            code: "SELECT o.order_id, c.customer_id\nFROM orders o\nJOIN customers c ON c.customer_id = o.customer_id\nORDER BY o.order_id;",
            run: "pglite",
            walkthrough: [
              {
                lines: [3, 3],
                md: "ALFKI matches two orders, so it appears **twice**. Order 3 has a NULL key (`NULL = x` is NULL) and ANATR has no order: both vanish.",
              },
            ],
            output: { kind: "table", columns: ["order_id", "customer_id"], rows: [["1", "ALFKI"], ["2", "ALFKI"]] },
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "Nearly every report joins **facts** (orders, order lines) to **dimensions** (customers, products). Interviewers check join keys, row counts and when unmatched rows disappear.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT a.col, b.col\nFROM table_a AS a\n[INNER] JOIN table_b AS b\n  ON b.a_id = a.id;\n\n-- same-named key columns\nSELECT ... FROM table_a JOIN table_b USING (key_col);",
          caption: "As printed.",
          annotations: [
            { line: 3, note: "`INNER` is optional." },
            { line: 4, note: "Child key = parent key." },
            { line: 7, note: "`USING`: same-named key columns, merged in the output." },
          ],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples: ON and USING",
      kicker: "3",
      layout: "two-col",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT o.order_id, o.order_date, c.company_name\nFROM orders o\nJOIN customers c ON c.customer_id = o.customer_id\nORDER BY o.order_id\nLIMIT 5;",
          caption: "Orders with the customer's company name. As printed.",
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["order_id", "order_date", "company_name"],
          rows: [
            ["10248", "1996-01-01", "Alfreds Futterkiste"],
            ["10249", "1997-02-02", "Ana Trujillo Emparedados"],
            ["10250", "1998-03-03", "Antonio Moreno Taquería"],
            ["10251", "1996-04-04", "Around the Horn"],
            ["10252", "1997-05-05", "Berglunds snabbköp"],
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name, category_name\nFROM products\nJOIN categories USING (category_id)\nORDER BY product_name\nLIMIT 5;",
          caption: "Products with their category, using `USING`. As printed.",
          annotations: [{ line: 1, note: "No table prefix needed: `category_id` is merged." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["product_name", "category_name"],
          rows: [
            ["Alice Mutton", "Meat/Poultry"],
            ["Aniseed Syrup", "Condiments"],
            ["Boston Crab Meat", "Seafood"],
            ["Camembert Pierrot", "Dairy Products"],
            ["Carnarvon Tigers", "Seafood"],
          ],
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Join, then aggregate; unmatched rows vanish",
      kicker: "4",
      layout: "two-col",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT p.product_name,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\nFROM order_details od\nJOIN products p ON p.product_id = od.product_id\nGROUP BY p.product_name\nORDER BY revenue DESC\nLIMIT 5;",
          caption: "Revenue per product (join, then aggregate). As printed.",
          annotations: [{ line: 2, note: "The cast is harmless here (`discount` is `numeric(4,2)`) and is what a `real` or `double precision` value needs before `ROUND(x, 2)`." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["product_name", "revenue"],
          rows: [
            ["Côte de Blaye", "17509.58"],
            ["Thüringer Rostbratwurst", "17437.79"],
            ["Sir Rodney's Marmalade", "5576.85"],
            ["Rössle Sauerkraut", "5497.08"],
            ["Mascarpone Fabioli", "4185.60"],
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT (SELECT COUNT(*) FROM orders)                                   AS all_orders,\n       (SELECT COUNT(*) FROM orders o\n          JOIN employees e ON e.employee_id = o.employee_id)          AS joined_orders;",
          caption: "Unmatched rows vanish: the order with a NULL `employee_id` is not in this count. As printed.",
        },
        {
          type: "table",
          caption: "Re-run in PGlite on the site's Northwind data: 100 orders, 99 after the join.",
          columns: ["all_orders", "joined_orders"],
          rows: [["100", "99"]],
        },
      ],
    },
    {
      id: "advanced",
      heading: "Composite and non-equi conditions",
      kicker: "5",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT o.order_id, s.company_name AS shipper, o.freight\nFROM orders o\nJOIN shippers s ON s.shipper_id = o.ship_via AND o.freight > 100\nORDER BY o.freight DESC\nLIMIT 5;",
          caption: "Composite condition: filter inside `ON` (equivalent to `WHERE` for inner joins). As printed.",
          annotations: [{ line: 3, note: "Key match **and** a filter on the order." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["order_id", "shipper", "freight"],
          rows: [
            ["10334", "Federal Shipping", "199.52"],
            ["10344", "Speedy Express", "199.24"],
            ["10308", "Speedy Express", "197.96"],
            ["10281", "Speedy Express", "194.76"],
            ["10346", "Federal Shipping", "194.36"],
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT p.product_name, p.unit_price, ROUND(ca.avg_price, 2) AS category_avg\nFROM products p\nJOIN (SELECT category_id, AVG(unit_price) AS avg_price\n      FROM products GROUP BY category_id) ca\n  ON ca.category_id = p.category_id\n AND p.unit_price > ca.avg_price\nORDER BY p.unit_price DESC\nLIMIT 5;",
          caption: "Non-equi join: products priced above their category's average. As printed.",
          annotations: [
            { line: 3, note: "Derived table: one average per category." },
            { line: 5, note: "Equality on the key..." },
            { line: 6, note: "...plus a `>` comparison: a non-equi condition.", tone: "advanced" },
          ],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["product_name", "unit_price", "category_avg"],
          rows: [
            ["Côte de Blaye", "263.50", "37.98"],
            ["Thüringer Rostbratwurst", "123.79", "54.01"],
            ["Mishi Kobe Niku", "97.00", "54.01"],
            ["Sir Rodney's Marmalade", "81.00", "25.16"],
            ["Carnarvon Tigers", "62.50", "20.68"],
          ],
        },
        {
          type: "example",
          example: {
            title: "ON or WHERE: same result for an inner join",
            lang: "sql",
            setup: "CREATE TABLE shippers (shipper_id int, company_name text);\nCREATE TABLE orders (order_id int, ship_via int, freight numeric(10,2));\nINSERT INTO shippers VALUES (1, 'Speedy Express'), (2, 'United Package');\nINSERT INTO orders VALUES (1, 1, 150.00), (2, 1, 20.00), (3, 2, 120.00), (4, 2, 5.00);",
            code: "SELECT (SELECT COUNT(*) FROM orders o\n          JOIN shippers s ON s.shipper_id = o.ship_via AND o.freight > 100) AS filter_in_on,\n       (SELECT COUNT(*) FROM orders o\n          JOIN shippers s ON s.shipper_id = o.ship_via\n         WHERE o.freight > 100)                                            AS filter_in_where;",
            run: "pglite",
            walkthrough: [{ lines: [1, 5], md: "Both keep orders 1 and 3. For an **outer** join the two placements would differ." }],
            output: { kind: "table", columns: ["filter_in_on", "filter_in_where"], rows: [["2", "2"]] },
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real use",
      kicker: "6",
      layout: "two-col",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "example",
          example: {
            title: "USING outputs one merged column",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, category_id int);\nCREATE TABLE categories (category_id int, category_name text);\nINSERT INTO products VALUES ('Chai', 1);\nINSERT INTO categories VALUES (1, 'Beverages');",
            code: "SELECT *\nFROM products\nJOIN categories USING (category_id);",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "`SELECT *` shows `category_id` **once**, first, instead of one copy per table." }],
            output: { kind: "table", columns: ["category_id", "product_name", "category_name"], rows: [["1", "Chai", "Beverages"]] },
          },
        },
        {
          type: "glossary",
          items: [
            { term: "NATURAL JOIN", md: "Joins on **all** same-named columns: fragile, best avoided.", tone: "warning" },
            { term: "Comma joins", md: "`FROM a, b WHERE a.id = b.id` equals an inner join but is easy to get wrong." },
            { term: "Join algorithm", md: "The planner picks nested loop, hash or merge join; SQL does not choose." },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Enriching transactions with customer, product and employee details.",
            "Revenue by category, shipper or employee.",
            "Matching records between two systems on a shared key.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and performance",
      kicker: "7",
      covers: ["Common mistakes", "Performance"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong column", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "ON orders.employee_id = customers.customer_id" }] },
          right: { title: "The real key", tone: "result", blocks: [{ type: "code", lang: "sql", code: "ON orders.customer_id = customers.customer_id" }] },
          verdict: "Join on the foreign key that references the other table's key.",
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "Forgetting the join condition in a comma join (`FROM a, b` with no `WHERE` link): a Cartesian product. With `JOIN`, a missing `ON` is a syntax error.",
            "Expecting customers with no orders to appear: use `LEFT JOIN`.",
            "Summing a parent column (such as `freight`) after joining to child rows: double counts.",
            "Ambiguous column names without table aliases.",
          ],
        },
        {
          type: "callout",
          tone: "advanced",
          title: "Performance",
          md: "Index the **foreign-key columns** used in joins (`orders.customer_id`, `order_details.product_id`): PostgreSQL does **not** create them automatically. Filter and aggregate early. `EXPLAIN ANALYZE` shows the join strategy and actual row counts.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "What does INNER JOIN return?",
        "Is there a difference between putting a filter in ON or WHERE for an inner join?",
        "Do NULL keys match in a join?",
        "Why can a join return more rows than either table?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "What does INNER JOIN return?",
              md: "Only row pairs where the join condition is TRUE. Unmatched rows from **both** sides are excluded.",
            },
            { title: "Filter in ON or WHERE?", md: "No difference in result for **inner** joins. For outer joins it matters a lot." },
            { title: "Do NULL keys match?", md: "**No.** `NULL = NULL` is NULL, so rows with NULL keys never pair up in an equality join." },
            { title: "More rows than either table?", md: "One-to-many or many-to-many relationships repeat each row **once per match**." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`JOIN` = `INNER JOIN`: matched pairs only.",
    "Unmatched and NULL-key rows are dropped.",
    "Join on keys, alias every table.",
    "One-to-many joins multiply rows; aggregate at the right grain.",
    "Index foreign-key columns.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 7,
      reason: "Plain-text picture of orders matching customers; redrawn natively as the transform in section 1 and re-run in PGlite.",
    },
  ],
});
