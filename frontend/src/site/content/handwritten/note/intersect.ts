import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/set-operators/intersect.md (/notes/intersect). Converter TS4. */
const IX = "DROP TABLE IF EXISTS customers, suppliers, employees, categories, products, orders, order_details CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, contact_name text, city text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Maria Anders', 'Berlin', 'Germany'),\n  ('ANATR', 'Ana Trujillo Emparedados', 'Ana Trujillo', 'Mexico D.F.', 'Mexico'),\n  ('AROUT', 'Around the Horn', 'Thomas Hardy', 'London', 'UK'),\n  ('BLAUS', 'Blauer See Delikatessen', 'Hanna Moos', 'Mannheim', 'Germany'),\n  ('FRANK', 'Frankenversand', 'Peter Franken', 'Munich', 'Germany');\nCREATE TABLE suppliers (supplier_id int PRIMARY KEY, company_name text, contact_name text, city text, country text);\nINSERT INTO suppliers VALUES\n  (1, 'Exotic Liquids', 'Charlotte Cooper', 'London', 'UK'),\n  (2, 'New Orleans Cajun Delights', 'Shelley Burke', 'New Orleans', 'USA'),\n  (4, 'Tokyo Traders', 'Yoshi Nagase', 'Tokyo', 'Japan'),\n  (11, 'Heli Suesswaren', 'Petra Winkler', 'Berlin', 'Germany');\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, city text, country text);\nINSERT INTO employees VALUES\n  (1, 'Nancy', 'Davolio', 'Seattle', 'USA'), (5, 'Steven', 'Buchanan', 'London', 'UK');\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, supplier_id int, category_id int, unit_price numeric);\nINSERT INTO products VALUES (1, 'Chai', 1, 1, 18), (2, 'Chang', 1, 1, 19), (3, 'Aniseed Syrup', 1, 2, 10), (4, 'Ikura', 4, 8, 31);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date);\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 5, '1997-08-25'), (10692, 'ALFKI', 1, '1997-10-03'),\n  (10308, 'ANATR', 1, '1996-09-18'), (10614, 'BLAUS', 5, '1997-07-29');\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric, quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18, 15, 0.25), (10643, 2, 19, 21, 0.25), (10692, 3, 10, 20, 0), (10308, 1, 18, 1, 0), (10614, 2, 19, 10, 0);\nINSERT INTO employees VALUES (4, 'Margaret', 'Peacock', 'Redmond', 'USA');\nINSERT INTO suppliers VALUES (12, 'Plutzer Lebensmittelgrossmaerkte', 'Martin Bein', 'Frankfurt', 'Germany');\nINSERT INTO orders VALUES (10700, 'FRANK', 4, '1997-10-10');\nINSERT INTO order_details VALUES (10700, 1, 18, 5, 0), (10700, 4, 31, 12, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:intersect",
  sourceHash: "c06ee6cb277b",
  title: "INTERSECT: rows both queries return",
  summary: "How INTERSECT keeps only the rows two queries share, comparing whole rows with NULLs as equal, how INTERSECT ALL keeps min(m, n) copies, why it binds tighter than UNION, and how to rewrite it with EXISTS.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS4", notes: ["Content: passed. Whole-data figures quoted in outputNotes re-run: 12 shared countries, USA+UK employee/customer countries, shared products 15, 24, 29, 56; sample examples 2, 4, 5 labelled; INTERSECT ALL min(3,2) and precedence example correct.","Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: what the two lists share",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`query1 INTERSECT query2` returns the **distinct rows that appear in both** results. `INTERSECT ALL` keeps duplicates: a row appearing **m** and **n** times appears **min(m, n)** times.",
        },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Northwind countries: the overlap",
            provenance: "real",
            direction: "right",
            desc: "Northwind customers come from 21 countries and suppliers from 16. 12 countries have both; 9 have only customers; 4 have only suppliers. INTERSECT returns the 12.",
            nodes: [
              { id: "c", label: "customer countries", sub: "21" },
              { id: "both", label: "INTERSECT", sub: "12 in both", tone: "result" },
              { id: "s", label: "supplier countries", sub: "16" },
              { id: "conly", label: "customers only", sub: "9", tone: "graphite" },
              { id: "sonly", label: "suppliers only", sub: "4", tone: "graphite" },
            ],
            edges: [
              { from: "c", to: "both", kind: "relates" },
              { from: "s", to: "both", kind: "relates" },
              { from: "c", to: "conly", kind: "relates", style: "dashed" },
              { from: "s", to: "sonly", kind: "relates", style: "dashed" },
            ],
            caption: "The printed overlap picture, redrawn. Counts as printed; checked against the site's Northwind dataset (21 and 16 distinct countries, 12 shared).",
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: compare whole rows",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Run both queries" },
            { title: "Remove duplicates from each side", md: "Plain `INTERSECT` only; `ALL` skips this." },
            { title: "Keep rows present on both sides", md: "Comparing **every column**; NULLs count as equal.", tone: "result" },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Overlap questions**: countries with both customers and suppliers, products sold by two employees.",
            "Compares **whole rows, NULLs equal**, which a JOIN on `=` does not do.",
            "Interviewers ask for the **`EXISTS` or JOIN rewrite**.",
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT col1, col2 FROM table_a\nINTERSECT [ALL]\nSELECT col1, col2 FROM table_b;",
          caption: "Syntax, as printed.",
          annotations: [{ line: 2, note: "`ALL` keeps min(m, n) copies." }],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Countries with both customers and suppliers",
            lang: "sql",
            setup: IX,
            code: "SELECT country FROM customers\nINTERSECT\nSELECT country FROM suppliers\nORDER BY country;",
            run: "pglite",
            walkthrough: [{ lines: [1, 3], md: "Distinct countries on each side; keep those on both." }],
            outputNote: "Source queries as printed, run on a small Northwind-shaped sample (5 customers, 5 suppliers, 3 employees). On the full Northwind data this query returns 12 countries, as the printed note says.",
            output: { kind: "table", columns: ["country"], rows: [["Germany"], ["UK"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Countries with both an employee and a customer",
            lang: "sql",
            setup: IX,
            code: "SELECT country FROM employees\nINTERSECT\nSELECT country FROM customers;",
            run: "pglite",
            outputNote: "Run on the small sample above (3 employees). On the site's Northwind data the result is USA and UK.",
            walkthrough: [{ lines: [1, 3], md: "USA has an employee but no sample customer, so only UK remains." }],
            output: { kind: "table", columns: ["country"], rows: [["UK"]] },
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: multi-column and product overlap",
      kicker: "4",
      layout: "wide",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Shared (country, city) pairs",
            lang: "sql",
            setup: IX,
            code: "SELECT country, city FROM customers\nINTERSECT\nSELECT country, city FROM suppliers\nORDER BY country, city;",
            run: "pglite",
            walkthrough: [
              {
                lines: [1, 3],
                md: "Both columns must match: Germany/Berlin and UK/London do; Germany/Munich (customer) and Germany/Frankfurt (supplier) do not.",
              },
            ],
            output: { kind: "table", columns: ["country", "city"], rows: [["Germany", "Berlin"], ["UK", "London"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Products sold by both employee 1 and employee 4",
            lang: "sql",
            setup: IX,
            code: "SELECT od.product_id FROM order_details od JOIN orders o USING (order_id) WHERE o.employee_id = 1\nINTERSECT\nSELECT od.product_id FROM order_details od JOIN orders o USING (order_id) WHERE o.employee_id = 4\nORDER BY product_id;",
            run: "pglite",
            outputNote: "Run on the sample's few orders. On the site's Northwind data employees 1 and 4 share four products: 15, 24, 29 and 56.",
            walkthrough: [
              { lines: [1, 1], md: "Products in employee 1's orders." },
              { lines: [3, 3], md: "Products in employee 4's orders." },
              { lines: [4, 4], md: "`ORDER BY` applies to the combined result." },
            ],
            output: { kind: "table", columns: ["product_id"], rows: [["1"]] },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: the EXISTS rewrite and INTERSECT ALL",
      kicker: "5",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "The same overlap with EXISTS",
            lang: "sql",
            setup: IX,
            code: "SELECT p.product_id, p.product_name\nFROM products p\nWHERE EXISTS (SELECT 1 FROM order_details od JOIN orders o USING (order_id)\n              WHERE od.product_id = p.product_id AND o.employee_id = 1)\n  AND EXISTS (SELECT 1 FROM order_details od JOIN orders o USING (order_id)\n              WHERE od.product_id = p.product_id AND o.employee_id = 4)\nORDER BY p.product_id;",
            run: "pglite",
            outputNote: "Run on the sample. On the site's Northwind data it returns the same four products as INTERSECT: 15, 24, 29 and 56.",
            walkthrough: [
              { lines: [1, 1], md: "`EXISTS` lets you return extra columns such as `product_name`." },
              { lines: [3, 6], md: "Two correlated tests: sold by employee 1 **and** by employee 4." },
            ],
            output: { kind: "table", columns: ["product_id", "product_name"], rows: [["1", "Chai"]] },
          },
        },
        {
          type: "transform",
          inputs: [
            { type: "table", caption: "customers.country", columns: ["country"], rows: [["Germany"], ["Germany"], ["Germany"], ["Mexico"], ["UK"]] },
            { type: "table", caption: "suppliers.country", columns: ["country"], rows: [["Germany"], ["Germany"], ["Japan"], ["UK"], ["USA"]] },
          ],
          op: "INTERSECT ALL",
          opLang: "sql",
          output: { type: "table", caption: "min(m, n) copies per country", columns: ["country", "times"], rows: [["Germany", "2"], ["UK", "1"]] },
          caption: "The printed `INTERSECT ALL` query, run in PGlite on the sample: Germany is 3 customers and 2 suppliers, so **min(3, 2) = 2**; UK is min(1, 1) = 1.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT country, COUNT(*) AS times\nFROM (\n  SELECT country FROM customers\n  INTERSECT ALL\n  SELECT country FROM suppliers\n) x\nGROUP BY country\nORDER BY times DESC, country\nLIMIT 5;",
          caption: "`INTERSECT ALL` keeps multiplicity, as printed.",
          annotations: [{ line: 4, note: "Not deduplicated: copies follow min(m, n).", tone: "definition" }],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and precedence",
      kicker: "6",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Expecting extra columns**: every selected column takes part in the match. Select only the key, then join back for details.",
            "Forgetting that plain `INTERSECT` **removes duplicates**.",
            "Mixing with `UNION` **without parentheses** and getting the wrong precedence.",
          ],
        },
        {
          type: "example",
          example: {
            title: "INTERSECT binds tighter than UNION",
            lang: "sql",
            setup: IX,
            code: "SELECT 1 AS n UNION SELECT 2 INTERSECT SELECT 3;",
            run: "pglite",
            walkthrough: [{ lines: [1, 1], md: "Read as `1 UNION (2 INTERSECT 3)`: the intersection is empty, so only 1 remains. Left to right would give no rows." }],
            output: { kind: "table", columns: ["n"], rows: [["1"]] },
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
          items: ["Users **active in two periods** (retention).", "Products **sold in two regions**.", "**Reconciling two systems**: keys present in both."],
        },
        {
          type: "example",
          example: {
            title: "NULLs match in INTERSECT, not in a JOIN",
            lang: "sql",
            setup: IX,
            code: "SELECT\n  (SELECT COUNT(*) FROM (SELECT NULL::text AS v INTERSECT SELECT NULL::text) i) AS intersect_rows,\n  (SELECT COUNT(*) FROM (SELECT NULL::text AS v) a\n     JOIN (SELECT NULL::text AS v) b ON b.v = a.v)                              AS join_rows;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "A `(NULL)` row on both sides is kept by `INTERSECT`." },
              { lines: [3, 4], md: "`NULL = NULL` is not TRUE, so the join finds nothing." },
            ],
            output: { kind: "table", columns: ["intersect_rows", "join_rows"], rows: [["1", "0"]] },
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Support", md: "PostgreSQL has `INTERSECT` and `INTERSECT ALL`. MySQL added `INTERSECT` only in **8.0.31**." },
            { term: "Precedence", md: "`a UNION b INTERSECT c` means `a UNION (b INTERSECT c)`. **Use parentheses.**", tone: "warning" },
            {
              term: "Performance",
              md: "A **hash or sort** over both inputs. For a key overlap on indexed columns, `EXISTS` or a semi-join is often faster: it can use an index and **stop at the first match**.",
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
        "How can you write INTERSECT without INTERSECT?",
        "What does INTERSECT ALL return?",
        "What is the precedence of INTERSECT?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "INTERSECT without INTERSECT?",
              md: "`WHERE EXISTS (...)` with a correlated match, or `INNER JOIN` on all columns plus `DISTINCT`. The JOIN version **does not match NULLs**.",
            },
            { title: "What does INTERSECT ALL return?", md: "Each common row **min(m, n)** times, where m and n are its counts on each side." },
            { title: "Precedence of INTERSECT?", md: "**Higher** than `UNION` and `EXCEPT`. Use parentheses to make intent clear." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`INTERSECT` = rows in both results, distinct.",
    "`INTERSECT ALL` = keep min(m, n) copies.",
    "Compares all selected columns; NULLs match NULLs.",
    "Binds tighter than `UNION` / `EXCEPT`.",
    "Rewrite with `EXISTS` when you need more columns.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 7,
      reason: "Plain-text overlap picture (9 / 12 / 4); redrawn natively as the 'Northwind countries: the overlap' diagram in section 1 with the same counts.",
    },
  ],
});
