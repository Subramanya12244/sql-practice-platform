import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d034.md (Daily day 34). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d034",
  sourceHash: "1b8a5401ec81",
  title: "Day 34: Sorting, limiting and removing duplicates",
  summary: "A result has no order unless ORDER BY gives one: later sort columns only break ties, each column has its own direction, and a unique last column makes the order deterministic; LIMIT and OFFSET cut the sorted result into pages, DISTINCT keeps one copy of each whole selected row (NULLs count as equal), and PostgreSQL sorts NULL as the largest value unless NULLS FIRST or NULLS LAST says otherwise.",
  author: "TC05",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC05", notes: [
    "Content: passed (HTC05, 2026-12-23). sourceHash matches (gate, 106/106 for the batch); read side by side with daily/days/d034.md in full; all 14 source fences verbatim (script); 6 sql run blocks re-run on the course Northwind in PGlite (all match the printed output); 4 added pglite example(s) re-run by the gate (match); revision solution re-run on Northwind (matches its outputNote summary); 22 annotation and walkthrough refs in range (script) and read against their lines; diagram edges, labels and tones checked against the text. Tie-break example: product prices match the course Northwind (1, 2, 3, 35, 39). Highlights (0-based) on the three Argentina rows.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (4 drawn); PDF JSON 15 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 8 or fewer, labels). Limitation: the DOM JSON qa/tn/daily-common-05-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Sort with `ORDER BY` on one or several columns, ascending or descending, by an alias or an expression.",
          "Add a tie-breaker column so a sorted result is always in the same, fully determined order.",
          "Keep a number of rows with `LIMIT`, and page through a result with `OFFSET`.",
          "Remove duplicate rows with `DISTINCT`, on one column and on a combination of columns.",
          "Predict where NULLs land in a sort and control it with `NULLS FIRST` and `NULLS LAST`.",
        ] },
      ],
    },
    {
      id: "no-order",
      heading: "A result has no order unless you ask for one",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "A result has no order unless you ask for one"],
      blocks: [
        { type: "callout", tone: "warning", title: "No ORDER BY, no order", md: "A table is an unordered set of rows (day 31), and so is a query result. Without `ORDER BY`, PostgreSQL may return rows in **any** order, and it can change between runs, after an update or on another server. \"The five most expensive products\" or \"page 2 of the customer list\" **must** contain `ORDER BY`." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Sorting is one of the last steps",
            desc: "Logical order of work: FROM finds rows, WHERE filters them, SELECT computes the output columns and aliases, DISTINCT removes duplicate rows, ORDER BY sorts, and LIMIT with OFFSET finally cuts the sorted result down. Because ORDER BY runs after SELECT it can use select-list aliases; WHERE runs before SELECT and cannot.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM", sub: "find rows", shape: "db" },
              { id: "where", label: "WHERE", sub: "filter rows" },
              { id: "select", label: "SELECT", sub: "columns, aliases", tone: "definition" },
              { id: "distinct", label: "DISTINCT", sub: "drop duplicates" },
              { id: "order", label: "ORDER BY", sub: "sort", tone: "result" },
              { id: "limit", label: "LIMIT / OFFSET", sub: "cut down", tone: "result" },
            ],
            edges: [
              { from: "from", to: "where" },
              { from: "where", to: "select" },
              { from: "select", to: "distinct" },
              { from: "distinct", to: "order" },
              { from: "order", to: "limit" },
            ],
            caption: "`ORDER BY` comes after `SELECT`, so it can sort by an alias such as `stock_value`. `WHERE` comes before and cannot.",
          },
        },
      ],
    },
    {
      id: "order-by",
      heading: "ORDER BY: direction and several columns",
      kicker: "3",
      layout: "wide",
      covers: ["ORDER BY: direction and several columns"],
      blocks: [
        { type: "comparison", title: "What you can sort by", columns: [{ title: "Means" }], rows: [
          { label: "`ORDER BY col`", cells: ["ascending (default `ASC`): smallest first, A to Z, oldest date first"] },
          { label: "`ORDER BY col DESC`", cells: ["descending: largest first"] },
          { label: "`ORDER BY country, city`", cells: ["countries A to Z; **inside each country**, cities A to Z"] },
          { label: "`ORDER BY unit_price DESC, product_name`", cells: ["highest price first; equal prices alphabetical: **each column has its own direction**"] },
          { label: "`ORDER BY unit_price * units_in_stock DESC`", cells: ["any expression"] },
          { label: "`ORDER BY stock_value`", cells: ["an alias from the select list"] },
          { label: "`ORDER BY 2`", cells: ["the second select-list column: fine for exploring, **fragile** in saved queries"], verdict: "bad" },
        ], note: "Later columns are used **only** to order rows that are tied on the earlier ones. Inserting a column into the select list silently changes what `ORDER BY 2` sorts by." },
        {
          type: "dataframe",
          name: "ORDER BY country, city, customer_id",
          columns: ["customer_id", "country", "city"],
          rows: [["CACTU", "Argentina", "Buenos Aires"], ["OCEAN", "Argentina", "Buenos Aires"], ["RANCH", "Argentina", "Buenos Aires"], ["ERNSH", "Austria", "Graz"], ["PICCO", "Austria", "Salzburg"], ["MAISD", "Belgium", "Bruxelles"]],
          highlight: { rows: [0, 1, 2], tone: "highlight" },
          caption: "First rows of Example 2's printed output. The three Argentina rows tie on `country` **and** `city`: only the third key, `customer_id`, decides their order.",
        },
      ],
    },
    {
      id: "ties",
      heading: "Ties and deterministic results",
      kicker: "4",
      layout: "wide",
      covers: ["Ties and deterministic results"],
      blocks: [
        {
          type: "compare",
          left: { title: "Sort on a non-unique column", tone: "warning", blocks: [{ type: "prose", md: "`ORDER BY unit_price DESC`: rows with the same price may come out either way, and not consistently. A \"top 5\" can change between runs; paging can show a row twice or skip one." }] },
          right: { title: "End with a unique tie-breaker", tone: "result", blocks: [{ type: "prose", md: "`ORDER BY unit_price DESC, product_id`: the last column is unique (usually the primary key), so every row has exactly one place. This is a **deterministic** sort. Every course example ends this way." }] },
        },
        {
          type: "example",
          example: {
            title: "A tie at the cut-off: the tie-breaker decides who is in the top 3",
            lang: "sql",
            setup: "CREATE TABLE products (product_id INTEGER PRIMARY KEY, product_name VARCHAR(40), unit_price NUMERIC(6, 2));\nINSERT INTO products VALUES (1, 'Chai', 18.00), (2, 'Chang', 19.00), (35, 'Steeleye Stout', 18.00), (39, 'Chartreuse verte', 18.00), (76, 'Lakkalikoori', 18.00), (3, 'Aniseed Syrup', 10.00);",
            code: "SELECT product_id, product_name, unit_price\nFROM products\nORDER BY unit_price DESC, product_id\nLIMIT 3;",
            run: "pglite",
            output: {"kind":"table","columns":["product_id","product_name","unit_price"],"rows":[["2","Chang","19.00"],["1","Chai","18.00"],["35","Steeleye Stout","18.00"]]},
            walkthrough: [
              { lines: [3, 3], md: "Four products cost 18.00. Price alone cannot say which two of them follow Chang; `product_id` can: 1, then 35." },
              { lines: [4, 4], md: "The cut falls inside the tie. Without the tie-breaker, any two of the four 18.00 rows could be returned." },
            ],
          },
        },
        { type: "callout", tone: "definition", title: "Collation: how text is ordered", md: "Upper and lower case, accented letters and punctuation sort by the database's **collation**, a set of language rules. Two databases can order the same names slightly differently. When text order really matters, sort on a key as well, and do not assume your local result matches another server's." },
      ],
    },
    {
      id: "limit-offset",
      heading: "LIMIT and OFFSET",
      kicker: "5",
      layout: "wide",
      covers: ["LIMIT and OFFSET"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Paging a sorted result",
            desc: "Start from the sorted result. OFFSET m skips the first m rows; LIMIT n then keeps the next n rows. With a page size of 5: page 1 is LIMIT 5 OFFSET 0, page 2 is LIMIT 5 OFFSET 5, page 3 is LIMIT 5 OFFSET 10. In general the offset is (page - 1) times the size.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "sorted", label: "sorted result", sub: "ORDER BY key", shape: "db" },
              { id: "skip", label: "OFFSET m", sub: "skip m rows", tone: "warning" },
              { id: "keep", label: "LIMIT n", sub: "keep next n rows", tone: "definition" },
              { id: "page", label: "one page", sub: "m = (page - 1) * n", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "sorted", to: "skip" },
              { from: "skip", to: "keep" },
              { from: "keep", to: "page" },
            ],
            caption: "Page 1: `OFFSET 0`, page 2: `OFFSET 5`, page 3: `OFFSET 10` for 5 rows a page. Without `ORDER BY`, `LIMIT` returns *some* rows, not meaningful \"first\" rows.",
          },
        },
        {
          type: "example",
          example: {
            title: "The last page can be short",
            lang: "sql",
            setup: "CREATE TABLE products (product_id INTEGER PRIMARY KEY, product_name VARCHAR(40));\nINSERT INTO products SELECT n, 'product ' || n FROM generate_series(1, 12) AS n;",
            code: "SELECT product_id, product_name\nFROM products\nORDER BY product_id\nLIMIT 5 OFFSET 10;  -- page 3, size 5",
            run: "pglite",
            output: {"kind":"table","columns":["product_id","product_name"],"rows":[["11","product 11"],["12","product 12"]]},
            walkthrough: [
              { lines: [3, 3], md: "The primary key makes the pages stable: no product on two pages." },
              { lines: [4, 4], md: "Offset (3 - 1) * 5 = 10 skips products 1 to 10. Only 2 rows are left, so `LIMIT 5` returns 2." },
            ],
          },
        },
        { type: "comparison", title: "The same idea in other databases", columns: [{ title: "Keep the first n rows" }], rows: [
          { label: "PostgreSQL, MySQL, SQLite", cells: ["`LIMIT n`"] },
          { label: "standard SQL", cells: ["`FETCH FIRST n ROWS ONLY`"] },
          { label: "SQL Server", cells: ["`TOP n`"] },
        ], note: "Large offsets get slower: the database still produces and throws away every skipped row." },
      ],
    },
    {
      id: "distinct",
      heading: "DISTINCT: one copy of each row",
      kicker: "6",
      layout: "wide",
      covers: ["DISTINCT: one copy of each row"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["country", "city"], rows: [["Argentina", "Buenos Aires"], ["Argentina", "Buenos Aires"], ["Austria", "Graz"], ["Austria", "Salzburg"]] }],
          op: "SELECT DISTINCT country, city",
          opLang: "sql",
          output: { type: "table", columns: ["country", "city"], rows: [["Argentina", "Buenos Aires"], ["Austria", "Graz"], ["Austria", "Salzburg"]] },
          caption: "A row is a duplicate only when **every selected column** matches. With `country` alone, Austria would appear once; with `country, city` it appears twice. Writing `DISTINCT(country), city` changes nothing: `DISTINCT` always applies to the whole row.",
        },
        {
          type: "example",
          example: {
            title: "DISTINCT treats NULLs as equal; WHERE does not",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, employee_id INTEGER);\nINSERT INTO orders VALUES (1, 4), (2, 4), (3, 1), (4, NULL), (5, 1), (6, NULL);",
            code: "SELECT 'all rows' AS query, COUNT(*) AS rows_returned FROM orders\nUNION ALL\nSELECT 'DISTINCT employee_id', COUNT(*) FROM (SELECT DISTINCT employee_id FROM orders) AS d\nUNION ALL\nSELECT 'WHERE employee_id = NULL', COUNT(*) FROM orders WHERE employee_id = NULL;",
            run: "pglite",
            output: {"kind":"table","columns":["query","rows_returned"],"rows":[["all rows","6"],["DISTINCT employee_id","3"],["WHERE employee_id = NULL","0"]]},
            walkthrough: [
              { lines: [3, 3], md: "Distinct values 4, 1 and NULL: the two NULL rows collapse into **one**, so 3." },
              { lines: [5, 5], md: "In a `WHERE` comparison NULL is not equal to NULL: no row passes (day 35)." },
            ],
          },
        },
      ],
    },
    {
      id: "nulls-sort",
      heading: "Where do NULLs sort?",
      kicker: "7",
      layout: "wide",
      covers: ["Where do NULLs sort?"],
      blocks: [
        { type: "comparison", title: "NULL sorts as the largest value in PostgreSQL", columns: [{ title: "NULLs appear" }], rows: [
          { label: "`ORDER BY d` (ASC)", cells: ["last"] },
          { label: "`ORDER BY d DESC`", cells: ["**first**: the surprise"], verdict: "bad" },
          { label: "`ORDER BY d DESC NULLS LAST`", cells: ["last"], verdict: "good" },
          { label: "`ORDER BY d NULLS FIRST`", cells: ["first"] },
        ], note: "`NULLS FIRST` / `NULLS LAST` go after each column. SQL Server and MySQL treat NULL as the **smallest** value: spell it out when a query is shared between systems." },
        {
          type: "example",
          example: {
            title: "A descending sort starts with the unshipped orders",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, shipped_date DATE);\nINSERT INTO orders VALUES (1, '1998-05-01'), (2, NULL), (3, '1998-06-15'), (4, NULL), (5, '1998-04-20');",
            code: "SELECT order_id, shipped_date\nFROM orders\nORDER BY shipped_date DESC, order_id;",
            run: "pglite",
            output: {"kind":"table","columns":["order_id","shipped_date"],"rows":[["2",null],["4",null],["3","1998-06-15"],["1","1998-05-01"],["5","1998-04-20"]]},
            walkthrough: [
              { lines: [3, 3], md: "NULL counts as largest, so in `DESC` the two unshipped orders come first; `order_id` orders them. Add `NULLS LAST` after `DESC` to start with the latest real date, as Example 6 does." },
            ],
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "8",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "\"LIMIT 5 returns the best 5\"", tone: "warning", blocks: [{ type: "prose", md: "It returns whichever 5 rows come first in the sorted result, and in an arbitrary order when there is no `ORDER BY`. The **sort**, with a tie-breaker, defines \"best\". Another belief: `DISTINCT` applies to one column. It always applies to the complete select list." }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "\"Top 10\", \"latest 20\" and \"next page\" reports depend on sorting and limiting. Deduplicating customers, countries or products is one of the most common clean-up steps. NULL-aware sorting stops a \"latest shipment\" report from being topped by blank rows." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT [DISTINCT] expression_list\nFROM table_name\n[WHERE condition]\n[ORDER BY expression [ASC | DESC] [NULLS FIRST | NULLS LAST], ...]\n[LIMIT count]\n[OFFSET skipped_rows];", caption: "The full order of the clauses so far. The order is fixed: `LIMIT` never before `ORDER BY`.", annotations: [
          { line: 1, note: "`DISTINCT`: whole selected row" },
          { line: 4, note: "direction and NULL place per column" },
          { line: 6, note: "skip, after sorting" },
        ] },
        { type: "code", lang: "sql", code: "SELECT column_list\nFROM table_name\nORDER BY sort_column DESC, unique_id_column\nLIMIT n;", caption: "A deterministic top-N query always ends its `ORDER BY` with a unique column.", annotations: [
          { line: 3, note: "the unique column breaks every tie" },
        ] },
        { type: "table", columns: ["Clause", "What it does", "Example"], rows: [
          ["`ORDER BY a`", "Sort ascending by `a` (default `ASC`)", "`ORDER BY order_date`"],
          ["`ORDER BY a DESC`", "Sort descending", "`ORDER BY unit_price DESC`"],
          ["`ORDER BY a, b DESC`", "Sort by `a`; ties by `b` descending", "`ORDER BY country, city DESC`"],
          ["`ORDER BY alias`", "Sort by a select-list alias", "`ORDER BY stock_value DESC`"],
          ["`ORDER BY 2`", "Sort by the second selected column", "`SELECT a, b ... ORDER BY 2`"],
          ["`NULLS FIRST` / `NULLS LAST`", "Place NULLs at the start or the end", "`ORDER BY shipped_date DESC NULLS LAST`"],
          ["`LIMIT n`", "Keep at most `n` rows", "`LIMIT 10`"],
          ["`OFFSET m`", "Skip the first `m` rows", "`LIMIT 5 OFFSET 10` is page 3 of size 5"],
          ["`SELECT DISTINCT a, b`", "One row per distinct combination of `a` and `b`", "`SELECT DISTINCT country, city`"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: a calculated alias, several sort columns",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Sort descending by a calculated alias", "Example 2: Sort by several columns"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT product_name, unit_price * units_in_stock AS stock_value\nFROM products\nORDER BY stock_value DESC, product_name\nLIMIT 5;", caption: "Example 1: the five most valuable stock holdings", annotations: [
          { line: 1, note: "alias defined in the select list" },
          { line: 3, note: "usable here: sorting runs after SELECT" },
        ] },
        { type: "code", lang: "text", code: "product_name | stock_value\nCôte de Blaye | 15283.00\nThüringer Rostbratwurst | 6065.71\nRaclette Courdavault | 4345.00\nTarte au sucre | 4042.60\nManjimup Dried Apples | 3763.00", caption: "Output shown in the lesson. `DESC` puts the largest first; `product_name` breaks ties." },
        { type: "code", lang: "sql", code: "SELECT customer_id, country, city\nFROM customers\nORDER BY country, city, customer_id\nLIMIT 8;", caption: "Example 2", annotations: [
          { line: 3, note: "country, then city, then the key" },
        ] },
        { type: "code", lang: "text", code: "customer_id | country | city\nCACTU | Argentina | Buenos Aires\nOCEAN | Argentina | Buenos Aires\nRANCH | Argentina | Buenos Aires\nERNSH | Austria | Graz\nPICCO | Austria | Salzburg\nMAISD | Belgium | Bruxelles\nSUPRD | Belgium | Charleroi\nGOURL | Brazil | Campinas", caption: "Output shown in the lesson. The three Argentina rows share country and city; without `customer_id` they could swap places between runs." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: page 2, DISTINCT on one column",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Page 2 with LIMIT and OFFSET", "Example 4: DISTINCT on one column, and a NULL"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT product_id, product_name\nFROM products\nORDER BY product_id\nLIMIT 5 OFFSET 5;", caption: "Example 3: five rows a page, page 2", annotations: [
          { line: 3, note: "the primary key keeps pages stable" },
          { line: 4, note: "skip page 1 (5 rows), keep 5" },
        ] },
        { type: "code", lang: "text", code: "product_id | product_name\n6 | Grandma's Boysenberry Spread\n7 | Uncle Bob's Organic Dried Pears\n8 | Northwoods Cranberry Sauce\n9 | Mishi Kobe Niku\n10 | Ikura", caption: "Output shown in the lesson." },
        { type: "code", lang: "sql", code: "SELECT DISTINCT employee_id\nFROM orders\nORDER BY employee_id;", caption: "Example 4: 100 orders, but only eight employees took them", annotations: [
          { line: 1, note: "each value once" },
        ] },
        { type: "code", lang: "text", code: "employee_id\n1\n2\n3\n4\n6\n7\n8\n9\nNULL", caption: "Output shown in the lesson. Employee 5 took no orders, so it is absent. The one order with no employee gives a single `NULL` row, sorted last in ascending order." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: DISTINCT on two columns, NULLS LAST",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: DISTINCT on a combination of columns", "Example 6: NULLs and descending order"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT DISTINCT ship_via, ship_country\nFROM orders\nWHERE ship_country IN ('Germany', 'France')\nORDER BY ship_via, ship_country;", caption: "Example 5: which shippers carried goods to Germany or France", annotations: [
          { line: 1, note: "duplicate only if both values match" },
        ] },
        { type: "code", lang: "text", code: "ship_via | ship_country\n1 | France\n1 | Germany\n2 | France\n2 | Germany\n3 | France\n3 | Germany", caption: "Output shown in the lesson: each of the three shippers once per country, six rows from many more orders." },
        { type: "code", lang: "sql", code: "SELECT order_id, shipped_date\nFROM orders\nORDER BY shipped_date DESC NULLS LAST, order_id\nLIMIT 6;", caption: "Example 6: 15 of the 100 orders have no shipped date", annotations: [
          { line: 3, note: "without NULLS LAST: 15 NULL rows first" },
        ] },
        { type: "code", lang: "text", code: "order_id | shipped_date\n10307 | 1999-01-04\n10331 | 1998-12-28\n10271 | 1998-12-27\n10295 | 1998-12-23\n10319 | 1998-12-19\n10259 | 1998-12-15", caption: "Output shown in the lesson: the latest real shipping dates on top." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Sorting, limiting and DISTINCT at work", columns: [{ title: "Tool" }, { title: "Why" }], rows: [
          { label: "Top-N and latest-N reports", cells: ["unique tie-breaker + `LIMIT` (Examples 1, 6)", "Monday's number can be reproduced on Tuesday"] },
          { label: "Paging in applications", cells: ["`LIMIT 20 OFFSET (page - 1) * 20` (Example 3)", "web lists; batch exports where no row is skipped or exported twice"] },
          { label: "Lookup and filter lists", cells: ["`SELECT DISTINCT` (Example 5)", "country drop-downs; profiling: how many values, any odd variants or NULLs (Example 4)"] },
          { label: "Finding open work", cells: ["`NULLS FIRST` / `NULLS LAST`", "unshipped orders on top for operations, at the bottom for history"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`LIMIT` without `ORDER BY`, read as \"the top rows\".",
            "Sorting only by `unit_price`: ties change order between runs.",
            "Forgetting that `DESC` puts NULLs first.",
            "Expecting `DISTINCT` to apply to the first column only.",
            "Writing `LIMIT` before `ORDER BY`.",
            "`ORDER BY 2` in saved queries.",
            "A very large `OFFSET` for deep paging: slow.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Add `ORDER BY` whenever order matters.",
            "End with a unique column: `ORDER BY unit_price DESC, product_id`.",
            "Add `NULLS LAST` to a descending date sort.",
            "`DISTINCT` looks at the complete selected row.",
            "`SELECT DISTINCT ... FROM ... WHERE ... ORDER BY ... LIMIT ... OFFSET`.",
            "Sort by a column name or alias.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "ORDER BY a DESC, b", md: "`a` high to low; ties by `b` low to high" },
          { term: "Tie-breaker", md: "a unique column at the end of the sort; the sort is then **deterministic**" },
          { term: "Paging", md: "page `p` of size `s`: `LIMIT s OFFSET (p - 1) * s`" },
          { term: "NULLs in a sort", md: "the biggest value: `ASC` ends with them, `DESC` starts with them; control with `NULLS FIRST/LAST`" },
          { term: "DISTINCT", md: "one row per distinct combination of **all** selected columns; NULLs count as equal" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 35 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Query 1", md: "The three most expensive products that are not discontinued: `product_name`, `unit_price`, ties broken by `product_id`." },
          { title: "Query 2", md: "Page 3 of the customer list, 7 customers a page, sorted by `company_name` then `customer_id`: `customer_id`, `company_name`." },
          { title: "Query 3", md: "Every distinct pair of `ship_country` and `ship_via` in `orders`, by country then shipper." },
          { title: "Check", md: "Query 2 returns exactly 7 rows, starting at the 15th customer. In query 3, change `SELECT DISTINCT` to `SELECT` and explain why the row count goes up." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1) three most expensive products still sold\nSELECT product_name, unit_price\nFROM products\nWHERE NOT discontinued\nORDER BY unit_price DESC, product_id\nLIMIT 3;\n\n-- (2) page 3 of size 7\nSELECT customer_id, company_name\nFROM customers\nORDER BY company_name, customer_id\nLIMIT 7 OFFSET 14;\n\n-- (3) distinct country and shipper pairs\nSELECT DISTINCT ship_country, ship_via\nFROM orders\nORDER BY ship_country, ship_via;",
            run: "none",
            output: { kind: "text", text: "query 1: Côte de Blaye 263.50, Sir Rodney's Marmalade 81.00, Carnarvon Tigers 62.50\nquery 2: 7 rows, COMMI (Comércio Mineiro) ... ERNSH (Ernst Handel)\nquery 3: 44 rows; without DISTINCT, 100 rows (one per order)" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run of these queries against the course's Northwind copy.",
            walkthrough: [
              { lines: [2, 6], md: "`NOT discontinued` filters; `product_id` breaks price ties." },
              { lines: [9, 12], md: "Offset (3 - 1) * 7 = 14: the 15th customer starts the page." },
              { lines: [15, 17], md: "Without `DISTINCT` every order gives a row, so pairs repeat." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 35 (NULL)", md: "Run `SELECT order_id, shipped_date FROM orders WHERE shipped_date = NULL;` and `SELECT order_id, shipped_date FROM orders WHERE shipped_date IS NULL ORDER BY order_id LIMIT 5;` and compare the two results. Day 35 covers NULL in comparisons, `IS NULL`, `COALESCE`, and NULL in counts and averages." },
      ],
    },
  ],
  takeaways: [
    "Without `ORDER BY` row order is undefined; later sort columns only break ties.",
    "`DESC` reverses one column; each column has its own direction.",
    "End every important sort with a unique column: the result is deterministic.",
    "`LIMIT n` keeps n sorted rows; `OFFSET m` skips m first; page p of size s: offset `(p - 1) * s`.",
    "`DISTINCT` removes duplicate rows over the whole select list and treats NULLs as equal.",
    "PostgreSQL sorts NULL as largest: last for `ASC`, first for `DESC`, unless `NULLS FIRST/LAST`.",
  ],
});
