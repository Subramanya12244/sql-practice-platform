import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/fundamentals/select.md (/notes/select). Converter TS3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:select",
  sourceHash: "3e0cdf075f35",
  title: "SELECT: shaping the output columns",
  summary: "How SELECT projects stored columns, literals and expressions over the surviving rows, where aliases become visible, and the PostgreSQL details of casts, ROUND on numeric, || versus CONCAT and SELECT without FROM.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS3", notes: ["Content: passed. Side-by-side read of the 159-line source. Printed fences 1-6 and 8 verbatim; fence 7 (the Chai row picture) is redrawn as the section-1 transform, and `unit_price * 1.1` for product 1 returns 19.800 in PGlite. Converter's correction verified: a bare output alias in GROUP BY works in PostgreSQL (gate-checked example) and `GROUP BY doubled + 1` fails with `column \"doubled\" does not exist`, which I re-ran. All 4 NW tables re-run by me on the full northwind.sql and identical: line_revenue first 5 rows incl. 323.9999994635582 and 55.5749999564141; the 9 full names and initials; rounded top 5 (10278 9248.85 ... 10262 2673.86); needs_reorder all false for the first 5 by name. The ROUND error text `function round(double precision, integer) does not exist` is real. Syntax annotations on lines 1, 4 and 5 match (blank line 3 counted). Alias-visibility flow correct. PostgreSQL specifics, 4 Common mistakes, Performance and 4 interview answers present.","Visual: passed. Text evidence only: static JSON (2 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (7 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Limitation: transform op-label wrapping at 390 px is not screenshot-confirmed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: one output row per surviving row",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", caption: "A `products` row", columns: ["product_id", "product_name", "unit_price"], rows: [["1", "Chai", "18.00"]] }],
          op: "SELECT product_name, unit_price * 1.1 AS with_tax",
          opLang: "sql",
          output: { type: "table", caption: "The result row", columns: ["product_name", "with_tax"], rows: [["Chai", "19.800"]] },
          caption: "The printed picture, re-run in PGlite on the Chai row (Northwind price 18.00). `numeric(10,2)` times `1.1` keeps three decimals: 19.800.",
        },
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`SELECT` **projects** a list of expressions over the rows produced by `FROM`, `WHERE`, `GROUP BY` and `HAVING`. Each expression can be renamed with `AS alias`.",
        },
        {
          type: "prose",
          md: "Each output column can be a **stored column**, a **literal**, or any **expression** built from functions and operators.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: when aliases exist",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "Where an alias is visible",
            desc: "FROM, WHERE and GROUP BY expressions are evaluated before SELECT, so a select alias does not exist there yet. SELECT evaluates every expression for each surviving row and assigns the aliases. ORDER BY runs after SELECT and can use them.",
            direction: "right",
            nodes: [
              { id: "before", label: "FROM / WHERE", sub: "alias not yet known", tone: "warning" },
              { id: "sel", label: "SELECT", sub: "evaluates + names", tone: "definition" },
              { id: "after", label: "ORDER BY", sub: "alias visible", tone: "result" },
            ],
            edges: [{ from: "before", to: "sel", label: "surviving rows" }, { from: "sel", to: "after", label: "named columns" }],
            caption: "Not visible in `WHERE` or in **other select-list expressions** either: aliases are assigned all at once.",
          },
        },
        {
          type: "example",
          example: {
            title: "PostgreSQL also accepts a bare alias in GROUP BY",
            lang: "sql",
            setup: "CREATE TABLE p (unit_price numeric(10,2));\nINSERT INTO p VALUES (10.00), (10.00), (25.00);",
            code: "SELECT unit_price * 2 AS doubled, COUNT(*) AS products\nFROM p\nGROUP BY doubled\nORDER BY doubled;",
            run: "pglite",
            walkthrough: [
              {
                lines: [3, 3],
                md: "A **bare** output alias works in `GROUP BY` as a PostgreSQL extension. Inside an expression (`GROUP BY doubled + 1`) it fails: `column \"doubled\" does not exist` (checked in PGlite).",
              },
            ],
            output: { kind: "table", columns: ["doubled", "products"], rows: [["20.00", "2"], ["50.00", "1"]] },
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "Every query starts here. Interviewers check that you compute **derived values** (revenue, full names, flags) correctly and **name them clearly**.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT expression [AS alias], ...\nFROM table_name;\n\nSELECT * FROM table_name;               -- all columns\nSELECT t.column FROM table_name AS t;   -- table alias",
          caption: "As printed.",
          annotations: [
            { line: 1, note: "`AS alias` names an output column." },
            { line: 4, note: "`*`: every column (exploration only)." },
            { line: 5, note: "A **table** alias `t` qualifies column names." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Columns, literals and computed values",
      kicker: "3",
      layout: "two-col",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT product_name, unit_price\nFROM products\nLIMIT 5;", caption: "Pick columns. As printed." },
        {
          type: "example",
          example: {
            title: "The printed SELECT without FROM",
            lang: "sql",
            code: "SELECT 2 + 3 AS result, 'hello' AS greeting;",
            run: "pglite",
            walkthrough: [{ lines: [1, 1], md: "PostgreSQL evaluates the expressions once, with no table: one row." }],
            output: { kind: "table", columns: ["result", "greeting"], rows: [["5", "hello"]] },
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id,\n       product_id,\n       unit_price * quantity * (1 - discount) AS line_revenue\nFROM order_details\nLIMIT 5;",
          caption: "Computed columns and aliases. Line revenue = price × quantity × (1 − discount). As printed.",
          annotations: [{ line: 3, note: "One value per order line, named `line_revenue`." }],
        },
        {
          type: "table",
          caption: "Re-run in PGlite on the site's Northwind data. `discount` is `numeric(4,2)`, so the products are exact `numeric` values (trailing zeros show the scale). A `real` or `double precision` value would carry float noise (323.9999994635582 for the first line when the discount is stored as `real`): the reason section 4 casts to `numeric` before rounding.",
          columns: ["order_id", "product_id", "line_revenue"],
          rows: [
            ["10248", "8", "324.0000"],
            ["10249", "16", "191.9500"],
            ["10250", "10", "341.0000"],
            ["10250", "24", "55.5750"],
            ["10251", "11", "252.0000"],
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT first_name || ' ' || last_name AS full_name,\n       UPPER(LEFT(first_name, 1) || LEFT(last_name, 1)) AS initials\nFROM employees;",
          caption: "String concatenation and functions. As printed.",
          annotations: [{ line: 2, note: "First letters of both names, upper-cased." }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["full_name", "initials"],
          rows: [
            ["Nancy Davolio", "ND"],
            ["Andrew Fuller", "AF"],
            ["Janet Leverling", "JL"],
            ["Margaret Peacock", "MP"],
            ["Steven Buchanan", "SB"],
            ["Michael Suyama", "MS"],
            ["Robert King", "RK"],
            ["Laura Callahan", "LC"],
            ["Anne Dodsworth", "AD"],
          ],
        },
      ],
    },
    {
      id: "advanced",
      heading: "Casting, rounding and boolean columns",
      kicker: "4",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Fails",
            tone: "warning",
            blocks: [
              { type: "code", lang: "sql", code: "ROUND(unit_price * quantity * (1 - discount::real), 2)" },
              { type: "prose", md: "With a `real` discount the product is a float: `function round(double precision, integer) does not exist`. Northwind's own `discount` is `numeric(4,2)`, so only the `::real` makes this fail." },
            ],
          },
          right: {
            title: "Works",
            tone: "result",
            blocks: [
              { type: "code", lang: "sql", code: "ROUND((unit_price * quantity * (1 - discount))::numeric, 2)" },
              { type: "prose", md: "Cast to `numeric` first; `ROUND(x, 2)` exists only for `numeric`." },
            ],
          },
          verdict: "Error text checked in PGlite with a `double precision` argument.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id,\n       ROUND((unit_price * quantity * (1 - discount))::numeric, 2) AS line_revenue\nFROM order_details\nORDER BY line_revenue DESC\nLIMIT 5;",
          caption: "As printed.",
          annotations: [{ line: 2, note: "Cast, **then** round to 2 decimals.", tone: "result" }],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["order_id", "line_revenue"],
          rows: [["10278", "9248.85"], ["10271", "8260.73"], ["10346", "3342.33"], ["10269", "3156.65"], ["10262", "2673.86"]],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name,\n       units_in_stock,\n       units_in_stock < reorder_level AS needs_reorder\nFROM products\nORDER BY needs_reorder DESC, product_name\nLIMIT 5;",
          caption: "A boolean expression as a column. As printed.",
          annotations: [{ line: 3, note: "true when stock is below the reorder level." }, { line: 5, note: "`DESC` on a boolean puts true first." }],
        },
        {
          type: "table",
          caption: "Re-run in PGlite on the site's Northwind data: none of these five is below its reorder level, so every flag is false.",
          columns: ["product_name", "units_in_stock", "needs_reorder"],
          rows: [
            ["Alice Mutton", "37", "false"],
            ["Aniseed Syrup", "23", "false"],
            ["Boston Crab Meat", "60", "false"],
            ["Camembert Pierrot", "80", "false"],
            ["Carnarvon Tigers", "38", "false"],
          ],
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real use",
      kicker: "5",
      layout: "two-col",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "example",
          example: {
            title: "|| versus CONCAT, and the two cast spellings",
            lang: "sql",
            code: "SELECT 'Nancy' || ' ' || NULL        AS pipe_concat,\n       CONCAT('Nancy', ' ', NULL)     AS concat_fn,\n       CAST('42' AS integer) + 1      AS standard_cast,\n       '42'::integer + 1              AS postgres_cast;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 2], md: "`||` returns NULL if any operand is NULL; `CONCAT()` treats NULL as an empty string." },
              { lines: [3, 4], md: "`CAST(x AS type)` is standard; `::type` is PostgreSQL shorthand." },
            ],
            output: { kind: "table", columns: ["pipe_concat", "concat_fn", "standard_cast", "postgres_cast"], rows: [[null, "Nancy ", "43", "43"]] },
          },
        },
        {
          type: "glossary",
          items: [
            { term: "SELECT without FROM", md: "Allowed in PostgreSQL; standard SQL and some databases need `FROM DUAL` or similar." },
            { term: "ROUND(value, digits)", md: "Takes `numeric`, not `double precision`." },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Report columns: full name, revenue, margin, flags.",
            "Shaping API responses so the app does no extra work.",
            "Exporting only the columns a downstream team needs.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and performance",
      kicker: "6",
      covers: ["Common mistakes", "Performance"],
      blocks: [
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "`SELECT *` in production code: breaks when columns change and reads more data than needed.",
            "Referring to an alias in `WHERE` or in another select expression.",
            "`ROUND(float_expr, 2)`: cast to `numeric` first.",
            "Forgetting that `'a' || NULL` is NULL.",
          ],
        },
        {
          type: "callout",
          tone: "advanced",
          title: "Performance",
          md: "Selecting **fewer columns** reduces I/O and network transfer, and can allow **index-only scans**. Expressions in `SELECT` are cheap compared with joins and sorts.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "Why avoid SELECT * in production?",
        "Can you use a column alias in WHERE?",
        "What is the difference between || and CONCAT in PostgreSQL?",
        "Why does ROUND(x, 2) sometimes fail in PostgreSQL?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Why avoid SELECT * in production?",
              md: "It returns unneeded data, **breaks callers** when the schema changes, and blocks index-only scans.",
            },
            {
              title: "Column alias in WHERE?",
              md: "**No.** `WHERE` is evaluated before `SELECT`. Repeat the expression, or wrap the query in a subquery or CTE.",
            },
            { title: "|| versus CONCAT?", md: "`||` returns NULL when any operand is NULL. `CONCAT` skips NULL arguments." },
            {
              title: "Why can ROUND(x, 2) fail?",
              md: "The two-argument form exists only for `numeric`. A `real` or `double precision` value must be cast first.",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`SELECT` lists expressions; `AS` names them.",
    "Aliases are usable in `ORDER BY`, not in `WHERE`.",
    "Cast with `::numeric` before `ROUND(x, 2)`.",
    "`||` propagates NULL; `CONCAT` does not.",
    "Avoid `SELECT *` outside exploration.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 7,
      reason: "Plain-text picture of one products row becoming one result row; redrawn natively as the transform in section 1 and re-run in PGlite.",
    },
  ],
});
