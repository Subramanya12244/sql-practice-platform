import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data: a slice of Northwind with its real column names (frontend/public/data/northwind.sql). */
const NW = `CREATE TABLE products (product_id integer PRIMARY KEY, product_name text NOT NULL, category_id integer,
  quantity_per_unit text, unit_price numeric(10,2), units_in_stock integer, discontinued boolean);
CREATE TABLE customers (customer_id varchar(10) PRIMARY KEY, company_name text NOT NULL, city text, country text);
CREATE TABLE orders (order_id integer PRIMARY KEY, customer_id varchar(10) REFERENCES customers, order_date date);
CREATE TABLE order_details (order_id integer REFERENCES orders, product_id integer REFERENCES products,
  unit_price numeric(10,2), quantity integer, PRIMARY KEY (order_id, product_id));
INSERT INTO products VALUES
  (1, 'Chai', 1, '10 boxes x 20 bags', 18.00, 39, false),
  (2, 'Chang', 1, '24 - 12 oz bottles', 19.00, 17, false),
  (3, 'Aniseed Syrup', 2, '12 - 550 ml bottles', 10.00, 13, false),
  (5, 'Chef Anton''s Gumbo Mix', 2, '36 boxes', 21.35, 0, true),
  (24, 'Guaraná Fantástica', 1, '12 - 355 ml cans', 4.50, 20, true);
INSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste', 'Berlin', 'Germany'),
  ('ANATR', 'Ana Trujillo Emparedados', 'México D.F.', 'Mexico'),
  ('BLAUS', 'Blauer See Delikatessen', 'Mannheim', 'Germany'), ('BONAP', 'Bon app''', 'Marseille', 'France');
INSERT INTO orders VALUES (10248, 'BONAP', '1996-07-04'), (10249, 'ALFKI', '1996-07-05'), (10250, 'ANATR', '1996-07-08');
INSERT INTO order_details VALUES (10248, 1, 14.40, 12), (10248, 5, 17.00, 10), (10249, 2, 15.20, 9),
  (10249, 3, 8.00, 40), (10250, 24, 3.60, 10), (10250, 1, 14.40, 35);`;

const DISPLAY = "The example runner prints jsonb as compact JSON: no spaces, and numbers without trailing zeros (`18.00` shows as `18`). psql would print `{\"id\": 1, ... \"price\": 18.00 ...}`; the stored value is the same.";

