import { defineHandwrittenNote } from "../../../lib/dual/types";

const CUST_SETUP =
  "CREATE TABLE customers (customer_id text, country text);\nINSERT INTO customers VALUES ('ALFKI', 'Germany'), ('BONAP', 'France'), ('BLAUS', 'Germany'), ('FRANR', 'France'), ('QUICK', 'Germany'), ('ROMEY', 'Spain');";

/** Handwritten counterpart of content/lessons/06-group-by-having.md (/learn/group-by-having). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:group-by-having",
  sourceHash: "5316be9bfd17",
  title: "GROUP BY and HAVING: one row per group",
  summary: "GROUP BY splits rows into groups that share the same values and runs each aggregate once per group; HAVING then filters whole groups, the way WHERE filters rows before grouping.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL1", notes: ["Content: passed. sourceHash matches; read side by side with lessons/06-group-by-having.md in full; code blocks verbatim (gate: 78 passed for the 7 HL1 ids); every annotation and walkthrough line checked against the code line it names; every re-run count, value and error message re-run on the site's Northwind (public/data/northwind.sql) in PGlite: match; all links resolve to built routes. Checked: 21 countries / 91 customers, category averages, 19 suppliers × 3 + 10 × 2 = 77, both PGlite error texts, 12 orders over 100.", "Visual: passed. 1440 and 390 px, light and dark: HTTP 200, 0 console errors, 0 horizontal overflow, 0 clipped SVG text, 0 SVG overlaps, 0 contrast failures, one h1, no heading skips (qa/hl1-visual-desktop.json, qa/hl1-visual-mobile.json); figures sampled from qa/screens/HL1. PDF 8 pages: every section heading present, no text outside the page, no blank pages (qa/hl1-pdf.json)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "GROUP BY + HAVING", md: "`GROUP BY` splits rows into **groups that share the same values**, then aggregates run **once per group**. `HAVING` filters **groups after aggregation**, the way `WHERE` filters **rows before** it." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customer_id", "country"], rows: [["ALFKI", "Germany"], ["BONAP", "France"], ["BLAUS", "Germany"], ["FRANR", "France"], ["QUICK", "Germany"], ["ROMEY", "Spain"]], highlightRows: [0, 2, 4], caption: "customers: 6 sample rows (Germany highlighted)" },
          ],
          op: "GROUP BY country · COUNT(*)",
          opLang: "sql",
          output: { type: "table", columns: ["country", "customers"], rows: [["Germany", "3"], ["France", "2"], ["Spain", "1"]], highlightRows: [0], tone: "result" },
          caption: "6 rows in, 3 groups out: one output row per distinct country. Real output of the executed example below.",
        },
        {
          type: "example",
          example: {
            title: "Count customers per country",
            lang: "sql",
            setup: CUST_SETUP,
            code: "SELECT country, COUNT(*) AS customers\nFROM customers\nGROUP BY country\nORDER BY customers DESC, country;",
            run: "pglite",
            output: { kind: "table", columns: ["country", "customers"], rows: [["Germany", "3"], ["France", "2"], ["Spain", "1"]] },
            walkthrough: [
              { lines: [3, 3], md: "Rows with the same `country` fall into one group: Germany 3 rows, France 2, Spain 1." },
              { lines: [1, 1], md: "`COUNT(*)` runs once per group; `country` is allowed because it is the grouping column." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and logical order",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "SELECT group_col, AGG(x)\nFROM t\nWHERE row_condition\nGROUP BY group_col\nHAVING group_condition\nORDER BY ...;",
          annotations: [
            { line: 3, note: "Filters **rows**, before any group exists." },
            { line: 4, note: "One group per distinct `group_col` value." },
            { line: 5, note: "Filters **groups**; it may use aggregates such as `COUNT(*)`." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Logical order of a grouped query",
            desc: "The lesson's logical order: FROM, then WHERE, then GROUP BY, then HAVING, then SELECT, then ORDER BY, then LIMIT. WHERE sees single rows; HAVING sees finished groups and their aggregates.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM", sub: "read rows", shape: "db" },
              { id: "where", label: "WHERE", sub: "filter rows", tone: "definition" },
              { id: "group", label: "GROUP BY", sub: "form groups" },
              { id: "having", label: "HAVING", sub: "filter groups", tone: "warning" },
              { id: "select", label: "SELECT", sub: "aggregates, aliases" },
              { id: "order", label: "ORDER BY", sub: "sort" },
              { id: "limit", label: "LIMIT", sub: "slice", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "from", to: "where" },
              { id: "e2", from: "where", to: "group" },
              { id: "e3", from: "group", to: "having" },
              { id: "e4", from: "having", to: "select" },
              { id: "e5", from: "select", to: "order" },
              { id: "e6", from: "order", to: "limit" },
            ],
            steps: [
              { label: "Rows are read and filtered one by one", show: ["from", "where", "e1"] },
              { label: "Survivors are grouped", show: ["group", "e2"] },
              { label: "Whole groups are kept or dropped", show: ["having", "e3"] },
              { label: "Output columns, sort and slice", show: ["select", "order", "limit", "e4", "e5", "e6"] },
            ],
          },
        },
        { type: "margin", tone: "definition", md: "Because `SELECT` runs after `GROUP BY`, every selected column must be **grouped or aggregated**. See [SQL order of execution](/concepts/sql-order-of-execution)." },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**Customers per country:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT country, COUNT(*) AS customers\nFROM customers\nGROUP BY country\nORDER BY customers DESC, country;",
          annotations: [{ line: 4, note: "Biggest groups first; `country` breaks ties (France before Germany, both 11)." }],
        },
        { type: "table", columns: ["country", "customers"], rows: [["USA", "13"], ["France", "11"], ["Germany", "11"], ["Brazil", "9"], ["UK", "7"]], tone: "result", caption: "Re-run on this site's Northwind data in PGlite: first 5 of 21 rows (91 customers in 21 countries)." },
        { type: "prose", md: "**Products per category with average price:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT c.category_name, COUNT(*) AS products, ROUND(AVG(p.unit_price), 2) AS avg_price\nFROM products p\nJOIN categories c ON c.category_id = p.category_id\nGROUP BY c.category_name;",
          annotations: [
            { line: 3, note: "Join first, so each product row carries its category name (see [Joins](/learn/joins))." },
            { line: 4, note: "One group per category name; `COUNT` and `AVG` run per group." },
          ],
        },
        { type: "table", columns: ["category_name", "products", "avg_price"], rows: [["Beverages", "12", "37.98"], ["Condiments", "12", "23.06"], ["Confections", "13", "25.16"], ["Dairy Products", "10", "28.73"], ["Grains/Cereals", "7", "20.25"], ["Meat/Poultry", "6", "54.01"], ["Produce", "5", "32.37"], ["Seafood", "12", "20.68"]], tone: "result", caption: "Re-run in PGlite: 8 rows, 77 products in total. The lesson's query has no `ORDER BY`, so its row order is not guaranteed; shown here sorted by name." },
        { type: "prose", md: "**HAVING: suppliers with at least 3 products:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT supplier_id, COUNT(*) AS products\nFROM products\nGROUP BY supplier_id\nHAVING COUNT(*) >= 3;",
          annotations: [{ line: 4, note: "The condition uses an aggregate, so it must go in `HAVING`, which tests each finished group." }],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["supplier_id", "products"], rows: [["1", "3"], ["2", "3"], ["…", "…"], ["(10 others)", "2"]], highlightRows: [3], caption: "after GROUP BY: 29 supplier groups" },
          ],
          op: "HAVING COUNT(*) >= 3",
          opLang: "sql",
          output: { type: "table", columns: ["supplier_id", "products"], rows: [["1", "3"], ["2", "3"], ["…", "…"], ["19", "3"]], tone: "result" },
          caption: "Re-run in PGlite: 29 suppliers have products; 19 groups have exactly 3 products and survive, the 10 groups with 2 are dropped (19 × 3 + 10 × 2 = 77).",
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
          type: "compare",
          left: { title: "Error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT country, city, COUNT(*) FROM customers GROUP BY country;" }] },
          right: { title: "Group or aggregate it", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT country, city, COUNT(*) FROM customers GROUP BY country, city;" }] },
          verdict: "`city` is neither grouped nor aggregated. PGlite: `column \"customers.city\" must appear in the GROUP BY clause or be used in an aggregate function`.",
        },
        {
          type: "compare",
          left: { title: "Invalid", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE COUNT(*) > 1" }] },
          right: { title: "Use HAVING", tone: "result", blocks: [{ type: "code", lang: "sql", code: "GROUP BY country HAVING COUNT(*) > 1" }] },
          verdict: "`WHERE` runs before groups exist, so it cannot use aggregates. PGlite: `aggregate functions are not allowed in WHERE`.",
        },
        {
          type: "example",
          example: {
            title: "Row filter in WHERE, group filter in HAVING",
            lang: "sql",
            setup: CUST_SETUP,
            code: "SELECT 'WHERE then GROUP BY' AS filter, country, COUNT(*) AS customers\nFROM customers\nWHERE country <> 'Spain'\nGROUP BY country\nUNION ALL\nSELECT 'HAVING after GROUP BY', country, COUNT(*)\nFROM customers\nGROUP BY country\nHAVING COUNT(*) >= 2\nORDER BY 1 DESC, 2;",
            run: "pglite",
            output: { kind: "table", columns: ["filter", "country", "customers"], rows: [["WHERE then GROUP BY", "France", "2"], ["WHERE then GROUP BY", "Germany", "3"], ["HAVING after GROUP BY", "France", "2"], ["HAVING after GROUP BY", "Germany", "3"]] },
            walkthrough: [
              { lines: [3, 3], md: "A condition on a plain column: Spain's row is removed **before** grouping, so less work is done." },
              { lines: [9, 9], md: "A condition on an aggregate: only possible in `HAVING`, after the counts exist. Spain's group (1 customer) is dropped." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Filter early", md: "Filtering in `HAVING` what could be filtered in `WHERE` works, but it processes more rows: every row is grouped first, then thrown away." },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's three practice prompts, each with its solution as printed in the lesson. Try them at [/learn/group-by-having](/learn/group-by-having) first." },
        { type: "steps", items: [{ title: "1. Customers per country, biggest first (customer_count DESC, country)." }] },
        { type: "code", lang: "sql", code: "SELECT country, COUNT(*) AS customer_count FROM customers GROUP BY country ORDER BY customer_count DESC, country;", caption: "Solution (from the lesson). Re-run: 21 rows, USA 13 first." },
        { type: "steps", items: [{ title: "2. Countries with more than 5 customers." }] },
        { type: "code", lang: "sql", code: "SELECT country, COUNT(*) AS customer_count FROM customers GROUP BY country HAVING COUNT(*) > 5;", caption: "Solution (from the lesson). Re-run: 5 countries (USA, France, Germany, Brazil, UK)." },
        { type: "steps", items: [{ title: "3. Orders whose total quantity is over 100." }] },
        { type: "code", lang: "sql", code: "SELECT order_id, SUM(quantity) AS total_qty FROM order_details GROUP BY order_id HAVING SUM(quantity) > 100;", caption: "Solution (from the lesson). Re-run: 12 orders." },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [Category revenue](/questions/q02-category-revenue), [Categories and number of products](/questions/q35-categories-and-number-of-products), [Suppliers and number of products](/questions/q36-suppliers-and-number-of-products), [Orders per year and month](/questions/q159-orders-per-year-and-month).",
            "**Concept guides:** [GROUP BY and HAVING](/concepts/group-by-having), [Aggregate functions](/concepts/aggregate-functions), [SQL order of execution](/concepts/sql-order-of-execution).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`GROUP BY` makes one group per distinct value set; aggregates run once per group.",
    "Logical order: `FROM` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `ORDER BY` → `LIMIT`.",
    "Every selected column must be grouped or aggregated.",
    "`WHERE` filters rows (no aggregates); `HAVING` filters groups (aggregates allowed).",
    "Put plain-column filters in `WHERE`: fewer rows to group.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
