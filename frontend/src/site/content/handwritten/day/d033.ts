import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d033.md (Daily day 33). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d033",
  sourceHash: "b1510523c08d",
  title: "Day 33: Filtering rows with WHERE",
  summary: "WHERE keeps a row only when its predicate is true, after FROM and before SELECT; comparisons, AND, OR and NOT build predicates (AND binds tighter than OR, so write parentheses), IN and BETWEEN are shorthands (both BETWEEN ends included), LIKE and ILIKE match text patterns with % and _, and any comparison with NULL is unknown, so those rows are dropped by both a condition and its opposite.",
  author: "F8r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HRD", notes: ["Content: passed. Read side by side with d033.md in full. All source run blocks re-run and matching (python on .venv-daily/bin/python -I 3.14.6, sql on PGlite with public/data/northwind.sql, bash in a scratch folder); note examples pass the gate; sourceHash matches; every annotation and walkthrough line reference checked. Verified in PGlite: 77 products (70 dropped by Example 1), 27 customers in Germany/France/Spain, FISSA has 0 orders, every customers.region NULL so region = 'WA' and <> 'WA' both give 0 rows, LIKE '%market%' gives 0 rows. Revision summary verified: filter 1 13 rows (Chef Anton's Cajun Seasoning ... Flotemysost), filter 2 the 4 listed rows, filter 3 11 rows including 10262 Brazil 131.73.","Visual: passed. Shared preview dist-site-rv (port 4500), e2e/dual-qa-hrd.spec.ts at 390 and 1280 px, light and dark: HTTP 200, 0 console errors, 0 overflow, switcher mounted, every figure drawn, 0 clipped or overlapping SVG text, 0 contrast failures, one h1, no heading skips. dualQaPdfHrd: PDF renders, every heading present, no text off-page, no blank page. Screenshots sampled in docs/dual-format/qa/screens/HRD/."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Filter rows with `WHERE` and `=`, `<>`, `<`, `<=`, `>`, `>=`.",
          "Combine conditions with `AND`, `OR`, `NOT`, and group them with parentheses.",
          "Match a list with `IN` and an inclusive range with `BETWEEN`, dates included.",
          "Search text with `LIKE` and `ILIKE` using `%` and `_`.",
          "Explain why a false or unknown row is dropped, and why `= NULL` never works.",
        ] },
      ],
    },
    {
      id: "where-filters",
      heading: "WHERE decides which rows survive",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "WHERE decides which rows survive"],
      blocks: [
        { type: "callout", tone: "definition", title: "WHERE and the predicate", md: "`WHERE` is the **filter**. It looks at each row on its own and asks: is this condition (the **predicate**) true for this row? True rows are kept; all others are discarded **before** anything is selected." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "FROM, then WHERE, then SELECT",
            desc: "FROM finds the rows of the table. WHERE evaluates the predicate on each row: only rows where it is true go on to SELECT, which computes the output columns. Rows where it is false or unknown are discarded. Because SELECT runs after WHERE, a WHERE clause cannot use a select-list alias.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM table", sub: "every row", shape: "db" },
              { id: "where", label: "predicate true?", sub: "WHERE, row by row", shape: "diamond" },
              { id: "select", label: "SELECT columns", sub: "only kept rows", tone: "result" },
              { id: "drop", label: "discarded", sub: "false or unknown", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "from", to: "where" },
              { from: "where", to: "select", label: "true" },
              { from: "where", to: "drop", label: "false / unknown" },
            ],
            caption: "You write `SELECT` first, but it runs after `WHERE`: an alias does not exist yet when filtering happens.",
          },
        },
      ],
    },
    {
      id: "comparison-operators",
      heading: "Comparison operators",
      kicker: "3",
      layout: "wide",
      covers: ["Comparison operators"],
      blocks: [
        { type: "comparison", title: "Comparing a column with a value", columns: [{ title: "Operator" }, { title: "Note" }], rows: [
          { label: "equals", cells: ["`=`", "a **single** equals sign"] },
          { label: "not equals", cells: ["`<>` (or `!=`)", ""] },
          { label: "ordering", cells: ["`<`, `<=`, `>`, `>=`", "numbers, text and dates"] },
          { label: "literals", cells: ["`'Germany'`, `'1998-01-01'`", "text and dates in **single** quotes"] },
          { label: "case", cells: ["`'germany'` is not `'Germany'`", "text comparison is case sensitive"], verdict: "bad" },
          { label: "boolean column", cells: ["`WHERE discontinued`, `WHERE NOT discontinued`", "the column is already a predicate"], verdict: "good" },
        ] },
      ],
    },
    {
      id: "and-or-not",
      heading: "AND, OR, NOT, and the precedence trap",
      kicker: "4",
      layout: "wide",
      covers: ["AND, OR, NOT, and the precedence trap"],
      blocks: [
        { type: "comparison", title: "Logical operators", columns: [{ title: "True when" }], rows: [
          { label: "`A AND B`", cells: ["both are true"] },
          { label: "`A OR B`", cells: ["at least one is true"] },
          { label: "`NOT A`", cells: ["`A` is false (flips the result)"] },
        ], note: "Precedence, strongest first: comparisons, `NOT`, `AND`, `OR`. Like `*` before `+`." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How the database groups A OR B AND C",
            desc: "Without parentheses, AND binds first: country = UK OR (country = USA AND hired after 1993), so every UK employee is kept whatever the hire date. With parentheses, (UK OR USA) is decided first and the hire-date rule applies to every row.",
            provenance: "real",
            direction: "down",
            nodes: [
              { id: "raw", label: "UK OR USA AND hired>1993", shape: "pill" },
              { id: "def", label: "UK OR (USA AND hired)", sub: "default: AND first", tone: "warning" },
              { id: "paren", label: "(UK OR USA) AND hired", sub: "what was meant", tone: "result" },
              { id: "r2", label: "5 rows", sub: "Buchanan, Suyama kept", tone: "warning" },
              { id: "r3", label: "3 rows", sub: "King, Callahan, Dodsworth", tone: "result" },
            ],
            edges: [
              { from: "raw", to: "def", label: "no parentheses" },
              { from: "raw", to: "paren", label: "with parentheses" },
              { from: "def", to: "r2", label: "Example 2" },
              { from: "paren", to: "r3", label: "Example 3" },
            ],
          },
        },
        {
          type: "dataframe",
          name: "employees in the UK or USA",
          columns: ["last_name", "country", "hire_date", "Example 2", "Example 3"],
          index: [5, 6, 7, 8, 9],
          rows: [["Buchanan", "UK", "1993-10-17", "kept", "dropped"], ["Suyama", "UK", "1993-10-17", "kept", "dropped"], ["King", "UK", "1994-01-02", "kept", "kept"], ["Callahan", "USA", "1994-03-05", "kept", "kept"], ["Dodsworth", "UK", "1994-11-15", "kept", "kept"]],
          highlight: { rows: [0, 1], tone: "warning" },
          caption: "Rows and verdicts from the printed outputs of Examples 2 and 3. Whenever `AND` and `OR` mix, write parentheses.",
        },
      ],
    },
    {
      id: "in-between",
      heading: "IN and BETWEEN: shorthand for common patterns",
      kicker: "5",
      layout: "wide",
      covers: ["IN and BETWEEN: shorthand for common patterns"],
      blocks: [
        { type: "comparison", title: "Shorthand and what it stands for", columns: [{ title: "Shorthand" }, { title: "Long form" }], rows: [
          { label: "list", cells: ["`country IN ('Germany', 'France', 'Spain')`", "`country = 'Germany' OR country = 'France' OR country = 'Spain'`"] },
          { label: "not in list", cells: ["`country NOT IN (...)`", "every listed value excluded"] },
          { label: "range", cells: ["`unit_price BETWEEN 10 AND 12`", "`unit_price >= 10 AND unit_price <= 12`: **both ends included**"] },
          { label: "date range", cells: ["`order_date BETWEEN '1997-01-01' AND '1997-03-31'`", "both days included: end on the last day you want"] },
        ], note: "Smaller value first: `BETWEEN 12 AND 10` returns nothing." },
        {
          type: "example",
          example: {
            title: "BETWEEN includes both ends, and order matters",
            lang: "sql",
            setup: "CREATE TABLE prices (price NUMERIC(6, 2));\nINSERT INTO prices VALUES (9.99), (10.00), (11.50), (12.00), (12.01);",
            code: "SELECT price,\n       price BETWEEN 10 AND 12 AS between_10_12,\n       price >= 10 AND price <= 12 AS long_form,\n       price BETWEEN 12 AND 10 AS reversed\nFROM prices\nORDER BY price;",
            run: "pglite",
            output: {"kind":"table","columns":["price","between_10_12","long_form","reversed"],"rows":[["9.99","false","false","false"],["10.00","true","true","false"],["11.50","true","true","false"],["12.00","true","true","false"],["12.01","false","false","false"]]},
            walkthrough: [
              { lines: [2, 3], md: "`BETWEEN` and its long form agree on every row: 10.00 and 12.00 are inside." },
              { lines: [4, 4], md: "Bigger value first: false for every price." },
            ],
          },
        },
      ],
    },
    {
      id: "like",
      heading: "Matching text patterns",
      kicker: "6",
      layout: "wide",
      covers: ["Matching text patterns"],
      blocks: [
        { type: "comparison", title: "Two wildcards", columns: [{ title: "Means" }, { title: "In Northwind customers" }], rows: [
          { label: "`'A%'`", cells: ["starts with capital A (`%`: any text, even none)", "Alfreds, Ana Trujillo, Antonio Moreno, Around the Horn"] },
          { label: "`LIKE '%market%'`", cells: ["contains `market`, case sensitive", "**no rows**: the names say `Market(s)`"], verdict: "bad" },
          { label: "`ILIKE '%market%'`", cells: ["contains `market` in any case (PostgreSQL)", "4 rows: Bottom-Dollar, Great Lakes, Save-a-lot, White Clover"], verdict: "good" },
          { label: "`'B____'`", cells: ["`B` then exactly four characters (`_`: one)", ""] },
        ], note: "Matches from Example 6; the `LIKE '%market%'` count (0) was checked against the course's Northwind copy. Standard SQL has no `ILIKE`: elsewhere write `LOWER(column) LIKE ...`. `NOT LIKE` is the opposite." },
        { type: "margin", tone: "warning", md: "A pattern that **starts** with `%` usually cannot use an index: fine on small tables, slow on large ones." },
      ],
    },
    {
      id: "null-first-look",
      heading: "A first look at NULL",
      kicker: "7",
      layout: "wide",
      covers: ["A first look at NULL"],
      blocks: [
        { type: "comparison", title: "Three possible answers, one survives", columns: [{ title: "Row kept?" }], rows: [
          { label: "true", cells: ["yes"], verdict: "good" },
          { label: "false", cells: ["no"], verdict: "bad" },
          { label: "unknown (any comparison with NULL)", cells: ["no: silently dropped"], verdict: "bad" },
        ], note: "Every Northwind customer's `region` is NULL, so `region = 'WA'` and `region <> 'WA'` both return no rows. `= NULL` is unknown too: use `IS NULL` (day 35)." },
        {
          type: "example",
          example: {
            title: "A condition and its opposite do not add up",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id VARCHAR(5) PRIMARY KEY, country VARCHAR(20), region VARCHAR(10));\nINSERT INTO customers VALUES ('A', 'USA', 'WA'), ('B', 'USA', 'OR'), ('C', 'UK', NULL), ('D', 'Spain', NULL);",
            code: "SELECT 'region = ''WA''' AS condition, COUNT(*) AS rows_kept FROM customers WHERE region = 'WA'\nUNION ALL\nSELECT 'region <> ''WA''', COUNT(*) FROM customers WHERE region <> 'WA'\nUNION ALL\nSELECT 'region = NULL', COUNT(*) FROM customers WHERE region = NULL\nUNION ALL\nSELECT 'no WHERE', COUNT(*) FROM customers;",
            run: "pglite",
            output: {"kind":"table","columns":["condition","rows_kept"],"rows":[["region = 'WA'","1"],["region <> 'WA'","1"],["region = NULL","0"],["no WHERE","4"]]},
            walkthrough: [
              { lines: [1, 3], md: "Each line counts the rows one `WHERE` keeps. `= 'WA'` keeps A, `<> 'WA'` keeps B: 1 + 1 is not 4." },
              { lines: [4, 5], md: "`= NULL` is unknown for every row: 0." },
              { lines: [6, 7], md: "No `WHERE`: all 4 rows. C and D, with a NULL region, were dropped by both conditions above." },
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
          left: { title: "\"NOT IN and <> return everything else\"", tone: "warning", blocks: [{ type: "prose", md: "They return everything else **that is not NULL**. A row with an unknown value is neither in the list nor outside it, so both the `IN` and the `NOT IN` query exclude it. Counts that do not add up to the total mean: look for NULLs." }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Every report is a question about a subset: one country, one quarter, products under a price. Knowing exactly which rows were excluded separates a trustworthy number from a misleading one." }] },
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
        { type: "code", lang: "sql", code: "SELECT column_list\nFROM table_name\nWHERE condition;", caption: "The basic filter", annotations: [
          { line: 3, note: "evaluated for every row" },
        ] },
        { type: "code", lang: "sql", code: "WHERE (condition_a OR condition_b)\n  AND NOT condition_c", caption: "Grouping with parentheses", annotations: [
          { line: 1, note: "OR decided first" },
          { line: 2, note: "then AND NOT" },
        ] },
        { type: "code", lang: "sql", code: "WHERE column IN (value_1, value_2, value_3)\nWHERE column NOT IN (value_1, value_2)\nWHERE column BETWEEN low AND high\nWHERE column LIKE 'pattern'\nWHERE column ILIKE 'pattern'", caption: "Membership, range and pattern forms", annotations: [
          { line: 3, note: "both ends included" },
          { line: 5, note: "PostgreSQL only: ignores case" },
        ] },
        { type: "table", columns: ["Predicate", "Meaning", "Example"], rows: [
          ["`=`, `<>`", "Equal, not equal", "`country = 'Spain'`"],
          ["`<`, `<=`, `>`, `>=`", "Ordering comparisons", "`unit_price >= 50`"],
          ["`a AND b`", "Both true", "`freight > 100 AND ship_via = 1`"],
          ["`a OR b`", "At least one true", "`country = 'UK' OR country = 'USA'`"],
          ["`NOT a`", "Opposite of `a`", "`NOT discontinued`"],
          ["`x IN (...)`", "Equal to any listed value", "`country IN ('Germany', 'France')`"],
          ["`x BETWEEN a AND b`", "`a <= x <= b`, both ends included", "`order_date BETWEEN '1997-01-01' AND '1997-03-31'`"],
          ["`x LIKE 'A%'`", "Case-sensitive pattern, `%` any text, `_` one character", "`company_name LIKE 'A%'`"],
          ["`x ILIKE '%market%'`", "Case-insensitive pattern (PostgreSQL)", "`company_name ILIKE '%market%'`"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: a single comparison, AND and OR without parentheses",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A single comparison", "Example 2: AND and OR without parentheses"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT product_id, product_name, unit_price\nFROM products\nWHERE unit_price > 50\nORDER BY product_id;", caption: "Example 1", annotations: [
          { line: 3, note: "the other 70 of 77 products are discarded first" },
          { line: 4, note: "only keeps the order stable (day 34)" },
        ] },
        { type: "code", lang: "text", code: "product_id | product_name | unit_price\n9 | Mishi Kobe Niku | 97.00\n18 | Carnarvon Tigers | 62.50\n20 | Sir Rodney's Marmalade | 81.00\n29 | Thüringer Rostbratwurst | 123.79\n38 | Côte de Blaye | 263.50\n51 | Manjimup Dried Apples | 53.00\n59 | Raclette Courdavault | 55.00", caption: "Output shown in the lesson." },
        { type: "code", lang: "sql", code: "SELECT employee_id, last_name, country, hire_date\nFROM employees\nWHERE country = 'UK' OR country = 'USA' AND hire_date > '1993-12-31'\nORDER BY employee_id;", caption: "Example 2: the intended question was UK or USA, hired after 1993", annotations: [
          { line: 3, note: "read as UK OR (USA AND hired after 1993)" },
        ] },
        { type: "code", lang: "text", code: "employee_id | last_name | country | hire_date\n5 | Buchanan | UK | 1993-10-17\n6 | Suyama | UK | 1993-10-17\n7 | King | UK | 1994-01-02\n8 | Callahan | USA | 1994-03-05\n9 | Dodsworth | UK | 1994-11-15", caption: "Output shown in the lesson: Buchanan and Suyama (UK, hired 1993) slip in." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: the same condition with parentheses, matching a list with IN",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: The same condition with parentheses", "Example 4: Matching a list with IN"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT employee_id, last_name, country, hire_date\nFROM employees\nWHERE (country = 'UK' OR country = 'USA') AND hire_date > '1993-12-31'\nORDER BY employee_id;", caption: "Example 3", annotations: [
          { line: 3, note: "country first, then the date rule for every row" },
        ] },
        { type: "code", lang: "text", code: "employee_id | last_name | country | hire_date\n7 | King | UK | 1994-01-02\n8 | Callahan | USA | 1994-03-05\n9 | Dodsworth | UK | 1994-11-15", caption: "Output shown in the lesson." },
        { type: "code", lang: "sql", code: "SELECT customer_id, company_name, country\nFROM customers\nWHERE country IN ('Germany', 'France', 'Spain')\nORDER BY customer_id\nLIMIT 10;", caption: "Example 4", annotations: [
          { line: 3, note: "three `OR` equality tests in one" },
          { line: 5, note: "first 10 of the 27 matches" },
        ] },
        { type: "code", lang: "text", code: "customer_id | company_name | country\nALFKI | Alfreds Futterkiste | Germany\nBLAUS | Blauer See Delikatessen | Germany\nBLONP | Blondesddsl père et fils | France\nBOLID | Bólido Comidas preparadas | Spain\nBONAP | Bon app' | France\nDRACD | Drachenblut Delikatessen | Germany\nDUMON | Du monde entier | France\nFISSA | FISSA Fabrica Inter. Salchichas | Spain\nFOLIG | Folies gourmandes | France\nFRANK | Frankenversand | Germany", caption: "Output shown in the lesson. FISSA has no orders, which day 41 uses." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: a date range with BETWEEN, text patterns",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: A date range with BETWEEN", "Example 6: Text patterns with LIKE and ILIKE"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT order_id, customer_id, order_date, freight\nFROM orders\nWHERE order_date BETWEEN '1997-01-01' AND '1997-03-31'\nORDER BY order_date, order_id;", caption: "Example 5", annotations: [
          { line: 3, note: "1 January and 31 March both included" },
          { line: 4, note: "ties on date broken by `order_id`" },
        ] },
        { type: "code", lang: "text", code: "order_id | customer_id | order_date | freight\n10249 | ANATR | 1997-02-02 | 9.88\n10333 | WANDK | 1997-02-02 | 47.77\n10309 | QUEEN | 1997-02-06 | 129.80\n10285 | ISLAT | 1997-02-10 | 125.61\n10261 | CHOPS | 1997-02-14 | 43.77\n10345 | BLONP | 1997-02-14 | 108.18\n10321 | SPECD | 1997-02-18 | 66.36\n10297 | MAISD | 1997-02-22 | 76.14\n10273 | FRANR | 1997-02-26 | 70.64", caption: "Output shown in the lesson." },
        { type: "code", lang: "sql", code: "SELECT customer_id, company_name\nFROM customers\nWHERE company_name LIKE 'A%' OR company_name ILIKE '%market%'\nORDER BY customer_id;", caption: "Example 6", annotations: [
          { line: 3, note: "one logical operator: no parentheses needed" },
        ] },
        { type: "code", lang: "text", code: "customer_id | company_name\nALFKI | Alfreds Futterkiste\nANATR | Ana Trujillo Emparedados\nANTON | Antonio Moreno Taquería\nAROUT | Around the Horn\nBOTTM | Bottom-Dollar Markets\nGREAL | Great Lakes Food Market\nSAVEA | Save-a-lot Markets\nWHITC | White Clover Markets", caption: "Output shown in the lesson: four `A` names, four `Market(s)` names." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Filters at work", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Scoping to a period", cells: ["`BETWEEN` on dates (Example 5)", "a quarter, last week, a fiscal year, rows since the last pipeline run"] },
          { label: "Segmenting by market", cells: ["`country IN (...)` (Example 4)", "a sales territory in one line; one more value to extend it"] },
          { label: "Searching and cleaning names", cells: ["`ILIKE` (Example 6)", "find variants such as `Market`, `Markets`, `MARKET`"] },
          { label: "Business rules", cells: ["`AND`, `OR`, `NOT` with parentheses (Examples 2, 3)", "wrong precedence silently returns the wrong rows"] },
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
            "`==`, or `=` in the wrong place.",
            "`AND` and `OR` mixed without parentheses.",
            "`country = 'Germany' OR 'France'`.",
            "`BETWEEN` forgetting the included upper end, or bigger value first.",
            "`LIKE '%market%'` missing `Market`.",
            "Double quotes around text: read as a column name.",
            "Expecting `IN` plus `NOT IN` to cover every row.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "One `=` for comparison.",
            "Always parenthesise mixed logic.",
            "Each side complete, or `country IN ('Germany', 'France')`.",
            "End on the last day you want; smaller value first.",
            "`ILIKE`, or `LOWER(column) LIKE`.",
            "Single quotes for text.",
            "Look for NULLs; `IS NULL` on day 35.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Order of work", md: "FROM, then WHERE, then SELECT" },
          { term: "Precedence", md: "comparisons, NOT, AND, OR" },
          { term: "BETWEEN", md: "`x BETWEEN a AND b` is `x >= a AND x <= b`" },
          { term: "Patterns", md: "`%` any text, `_` one character, `ILIKE` ignores case" },
          { term: "NULL", md: "never equal or unequal to anything: the row is dropped" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 34 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Filter 1", md: "Products not discontinued, priced 20 to 30 (both ends): `product_id`, `product_name`, `unit_price` by `product_id`." },
          { title: "Filter 2", md: "Customers from Canada, Mexico or Argentina whose name contains `co` in any case: `customer_id`, `company_name`." },
          { title: "Filter 3", md: "Orders in 1998 with freight above 150 **or** shipped to Brazil, with parentheses so the year applies to both: `order_id`, `ship_country`, `freight`." },
          { title: "Check", md: "Change one condition per query and predict whether the count goes up or down before running it." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1)\nSELECT product_id, product_name, unit_price\nFROM products\nWHERE NOT discontinued AND unit_price BETWEEN 20 AND 30\nORDER BY product_id;\n\n-- (2)\nSELECT customer_id, company_name\nFROM customers\nWHERE country IN ('Canada', 'Mexico', 'Argentina')\n  AND company_name ILIKE '%co%'\nORDER BY customer_id;\n\n-- (3)\nSELECT order_id, ship_country, freight\nFROM orders\nWHERE order_date BETWEEN '1998-01-01' AND '1998-12-31'\n  AND (freight > 150 OR ship_country = 'Brazil')\nORDER BY order_id;",
            run: "none",
            output: { kind: "text", text: "filter 1: 13 rows (Chef Anton's Cajun Seasoning 22.00 ... Flotemysost 21.50)\nfilter 2: 4 rows\nCACTU | Cactus Comidas para llevar\nCENTC | Centro comercial Moctezuma\nOCEAN | Océano Atlántico Ltda.\nPERIC | Pericles Comidas clásicas\nfilter 3: 11 rows (Brazil rows with freight under 150 included, e.g. 10262 | Brazil | 131.73)" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run against the course's Northwind copy.",
            walkthrough: [
              { lines: [2, 5], md: "`NOT discontinued` works because the column is boolean; `BETWEEN 20 AND 30` includes both prices." },
              { lines: [8, 12], md: "`IN` for the countries, `ILIKE '%co%'` for any case." },
              { lines: [15, 19], md: "The parentheses make the 1998 range apply to both freight and Brazil." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 34 (sorting and trimming)", md: "Run `SELECT product_name, unit_price FROM products WHERE unit_price > 50;` without `ORDER BY` and note that the order is not something you asked for." },
      ],
    },
  ],
  takeaways: [
    "`WHERE` keeps a row only when its condition is true; false and unknown rows go before `SELECT` runs.",
    "`=` and `<>` compare; text and dates in single quotes; text comparison is case sensitive.",
    "`AND` binds tighter than `OR`: write parentheses whenever both appear.",
    "`IN (...)` replaces chains of `OR`; `BETWEEN a AND b` includes both ends.",
    "`LIKE` uses `%` and `_` and is case sensitive; `ILIKE` ignores case.",
    "Comparing with NULL is never true: use `IS NULL` (day 35), not `= NULL`.",
  ],
});
