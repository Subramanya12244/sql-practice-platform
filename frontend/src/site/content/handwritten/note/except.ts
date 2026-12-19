import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/set-operators/except.md (/notes/except). Converter TS4. */
const EXS = "DROP TABLE IF EXISTS customers, suppliers, employees, categories, products, orders, order_details CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, contact_name text, city text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Maria Anders', 'Berlin', 'Germany'),\n  ('ANATR', 'Ana Trujillo Emparedados', 'Ana Trujillo', 'Mexico D.F.', 'Mexico'),\n  ('AROUT', 'Around the Horn', 'Thomas Hardy', 'London', 'UK'),\n  ('BLAUS', 'Blauer See Delikatessen', 'Hanna Moos', 'Mannheim', 'Germany'),\n  ('FRANK', 'Frankenversand', 'Peter Franken', 'Munich', 'Germany');\nCREATE TABLE suppliers (supplier_id int PRIMARY KEY, company_name text, contact_name text, city text, country text);\nINSERT INTO suppliers VALUES\n  (1, 'Exotic Liquids', 'Charlotte Cooper', 'London', 'UK'),\n  (2, 'New Orleans Cajun Delights', 'Shelley Burke', 'New Orleans', 'USA'),\n  (4, 'Tokyo Traders', 'Yoshi Nagase', 'Tokyo', 'Japan'),\n  (11, 'Heli Suesswaren', 'Petra Winkler', 'Berlin', 'Germany');\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, city text, country text);\nINSERT INTO employees VALUES\n  (1, 'Nancy', 'Davolio', 'Seattle', 'USA'), (5, 'Steven', 'Buchanan', 'London', 'UK');\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, supplier_id int, category_id int, unit_price numeric);\nINSERT INTO products VALUES (1, 'Chai', 1, 1, 18), (2, 'Chang', 1, 1, 19), (3, 'Aniseed Syrup', 1, 2, 10), (4, 'Ikura', 4, 8, 31);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date);\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 5, '1997-08-25'), (10692, 'ALFKI', 1, '1997-10-03'),\n  (10308, 'ANATR', 1, '1996-09-18'), (10614, 'BLAUS', 5, '1997-07-29');\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric, quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18, 15, 0.25), (10643, 2, 19, 21, 0.25), (10692, 3, 10, 20, 0), (10308, 1, 18, 1, 0), (10614, 2, 19, 10, 0);\nINSERT INTO customers VALUES\n  ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Diego Roel', 'Madrid', 'Spain'),\n  ('PARIS', 'Paris specialites', 'Marie Bertrand', 'Paris', 'France');\nINSERT INTO employees VALUES (4, 'Margaret', 'Peacock', 'Redmond', 'USA');\nINSERT INTO orders VALUES (10700, 'FRANK', 4, '1997-10-10'), (10701, 'AROUT', 4, '1997-10-11'),\n  (10999, NULL, 1, '1998-01-01');\nINSERT INTO order_details VALUES (10700, 1, 18, 5, 0), (10701, 2, 19, 3, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:except",
  sourceHash: "411c7a0c5ed8",
  title: "EXCEPT: rows in A but not in B",
  summary: "How EXCEPT subtracts one query's rows from another, why operand order matters, how EXCEPT ALL keeps max(m - n, 0) copies, why it is NULL-safe where NOT IN is not, and how to join back or rewrite it with NOT EXISTS.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX4", notes: ["lead: fixed outputNote order count (7 orders) per HTS4 [minor].", "Content: changes-requested [minor]. Whole-data figures re-run and correct (FISSA/PARIS; products 9,17; 9 / 12 / 4 countries of 21 and 16; employee 1 minus 4 = 20 products). One wrong count: simple / 'Customers who never ordered' outputNote (except.ts:109) | \"(7 customers, 6 orders)\" | \"(7 customers, 7 orders)\" (EXS inserts 10643, 10692, 10308, 10614, 10700, 10701, 10999).", "Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only.", "HX4 re-check: passed. Diff vs pre-fix = outputNote '7 customers, 6 orders' -> '7 customers, 7 orders' only, matches HTS4. PGlite on EXS setup: customers=7, orders=7. Lead fix JSONs clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: A minus B",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`query1 EXCEPT query2` returns the **distinct rows of `query1` that do not appear in `query2`**: set subtraction. `EXCEPT ALL` keeps duplicates: m copies on the left and n on the right give **max(m - n, 0)**. Oracle calls it `MINUS`.",
        },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "customers EXCEPT suppliers",
            provenance: "real",
            direction: "right",
            desc: "Northwind customer countries split into 9 with no supplier and 12 shared with suppliers; 4 supplier countries have no customer. customers EXCEPT suppliers returns only the 9.",
            nodes: [
              { id: "c", label: "customer countries", sub: "21" },
              { id: "ex", label: "EXCEPT result", sub: "9: left part only", tone: "result" },
              { id: "both", label: "in both", sub: "12: removed", tone: "warning" },
              { id: "s", label: "supplier countries", sub: "16" },
              { id: "sonly", label: "suppliers only", sub: "4: ignored", tone: "graphite" },
            ],
            edges: [
              { from: "c", to: "ex", kind: "relates" },
              { from: "c", to: "both", kind: "relates", style: "dashed" },
              { from: "s", to: "both", kind: "relates", style: "dashed" },
              { from: "s", to: "sonly", kind: "relates", style: "dashed" },
            ],
            caption: "The printed picture, redrawn. Counts as printed; checked against the site's Northwind dataset (9 customer-only, 12 shared, 4 supplier-only countries).",
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works and the syntax",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Run both queries" },
            { title: "Remove duplicates", md: "Plain `EXCEPT` only." },
            { title: "Keep left rows with no equal row on the right", md: "Comparing **every column**.", tone: "result" },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Missing records**: customers without orders, products never sold.",
            "**Reconciliation**: rows in source but not in target.",
            "**Order matters**: `A EXCEPT B` is not `B EXCEPT A`.",
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT col1, col2 FROM table_a\nEXCEPT [ALL]\nSELECT col1, col2 FROM table_b;",
          caption: "Syntax, as printed.",
          annotations: [{ line: 1, note: "Left: the rows you keep from." }, { line: 3, note: "Right: the rows you subtract.", tone: "warning" }],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples: what is missing",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Customers who never ordered",
            lang: "sql",
            setup: EXS,
            code: "SELECT customer_id FROM customers\nEXCEPT\nSELECT customer_id FROM orders;",
            run: "pglite",
            walkthrough: [
              {
                lines: [1, 3],
                md: "Every customer id minus every id that appears in `orders`. The NULL customer of order 10999 matches no customer, so it changes nothing.",
              },
            ],
            outputNote: "Source queries as printed, run on a small Northwind-shaped sample (7 customers, 7 orders). The printed answers (FISSA and PARIS; products 9 and 17) were also checked on the site's Northwind dataset.",
            output: { kind: "table", columns: ["customer_id"], rows: [["PARIS"], ["FISSA"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Products never ordered",
            lang: "sql",
            setup: EXS,
            code: "SELECT product_id FROM products\nEXCEPT\nSELECT product_id FROM order_details\nORDER BY product_id;",
            run: "pglite",
            walkthrough: [{ lines: [4, 4], md: "On the sample only product 4 is never ordered; on full Northwind it is products 9 and 17." }],
            output: { kind: "table", columns: ["product_id"], rows: [["4"]] },
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: direction matters",
      kicker: "4",
      layout: "wide",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "customers EXCEPT suppliers",
            blocks: [
              { type: "code", lang: "sql", code: "SELECT country FROM customers\nEXCEPT\nSELECT country FROM suppliers\nORDER BY country;" },
              { type: "prose", md: "Customer countries with no supplier: **9** in Northwind." },
            ],
          },
          right: {
            title: "suppliers EXCEPT customers",
            blocks: [
              { type: "code", lang: "sql", code: "SELECT country FROM suppliers\nEXCEPT\nSELECT country FROM customers\nORDER BY country;" },
              { type: "prose", md: "Supplier countries with no customer: **4** (Australia, Japan, Netherlands, Singapore)." },
            ],
          },
          verdict: "Swap the operands and you answer the **opposite** question.",
        },
        {
          type: "example",
          example: {
            title: "Customer countries with no supplier (sample)",
            lang: "sql",
            setup: EXS,
            code: "SELECT country FROM customers\nEXCEPT\nSELECT country FROM suppliers\nORDER BY country;",
            run: "pglite",
            walkthrough: [{ lines: [1, 3], md: "Mexico, Spain and France have customers but no supplier in the sample." }],
            output: { kind: "table", columns: ["country"], rows: [["France"], ["Mexico"], ["Spain"]] },
          },
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "customers.country",
              columns: ["country"],
              rows: [["Germany"], ["Germany"], ["Germany"], ["Mexico"], ["UK"], ["Spain"], ["France"]],
            },
            { type: "table", caption: "suppliers.country", columns: ["country"], rows: [["UK"], ["USA"], ["Japan"], ["Germany"]] },
          ],
          op: "EXCEPT ALL",
          opLang: "sql",
          output: { type: "table", caption: "max(m - n, 0) copies", columns: ["country"], rows: [["France"], ["Germany"], ["Germany"], ["Mexico"], ["Spain"]] },
          caption: "`EXCEPT ALL` on the sample, run in PGlite: Germany is 3 - 1 = **2** copies; UK is 1 - 1 = **0**.",
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: join back, NOT EXISTS, two employees",
      kicker: "5",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Join back for details",
            lang: "sql",
            setup: EXS,
            code: "SELECT c.customer_id, c.company_name, c.country\nFROM customers c\nJOIN (\n  SELECT customer_id FROM customers\n  EXCEPT\n  SELECT customer_id FROM orders\n) missing USING (customer_id);",
            run: "pglite",
            walkthrough: [
              { lines: [3, 7], md: "`EXCEPT` returns only `customer_id`: the missing keys." },
              { lines: [7, 7], md: "`USING (customer_id)` joins them back to `customers` for name and country." },
            ],
            output: {
              kind: "table",
              columns: ["customer_id", "company_name", "country"],
              rows: [["FISSA", "FISSA Fabrica Inter. Salchichas", "Spain"], ["PARIS", "Paris specialites", "France"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "The NOT EXISTS equivalent",
            lang: "sql",
            setup: EXS,
            code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "Anti-join: keep customers with no order row." }],
            output: {
              kind: "table",
              columns: ["customer_id", "company_name"],
              rows: [["PARIS", "Paris specialites"], ["FISSA", "FISSA Fabrica Inter. Salchichas"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Products sold by employee 1 but never by employee 4",
            lang: "sql",
            setup: EXS,
            code: "SELECT od.product_id FROM order_details od JOIN orders o USING (order_id) WHERE o.employee_id = 1\nEXCEPT\nSELECT od.product_id FROM order_details od JOIN orders o USING (order_id) WHERE o.employee_id = 4\nORDER BY product_id;",
            run: "pglite",
            outputNote: "Run on the sample's few orders. On the site's Northwind data employee 1 sold 20 products that employee 4 never sold.",
            walkthrough: [
              { lines: [1, 1], md: "Employee 1's products: 1 and 3." },
              { lines: [3, 3], md: "Subtract employee 4's products: 1 and 2." },
              { lines: [4, 4], md: "Product 3 remains." },
            ],
            output: { kind: "table", columns: ["product_id"], rows: [["3"]] },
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
          type: "bullets",
          style: "cross",
          items: [
            "**Swapping the operands** and getting the opposite answer.",
            "**Selecting extra columns**: a row is removed only if **all** selected columns match.",
            "**Expecting duplicates to survive**: use `EXCEPT ALL`.",
            "`NOT IN` with a **nullable column**: it returns nothing if a NULL is present.",
          ],
        },
        {
          type: "example",
          example: {
            title: "EXCEPT vs NOT IN when the right side has a NULL",
            lang: "sql",
            setup: EXS,
            code: "SELECT\n  (SELECT COUNT(*) FROM (SELECT customer_id FROM customers\n                         EXCEPT\n                         SELECT customer_id FROM orders) e)          AS except_rows,\n  (SELECT COUNT(*) FROM customers\n    WHERE customer_id NOT IN (SELECT customer_id FROM orders))       AS not_in_rows;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 4], md: "`EXCEPT`: FISSA and PARIS, 2 rows." },
              { lines: [5, 6], md: "Order 10999 has a NULL `customer_id`, so `NOT IN` is never TRUE: 0 rows." },
            ],
            output: { kind: "table", columns: ["except_rows", "not_in_rows"], rows: [["2", "0"]] },
          },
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
          type: "bullets",
          style: "arrow",
          items: [
            "**Churned customers**: active last period, not this one.",
            "**Reconciliation** between staging and production tables.",
            "**Unused reference data**, such as products never sold.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Same precedence as UNION, left to right",
            lang: "sql",
            setup: EXS,
            code: "SELECT 1 AS n UNION SELECT 2 EXCEPT SELECT 1;",
            run: "pglite",
            walkthrough: [{ lines: [1, 1], md: "Read as `(1 UNION 2) EXCEPT 1`: only 2 remains." }],
            output: { kind: "table", columns: ["n"], rows: [["2"]] },
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Keywords", md: "PostgreSQL has `EXCEPT` and `EXCEPT ALL`; **no `MINUS`** (Oracle has it)." },
            { term: "NULLs", md: "Compare as **equal**, so `EXCEPT` is safe where `NOT IN` breaks.", tone: "result" },
            { term: "Precedence", md: "Same as `UNION`, evaluated **left to right**. `INTERSECT` binds tighter.", tone: "warning" },
            {
              term: "Performance",
              md: "`EXCEPT` hashes or sorts **both inputs in full**. `NOT EXISTS` becomes an anti-join that can **use an index** on the inner key, so it often wins on large tables. Both are fine on small data.",
              tone: "advanced",
            },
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
        "How do you find customers with no orders?",
        "Is A EXCEPT B the same as B EXCEPT A?",
        "Why prefer EXCEPT or NOT EXISTS over NOT IN?",
        "What does EXCEPT ALL return?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Customers with no orders?",
              md: "`SELECT customer_id FROM customers EXCEPT SELECT customer_id FROM orders`, or `NOT EXISTS`, or `LEFT JOIN ... WHERE o.order_id IS NULL`.",
            },
            { title: "Is A EXCEPT B the same as B EXCEPT A?", md: "**No.** It returns rows of the left query missing from the right query." },
            {
              title: "Why EXCEPT or NOT EXISTS over NOT IN?",
              md: "If the `NOT IN` subquery returns a NULL, the condition is never true and the result is **empty**. `EXCEPT` and `NOT EXISTS` handle NULLs safely.",
            },
            { title: "What does EXCEPT ALL return?", md: "Each left row **max(m - n, 0)** times." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`EXCEPT` = rows in left result, not in right, distinct.",
    "Order of operands matters.",
    "`EXCEPT ALL` keeps max(m - n, 0) copies.",
    "NULLs match NULLs, unlike `NOT IN`.",
    "Join back to get more columns.",
    "`NOT EXISTS` is the usual alternative.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 8,
      reason: "Plain-text overlap picture (9 / 12 / 4); redrawn natively as the 'customers EXCEPT suppliers' diagram in section 1 with the same counts.",
    },
  ],
});
