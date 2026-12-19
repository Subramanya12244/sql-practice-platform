import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/set-operators/union.md (/notes/union). Converter TS4. */
const SET = "DROP TABLE IF EXISTS customers, suppliers, employees, categories, products, orders, order_details CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, contact_name text, city text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Maria Anders', 'Berlin', 'Germany'),\n  ('ANATR', 'Ana Trujillo Emparedados', 'Ana Trujillo', 'Mexico D.F.', 'Mexico'),\n  ('AROUT', 'Around the Horn', 'Thomas Hardy', 'London', 'UK'),\n  ('BLAUS', 'Blauer See Delikatessen', 'Hanna Moos', 'Mannheim', 'Germany'),\n  ('FRANK', 'Frankenversand', 'Peter Franken', 'Munich', 'Germany');\nCREATE TABLE suppliers (supplier_id int PRIMARY KEY, company_name text, contact_name text, city text, country text);\nINSERT INTO suppliers VALUES\n  (1, 'Exotic Liquids', 'Charlotte Cooper', 'London', 'UK'),\n  (2, 'New Orleans Cajun Delights', 'Shelley Burke', 'New Orleans', 'USA'),\n  (4, 'Tokyo Traders', 'Yoshi Nagase', 'Tokyo', 'Japan'),\n  (11, 'Heli Suesswaren', 'Petra Winkler', 'Berlin', 'Germany');\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, city text, country text);\nINSERT INTO employees VALUES\n  (1, 'Nancy', 'Davolio', 'Seattle', 'USA'), (5, 'Steven', 'Buchanan', 'London', 'UK');\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, supplier_id int, category_id int, unit_price numeric);\nINSERT INTO products VALUES (1, 'Chai', 1, 1, 18), (2, 'Chang', 1, 1, 19), (3, 'Aniseed Syrup', 1, 2, 10), (4, 'Ikura', 4, 8, 31);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date);\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 5, '1997-08-25'), (10692, 'ALFKI', 1, '1997-10-03'),\n  (10308, 'ANATR', 1, '1996-09-18'), (10614, 'BLAUS', 5, '1997-07-29');\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric, quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18, 15, 0.25), (10643, 2, 19, 21, 0.25), (10692, 3, 10, 20, 0), (10308, 1, 18, 1, 0), (10614, 2, 19, 10, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:union",
  sourceHash: "c6c5f3c922d9",
  title: "UNION: stack rows, remove duplicates",
  summary: "How UNION stacks the rows of two or more queries by column position, removes duplicates (NULLs included), takes column names from the first query and sorts once at the end, and when UNION ALL is the better choice.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS4", notes: ["Content: passed. Sample examples 3 and 5 labelled; no whole-data figure quoted; position-mismatch and NULL-dedupe examples correct.","Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: stack rows, drop duplicates",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`query1 UNION query2` returns **every distinct row** that appears in either query. Both queries need the **same number of columns**, and matching columns need **compatible types**. A JOIN adds columns side by side; `UNION` **adds rows**.",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "customers.country",
              columns: ["country"],
              rows: [["Germany"], ["Mexico"], ["UK"], ["Germany"], ["Germany"]],
              highlightRows: [3, 4],
            },
            { type: "table", caption: "suppliers.country", columns: ["country"], rows: [["UK"], ["USA"], ["Japan"], ["Germany"]], highlightRows: [0, 3] },
          ],
          op: "UNION",
          opLang: "sql",
          output: { type: "table", caption: "each country once", columns: ["country"], rows: [["Germany"], ["Japan"], ["Mexico"], ["UK"], ["USA"]] },
          caption: "The printed text picture, re-run in PGlite on five sample customers and four suppliers. Duplicates **within** a side (Germany x3) and **across** sides (UK, Germany) are removed.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: four steps",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "UNION, step by step",
            provenance: "conceptual",
            direction: "down",
            desc: "Each SELECT runs on its own. The rows are appended, matching columns by position. Duplicates are removed with a hash or sort. A final ORDER BY or LIMIT applies to the whole result. Column names come from the first query.",
            nodes: [
              { id: "run", label: "1. run each SELECT" },
              { id: "app", label: "2. append rows", sub: "match by position" },
              { id: "dedup", label: "3. remove duplicates", sub: "hash or sort", tone: "warning" },
              { id: "ord", label: "4. ORDER BY / LIMIT", sub: "on the whole result", tone: "result" },
            ],
            edges: [{ from: "run", to: "app" }, { from: "app", to: "dedup" }, { from: "dedup", to: "ord" }],
            caption: "Column names come from the **first** query.",
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT col1, col2 FROM table_a\nUNION\nSELECT col1, col2 FROM table_b\nORDER BY col1;",
          caption: "Syntax, as printed.",
          annotations: [{ line: 2, note: "Stack and deduplicate." }, { line: 4, note: "One `ORDER BY`, after the last branch: sorts everything.", tone: "result" }],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Build **one list from several tables**: a contact directory of customers, suppliers and employees.",
            "Merge data with the **same shape** that lives in different places.",
            "Interviewers ask how it differs from `UNION ALL` and from a JOIN.",
          ],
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
          type: "code",
          lang: "sql",
          code: "SELECT country FROM customers\nUNION\nSELECT country FROM suppliers\nORDER BY country;",
          caption: "Every country with a customer or a supplier, each once. Its result on the sample rows is the transform in section 1.",
          annotations: [{ line: 4, note: "Sorts the combined list." }],
        },
        {
          type: "example",
          example: {
            title: "Product and category names in one list",
            lang: "sql",
            setup: SET,
            code: "SELECT product_name AS name FROM products\nUNION\nSELECT category_name FROM categories\nORDER BY name\nLIMIT 10;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "The alias `name` in the first branch names the result column." },
              { lines: [4, 4], md: "`ORDER BY name` uses that first-branch name." },
            ],
            outputNote: "Source queries as printed, run on a small Northwind-shaped sample (5 customers, 4 suppliers, 2 employees, 4 products), not the full dataset.",
            output: { kind: "table", columns: ["name"], rows: [["Aniseed Syrup"], ["Beverages"], ["Chai"], ["Chang"], ["Condiments"], ["Ikura"]] },
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: label the source, combine three tables",
      kicker: "4",
      layout: "wide",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A literal label column",
            lang: "sql",
            setup: SET,
            code: "SELECT company_name, 'Customer' AS kind FROM customers\nUNION\nSELECT company_name, 'Supplier' FROM suppliers\nORDER BY kind, company_name\nLIMIT 10;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "`'Customer' AS kind` names the column and tags each row." },
              { lines: [3, 3], md: "A supplier and a customer with the same name would differ by `kind`, so both survive deduplication." },
            ],
            output: {
              kind: "table",
              columns: ["company_name", "kind"],
              rows: [
                ["Alfreds Futterkiste", "Customer"],
                ["Ana Trujillo Emparedados", "Customer"],
                ["Around the Horn", "Customer"],
                ["Blauer See Delikatessen", "Customer"],
                ["Frankenversand", "Customer"],
                ["Exotic Liquids", "Supplier"],
                ["Heli Suesswaren", "Supplier"],
                ["New Orleans Cajun Delights", "Supplier"],
                ["Tokyo Traders", "Supplier"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Three-way UNION",
            lang: "sql",
            setup: SET,
            code: "SELECT contact_name AS person, 'Customer' AS kind FROM customers\nUNION\nSELECT contact_name, 'Supplier' FROM suppliers\nUNION\nSELECT first_name || ' ' || last_name, 'Employee' FROM employees\nORDER BY kind, person\nLIMIT 10;",
            run: "pglite",
            outputNote: "Run on the small sample (5 customers, 4 suppliers, 2 employees), not the full dataset.",
            walkthrough: [
              { lines: [5, 5], md: "Employees have no company: build a person name with `||`." },
              { lines: [6, 6], md: "`ORDER BY kind, person`: Customer, Employee, Supplier." },
            ],
            output: {
              kind: "table",
              columns: ["person", "kind"],
              rows: [
                ["Ana Trujillo", "Customer"],
                ["Hanna Moos", "Customer"],
                ["Maria Anders", "Customer"],
                ["Peter Franken", "Customer"],
                ["Thomas Hardy", "Customer"],
                ["Nancy Davolio", "Employee"],
                ["Steven Buchanan", "Employee"],
                ["Charlotte Cooper", "Supplier"],
                ["Petra Winkler", "Supplier"],
                ["Shelley Burke", "Supplier"],
              ],
            },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: aggregate a UNION, align types",
      kicker: "5",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Distinct cities per country",
            lang: "sql",
            setup: SET,
            code: "WITH locations AS (\n  SELECT country, city FROM customers\n  UNION\n  SELECT country, city FROM suppliers\n)\nSELECT country, COUNT(*) AS cities\nFROM locations\nGROUP BY country\nORDER BY cities DESC, country\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 5], md: "The CTE holds each (country, city) pair once: London appears for a customer and a supplier but counts once." },
              { lines: [6, 8], md: "Aggregate the combined, deduplicated rows." },
            ],
            output: { kind: "table", columns: ["country", "cities"], rows: [["Germany", "3"], ["Japan", "1"], ["Mexico", "1"], ["UK", "1"], ["USA", "1"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Cast and fill with typed NULLs",
            lang: "sql",
            setup: SET,
            code: "SELECT customer_id AS id, company_name AS company, contact_name AS name FROM customers\nUNION\nSELECT employee_id::text, NULL::varchar, first_name || ' ' || last_name FROM employees\nORDER BY name\nLIMIT 5;",
            run: "pglite",
            outputNote: "Run on the small sample (5 customers, 4 suppliers, 2 employees), not the full dataset.",
            walkthrough: [
              { lines: [1, 1], md: "`customer_id` is text." },
              { lines: [3, 3], md: "`employee_id::text` matches it; `NULL::varchar` fills the missing company column." },
            ],
            output: {
              kind: "table",
              columns: ["id", "company", "name"],
              rows: [
                ["ANATR", "Ana Trujillo Emparedados", "Ana Trujillo"],
                ["BLAUS", "Blauer See Delikatessen", "Hanna Moos"],
                ["ALFKI", "Alfreds Futterkiste", "Maria Anders"],
                ["1", null, "Nancy Davolio"],
                ["FRANK", "Frankenversand", "Peter Franken"],
              ],
            },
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
          type: "example",
          example: {
            title: "Columns matched by position, silently",
            lang: "sql",
            setup: SET,
            code: "SELECT company_name, country FROM customers WHERE customer_id = 'ALFKI'\nUNION\nSELECT country, company_name FROM suppliers WHERE supplier_id = 4;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "The supplier branch lists `country` first, so `Japan` lands in the `company_name` column. No error is raised." }],
            output: { kind: "table", columns: ["company_name", "country"], rows: [["Alfreds Futterkiste", "Germany"], ["Japan", "Tokyo Traders"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Different column counts**: PostgreSQL raises *each UNION query must have the same number of columns*.",
            "**Columns in a different order**: matching is by position, so values go into the wrong column silently (above).",
            "`UNION` **when duplicates matter**, for example before `SUM` or `COUNT`. Use `UNION ALL`.",
            "`ORDER BY` inside the first branch **without parentheses**: a syntax error.",
          ],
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
            "**Master contact or company directories** built from several source tables.",
            "Combining **current and archived** tables with the same layout.",
            "Listing **every distinct key** that appears in any of several tables.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Two NULLs count as duplicates",
            lang: "sql",
            setup: SET,
            code: "SELECT NULL::int AS x\nUNION\nSELECT NULL::int\nUNION\nSELECT 1;",
            run: "pglite",
            walkthrough: [{ lines: [1, 3], md: "`NULL = NULL` is not TRUE, yet `UNION` treats the two NULLs as equal and keeps one." }],
            output: { kind: "table", columns: ["x"], rows: [[null], ["1"]] },
          },
        },
        {
          type: "glossary",
          items: [
            {
              term: "Type resolution",
              md: "An untyped `NULL` or literal takes its type from the other branches. **Cast explicitly** when types differ, e.g. `customer_id::text`.",
            },
            {
              term: "ORDER BY placement",
              md: "After the last branch it sorts the whole result. To sort or limit **one** branch, use parentheses: `(SELECT ... ORDER BY ... LIMIT 3)`.",
            },
            {
              term: "Cost",
              md: "Deduplication needs a **sort or hash** over the whole result. If branches cannot overlap, or duplicates are wanted, `UNION ALL` skips it and is cheaper.",
              tone: "warning",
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
        "What is the difference between UNION and UNION ALL?",
        "How is UNION different from a JOIN?",
        "Which column names does the result use?",
        "Does UNION treat NULLs as duplicates?",
      ],
      blocks: [
        {
          type: "comparison",
          title: "UNION next to its neighbours",
          rowHeader: "Question",
          columns: [{ title: "Answer", tone: "result" }],
          rows: [
            { label: "UNION vs UNION ALL?", cells: ["`UNION` removes duplicate rows. `UNION ALL` keeps every row and is faster: no deduplication."] },
            {
              label: "UNION vs JOIN?",
              cells: ["A JOIN combines **columns** from related rows. `UNION` appends **rows** from queries with the same column layout."],
            },
            { label: "Which column names?", cells: ["Those of the **first** `SELECT`. Aliases in later branches are ignored."] },
            { label: "NULLs as duplicates?", cells: ["**Yes.** For duplicate removal, two NULLs in the same column count as equal."] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`UNION` stacks rows and removes duplicates.",
    "Same number of columns, compatible types, matched by position.",
    "Column names come from the first query.",
    "One `ORDER BY` at the end sorts the whole result.",
    "Add a literal label column to keep the source of each row.",
    "Prefer `UNION ALL` when duplicates are impossible or needed.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 7,
      reason: "Plain-text picture of two country lists merged; redrawn natively as the UNION transform in section 1, re-run in PGlite on sample rows.",
    },
  ],
});
