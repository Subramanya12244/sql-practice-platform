import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/fundamentals/comparison-operators.md (/notes/comparison-operators). Converter TS3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:comparison-operators",
  sourceHash: "278ab45409b5",
  title: "Comparison operators: TRUE, FALSE or NULL",
  summary: "How =, <>, ranges, BETWEEN, IN, LIKE/ILIKE, IS NULL and IS DISTINCT FROM build conditions, why any comparison with NULL is NULL, and which forms an index can use.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed HTS3 [minor] annotation: 'The only correct NULL test.' is now 'The standard NULL test: `= NULL` never matches.' (reviewer's exact text). Please re-check.", "Content: changes-requested [minor], 1 defect. operators / code block (syntax summary), annotation line 7 | wrong: \"The only correct NULL test.\" | right: \"The standard NULL test: `= NULL` never matches.\" Reason: the note's own interview answer (and the printed source, line 162) also gives `IS NOT DISTINCT FROM NULL` as a correct NULL test, so \"only\" contradicts it. Everything else checked: side-by-side read of the 178-line source; all 8 printed fences verbatim (syntax summary, 4 Simple/Intermediate queries as captioned code, NULL-safe count and row-value query as examples with an outputNote naming the small sample, regex query as captioned code); truth table, LIKE/ILIKE, '10' < '9', BETWEEN SYMMETRIC and the timestamp BETWEEN example verified by the gate in PGlite; syntax annotation line numbers 3, 5, 6, 7, 8 match their lines; row-value walkthrough and diagram correct (VICTE and TOMSP < VINET; equality falls through to order_id). Every heading in covers is taught; Quick revision becomes the takeaways.","Visual: passed. Text evidence only: static JSON (2 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (10 pages, no missing headings or code lines, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Both flow diagrams have 4-5 nodes and edges that follow the real logic. Limitation: line wrapping inside SVG labels is not screenshot-confirmed (no screenshots allowed).", "HX2 re-check: line 7 annotation reads 'The standard NULL test: `= NULL` never matches.' and line 7 of the code is `expr IS [NOT] NULL`. Diff vs pre-fix: only that line and review. Vitest green; sql-note-03-fix-static/pdf.json clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: three possible answers",
      kicker: "1",
      covers: ["Introduction", "Why it matters", "How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "WHERE keeps only TRUE",
            desc: "Each row is tested by a comparison. The comparison returns TRUE, FALSE or NULL. WHERE, ON and HAVING keep the row only for TRUE; FALSE and NULL both drop it.",
            direction: "right",
            nodes: [
              { id: "row", label: "one row" },
              { id: "cmp", label: "comparison", sub: "=, <, LIKE, IN ...", shape: "diamond" },
              { id: "t", label: "TRUE", sub: "row kept", tone: "result" },
              { id: "f", label: "FALSE", sub: "row dropped" },
              { id: "n", label: "NULL (unknown)", sub: "row dropped too", tone: "warning" },
            ],
            edges: [{ from: "row", to: "cmp" }, { from: "cmp", to: "t" }, { from: "cmp", to: "f" }, { from: "cmp", to: "n", label: "a side is NULL" }],
            caption: "Comparisons build the conditions of `WHERE`, `ON`, `HAVING` and `CASE`.",
          },
        },
        {
          type: "callout",
          tone: "definition",
          title: "How it works",
          md: "Both sides must have **comparable types**; PostgreSQL casts implicitly where it can. If either side is NULL, `=`, `<>`, `<`, `>` and `LIKE` return **NULL**, and `WHERE` treats NULL as not true.",
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "Most wrong interview answers come from small comparison errors: **inclusive `BETWEEN`**, **`NOT IN` with NULLs**, or **case-sensitive `LIKE`**.",
        },
      ],
    },
    {
      id: "operators",
      heading: "The operators and their syntax",
      kicker: "2",
      layout: "wide",
      covers: ["Definition", "Syntax"],
      blocks: [
        {
          type: "comparison",
          title: "Comparison operators",
          rowHeader: "Operator",
          columns: [{ title: "Meaning" }],
          rows: [
            { label: "`=`, `<>` (or `!=`)", cells: ["equal, not equal"] },
            { label: "`<`, `<=`, `>`, `>=`", cells: ["ordering"] },
            { label: "`BETWEEN a AND b`", cells: ["`>= a AND <= b` (**inclusive**)"] },
            { label: "`IN (...)`", cells: ["equals any value in a list"] },
            { label: "`LIKE`, `ILIKE`", cells: ["pattern match: `%` any string, `_` one character"] },
            { label: "`IS NULL`, `IS NOT NULL`", cells: ["NULL test"] },
            { label: "`IS DISTINCT FROM`", cells: ["NULL-safe not-equal"] },
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "expr = expr\nexpr <> expr\nexpr BETWEEN low AND high\nexpr IN (v1, v2, ...)\nexpr LIKE 'pattern'      -- case-sensitive\nexpr ILIKE 'pattern'     -- PostgreSQL, case-insensitive\nexpr IS [NOT] NULL\nexpr IS [NOT] DISTINCT FROM expr",
          caption: "The syntax summary, as printed.",
          annotations: [
            { line: 3, note: "Both bounds are **included**." },
            { line: 5, note: "`LIKE` is **case-sensitive**.", tone: "warning" },
            { line: 6, note: "`ILIKE`: PostgreSQL's case-insensitive form." },
            { line: 7, note: "The standard NULL test: `= NULL` never matches.", tone: "result" },
            { line: 8, note: "Treats NULL as a normal value." },
          ],
        },
      ],
    },
    {
      id: "null-table",
      heading: "Visual explanation: NULL in a comparison",
      kicker: "3",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "example",
          example: {
            title: "The printed truth table, re-run",
            lang: "sql",
            setup: "CREATE TABLE pairs (id int, a int, b int);\nINSERT INTO pairs VALUES (1, 1, 1), (2, 1, 2), (3, 1, NULL), (4, NULL, NULL);",
            code: "SELECT a, b,\n       a = b                 AS eq,\n       a <> b                AS ne,\n       a IS DISTINCT FROM b  AS distinct_from\nFROM pairs\nORDER BY id;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 3], md: "`=` and `<>` return NULL as soon as **either** side is NULL, even NULL against NULL." },
              { lines: [4, 4], md: "`IS DISTINCT FROM` always answers true or false: NULL vs 1 is distinct, NULL vs NULL is not." },
            ],
            output: {
              kind: "table",
              columns: ["a", "b", "eq", "ne", "distinct_from"],
              rows: [
                ["1", "1", "true", "false", "false"],
                ["1", "2", "false", "true", "true"],
                ["1", null, null, null, "true"],
                [null, null, null, null, "false"],
              ],
            },
          },
        },
        { type: "margin", tone: "warning", md: "Rows 3 and 4: `=` and `<>` are both NULL, so **neither** `a = b` nor `a <> b` keeps them." },
      ],
    },
    {
      id: "examples",
      heading: "Ranges, inequality, patterns and lists",
      kicker: "4",
      layout: "two-col",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name, unit_price\nFROM products\nWHERE unit_price BETWEEN 10 AND 20\nORDER BY unit_price;",
          caption: "As printed; written for the site's Northwind dataset, not re-run here.",
          annotations: [{ line: 3, note: "Prices **10 and 20 are both included**." }],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT company_name, country\nFROM customers\nWHERE country <> 'USA'\nORDER BY company_name\nLIMIT 5;",
          caption: "As printed; written for the site's Northwind dataset, not re-run here.",
          annotations: [{ line: 3, note: "Customers whose `country` is NULL are **not** returned: NULL `<>` 'USA' is NULL.", tone: "warning" }],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT company_name\nFROM customers\nWHERE company_name LIKE 'B%'\n   OR company_name ILIKE '_a%'\nORDER BY company_name;",
          caption: "Names starting with \"B\", and names whose second letter is \"a\". As printed; written for the site's Northwind dataset, not re-run here.",
          annotations: [
            { line: 3, note: "`B%`: capital B, then anything. Case-sensitive." },
            { line: 4, note: "`_a%`: exactly one character, then \"a\" (or \"A\", because `ILIKE`)." },
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT order_id, ship_via\nFROM orders\nWHERE ship_via IN (1, 3)\nORDER BY order_id\nLIMIT 5;",
          caption: "A list. As printed; written for the site's Northwind dataset, not re-run here.",
          annotations: [{ line: 3, note: "Same as `ship_via = 1 OR ship_via = 3`." }],
        },
        {
          type: "example",
          example: {
            title: "LIKE versus ILIKE on five names",
            lang: "sql",
            setup: "CREATE TABLE customers (company_name text);\nINSERT INTO customers VALUES ('Berglunds snabbkop'), ('blauer See'), ('Hanari Carnes'), ('Bon app'), ('Wartian Herkku');",
            code: "SELECT company_name,\n       company_name LIKE 'B%'   AS like_b,\n       company_name ILIKE 'b%'  AS ilike_b,\n       company_name LIKE '_a%'  AS second_a\nFROM customers\nORDER BY company_name;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "`LIKE 'B%'` misses `blauer See`: the pattern is case-sensitive." },
              { lines: [3, 3], md: "`ILIKE 'b%'` matches upper and lower case." },
              { lines: [4, 4], md: "`_` is exactly one character, so `_a%` means \"second letter is a\"." },
            ],
            output: {
              kind: "table",
              columns: ["company_name", "like_b", "ilike_b", "second_a"],
              rows: [
                ["Berglunds snabbkop", "true", "true", "false"],
                ["Bon app", "true", "true", "false"],
                ["Hanari Carnes", "false", "false", "true"],
                ["Wartian Herkku", "false", "false", "true"],
                ["blauer See", "false", "true", "false"],
              ],
            },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "NULL-safe, regex and row-value comparisons",
      kicker: "5",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "The printed NULL-safe count on a 4-order sample",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, employee_id int);\nINSERT INTO orders VALUES (1, 1), (2, 2), (3, NULL), (4, 3);",
            code: "SELECT COUNT(*) FILTER (WHERE employee_id <> 1)                 AS plain_not_equal,\n       COUNT(*) FILTER (WHERE employee_id IS DISTINCT FROM 1)   AS null_safe_not_equal\nFROM orders;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "Order 3 has a NULL employee: `NULL <> 1` is NULL, so it is **not counted**." },
              { lines: [2, 2], md: "`IS DISTINCT FROM` counts it: NULL is different from 1." },
            ],
            outputNote: "The query is the printed one; the four orders are a small sample, not the Northwind table.",
            output: { kind: "table", columns: ["plain_not_equal", "null_safe_not_equal"], rows: [["2", "3"]] },
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT customer_id, postal_code\nFROM customers\nWHERE postal_code ~ '^[0-9]+$'\nLIMIT 5;",
          caption: "Regular expressions (PostgreSQL): postal codes that are purely digits. As printed; written for the site's Northwind dataset, not re-run here.",
          annotations: [{ line: 3, note: "`~` is a regex match; `^` and `$` anchor the whole value." }],
        },
        {
          type: "example",
          example: {
            title: "The printed row-value query on a 5-order sample",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, customer_id text);\nINSERT INTO orders VALUES (10251, 'VICTE'), (10248, 'VINET'), (10274, 'VINET'), (10270, 'WARTH'), (10249, 'TOMSP');",
            code: "SELECT order_id, customer_id\nFROM orders\nWHERE (customer_id, order_id) > ('VINET', 0)\nORDER BY customer_id, order_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "Compares `customer_id` first; `order_id` decides only when `customer_id` equals 'VINET'." },
              { lines: [4, 5], md: "VICTE and TOMSP sort before VINET, so they fail; both VINET orders and WARTH pass." },
            ],
            outputNote: "The query is the printed one; the five orders are a small sample, not the Northwind table.",
            output: { kind: "table", columns: ["order_id", "customer_id"], rows: [["10248", "VINET"], ["10274", "VINET"], ["10270", "WARTH"]] },
          },
        },
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "Row values: left to right",
            desc: "A row-value comparison (customer_id, order_id) > ('VINET', 0) compares customer_id first. Greater passes, smaller fails. Only on equality does it go on to compare order_id with 0.",
            direction: "down",
            nodes: [
              { id: "c1", label: "customer_id vs 'VINET'", shape: "diamond" },
              { id: "pass", label: "row passes", tone: "result" },
              { id: "fail", label: "row fails", tone: "warning" },
              { id: "c2", label: "order_id vs 0", sub: "only on a tie", shape: "diamond" },
            ],
            edges: [
              { from: "c1", to: "pass", label: "greater" },
              { from: "c1", to: "fail", label: "smaller" },
              { from: "c1", to: "c2", label: "equal" },
              { from: "c2", to: "pass", label: "greater" },
              { from: "c2", to: "fail", label: "equal or smaller" },
            ],
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real use",
      kicker: "6",
      layout: "two-col",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "ILIKE, ~, ~*, !~", md: "PostgreSQL operators: case-insensitive `LIKE` and regular-expression matches." },
            { term: "IS DISTINCT FROM", md: "Standard SQL, but missing in some databases: MySQL uses `<=>`." },
            { term: "BETWEEN SYMMETRIC", md: "Accepts the bounds in **either order**." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Text order and BETWEEN SYMMETRIC",
            lang: "sql",
            code: "SELECT '10' < '9'                    AS text_compare,\n       10 < 9                         AS int_compare,\n       5 BETWEEN 10 AND 1             AS plain_between,\n       5 BETWEEN SYMMETRIC 10 AND 1   AS symmetric_between;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 2], md: "As text, '10' sorts before '9' (character by character); as integers it does not." },
              { lines: [3, 4], md: "Plain `BETWEEN 10 AND 1` is never true; `SYMMETRIC` swaps the bounds first." },
            ],
            output: {
              kind: "table",
              columns: ["text_compare", "int_compare", "plain_between", "symmetric_between"],
              rows: [["true", "false", "false", "true"]],
            },
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Price bands and date windows with `>=` / `<`.",
            "Search with `ILIKE '%term%'`.",
            "Change detection: `old_value IS DISTINCT FROM new_value`.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and performance",
      kicker: "7",
      covers: ["Common mistakes", "Performance"],
      blocks: [
        {
          type: "compare",
          left: { title: "Always NULL", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE employee_id = NULL" }] },
          right: { title: "NULL test", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE employee_id IS NULL" }] },
          verdict: "`= NULL` and `<> NULL` are always NULL, so they keep no rows.",
        },
        {
          type: "example",
          example: {
            title: "BETWEEN misses the last day of timestamps",
            lang: "sql",
            setup: "CREATE TABLE events (id int, ts timestamp);\nINSERT INTO events VALUES (1, '2025-01-01 00:00'), (2, '2025-01-31 00:00'), (3, '2025-01-31 18:30'), (4, '2025-02-01 00:00');",
            code: "SELECT COUNT(*) FILTER (WHERE ts BETWEEN '2025-01-01' AND '2025-01-31')  AS between_count,\n       COUNT(*) FILTER (WHERE ts >= '2025-01-01' AND ts < '2025-02-01')  AS half_open_count\nFROM events;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "`'2025-01-31'` means midnight, so the 18:30 event on the 31st is missed." },
              { lines: [2, 2], md: "The half-open range `>= start AND < next start` keeps the whole month and nothing after it." },
            ],
            output: { kind: "table", columns: ["between_count", "half_open_count"], rows: [["2", "3"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "`BETWEEN` is inclusive on both ends: it double-counts at shared boundaries.",
            "`NOT IN (subquery)` returns nothing if the subquery yields a NULL.",
            "`LIKE` is case-sensitive in PostgreSQL.",
            "Numbers stored as text: `'10' < '9'` is true.",
          ],
        },
        {
          type: "comparison",
          title: "Which predicates can use a B-tree index",
          rowHeader: "Predicate",
          columns: [{ title: "B-tree index?" }, { title: "Note" }],
          rows: [
            { label: "`col = x`, `col < x`, ranges", cells: ["yes", "on a **bare** column"], verdict: "good" },
            { label: "`LIKE 'abc%'`", cells: ["yes, with care", "needs `text_pattern_ops` or the C collation"], verdict: "neutral" },
            { label: "`LIKE '%abc'`", cells: ["no", "consider `pg_trgm`"], verdict: "bad" },
            { label: "`LOWER(col) = ...`", cells: ["only an expression index", "index `LOWER(col)` itself"], verdict: "neutral" },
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
        "Is BETWEEN inclusive?",
        "What does NULL = NULL return?",
        "How do you do a case-insensitive match in PostgreSQL?",
        "What is IS DISTINCT FROM used for?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Is BETWEEN inclusive?", md: "Yes, on **both ends**. `x BETWEEN 1 AND 5` equals `x >= 1 AND x <= 5`." },
            { title: "What does NULL = NULL return?", md: "**NULL**, not TRUE. Use `IS NULL` or `IS NOT DISTINCT FROM`." },
            { title: "Case-insensitive match in PostgreSQL?", md: "`ILIKE`, `LOWER(col) = LOWER(value)`, or the `citext` type." },
            {
              title: "What is IS DISTINCT FROM used for?",
              md: "Comparing values where NULL should act as a **normal value**, such as detecting changed columns.",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Comparisons with NULL return NULL.",
    "`BETWEEN` is inclusive; prefer `>= low AND < high` for dates.",
    "`LIKE` is case-sensitive; `ILIKE` is not (PostgreSQL).",
    "`%` matches any string, `_` exactly one character.",
    "`IS DISTINCT FROM` is the NULL-safe `<>`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
