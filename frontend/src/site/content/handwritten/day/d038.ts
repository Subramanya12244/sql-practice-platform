import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d038.md (Daily day 38). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d038",
  sourceHash: "4c5675184b25",
  title: "Day 38: CASE, string and numeric functions",
  summary: "Expressions compute one value per row: CASE is SQL's if-then-else (first true WHEN wins, no ELSE means NULL, the simple form tests equality only), text functions cut, join and clean strings and return NULL for NULL input except CONCAT, number functions round and take remainders while integer divided by integer drops the fraction, and CASE or FILTER inside an aggregate counts several subsets side by side in one grouped query.",
  author: "TC05",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC05", notes: [
    "Content: passed (HTC05, 2026-12-23). sourceHash matches (gate, 106/106 for the batch); read side by side with daily/days/d038.md in full; all 14 source fences verbatim (script); 6 sql run blocks re-run on the course Northwind in PGlite (all match the printed output); 3 added pglite example(s) re-run by the gate (match); revision solution re-run on Northwind (matches its outputNote summary); 25 annotation and walkthrough refs in range (script) and read against their lines; diagram edges, labels and tones checked against the text. CASE mixed-type error text verified ('invalid input syntax for type integer'); text transform values match Example 4's ALFKI row; revision summary: low+mid+high = orders on all 5 rows. The ABS row has an empty 'Lesson's example' cell (the lesson gives none): accepted.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (2 drawn); PDF JSON 14 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 8 or fewer, labels). Limitation: the DOM JSON qa/tn/daily-common-05-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Write searched and simple `CASE` expressions that label rows or return values by condition.",
          "Transform text with `UPPER`, `LOWER`, `LENGTH`, `LEFT`, `SUBSTRING`, `POSITION`, `SPLIT_PART`, `TRIM`, `REPLACE`, `CONCAT` and `||`.",
          "Calculate with `ROUND`, `CEIL`, `FLOOR`, `ABS` and `%`, and avoid the integer division trap.",
          "Count or sum a subset of rows inside one query: `SUM(CASE ...)`, `COUNT(CASE ...)`, `FILTER`.",
          "Predict how NULL flows through string functions and `CASE`.",
        ] },
      ],
    },
    {
      id: "expressions",
      heading: "Expressions: computing a value for every row",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Expressions: computing a value for every row"],
      blocks: [
        { type: "comparison", title: "Two words for today", columns: [{ title: "Meaning" }, { title: "Example" }], rows: [
          { label: "expression", cells: ["a formula from columns, literals and functions: **one result per row**", "`unit_price * 1.1`, `UPPER(company_name)`"] },
          { label: "function", cells: ["a named operation: arguments in parentheses, returns a value", "`ROUND(x, 2)`, `LENGTH(s)`"] },
        ], note: "Three families today: `CASE`, text functions, number functions. All are evaluated row by row in `SELECT`, and may also appear in `WHERE`, `GROUP BY`, `HAVING` and `ORDER BY`." },
      ],
    },
    {
      id: "case",
      heading: "CASE: if/else inside a query",
      kicker: "3",
      layout: "wide",
      covers: ["CASE: if/else inside a query"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Searched CASE: first true WHEN wins",
            desc: "For each row, CASE tests WHEN condition 1; if true it returns result 1 and stops. Otherwise it tests WHEN condition 2; if true it returns result 2. If no WHEN is true it returns the ELSE value, or NULL when there is no ELSE.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "w1", label: "WHEN cond 1?", shape: "diamond" },
              { id: "r1", label: "result 1", tone: "result", shape: "pill" },
              { id: "w2", label: "WHEN cond 2?", shape: "diamond" },
              { id: "r2", label: "result 2", tone: "result", shape: "pill" },
              { id: "else", label: "ELSE value", sub: "no ELSE: NULL", tone: "warning" },
            ],
            edges: [
              { from: "w1", to: "r1", label: "true" },
              { from: "w1", to: "w2", label: "not true" },
              { from: "w2", to: "r2", label: "true" },
              { from: "w2", to: "else", label: "not true" },
            ],
            caption: "Later branches only see rows that failed the earlier ones, so **order matters**. Write an `ELSE` unless NULL is what you want. All results must be compatible types.",
          },
        },
        {
          type: "example",
          example: {
            title: "Branch order and the missing ELSE",
            lang: "sql",
            setup: "CREATE TABLE products (product_id INTEGER PRIMARY KEY, unit_price NUMERIC(6, 2));\nINSERT INTO products VALUES (13, 6.00), (1, 18.00), (9, 97.00);",
            code: "SELECT product_id, unit_price,\n       CASE WHEN unit_price < 30 THEN 'standard'\n            WHEN unit_price < 10 THEN 'budget'\n            ELSE 'premium' END AS wrong_order,\n       CASE WHEN unit_price < 10 THEN 'budget'\n            WHEN unit_price < 30 THEN 'standard'\n            ELSE 'premium' END AS right_order,\n       CASE WHEN unit_price < 10 THEN 'budget' END AS no_else\nFROM products\nORDER BY unit_price;",
            run: "pglite",
            output: {"kind":"table","columns":["product_id","unit_price","wrong_order","right_order","no_else"],"rows":[["13","6.00","standard","budget","budget"],["1","18.00","standard","standard",null],["9","97.00","premium","premium",null]]},
            walkthrough: [
              { lines: [2, 4], md: "`< 30` comes first and also catches 6.00: the `budget` branch is never reached." },
              { lines: [5, 7], md: "Narrow condition first: 6.00 is `budget`." },
              { lines: [8, 8], md: "No `ELSE`: every price that is not below 10 gets NULL." },
            ],
          },
        },
        { type: "callout", tone: "definition", title: "Simple CASE", md: "`CASE ship_via WHEN 1 THEN 'first' WHEN 2 THEN 'second' ELSE 'other' END`: shorthand for **equality** tests against one expression. `CASE x WHEN NULL ...` never matches, because a comparison with NULL is not true: write `WHEN x IS NULL` in the searched form." },
      ],
    },
    {
      id: "text-functions",
      heading: "Text functions",
      kicker: "4",
      layout: "wide",
      covers: ["Text functions"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["company_name", "contact_name"], rows: [["Alfreds Futterkiste", "Maria Anders"]] }],
          op: "UPPER(LEFT(company_name, 3)), SPLIT_PART(contact_name, ' ', 1), SPLIT_PART(contact_name, ' ', 2), LENGTH(company_name)",
          opLang: "sql",
          output: { type: "table", columns: ["code", "first_name", "last_name", "name_length"], rows: [["ALF", "Maria", "Anders", 19]] },
          caption: "Cutting one row apart: values from Example 4's printed output for `ALFKI`.",
        },
        { type: "comparison", title: "Cut, find, clean, join", columns: [{ title: "Does" }], rows: [
          { label: "`LENGTH(s)`", cells: ["counts characters"] },
          { label: "`UPPER`, `LOWER`, `INITCAP`", cells: ["change case; `INITCAP` capitalises each word"] },
          { label: "`LEFT(s, n)`, `RIGHT(s, n)`", cells: ["first or last `n` characters"] },
          { label: "`POSITION('x' IN s)`", cells: ["where `x` first occurs, counting from **1**; 0 if absent"] },
          { label: "`SUBSTRING(s FROM start FOR length)`", cells: ["cuts a piece"] },
          { label: "`SPLIT_PART(s, delimiter, n)`", cells: ["the `n`-th piece: `'Maria Anders'` to first and last name"] },
          { label: "`TRIM(s)`, `REPLACE(s, from, to)`", cells: ["remove end spaces; swap every occurrence"] },
          { label: "`||`, `CONCAT(a, b, ...)`", cells: ["join: `'a' || NULL` is NULL, `CONCAT('a', NULL)` is `'a'`"] },
        ] },
        {
          type: "example",
          example: {
            title: "How NULL flows through text and CASE",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id VARCHAR(5) PRIMARY KEY, city VARCHAR(20), phone VARCHAR(20));\nINSERT INTO customers VALUES ('ALFKI', 'Berlin', NULL), ('XMPL1', 'Graz', '030-0074321');",
            code: "SELECT customer_id,\n       city || ' / ' || phone AS with_pipes,\n       CONCAT(city, ' / ', phone) AS with_concat,\n       REPLACE(phone, '-', '') AS digits,\n       CASE phone WHEN NULL THEN 'none' ELSE 'has phone' END AS simple_case,\n       CASE WHEN phone IS NULL THEN 'none' ELSE 'has phone' END AS searched_case\nFROM customers\nORDER BY customer_id;",
            run: "pglite",
            output: {"kind":"table","columns":["customer_id","with_pipes","with_concat","digits","simple_case","searched_case"],"rows":[["ALFKI",null,"Berlin / ",null,"has phone","none"],["XMPL1","Graz / 030-0074321","Graz / 030-0074321","0300074321","has phone","has phone"]]},
            walkthrough: [
              { lines: [2, 3], md: "`||` loses the whole string on a NULL; `CONCAT` skips the NULL." },
              { lines: [4, 4], md: "A function on NULL returns NULL. Every Northwind `phone` is NULL, so this is NULL for every customer there; wrap with `COALESCE` for a fallback." },
              { lines: [5, 6], md: "`CASE phone WHEN NULL` never matches and falls to `ELSE`; `WHEN phone IS NULL` works." },
            ],
          },
        },
      ],
    },
    {
      id: "number-functions",
      heading: "Number functions and the integer division trap",
      kicker: "5",
      layout: "wide",
      covers: ["Number functions and the integer division trap"],
      blocks: [
        { type: "comparison", title: "Number functions", columns: [{ title: "Does" }, { title: "Lesson's example" }], rows: [
          { label: "`ROUND(x, n)`", cells: ["round to `n` decimals", "`ROUND(18.00 * 1.1, 1)` is 19.8"] },
          { label: "`CEIL(x)`, `FLOOR(x)`", cells: ["round up, round down", "`CEIL(17.5)` is 18"] },
          { label: "`ABS(x)`", cells: ["remove the sign", ""] },
          { label: "`x % y`", cells: ["remainder", "`10 % 3` is 1"] },
        ], note: "These work on `numeric`. A `real` or `double precision` value needs `::numeric` before `ROUND(value, n)` (day 32); Northwind's `discount` is already `numeric(4,2)`." },
        {
          type: "compare",
          left: { title: "Integer / integer", tone: "warning", blocks: [{ type: "prose", md: "`7 / 2` is **3**: both sides are integers, so PostgreSQL returns an integer and drops the fraction. `count_a / count_b` gives 0 or 1." }] },
          right: { title: "Make one side numeric", tone: "result", blocks: [{ type: "prose", md: "`7 / 2.0` or `7::numeric / 2` is **3.5**. For rates: `COUNT(a)::numeric / COUNT(b)`." }] },
        },
      ],
    },
    {
      id: "conditional-aggregation",
      heading: "Conditional aggregation",
      kicker: "6",
      layout: "wide",
      covers: ["Conditional aggregation"],
      blocks: [
        { type: "comparison", title: "Three ways to count the high-freight orders", columns: [{ title: "How it counts" }], rows: [
          { label: "`SUM(CASE WHEN freight >= 100 THEN 1 ELSE 0 END)`", cells: ["adds 1 per match, 0 otherwise"] },
          { label: "`COUNT(CASE WHEN freight >= 100 THEN 1 END)`", cells: ["no `ELSE` gives NULL, and `COUNT` skips NULL"] },
          { label: "`COUNT(*) FILTER (WHERE freight >= 100)`", cells: ["PostgreSQL shorthand; not in every database"] },
        ], note: "With `GROUP BY` this builds a small pivot table: one row per group, one column per condition." },
        {
          type: "example",
          example: {
            title: "A pivot per carrier, and a share that needs a cast",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, ship_via INTEGER, freight NUMERIC(8, 2));\nINSERT INTO orders VALUES (1, 1, 120.00), (2, 1, 40.00), (3, 1, 210.50), (4, 2, 15.00), (5, 2, 99.99), (6, 2, 100.00);",
            code: "SELECT ship_via,\n       COUNT(*) AS orders,\n       COUNT(*) FILTER (WHERE freight >= 100) AS high,\n       COUNT(*) FILTER (WHERE freight >= 100) / COUNT(*) AS share_int,\n       ROUND(COUNT(*) FILTER (WHERE freight >= 100)::numeric / COUNT(*), 2) AS share\nFROM orders\nGROUP BY ship_via\nORDER BY ship_via;",
            run: "pglite",
            output: {"kind":"table","columns":["ship_via","orders","high","share_int","share"],"rows":[["1","3","2","0","0.67"],["2","3","1","0","0.33"]]},
            walkthrough: [
              { lines: [3, 3], md: "Each aggregate sees its own subset of the group's rows." },
              { lines: [4, 4], md: "Integer by integer: 2 / 3 is 0." },
              { lines: [5, 5], md: "Cast one side to `numeric`: 0.67." },
            ],
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "7",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "\"CASE filters rows like WHERE\"", tone: "warning", blocks: [{ type: "prose", md: "It removes **no** row; it computes a value for each row. To count only some rows: filter with `WHERE` (all aggregates see the same rows) or use conditional aggregation (each aggregate sees its own subset)." }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Raw data is rarely in report shape. Segmenting customers, bucketing prices, cleaning names and \"orders by status\" columns are daily analyst tasks: nearly all are `CASE` plus a few functions." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "CASE\n  WHEN condition_1 THEN result_1\n  WHEN condition_2 THEN result_2\n  ELSE default_result\nEND\n\nCASE expression\n  WHEN value_1 THEN result_1\n  WHEN value_2 THEN result_2\n  ELSE default_result\nEND", caption: "Searched and simple `CASE`.", annotations: [
          { line: 1, note: "searched: any conditions" },
          { line: 7, note: "simple: equality with one expression" },
        ] },
        { type: "code", lang: "sql", code: "SUM(CASE WHEN condition THEN 1 ELSE 0 END)\nCOUNT(*) FILTER (WHERE condition)", caption: "Conditional aggregation, two equivalent forms." },
        { type: "table", columns: ["Function", "Returns", "Example result"], rows: [
          ["`UPPER(s)`, `LOWER(s)`, `INITCAP(s)`", "Text in the chosen case", "`UPPER('ana')` is `ANA`"],
          ["`LENGTH(s)`", "Number of characters", "`LENGTH('Ana')` is 3"],
          ["`LEFT(s, n)`, `RIGHT(s, n)`", "First or last `n` characters", "`LEFT('Alfreds', 3)` is `Alf`"],
          ["`POSITION(x IN s)`", "Start position of `x` (1-based), 0 if absent", "`POSITION(' ' IN 'Ana Trujillo')` is 4"],
          ["`SUBSTRING(s FROM a FOR n)`", "`n` characters from position `a`", "`SUBSTRING('Alfreds' FROM 2 FOR 3)` is `lfr`"],
          ["`SPLIT_PART(s, d, n)`", "The `n`-th piece of `s` split at `d`", "`SPLIT_PART('Maria Anders', ' ', 2)` is `Anders`"],
          ["`TRIM(s)`, `REPLACE(s, a, b)`", "Text without end spaces; text with `a` swapped for `b`", "`REPLACE('a-b', '-', '')` is `ab`"],
          ["`a || b`, `CONCAT(a, b)`", "Joined text; `||` gives NULL if either is NULL, `CONCAT` skips NULL", "`CONCAT('a', NULL)` is `a`"],
          ["`ROUND(x, n)`, `CEIL(x)`, `FLOOR(x)`", "Rounded, rounded up, rounded down", "`CEIL(17.5)` is 18"],
          ["`ABS(x)`, `x % y`", "Absolute value; remainder", "`10 % 3` is 1"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: price bands, a simple CASE and a status flag",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Price bands with CASE", "Example 2: A simple CASE and a status flag"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT product_id, product_name, unit_price,\n       CASE\n         WHEN unit_price < 10 THEN 'budget'\n         WHEN unit_price < 30 THEN 'standard'\n         ELSE 'premium'\n       END AS band\nFROM products\nWHERE product_id IN (1, 9, 13, 19, 38, 47)\nORDER BY product_id;", caption: "Example 1: a label for each product", annotations: [
          { line: 4, note: "only sees prices of 10 or more" },
          { line: 5, note: "catches everything else" },
        ] },
        { type: "code", lang: "text", code: "product_id | product_name | unit_price | band\n1 | Chai | 18.00 | standard\n9 | Mishi Kobe Niku | 97.00 | premium\n13 | Konbu | 6.00 | budget\n19 | Teatime Chocolate Biscuits | 9.20 | budget\n38 | Côte de Blaye | 263.50 | premium\n47 | Zaanse koeken | 9.50 | budget", caption: "Output shown in the lesson: each row labelled, none removed." },
        { type: "code", lang: "sql", code: "SELECT order_id, ship_via,\n       CASE ship_via WHEN 1 THEN 'carrier one' WHEN 2 THEN 'carrier two' ELSE 'carrier three' END AS carrier,\n       CASE WHEN shipped_date IS NULL THEN 'open' ELSE 'shipped' END AS status\nFROM orders\nORDER BY order_id\nLIMIT 5;", caption: "Example 2", annotations: [
          { line: 2, note: "simple form: a code into text" },
          { line: 3, note: "a NULL test needs the searched form" },
        ] },
        { type: "code", lang: "text", code: "order_id | ship_via | carrier | status\n10248 | 1 | carrier one | open\n10249 | 2 | carrier two | shipped\n10250 | 3 | carrier three | shipped\n10251 | 1 | carrier one | shipped\n10252 | 2 | carrier two | shipped", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: CASE with GROUP BY, cleaning text",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: CASE with GROUP BY", "Example 4: Cleaning and splitting text"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT CASE\n         WHEN unit_price < 10 THEN 'budget'\n         WHEN unit_price < 30 THEN 'standard'\n         ELSE 'premium'\n       END AS band,\n       COUNT(*) AS products,\n       ROUND(AVG(unit_price), 2) AS avg_price\nFROM products\nGROUP BY 1\nORDER BY MIN(unit_price);", caption: "Example 3: one row per band", annotations: [
          { line: 9, note: "`1`: the first select column, the band" },
          { line: 10, note: "bands in price order" },
        ] },
        { type: "code", lang: "text", code: "band | products | avg_price\nbudget | 11 | 7.46\nstandard | 41 | 17.71\npremium | 25 | 56.58", caption: "Output shown in the lesson." },
        { type: "code", lang: "sql", code: "SELECT customer_id,\n       UPPER(LEFT(company_name, 3)) AS code,\n       SPLIT_PART(contact_name, ' ', 1) AS first_name,\n       SPLIT_PART(contact_name, ' ', 2) AS last_name,\n       CONCAT(city, ', ', country) AS place,\n       LENGTH(company_name) AS name_length\nFROM customers\nORDER BY customer_id\nLIMIT 4;", caption: "Example 4: several text functions on the same rows", annotations: [
          { line: 5, note: "`||` would match here: no NULLs" },
        ] },
        { type: "code", lang: "text", code: "customer_id | code | first_name | last_name | place | name_length\nALFKI | ALF | Maria | Anders | Berlin, Germany | 19\nANATR | ANA | Ana | Trujillo | México D.F., Mexico | 24\nANTON | ANT | Antonio | Moreno | México D.F., Mexico | 23\nAROUT | ARO | Thomas | Hardy | London, UK | 15", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: numeric functions, conditional aggregation",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: Numeric functions and integer division", "Example 6: Conditional aggregation by carrier"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT product_id, unit_price,\n       ROUND(unit_price * 1.1, 1) AS plus_10_pct,\n       CEIL(unit_price) AS rounded_up,\n       FLOOR(unit_price) AS rounded_down,\n       unit_price % 5 AS remainder_5,\n       7 / 2 AS int_division,\n       7 / 2.0 AS numeric_division\nFROM products\nORDER BY product_id\nLIMIT 3;", caption: "Example 5", annotations: [
          { line: 6, note: "integer division: 3" },
          { line: 7, note: "one side numeric: 3.5" },
        ] },
        { type: "code", lang: "text", code: "product_id | unit_price | plus_10_pct | rounded_up | rounded_down | remainder_5 | int_division | numeric_division\n1 | 18.00 | 19.8 | 18 | 18 | 3.00 | 3 | 3.5000000000000000\n2 | 19.00 | 20.9 | 19 | 19 | 4.00 | 3 | 3.5000000000000000\n3 | 10.00 | 11.0 | 10 | 10 | 0.00 | 3 | 3.5000000000000000", caption: "Output shown in the lesson." },
        { type: "code", lang: "sql", code: "SELECT ship_via,\n       COUNT(*) AS orders,\n       SUM(CASE WHEN freight >= 100 THEN 1 ELSE 0 END) AS high_freight,\n       COUNT(CASE WHEN freight >= 100 THEN 1 END) AS high_freight_again,\n       COUNT(*) FILTER (WHERE shipped_date IS NULL) AS open_orders\nFROM orders\nGROUP BY ship_via\nORDER BY ship_via;", caption: "Example 6: several counts per carrier in one query", annotations: [
          { line: 3, note: "1 or 0, summed" },
          { line: 4, note: "NULL skipped by COUNT" },
          { line: 5, note: "PostgreSQL FILTER" },
        ] },
        { type: "code", lang: "text", code: "ship_via | orders | high_freight | high_freight_again | open_orders\n1 | 34 | 19 | 19 | 5\n2 | 33 | 12 | 12 | 5\n3 | 33 | 19 | 19 | 5", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "CASE and functions at work", columns: [{ title: "Tool" }, { title: "Use" }], rows: [
          { label: "Segmentation", cells: ["`CASE` bands (Examples 1, 3)", "turn a continuous number into groups a business can act on; charts, pricing reviews"] },
          { label: "Cleaning messy text", cells: ["`TRIM`, `INITCAP`, `SPLIT_PART` (Example 4)", "normalise odd case, stray spaces, combined fields before joins and deduplication"] },
          { label: "Status and KPI columns", cells: ["flags (Example 2), conditional counts (Example 6)", "late, unshipped, high-value orders per team"] },
          { label: "Ratios and percentages", cells: ["one side `numeric` (Example 5)", "otherwise the share collapses to 0 or 1"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "13",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "A broad `WHEN` before a narrow one.",
            "No `ELSE`, then NULL labels.",
            "`THEN 'high' ELSE 0`: \"invalid input syntax for type integer\".",
            "`CASE x WHEN NULL`: never matches.",
            "`COUNT(a) / COUNT(b)`: 0 or 1.",
            "`||` on a value that can be NULL.",
            "Expecting `POSITION` to start at 0.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Narrow conditions first.",
            "Add `ELSE`.",
            "Every branch the same type.",
            "`WHEN x IS NULL`.",
            "`COUNT(a)::numeric / COUNT(b)`.",
            "`CONCAT` or `COALESCE`.",
            "It starts at 1; 0 means not found.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "CASE", md: "`CASE WHEN ... THEN ... ELSE ... END`: top to bottom, first match; never removes rows" },
          { term: "Forms", md: "searched for ranges and conditions, simple for equality against fixed values" },
          { term: "Text", md: "`SPLIT_PART(s, ' ', 1)` first word; `LEFT`, `SUBSTRING`, `POSITION`, `REPLACE`, `TRIM`; NULL in, NULL out, except `CONCAT`" },
          { term: "Division", md: "`7 / 2` is 3, `7 / 2.0` is 3.5" },
          { term: "Conditional counts", md: "`SUM(CASE ...)`, `COUNT(CASE ...)`, `FILTER`" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 39 preview",
      kicker: "14",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Query", md: "Per `ship_country`: number of orders, and in separate columns the orders with `freight` below 50 (`low`), from 50 up to but not including 150 (`mid`) and 150 or more (`high`). Conditional aggregation only, no `WHERE` on freight. Orders descending, then country; 5 rows." },
          { title: "Check", md: "`low + mid + high` equals `orders` on every row; France, Germany and USA each show 13 orders." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "SELECT ship_country,\n       COUNT(*) AS orders,\n       COUNT(*) FILTER (WHERE freight < 50) AS low,\n       COUNT(*) FILTER (WHERE freight >= 50 AND freight < 150) AS mid,\n       COUNT(*) FILTER (WHERE freight >= 150) AS high\nFROM orders\nGROUP BY ship_country\nORDER BY orders DESC, ship_country\nLIMIT 5;",
            run: "none",
            output: { kind: "text", text: "ship_country | orders | low | mid | high\nFrance | 13 | 1 | 9 | 3\nGermany | 13 | 3 | 7 | 3\nUSA | 13 | 4 | 7 | 2\nBrazil | 9 | 1 | 4 | 4\nUK | 8 | 3 | 3 | 2" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Output of a PGlite run of this query against the course's Northwind copy.",
            walkthrough: [
              { lines: [3, 5], md: "Three non-overlapping ranges, so they add up to `orders`." },
              { lines: [8, 9], md: "Ties on 13 orders broken by country." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 39 (dates and times)", md: "Run `SELECT order_date, shipped_date, shipped_date - order_date FROM orders WHERE shipped_date IS NOT NULL LIMIT 5;` and notice that subtracting two dates gives a number of days. Day 39: date types, `EXTRACT`, `date_trunc`, intervals, grouping by month or year." },
      ],
    },
  ],
  takeaways: [
    "`CASE` returns a value per row and never removes rows; first true `WHEN` wins; no `ELSE` means NULL.",
    "Searched form for ranges and conditions; simple form for equality against fixed values.",
    "Text functions return NULL for NULL input, except `CONCAT`, which skips NULL.",
    "Integer divided by integer is an integer in PostgreSQL: cast one side to `numeric`.",
    "`SUM(CASE ... THEN 1 ELSE 0 END)`, `COUNT(CASE ... THEN 1 END)` and `COUNT(*) FILTER (WHERE ...)` count subsets in one query.",
  ],
});
