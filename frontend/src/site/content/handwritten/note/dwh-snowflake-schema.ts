import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/warehousing/dwh-snowflake-schema.md (/notes/dwh-snowflake-schema). Converter TD6. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-snowflake-schema",
  sourceHash: "fd82453935a8",
  title: "Snowflake schema: a star with normalised dimensions",
  summary: "What snowflaking a dimension means, star versus snowflake on shape, joins, storage, hierarchy updates and BI friendliness; snowflaked product and category dimensions in PostgreSQL; flattening them back into a star dimension with a view; and the galaxy schema.",
  author: "TD6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX6", notes: ["HX6 re-check: walkthrough lines now [11,11] and [14,14]; counted code lines: 11 is the LEFT JOIN dim_category line, 14 is SELECT * FROM dim_product_flat ORDER BY product_key; matches HTD6 text exactly; gate 56/56; lead static/PDF/desktop/mobile JSON clean.", "lead: walkthrough lines 10->11, 13->14 per HTD6 [minor].", "[minor] practical / example \"Flatten four sample products\" walkthrough (dwh-snowflake-schema.ts:335-336) | `lines: [10, 10]` points at `FROM dim_product p` and `lines: [13, 13]` at a blank line | `lines: [11, 11]` (the `LEFT JOIN dim_category` line) and `lines: [14, 14]` (`SELECT * FROM dim_product_flat ORDER BY product_key;`)", "HTD6 content check: read side by side with content/notes/warehousing/dwh-snowflake-schema.md; definitions, tables, exercises, interview answers, mistakes and best practices match the print; every printed code block verbatim; all 3 pglite examples re-run, each in a fresh PGlite instance (no state from another note) and in the gate (handwrittenNotes, 148/148 for the batch): outputs match; arithmetic in walkthroughs re-checked; Northwind captions re-run on public/data/northwind.sql and match (Seafood 854 units); walkthrough and annotation line refs checked against the code.", "Visual passed: static 0 broken/long lines/crowded; PDF 10 pages, all 12 headings, no missing code lines, out-of-page text, overlaps or blank pages; lead DOM scan 390/1280 light/dark bad 0 (overflow, clipping, contrast, headings, console all clean); diagram edges checked against the printed Mermaid and the SQL.", "Limitation: layout at 390 px judged from text evidence only (static JSON, DOM JSON, specs); no screenshots per round TN."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: keep the hierarchy normalised",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "Northwind already looks a little like a snowflake: products point to categories and suppliers. A snowflake schema **keeps that normalisation inside the dimensions** instead of flattening it." },
        { type: "callout", tone: "definition", title: "Snowflake schema", md: "A **star schema whose dimensions are normalised** into further tables. `dim_product` holds a `category_key` that points to `dim_category`, instead of copying the category name onto each product." },
        {
          type: "compare",
          left: { title: "Star: category copied in", tone: "result", blocks: [{ type: "table", columns: ["product_key", "product_name", "category_name"], rows: [[1, "Chai", "Beverages"], [2, "Chang", "Beverages"]] }] },
          right: { title: "Snowflake: category by key", tone: "definition", blocks: [{ type: "table", columns: ["product_key", "product_name", "category_key"], rows: [[1, "Chai", 1], [2, "Chang", 1]] }, { type: "table", columns: ["category_key", "category_name"], rows: [[1, "Beverages"]] }] },
          verdict: "Same information. The snowflake stores `Beverages` **once** and needs **one more join** to read it.",
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        { type: "callout", tone: "result", title: "\"Star or snowflake?\"", md: "You will be asked this in interviews. The honest answer: **star by default**; snowflake when a hierarchy is **large, shared, or changes often**." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: star versus snowflake",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "Star and snowflake side by side",
          rowHeader: "Aspect",
          columns: [{ title: "Star", tone: "result" }, { title: "Snowflake", tone: "definition" }],
          rows: [
            { label: "Dimension shape", cells: ["Flat, denormalised", "Normalised into levels"] },
            { label: "Joins per query", cells: ["Fewer", "More"] },
            { label: "Storage", cells: ["Some redundancy", "Less redundancy"] },
            { label: "Hierarchy updates", cells: ["Update many rows", "Update one row"] },
            { label: "BI friendliness", cells: ["High", "Lower"] },
          ],
          note: "The printed table, row for row.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Units by category: one join or two",
            desc: "In a star, order lines join dim_product, which already carries the category name: one join. In a snowflake, order lines join dim_product, which then joins dim_category: two joins.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "f1", label: "order lines", sub: "star", shape: "db" },
              { id: "p1", label: "dim_product", sub: "has category_name", tone: "result" },
              { id: "f2", label: "order lines", sub: "snowflake", shape: "db" },
              { id: "p2", label: "dim_product", sub: "has category_key" },
              { id: "c2", label: "dim_category", tone: "definition" },
            ],
            edges: [
              { from: "f1", to: "p1", label: "join 1" },
              { from: "f2", to: "p2", label: "join 1" },
              { from: "p2", to: "c2", label: "join 2" },
            ],
            caption: "Exercise 2 as a picture; both versions run in section 5.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: a dimension that references another",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TABLE dim_category (
  category_key  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_name text
);
CREATE TABLE dim_product (
  product_key  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_name text,
  category_key int REFERENCES dim_category(category_key)
);`,
          caption: "As printed.",
          annotations: [
            { line: 1, note: "The hierarchy level gets **its own table**.", tone: "definition" },
            { line: 8, note: "The product holds a **key**, not the name.", tone: "result" },
          ],
        },
        {
          type: "er",
          tables: [
            { name: "dim_product", columns: [{ name: "product_key", type: "int", pk: true }, { name: "product_name", type: "text" }, { name: "category_key", type: "int", fk: { table: "dim_category", column: "category_key" } }] },
            { name: "dim_category", columns: [{ name: "category_key", type: "int", pk: true }, { name: "category_name", type: "text" }] },
          ],
          relations: [{ from: { table: "dim_product", column: "category_key" }, to: { table: "dim_category", column: "category_key" }, label: "belongs to" }],
          caption: "The printed `REFERENCES` drawn as a relation: many products, one category.",
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: units by category through two dimensions",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_category AS
SELECT category_id AS category_key, category_name FROM categories;

CREATE TEMP TABLE dim_product AS
SELECT product_id AS product_key, product_name, category_id AS category_key
FROM products;

SELECT c.category_name, SUM(od.quantity) AS units
FROM order_details od
JOIN dim_product p  ON p.product_key = od.product_id
JOIN dim_category c ON c.category_key = p.category_key
GROUP BY c.category_name
ORDER BY units DESC
LIMIT 5;`,
          caption: "As printed. On the site's Northwind data the top category was **Seafood, 854** units (run while converting this note).",
          annotations: [
            { line: 1, note: "Source ids are **reused** as keys here, to keep the sketch short." },
            { line: 10, note: "Join 1: line to product.", tone: "definition" },
            { line: 11, note: "Join 2: product to category, **the snowflake hop**.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Snowflake: two joins on sample lines",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_product, dim_category, order_details, products, categories;
CREATE TABLE categories (category_id int PRIMARY KEY, category_name text);
INSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (8, 'Seafood');
CREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, supplier_id int);
INSERT INTO products VALUES (1, 'Chai', 1, 1), (2, 'Chang', 1, 1), (3, 'Aniseed Syrup', 2, 1), (10, 'Ikura', 8, 4), (13, 'Konbu', 8, 6);
CREATE TABLE order_details (order_id int, product_id int, quantity int);
INSERT INTO order_details VALUES (1, 1, 10), (1, 3, 5), (2, 2, 20), (2, 10, 12), (3, 13, 30), (3, 1, 4);`,
            code: `CREATE TABLE dim_category AS
SELECT category_id AS category_key, category_name FROM categories;

CREATE TABLE dim_product AS
SELECT product_id AS product_key, product_name, category_id AS category_key
FROM products;

SELECT c.category_name, SUM(od.quantity) AS units
FROM order_details od
JOIN dim_product p  ON p.product_key = od.product_id
JOIN dim_category c ON c.category_key = p.category_key
GROUP BY c.category_name
ORDER BY units DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["category_name", "units"], rows: [["Seafood", "42"], ["Beverages", "34"], ["Condiments", "5"]] },
            walkthrough: [
              { lines: [10, 11], md: "Each line reaches its category **through** the product." },
              { lines: [12, 13], md: "Seafood: Ikura 12 + Konbu 30 = **42**; Beverages: 10 + 20 + 4 = **34**." },
            ],
            outputNote: "The printed query without `TEMP`. Products and lines are sample rows typed here.",
          },
        },
        {
          type: "example",
          example: {
            title: "Star: the same answer with one join",
            lang: "sql",
            setup: `DROP TABLE IF EXISTS dim_product, order_details, products, categories;
CREATE TABLE categories (category_id int PRIMARY KEY, category_name text);
INSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (8, 'Seafood');
CREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, supplier_id int);
INSERT INTO products VALUES (1, 'Chai', 1, 1), (2, 'Chang', 1, 1), (3, 'Aniseed Syrup', 2, 1), (10, 'Ikura', 8, 4), (13, 'Konbu', 8, 6);
CREATE TABLE order_details (order_id int, product_id int, quantity int);
INSERT INTO order_details VALUES (1, 1, 10), (1, 3, 5), (2, 2, 20), (2, 10, 12), (3, 13, 30), (3, 1, 4);`,
            code: `CREATE TABLE dim_product AS
SELECT p.product_id AS product_key, p.product_name, c.category_name
FROM products p
LEFT JOIN categories c ON c.category_id = p.category_id;

SELECT p.category_name, SUM(od.quantity) AS units
FROM order_details od
JOIN dim_product p ON p.product_key = od.product_id
GROUP BY p.category_name
ORDER BY units DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["category_name", "units"], rows: [["Seafood", "42"], ["Beverages", "34"], ["Condiments", "5"]] },
            walkthrough: [
              { lines: [2, 4], md: "The category join happens **once, at load time**." },
              { lines: [8, 8], md: "The report needs **one** join and returns the same rows." },
            ],
            outputNote: "Written here to answer exercise 2 with real output; same sample rows.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: why it is called a snowflake",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The product dimension branches again",
            desc: "fact_sales points to dim_product, dim_customer and dim_date. dim_product points further to dim_category and dim_supplier.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "fact", label: "fact_sales", tone: "result" },
              { id: "prod", label: "dim_product", tone: "definition" },
              { id: "cat", label: "dim_category", tone: "advanced" },
              { id: "sup", label: "dim_supplier", tone: "advanced" },
              { id: "cust", label: "dim_customer" },
              { id: "date", label: "dim_date" },
            ],
            edges: [
              { from: "fact", to: "prod" },
              { from: "prod", to: "cat" },
              { from: "prod", to: "sup" },
              { from: "fact", to: "cust" },
              { from: "fact", to: "date" },
            ],
            caption: "The printed Mermaid diagram, redrawn with the same nodes and edges. The product dimension **branches** into category and supplier tables, which makes the diagram look like a snowflake.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: flatten the snowflake with a view",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "Flatten a snowflake into a **star dimension with a view**, so analysts get **one join**:" },
        {
          type: "code", lang: "sql",
          code: `CREATE TEMP TABLE dim_category AS SELECT category_id AS category_key, category_name FROM categories;
CREATE TEMP TABLE dim_supplier AS SELECT supplier_id AS supplier_key, company_name, country FROM suppliers;
CREATE TEMP TABLE dim_product  AS SELECT product_id AS product_key, product_name,
                                         category_id AS category_key, supplier_id AS supplier_key
                                  FROM products;

CREATE TEMP VIEW dim_product_flat AS
SELECT p.product_key, p.product_name, c.category_name,
       s.company_name AS supplier_name, s.country AS supplier_country
FROM dim_product p
LEFT JOIN dim_category c ON c.category_key = p.category_key
LEFT JOIN dim_supplier s ON s.supplier_key = p.supplier_key;

SELECT * FROM dim_product_flat ORDER BY product_key LIMIT 5;`,
          caption: "As printed.",
          annotations: [
            { line: 7, note: "A **view**: the snowflake stays stored, users see a flat dimension.", tone: "result" },
            { line: 11, note: "Lines 11 and 12: `LEFT JOIN`, so a product with no category **is not dropped**.", tone: "warning" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three stored tables, one flat view",
            desc: "dim_product, dim_category and dim_supplier are stored. The view dim_product_flat left joins them, and BI tools query only the view.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "p", label: "dim_product", shape: "db" },
              { id: "c", label: "dim_category", shape: "db" },
              { id: "s", label: "dim_supplier", shape: "db" },
              { id: "v", label: "dim_product_flat", sub: "view", tone: "result" },
              { id: "bi", label: "BI tool", shape: "pill" },
            ],
            edges: [
              { from: "p", to: "v" },
              { from: "c", to: "v", label: "LEFT JOIN" },
              { from: "s", to: "v", label: "LEFT JOIN" },
              { from: "v", to: "bi", label: "one join" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Flatten four sample products",
            lang: "sql",
            setup: `DROP VIEW IF EXISTS dim_product_flat;
DROP TABLE IF EXISTS dim_product, dim_category, dim_supplier, products, categories, suppliers;
CREATE TABLE categories (category_id int PRIMARY KEY, category_name text);
INSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');
CREATE TABLE suppliers (supplier_id int PRIMARY KEY, company_name text, country text);
INSERT INTO suppliers VALUES (1, 'Exotic Liquids', 'UK'), (2, 'New Orleans Cajun Delights', 'USA');
CREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, supplier_id int);
INSERT INTO products VALUES (1, 'Chai', 1, 1), (2, 'Chang', 1, 1), (4, 'Cajun Seasoning', 2, 2), (99, 'New Tea', NULL, 1);`,
            code: `CREATE TABLE dim_category AS SELECT category_id AS category_key, category_name FROM categories;
CREATE TABLE dim_supplier AS SELECT supplier_id AS supplier_key, company_name, country FROM suppliers;
CREATE TABLE dim_product  AS SELECT product_id AS product_key, product_name,
                                    category_id AS category_key, supplier_id AS supplier_key
                             FROM products;

CREATE VIEW dim_product_flat AS
SELECT p.product_key, p.product_name, c.category_name,
       s.company_name AS supplier_name, s.country AS supplier_country
FROM dim_product p
LEFT JOIN dim_category c ON c.category_key = p.category_key
LEFT JOIN dim_supplier s ON s.supplier_key = p.supplier_key;

SELECT * FROM dim_product_flat ORDER BY product_key;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_key", "product_name", "category_name", "supplier_name", "supplier_country"], rows: [["1", "Chai", "Beverages", "Exotic Liquids", "UK"], ["2", "Chang", "Beverages", "Exotic Liquids", "UK"], ["4", "Cajun Seasoning", "Condiments", "New Orleans Cajun Delights", "USA"], ["99", "New Tea", null, "Exotic Liquids", "UK"]] },
            walkthrough: [
              { lines: [11, 11], md: "New Tea has no category: the `LEFT JOIN` keeps it with NULL." },
              { lines: [14, 14], md: "Analysts query the view like **one flat star dimension**." },
            ],
            outputNote: "The printed statements without `TEMP` and `LIMIT 5`. Sample rows typed here; New Tea is invented to show the missing category.",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: ["Exercises", "Interview questions", "What is a snowflake schema?", "Which is faster to query, star or snowflake?", "What is a galaxy (fact constellation) schema?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "When does snowflaking make sense?", md: "When a hierarchy level is **large or shared** by several dimensions, or **changes often** and must be updated in one place." },
            { title: "How many joins does \"units by category\" need in each model?", md: "Star: fact to `dim_product` (**one**). Snowflake: fact to `dim_product` to `dim_category` (**two**)." },
            { title: "What is a snowflake schema?", md: "A star schema with **normalised dimensions**: hierarchy levels are split into their own tables linked by keys." },
            { title: "Which is faster to query, star or snowflake?", md: "**Usually star**, because it needs fewer joins. The difference is small for small dimensions, but star is **simpler for users**." },
            { title: "What is a galaxy (fact constellation) schema?", md: "**Several fact tables** sharing **conformed dimensions**, e.g. sales and shipments both using `dim_date` and `dim_product`." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Galaxy: two facts share dimensions",
            desc: "fact_sales and fact_shipments both point to the conformed dim_date and dim_product.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "fs", label: "fact_sales", tone: "result" },
              { id: "fsh", label: "fact_shipments", tone: "result" },
              { id: "dd", label: "dim_date", tone: "definition" },
              { id: "dp", label: "dim_product", tone: "definition" },
            ],
            edges: [
              { from: "fs", to: "dd" },
              { from: "fs", to: "dp" },
              { from: "fsh", to: "dd" },
              { from: "fsh", to: "dp" },
            ],
            caption: "The printed example of a galaxy (fact constellation), drawn.",
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "9",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "**Snowflaking everything** out of OLTP habit, which makes BI queries slow and hard.",
            "Forgetting `LEFT JOIN` when flattening, **dropping products with no category**.",
            "Saving storage that does not matter: dimensions are **small compared with facts**.",
          ],
        },
      ],
    },
    {
      id: "best-practices",
      heading: "Performance and best practices",
      kicker: "10",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "**Prefer star**; snowflake only where there is a clear reason.",
            "If you snowflake, **expose flattened views** to BI tools.",
            "Columnar warehouses compress repeated dimension text well, so **redundancy is cheap**.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Snowflake = normalised dimensions.",
    "More joins, less redundancy.",
    "Star is the default choice.",
    "Flatten snowflakes with views for BI.",
    "Galaxy: many facts, shared dimensions.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