/** Handwritten counterpart of content/notes/advanced-sql/jsonb.md (/notes/jsonb). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:jsonb",
  sourceHash: "2e276c36bd75",
  title: "JSONB: JSON inside PostgreSQL",
  summary: "Producing JSON from tables, storing it in a jsonb column and querying inside it: build with jsonb_build_object, to_jsonb and jsonb_agg; navigate with -> and ->>; test with @> and ?; unnest with jsonb_array_elements; modify with jsonb_set; index with GIN; and know when a JSON column is a design smell.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS1", notes: [
    "Content: passed. Converter display points checked: the runner prints jsonb compactly, and each affected walkthrough says so (DISPLAY note, `->` string without quotes, 19.8 vs 19.80); the visual example uses `::text` for PostgreSQL's own form. Re-run in PGlite 0.5.10 (PG 18.6): `to_jsonb(round(18.00*1.1,2))::text` = `19.80`; `jsonb_build_object('order_id',1,'customer','x','lines',2)::text` = `{\"lines\": 2, \"customer\": \"x\", \"order_id\": 1}` (shorter keys first, then alphabetical, as the walkthrough says); `doc -> 'tags' ->> 1` = `drink` (diagram edge label). Checks: side-by-side read of content/notes/advanced-sql/jsonb.md; all 8 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; sample products use real Northwind values (24 Guaraná and 5 Gumbo Mix discontinued); gate handwrittenNotes -t note:jsonb passed; walkthrough and annotation line refs counted.",
    "Visual: diagram specs read: round-trip flow follows the data (rows -> array -> elements -> sum); 'Walking the document' edges match the run values, `->> 1` edge explained in the caption. Static: 0 broken/long/crowded. PDF (re-run): 16 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule; long one-line JSON output cells at 390 px are unverified at pixel level.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: parsed JSON as a column type",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "jsonb", md: "PostgreSQL's **binary JSON type**. It stores parsed JSON, **removes duplicate keys**, does **not keep key order or whitespace**, and supports **indexing and containment** operators. The older `json` type stores the raw text. APIs speak JSON; PostgreSQL can produce it from tables, store it and query inside it." },
        {
          type: "example",
          example: {
            title: "Same text, json vs jsonb",
            lang: "sql",
            code: `SELECT '{"b": 1, "a": 2, "a": 3}'::json::text  AS as_json,
       '{"b": 1, "a": 2, "a": 3}'::jsonb::text AS as_jsonb;`,
            run: "pglite",
            output: { kind: "table", columns: ["as_json", "as_jsonb"], rows: [['{"b": 1, "a": 2, "a": 3}', '{"a": 3, "b": 1}']] },
            walkthrough: [
              { lines: [1, 1], md: "`json` keeps the text exactly: key order, both `a` keys." },
              { lines: [2, 2], md: "`jsonb` parses it: the **last** duplicate wins and keys are reordered." },
            ],
          },
        },
        {
          type: "bullets", style: "check",
          items: [
            "Returning **nested API responses** straight from SQL.",
            "Storing **semi-structured attributes** (settings, event payloads) that vary per row.",
            "Interviewers ask `json` vs `jsonb`, `->` vs `->>`, and when JSON columns are a **design smell**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: five families of operations",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "mindmap",
          center: "jsonb toolkit",
          branches: [
            { label: "Build", tone: "definition", children: ["jsonb_build_object(k, v, ...)", "to_jsonb(row)", "jsonb_agg(expr)"] },
            { label: "Navigate", tone: "definition", children: ["-> returns jsonb", "->> returns text", "#> / #>> take a path array"] },
            { label: "Test", tone: "result", children: ["@> contains", "? key exists", "?| / ?& any / all keys"] },
            { label: "Unnest", tone: "advanced", children: ["jsonb_array_elements", "jsonb_each", "jsonb_to_recordset"] },
            { label: "Modify", tone: "warning", children: ["|| merges", "- removes a key", "jsonb_set replaces a path"] },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `jsonb_build_object('key', value, ...)
to_jsonb(table_alias)
jsonb_agg(expr ORDER BY ...)
doc -> 'key'          -- jsonb
doc ->> 'key'         -- text
doc #>> '{a,b}'       -- text at path
doc @> '{"k": "v"}'   -- containment
jsonb_array_elements(doc -> 'items')
jsonb_set(doc, '{path}', new_value)`,
          caption: "As printed: expression fragments.",
          annotations: [
            { line: 1, note: "Key/value pairs in, one object out." },
            { line: 2, note: "A whole row becomes an object." },
            { line: 3, note: "Aggregate: many rows, one array.", tone: "definition" },
            { line: 5, note: "Text: use it to compare or cast.", tone: "result" },
            { line: 7, note: "True when `doc` contains that fragment." },
            { line: 8, note: "Set-returning: one row per element." },
          ],
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple examples: build and read back",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "One JSON object per product",
            lang: "sql",
            setup: NW,
            code: `SELECT jsonb_build_object(
         'id', product_id,
         'name', product_name,
         'price', unit_price,
         'in_stock', units_in_stock > 0) AS doc
FROM products
ORDER BY product_id
LIMIT 3;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["doc"],
              rows: [['{"id":1,"name":"Chai","price":18,"in_stock":true}'], ['{"id":2,"name":"Chang","price":19,"in_stock":true}'], ['{"id":3,"name":"Aniseed Syrup","price":10,"in_stock":true}']],
            },
            walkthrough: [
              { lines: [1, 5], md: "Alternating key, value. A boolean expression becomes JSON `true`/`false`." },
              { lines: [4, 4], md: DISPLAY },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Whole row as JSON, fields read back",
            lang: "sql",
            setup: NW,
            code: `WITH docs AS (SELECT to_jsonb(c) AS doc FROM customers c)
SELECT doc ->> 'customer_id' AS id,
       doc ->> 'company_name' AS company,
       doc -> 'country'        AS country_jsonb
FROM docs
WHERE doc ->> 'country' = 'Germany';`,
            run: "pglite",
            output: { kind: "table", columns: ["id", "company", "country_jsonb"], rows: [["ALFKI", "Alfreds Futterkiste", "Germany"], ["BLAUS", "Blauer See Delikatessen", "Germany"]] },
            walkthrough: [
              { lines: [1, 1], md: "`to_jsonb(c)`: every column of the row becomes a key." },
              { lines: [2, 3], md: "`->>` gives text." },
              { lines: [4, 4], md: "`->` gives a jsonb string. psql prints it quoted, `\"Germany\"`; the example runner shows the decoded value without quotes." },
              { lines: [6, 6], md: "Compare with `->>`, text to text. Cast `->>` for numbers." },
            ],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: nested documents, containment",
      kicker: "5",
      layout: "wide",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Each order with an array of its lines",
            lang: "sql",
            setup: NW,
            code: `SELECT jsonb_build_object(
         'order_id', o.order_id,
         'customer', o.customer_id,
         'lines', jsonb_agg(jsonb_build_object(
                    'product_id', od.product_id,
                    'qty', od.quantity,
                    'price', od.unit_price) ORDER BY od.product_id)) AS order_doc
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
GROUP BY o.order_id, o.customer_id
ORDER BY o.order_id
LIMIT 3;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["order_doc"],
              rows: [
                ['{"lines":[{"qty":12,"price":14.4,"product_id":1},{"qty":10,"price":17,"product_id":5}],"customer":"BONAP","order_id":10248}'],
                ['{"lines":[{"qty":9,"price":15.2,"product_id":2},{"qty":40,"price":8,"product_id":3}],"customer":"ALFKI","order_id":10249}'],
                ['{"lines":[{"qty":35,"price":14.4,"product_id":1},{"qty":10,"price":3.6,"product_id":24}],"customer":"ANATR","order_id":10250}'],
              ],
            },
            walkthrough: [
              { lines: [4, 7], md: "Inner object per order line; `jsonb_agg(... ORDER BY ...)` collects them into one array per group." },
              { lines: [10, 10], md: "`jsonb_agg` is an aggregate, so the query needs `GROUP BY`." },
              { lines: [1, 3], md: "Keys come back as `lines`, `customer`, `order_id`, not in the order written: jsonb stores keys shorter-first, then alphabetically." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "product_id", "quantity", "unit_price"], rows: [[10248, 1, 12, "14.40"], [10248, 5, 10, "17.00"]] }],
          op: "GROUP BY order_id + jsonb_agg(...)",
          opLang: "sql",
          output: { type: "table", columns: ["order_doc"], rows: [['{"lines": [{"qty": 12, ...}, {"qty": 10, ...}], "customer": "BONAP", "order_id": 10248}']] },
          caption: "Two relational rows become one nested document (order 10248 from the run above, lines shortened).",
        },
        {
          type: "example",
          example: {
            title: "Containment filter with @>",
            lang: "sql",
            setup: NW,
            code: `WITH docs AS (
  SELECT jsonb_build_object('id', product_id, 'name', product_name,
                            'discontinued', discontinued) AS doc
  FROM products
)
SELECT doc ->> 'name' AS name
FROM docs
WHERE doc @> '{"discontinued": true}';`,
            run: "pglite",
            output: { kind: "table", columns: ["name"], rows: [["Chef Anton's Gumbo Mix"], ["Guaraná Fantástica"]] },
            walkthrough: [
              { lines: [8, 8], md: "`@>`: does the document **contain** this fragment? Here, a `true` value under `discontinued`. A GIN index can serve this operator." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-roundtrip",
      heading: "Advanced: round trip, documents to rows",
      kicker: "6",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Rows to array and back",
            desc: "Order lines are aggregated into one jsonb array per order. CROSS JOIN LATERAL jsonb_array_elements turns each array back into one row per element. The qty and price are read with ->> and cast, then summed per order.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "order lines", sub: "relational rows", shape: "db" },
              { id: "arr", label: "lines array", sub: "one per order", tone: "definition" },
              { id: "elem", label: "one row per element", sub: "l = one line object" },
              { id: "sum", label: "gross per order", sub: "SUM(qty * price)", tone: "result" },
            ],
            edges: [
              { from: "rows", to: "arr", label: "jsonb_agg" },
              { from: "arr", to: "elem", label: "LATERAL unnest" },
              { from: "elem", to: "sum", label: "->> + cast" },
            ],
            caption: "\"LATERAL unnest\" = `CROSS JOIN LATERAL jsonb_array_elements(d.lines)`.",
          },
        },
        {
          type: "example",
          example: {
            title: "Build, unnest, aggregate again",
            lang: "sql",
            setup: NW,
            code: `WITH order_docs AS (
  SELECT o.order_id,
         jsonb_agg(jsonb_build_object('qty', od.quantity, 'price', od.unit_price)) AS lines
  FROM orders o JOIN order_details od ON od.order_id = o.order_id
  GROUP BY o.order_id
)
SELECT d.order_id,
       jsonb_array_length(d.lines) AS line_count,
       SUM((l ->> 'qty')::int * (l ->> 'price')::numeric) AS gross
FROM order_docs d
CROSS JOIN LATERAL jsonb_array_elements(d.lines) AS l
GROUP BY d.order_id, d.lines
ORDER BY gross DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "line_count", "gross"], rows: [["10250", "2", "540.00"], ["10249", "2", "456.80"], ["10248", "2", "342.80"]] },
            walkthrough: [
              { lines: [1, 6], md: "One `lines` array per order." },
              { lines: [11, 11], md: "`LATERAL` lets the function read `d.lines` from the same row; each element becomes a row `l`." },
              { lines: [9, 9], md: "`->>` gives text, so **cast** before multiplying." },
              { lines: [12, 12], md: "Grouping by `d.lines` too keeps it available for `jsonb_array_length`." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-gin",
      heading: "Advanced: store, index with GIN, update a key",
      kicker: "7",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "jsonb in a table, GIN index, jsonb_set",
            lang: "sql",
            setup: `DISCARD TEMP;  -- start without leftover temp tables
${NW}`,
            code: `CREATE TEMP TABLE product_docs AS
SELECT product_id, to_jsonb(p) - 'quantity_per_unit' AS doc FROM products p;
CREATE INDEX ON product_docs USING GIN (doc jsonb_path_ops);
UPDATE product_docs
SET doc = jsonb_set(doc, '{unit_price}', to_jsonb(ROUND((doc ->> 'unit_price')::numeric * 1.1, 2)))
WHERE doc @> '{"category_id": 1}';
SELECT doc ->> 'product_name' AS name, doc -> 'unit_price' AS new_price
FROM product_docs
WHERE doc @> '{"category_id": 1}'
ORDER BY product_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["name", "new_price"], rows: [["Chai", "19.8"], ["Chang", "20.9"], ["Guaraná Fantástica", "4.95"]] },
            walkthrough: [
              { lines: [2, 2], md: "`- 'quantity_per_unit'` removes one key from each row document." },
              { lines: [3, 3], md: "`jsonb_path_ops` GIN: smaller, serves `@>`." },
              { lines: [5, 6], md: "`jsonb_set` replaces the value at path `{unit_price}` with the price raised 10%, for category 1 only." },
              { lines: [7, 7], md: "`new_price` is a jsonb number. PostgreSQL holds `19.80`; the runner prints it as `19.8` (compact JSON)." },
            ],
          },
        },
        { type: "margin", tone: "advanced", md: "Every `UPDATE` here rewrites the **whole document**, even for one key. Large documents are TOASTed; hot-updated fields belong in normal columns." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world scenarios and PostgreSQL specifics",
      kicker: "8",
      layout: "two-col",
      covers: ["Real-world scenarios", "PostgreSQL specifics"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "**API endpoints** returning nested orders without an ORM.",
            "**Event/audit logs** with varying payloads.",
            "**Product attributes** that differ per category (size, colour, voltage).",
            "**Flattening imported JSON** into relational tables with `jsonb_to_recordset`.",
          ],
        },
        {
          type: "comparison",
          title: "GIN operator classes",
          rowHeader: "Opclass",
          columns: [{ title: "Supports" }, { title: "Size" }],
          rows: [
            { label: "`jsonb_ops` (default)", cells: ["`@>`, `?`, `?|`, `?&`", "larger"] },
            { label: "`jsonb_path_ops`", cells: ["`@>` (and jsonpath match operators) only", "smaller"] },
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "SQL/JSON path: `jsonb_path_query`, `@?`, `@@`. PostgreSQL 16 adds `IS JSON` and `JSON_ARRAY`/`JSON_OBJECT` constructors; `JSON_TABLE` arrives in 17.",
            "Other databases differ: **MySQL** has `JSON` with `->`/`->>`; **SQL Server** stores JSON in `nvarchar` with `JSON_VALUE`.",
          ],
        },
      ],
    },
    {
      id: "visual",
      heading: "Visual: one document, six operators",
      kicker: "9",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "code", lang: "text",
          code: `doc = {"id": 1, "name": "Chai", "tags": ["tea", "drink"]}

doc -> 'name'         "Chai"      (jsonb, quoted)
doc ->> 'name'        Chai        (text)
doc -> 'tags' -> 0    "tea"       (jsonb)
doc #>> '{tags,1}'    drink       (text)
doc @> '{"id": 1}'    true
doc ? 'price'         false`,
          caption: "As printed.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Walking the document",
            desc: "The document has three keys: id with 1, name with Chai, and tags with an array. -> 'name' returns the jsonb string \"Chai\" and ->> 'name' returns the text Chai. -> 'tags' -> 0 returns the jsonb string \"tea\"; the path '{tags,1}' with #>> returns the text drink.",
            provenance: "real",
            direction: "down",
            nodes: [
              { id: "doc", label: "doc", sub: "jsonb object", tone: "definition", shape: "pill" },
              { id: "name", label: "\"Chai\"", sub: "key name" },
              { id: "tags", label: "[\"tea\", \"drink\"]", sub: "key tags" },
              { id: "t0", label: "\"tea\"", sub: "jsonb, index 0", tone: "result" },
              { id: "t1", label: "drink", sub: "text, index 1", tone: "result" },
            ],
            edges: [
              { from: "doc", to: "name", label: "-> 'name'" },
              { from: "doc", to: "tags", label: "-> 'tags'" },
              { from: "tags", to: "t0", label: "-> 0" },
              { from: "tags", to: "t1", label: "->> 1" },
            ],
            caption: "Values from the run below. Array indexes start at 0. `doc #>> '{tags,1}'` walks the same path, tags then index 1, in one step and returns text.",
          },
        },
        {
          type: "example",
          example: {
            title: "Every line of the visual, executed",
            lang: "sql",
            code: `WITH t AS (SELECT '{"id": 1, "name": "Chai", "tags": ["tea", "drink"]}'::jsonb AS doc)
SELECT (doc -> 'name')::text        AS arrow,
       doc ->> 'name'               AS double_arrow,
       (doc -> 'tags' -> 0)::text   AS first_tag,
       doc #>> '{tags,1}'           AS path_text,
       doc @> '{"id": 1}'           AS contains_id_1,
       doc ? 'price'                AS has_price
FROM t;`,
            run: "pglite",
            output: { kind: "table", columns: ["arrow", "double_arrow", "first_tag", "path_text", "contains_id_1", "has_price"], rows: [['"Chai"', "Chai", '"tea"', "drink", "true", "false"]] },
            walkthrough: [
              { lines: [2, 2], md: "`::text` shows the jsonb value as PostgreSQL prints it: quoted." },
              { lines: [3, 3], md: "`->>`: plain text, no quotes." },
              { lines: [5, 5], md: "Path array `{tags,1}`: key `tags`, then index 1." },
              { lines: [6, 7], md: "Containment is true; key `price` does not exist." },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "10",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Comparing `doc -> 'price' > 10`: `->` returns jsonb. Use `(doc ->> 'price')::numeric`.",
            "Putting **core, frequently joined fields** (customer_id, dates) inside JSON instead of columns.",
            "Expecting a **GIN** index to speed up `doc ->> 'k' = 'v'`; it serves `@>`. Use an **expression B-tree** index for `->>` equality.",
            "Forgetting `jsonb_agg` needs `GROUP BY` and returns **NULL (not `[]`)** for no rows; wrap with `COALESCE(..., '[]')`.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Cast before comparing numbers",
            lang: "sql",
            code: `SELECT ('{"price": 9}'::jsonb ->> 'price')::numeric > 10 AS numeric_compare,
       '{"price": 9}'::jsonb ->> 'price' > '10'             AS text_compare;`,
            run: "pglite",
            output: { kind: "table", columns: ["numeric_compare", "text_compare"], rows: [["false", "true"]] },
            walkthrough: [
              { lines: [1, 1], md: "9 > 10 as numbers: false, correct." },
              { lines: [2, 2], md: "Without the cast it is a text comparison: `'9' > '10'` is true, because `'9'` sorts after `'1'`." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "jsonb_agg over no rows",
            lang: "sql",
            setup: `CREATE TABLE order_details (order_id int, product_id int);`,
            code: `SELECT jsonb_agg(product_id)                AS raw_agg,
       COALESCE(jsonb_agg(product_id), '[]')  AS safe_agg
FROM order_details
WHERE order_id = 99999;`,
            run: "pglite",
            output: { kind: "table", columns: ["raw_agg", "safe_agg"], rows: [[null, "[]"]] },
            walkthrough: [{ lines: [1, 2], md: "No rows: `jsonb_agg` gives NULL; `COALESCE` turns it into an empty array for the API." }],
          },
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "11",
      covers: ["Performance"],
      blocks: [
        {
          type: "comparison",
          title: "Which index for which query",
          rowHeader: "Query shape",
          columns: [{ title: "Index" }],
          rows: [
            { label: "`doc @> '{...}'`, `doc ? 'k'`", cells: ["**GIN** on the column"] },
            { label: "`doc ->> 'sku' = ...` or a range on one key", cells: ["**B-tree expression** index `((doc ->> 'sku'))`"] },
          ],
        },
        { type: "callout", tone: "warning", title: "TOAST", md: "Large documents are TOASTed; any update rewrites the whole value, so **hot-updated fields belong in normal columns**." },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "12",
      covers: [
        "Interview questions",
        "`json` vs `jsonb`?",
        "`->` vs `->>`?",
        "How do you index JSONB?",
        "When should you not use JSONB?",
      ],
      blocks: [
        {
          type: "comparison",
          title: "json vs jsonb?",
          columns: [{ title: "json" }, { title: "jsonb" }],
          rows: [
            { label: "Storage", cells: ["exact text, re-parsed on each access", "parsed binary form"] },
            { label: "Duplicates, key order", cells: ["kept", "dropped"] },
            { label: "GIN, containment", cells: ["no", "yes"] },
            { label: "Use when", cells: ["you must keep the original text", "otherwise (default)"], verdict: "neutral" },
          ],
        },
        {
          type: "steps",
          items: [
            { title: "-> vs ->>?", md: "`->` returns `jsonb` (**chainable**). `->>` returns `text` (for comparisons and casting)." },
            { title: "How do you index JSONB?", md: "**GIN** for `@>`/`?` across many keys; **expression B-tree** for a single frequently filtered key." },
            { title: "When should you not use JSONB?", md: "When the attributes are **known, queried, joined or constrained**. Columns give types, constraints, foreign keys and better statistics." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Use `jsonb`, not `json`.",
    "Build with `jsonb_build_object`, `to_jsonb`, `jsonb_agg`.",
    "`->` jsonb, `->>` text; cast before comparing numbers.",
    "`@>` containment + GIN index.",
    "Unnest with `jsonb_array_elements` via `LATERAL`.",
    "Keep core relational fields as columns.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
