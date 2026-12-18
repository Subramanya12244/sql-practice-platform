import { defineHandwrittenNote } from "../../../lib/dual/types";

const TRY_FN =
  "CREATE FUNCTION try_sql(stmt text) RETURNS text LANGUAGE plpgsql AS $$\nBEGIN EXECUTE stmt; RETURN 'ok'; EXCEPTION WHEN others THEN RETURN SQLERRM; END $$;";
const REVIEWS_SETUP =
  "CREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text);\nINSERT INTO categories VALUES (1, 'Beverages');\nINSERT INTO products VALUES (1, 'Chai');\nCREATE TABLE product_reviews (\n    review_id  SERIAL PRIMARY KEY,\n    product_id INTEGER NOT NULL REFERENCES products(product_id),\n    rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),\n    created_on DATE DEFAULT CURRENT_DATE\n);\n" + TRY_FN;

/** Handwritten counterpart of content/lessons/16-ddl-constraints.md (/learn/ddl-constraints). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:ddl-constraints",
  sourceHash: "3ca868a0be4c",
  title: "DDL and constraints: rules the database enforces",
  summary: "DDL (CREATE, ALTER, DROP) defines the database's structure; constraints such as PRIMARY KEY, FOREIGN KEY, UNIQUE, NOT NULL and CHECK are checked on every write, so bad data never gets in.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL2", notes: ["Content: passed. sourceHash matches; read side by side with lessons/16-ddl-constraints.md in full; constraint table reproduced (DEFAULT row clarified as a default, not a rule); all 7 printed fences verbatim; the pg_constraint PG18 source issue is explained (8 rows: 1 p, 2 f, 5 n). PGlite gate re-ran 6 examples: match. Re-run on site Northwind: order_details constraints = 8 rows with the names shown; products_price_nonneg CHECK succeeds; loyalty_tier gives standard 91. Error texts for CHECK, FK, NOT NULL, dirty-data ALTER match. Float vs numeric and no-index-on-FK examples are correct.", "Visual: passed. Shared preview (port 4500), e2e/dual-qa-hl2.spec.ts at 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 overflow, switcher once, all figures drawn, 0 clipped or overlapping SVG text, 0 contrast failures, one h1, no heading skips; screenshots sampled. PDF (src/test/dualQaPdfHL2.test.ts): every section heading present, no text off the page, no blank pages, no overlaps; 8 pages."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a guard on every write",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "DDL and constraints", md: "**Data Definition Language** (DDL) creates and changes the **structure** of the database. **Constraints** are rules the database enforces **on every write**, so bad data never gets in." },
        {
          type: "comparison",
          title: "The constraints",
          columns: [{ title: "Enforces", tone: "definition" }],
          rows: [
            { label: "`PRIMARY KEY`", cells: ["unique, not null row identity"] },
            { label: "`FOREIGN KEY ... REFERENCES`", cells: ["value exists in parent table"] },
            { label: "`UNIQUE`", cells: ["no duplicates"] },
            { label: "`NOT NULL`", cells: ["value required"] },
            { label: "`CHECK (expr)`", cells: ["custom rule"] },
            { label: "`DEFAULT v`", cells: ["value used when omitted (a default, not a rule)"] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Every INSERT or UPDATE passes the checks",
            desc: "A new or changed row is checked against NOT NULL, CHECK, UNIQUE or PRIMARY KEY, and FOREIGN KEY constraints. If every check passes the row is stored; if any fails, the whole statement is rejected with an error naming the constraint.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "row", label: "new / changed row", shape: "db" },
              { id: "checks", label: "constraints", sub: "NOT NULL · CHECK · UNIQUE · FK", shape: "diamond", tone: "definition" },
              { id: "ok", label: "row stored", tone: "result" },
              { id: "err", label: "statement rejected", sub: "error names the constraint", tone: "warning" },
            ],
            edges: [
              { id: "e1", from: "row", to: "checks" },
              { id: "e2", from: "checks", to: "ok", label: "all pass" },
              { id: "e3", from: "checks", to: "err", label: "any fails" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Four writes against the lesson's product_reviews table",
            lang: "sql",
            setup: REVIEWS_SETUP,
            code: "SELECT stmt AS attempted_write, try_sql(stmt) AS database_says\nFROM (VALUES\n  (1, 'INSERT INTO product_reviews (product_id, rating) VALUES (1, 5)'),\n  (2, 'INSERT INTO product_reviews (product_id, rating) VALUES (1, 6)'),\n  (3, 'INSERT INTO product_reviews (product_id, rating) VALUES (99, 4)'),\n  (4, 'INSERT INTO product_reviews (product_id) VALUES (1)')\n) AS t(n, stmt)\nORDER BY n;",
            run: "pglite",
            output: { kind: "table", columns: ["attempted_write", "database_says"], rows: [["INSERT INTO product_reviews (product_id, rating) VALUES (1, 5)", "ok"], ["INSERT INTO product_reviews (product_id, rating) VALUES (1, 6)", "new row for relation \"product_reviews\" violates check constraint \"product_reviews_rating_check\""], ["INSERT INTO product_reviews (product_id, rating) VALUES (99, 4)", "insert or update on table \"product_reviews\" violates foreign key constraint \"product_reviews_product_id_fkey\""], ["INSERT INTO product_reviews (product_id) VALUES (1)", "null value in column \"rating\" of relation \"product_reviews\" violates not-null constraint"]] },
            walkthrough: [
              { lines: [3, 3], md: "Valid: product 1 exists and 5 is in range." },
              { lines: [4, 4], md: "`CHECK (rating BETWEEN 1 AND 5)` rejects 6." },
              { lines: [5, 5], md: "The `REFERENCES` constraint rejects product 99, which does not exist." },
              { lines: [6, 6], md: "`rating` has no default and is `NOT NULL`: rejected. (`try_sql`, defined in the setup, runs a statement and returns the error text instead of failing.)" },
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
          code: "CREATE TABLE t (\n    id      SERIAL PRIMARY KEY,\n    name    VARCHAR(100) NOT NULL UNIQUE,\n    price   NUMERIC(10,2) DEFAULT 0 CHECK (price >= 0),\n    cat_id  INTEGER REFERENCES categories(category_id) ON DELETE SET NULL\n);\nALTER TABLE t ADD COLUMN note TEXT;\nALTER TABLE t ADD CONSTRAINT ck CHECK (...);\nALTER TABLE t DROP COLUMN note;\nDROP TABLE t;",
          annotations: [
            { line: 2, note: "`SERIAL` = integer filled from a sequence; `PRIMARY KEY` = unique + not null." },
            { line: 4, note: "Default 0 when omitted; never negative." },
            { line: 5, note: "Must exist in `categories`; if that category is deleted, set this to NULL." },
            { line: 10, note: "Removes the table and its data." },
          ],
        },
        {
          type: "example",
          example: {
            title: "ON DELETE SET NULL in action",
            lang: "sql",
            setup: "CREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, cat_id int REFERENCES categories(category_id) ON DELETE SET NULL);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');\nINSERT INTO products VALUES (1, 'Chai', 1), (3, 'Aniseed Syrup', 2);",
            code: "DELETE FROM categories WHERE category_id = 2;\nSELECT product_id, product_name, cat_id FROM products ORDER BY product_id;",
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "product_name", "cat_id"], rows: [["1", "Chai", "1"], ["3", "Aniseed Syrup", null]] },
            walkthrough: [{ lines: [1, 1], md: "The parent row goes; instead of blocking the delete, the child's reference becomes NULL." }],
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
        { type: "prose", md: "**A product reviews table tied to products:**" },
        {
          type: "code", lang: "sql",
          code: "CREATE TABLE product_reviews (\n    review_id  SERIAL PRIMARY KEY,\n    product_id INTEGER NOT NULL REFERENCES products(product_id),\n    rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),\n    created_on DATE DEFAULT CURRENT_DATE\n);",
          annotations: [
            { line: 3, note: "Required, and must be a real product." },
            { line: 4, note: "1 to 5 stars only (tested in section 1)." },
            { line: 5, note: "Filled with today's date when omitted." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Omit created_on and the DEFAULT fills it",
            lang: "sql",
            setup: "CREATE TABLE product_reviews (review_id SERIAL PRIMARY KEY, product_id INTEGER NOT NULL, rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), created_on DATE DEFAULT CURRENT_DATE);",
            code: "INSERT INTO product_reviews (product_id, rating) VALUES (1, 5), (1, 3)\nRETURNING review_id, rating, created_on = CURRENT_DATE AS got_default_date;",
            run: "pglite",
            output: { kind: "table", columns: ["review_id", "rating", "got_default_date"], rows: [["1", "5", "true"], ["2", "3", "true"]] },
            walkthrough: [{ lines: [2, 2], md: "`review_id` came from the `SERIAL` sequence and `created_on` from `DEFAULT CURRENT_DATE` (compared rather than printed, because it changes daily)." }],
          },
        },
        { type: "prose", md: "**Add a constraint to an existing table:**" },
        {
          type: "code", lang: "sql",
          code: "ALTER TABLE products ADD CONSTRAINT products_price_nonneg CHECK (unit_price >= 0);",
          annotations: [{ line: 1, note: "Named, so errors and later `DROP CONSTRAINT` can refer to it. Re-run on the site's Northwind: succeeds, no product has a negative price." }],
        },
        { type: "prose", md: "**Inspect the constraints of a table:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT conname, contype\nFROM pg_constraint\nWHERE conrelid = 'order_details'::regclass;",
          annotations: [{ line: 3, note: "`'order_details'::regclass` turns the table name into its internal id." }],
        },
        {
          type: "table",
          columns: ["conname", "contype"],
          rows: [["order_details_pkey", "p"], ["order_details_order_id_fkey", "f"], ["order_details_product_id_fkey", "f"], ["order_details_order_id_not_null", "n"], ["…4 more _not_null", "n"]],
          tone: "result",
          caption: "Re-run in PGlite on the site's Northwind: 8 rows. `contype`: p = primary key, f = foreign key, c = check, u = unique, n = not null. PostgreSQL 18 (which PGlite runs) lists NOT NULL constraints here too; older versions do not, so they would show only the p and f rows.",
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
          type: "example",
          example: {
            title: "A CHECK on dirty data fails until the data is cleaned",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int PRIMARY KEY, product_name text, unit_price numeric(10,2));\nINSERT INTO products VALUES (1, 'Chai', 18.00), (2, 'Refund line', -5.00);\n" + TRY_FN,
            code: "SELECT try_sql('ALTER TABLE products ADD CONSTRAINT products_price_nonneg CHECK (unit_price >= 0)') AS first_try,\n       try_sql('UPDATE products SET unit_price = 0 WHERE unit_price < 0') AS clean_data,\n       try_sql('ALTER TABLE products ADD CONSTRAINT products_price_nonneg CHECK (unit_price >= 0)') AS second_try;",
            run: "pglite",
            output: { kind: "table", columns: ["first_try", "clean_data", "second_try"], rows: [["check constraint \"products_price_nonneg\" of relation \"products\" is violated by some row", "ok", "ok"]] },
            walkthrough: [
              { lines: [1, 1], md: "Existing rows are checked when the constraint is added: the -5.00 row blocks it." },
              { lines: [2, 3], md: "Clean the data first, then the same `ALTER` succeeds." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Why money is NUMERIC, not FLOAT",
            lang: "sql",
            code: "SELECT 0.1::float8 + 0.2::float8 = 0.3 AS float_equal,\n       (0.1::float8 + 0.2::float8)::text AS float_sum,\n       0.1::numeric + 0.2::numeric = 0.3 AS numeric_equal;",
            run: "pglite",
            output: { kind: "table", columns: ["float_equal", "float_sum", "numeric_equal"], rows: [["false", "0.30000000000000004", "true"]] },
            walkthrough: [{ lines: [1, 2], md: "Binary floating point cannot store 0.1 exactly; cents drift. `NUMERIC` is exact." }],
          },
        },
        {
          type: "example",
          example: {
            title: "A foreign key gets no index of its own",
            lang: "sql",
            setup: "CREATE TABLE categories (category_id int PRIMARY KEY);\nCREATE TABLE products (product_id int PRIMARY KEY, category_id int REFERENCES categories(category_id) ON DELETE SET NULL);",
            code: "SELECT indexname FROM pg_indexes WHERE tablename = 'products' ORDER BY 1;",
            run: "pglite",
            output: { kind: "table", columns: ["indexname"], rows: [["products_pkey"]] },
            walkthrough: [{ lines: [1, 1], md: "Only the primary key's index exists; add `CREATE INDEX ON products (category_id);` yourself if you join or delete by it (see [Indexes and EXPLAIN](/learn/indexes-explain))." }],
          },
        },
        { type: "callout", tone: "warning", title: "DROP TABLE", md: "`DROP TABLE` is **irreversible outside a transaction**. Inside `BEGIN ... ROLLBACK` it can be undone (see [Transactions](/learn/transactions))." },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's three practice prompts, each with its solution as printed in the lesson. Try them at [/learn/ddl-constraints](/learn/ddl-constraints) first." },
        { type: "steps", items: [{ title: "1. Create promo_codes with a CHECK, insert two codes, return them." }] },
        { type: "code", lang: "sql", code: "CREATE TABLE promo_codes (code VARCHAR(20) PRIMARY KEY, percent_off INTEGER NOT NULL CHECK (percent_off BETWEEN 1 AND 90)); INSERT INTO promo_codes VALUES ('SPRING10', 10), ('VIP25', 25); SELECT * FROM promo_codes ORDER BY code;", caption: "Solution (from the lesson). Re-run: SPRING10 10, VIP25 25." },
        { type: "steps", items: [{ title: "2. Add loyalty_tier with a default, count customers per tier." }] },
        { type: "code", lang: "sql", code: "ALTER TABLE customers ADD COLUMN loyalty_tier TEXT DEFAULT 'standard'; SELECT loyalty_tier, COUNT(*) AS customers FROM customers GROUP BY loyalty_tier;", caption: "Solution (from the lesson). Re-run: standard 91. Existing rows receive the default when the column is added." },
        { type: "steps", items: [{ title: "3. Every constraint on order_details." }] },
        { type: "code", lang: "sql", code: "SELECT conname, contype FROM pg_constraint WHERE conrelid = 'order_details'::regclass;", caption: "Solution (from the lesson). Re-run: 8 rows (1 p, 2 f, 5 n), as in section 3." },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [Categories and number of products](/questions/q35-categories-and-number-of-products), [Products and suppliers](/questions/q42-products-and-suppliers).",
            "**Related lessons:** [Modifying data](/learn/modifying-data), [Indexes and EXPLAIN](/learn/indexes-explain).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "DDL: `CREATE`, `ALTER`, `DROP` change structure; constraints guard every write.",
    "`PRIMARY KEY` = unique + not null; `REFERENCES` = must exist in the parent; `CHECK` = your own rule; `DEFAULT` fills omitted values.",
    "Adding `NOT NULL` or `CHECK` fails if existing rows break it: clean first.",
    "Money is `NUMERIC`, never `FLOAT`/`REAL`.",
    "Index foreign key columns yourself; PostgreSQL does not.",
    "`DROP TABLE` cannot be undone outside a transaction.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
