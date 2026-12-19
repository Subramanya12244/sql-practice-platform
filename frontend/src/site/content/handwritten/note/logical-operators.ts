import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/fundamentals/logical-operators.md (/notes/logical-operators). Converter TS3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:logical-operators",
  sourceHash: "cc3450d76876",
  title: "AND, OR, NOT and three-valued logic",
  summary: "How AND, OR and NOT combine conditions, why NOT binds tightest and OR loosest, how NULL makes SQL logic three-valued, and how IS TRUE / IS NOT TRUE and CASE give definite, safe answers.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS3", notes: ["Content: passed. Side-by-side read of the 161-line source; all 7 printed fences verbatim. Converter's correction verified: the printed claim (\"without them, every discontinued product regardless of price\") is wrong; on the full northwind.sql the unparenthesised WHERE returns 13 rows including all 12 category-1 products, the parenthesised one 11, so the caption plus the with/without example (gate-checked) correct it, as SOURCE rule 7 requires. Both NW tables re-run by me: late 8, not_late 77, unknown 15, total 100; not_late_or_unknown 92, as shown. Truth table, IS TRUE/IS UNKNOWN and CASE examples gate-checked. Precedence tree a OR (b AND c) and the NOT-does-not-rescue-NULL flow are correct. Annotations (syntax line 4; advanced lines 1-3) match. Definition, How it works (no short-circuit guarantee), PostgreSQL specifics, 4 Common mistakes, Performance and 4 interview answers present.","Visual: passed. Text evidence only: static JSON (2 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (8 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Limitation: SVG label wrapping is not screenshot-confirmed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: TRUE, FALSE and unknown",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters", "Visual explanation"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "a AND b", md: "True only when **both** are true." },
            { term: "a OR b", md: "True when **at least one** is true." },
            { term: "NOT a", md: "Inverts true and false; `NOT NULL` **stays NULL**.", tone: "warning" },
          ],
        },
        {
          type: "callout",
          tone: "definition",
          title: "Three-valued logic",
          md: "SQL uses TRUE, FALSE and **NULL (unknown)**. A missing pair of parentheses changes the answer without any error, and interviewers like `NOT IN` and NULL truth-table questions.",
        },
        {
          type: "example",
          example: {
            title: "The printed truth table, re-run",
            lang: "sql",
            setup: "CREATE TABLE tv (id int, a boolean, b boolean);\nINSERT INTO tv VALUES (1, true, true), (2, true, false), (3, true, NULL), (4, false, NULL), (5, NULL, NULL);",
            code: "SELECT a, b,\n       a AND b AS a_and_b,\n       a OR b  AS a_or_b,\n       NOT a   AS not_a\nFROM tv\nORDER BY id;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "`true AND NULL` is NULL, but `false AND NULL` is **false**: one false side settles AND." },
              { lines: [3, 3], md: "`true OR NULL` is **true**: one true side settles OR. `false OR NULL` stays NULL." },
              { lines: [4, 4], md: "`NOT NULL` is NULL." },
            ],
            output: {
              kind: "table",
              columns: ["a", "b", "a_and_b", "a_or_b", "not_a"],
              rows: [
                ["true", "true", "true", "true", "false"],
                ["true", "false", "false", "true", "false"],
                ["true", null, null, "true", "false"],
                ["false", null, "false", null, "true"],
                [null, null, null, null, null],
              ],
            },
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and simple combinations",
      kicker: "2",
      layout: "two-col",
      covers: ["Syntax", "Simple examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "WHERE cond1 AND cond2\nWHERE cond1 OR cond2\nWHERE NOT cond\nWHERE (cond1 OR cond2) AND cond3",
          caption: "As printed.",
          annotations: [{ line: 4, note: "Parentheses make mixed AND/OR explicit.", tone: "result" }],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name, unit_price, units_in_stock\nFROM products\nWHERE unit_price > 30 AND units_in_stock > 0\nORDER BY unit_price DESC;",
          caption: "Both conditions must hold. As printed.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT company_name, country\nFROM customers\nWHERE country = 'UK' OR country = 'Ireland'\nORDER BY country, company_name;",
          caption: "Either country. As printed.",
          annotations: [{ line: 3, note: "Same as `country IN ('UK', 'Ireland')`." }],
        },
      ],
    },
    {
      id: "precedence",
      heading: "How it works: NOT, then AND, then OR",
      kicker: "3",
      layout: "wide",
      covers: ["How it works", "Intermediate examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "a OR b AND c parses as a OR (b AND c)",
            desc: "Precedence: NOT binds tightest, then AND, then OR. In a OR b AND c, AND groups b with c first, and OR joins a with that result.",
            direction: "down",
            nodes: [
              { id: "or", label: "OR", sub: "binds loosest", tone: "warning", shape: "pill" },
              { id: "a", label: "a" },
              { id: "and", label: "AND", sub: "binds before OR", tone: "definition", shape: "pill" },
              { id: "b", label: "b" },
              { id: "c", label: "c" },
            ],
            edges: [{ from: "or", to: "a" }, { from: "or", to: "and" }, { from: "and", to: "b" }, { from: "and", to: "c" }],
            caption: "PostgreSQL does **not** guarantee left-to-right short-circuit evaluation; use `CASE` when order must avoid an error.",
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name, unit_price, discontinued\nFROM products\nWHERE (category_id = 1 OR discontinued)\n  AND unit_price < 20\nORDER BY product_name;",
          caption: "Parentheses matter. As printed. The printed note says that without them the query would return every discontinued product regardless of price; re-running it shows the opposite reading: see the next example.",
          annotations: [{ line: 3, note: "The parentheses make OR run **before** AND.", tone: "result" }],
        },
        {
          type: "example",
          example: {
            title: "With and without the parentheses",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, category_id int, discontinued boolean, unit_price numeric(10,2));\nINSERT INTO products VALUES\n  ('Chai', 1, false, 18.00), ('Cote de Blaye', 1, false, 263.50), ('Guarana', 1, true, 4.50),\n  ('Alice Mutton', 6, true, 39.00), ('Mishi Kobe Niku', 6, true, 97.00), ('Aniseed Syrup', 2, false, 10.00);",
            code: "SELECT product_name,\n       (category_id = 1 OR discontinued) AND unit_price < 20 AS with_parens,\n       category_id = 1 OR discontinued AND unit_price < 20   AS without_parens\nFROM products\nORDER BY product_name;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "As printed: category 1 or discontinued, **and** cheaper than 20. Only Chai and Guarana pass." },
              {
                lines: [3, 3],
                md: "Without parentheses it means `category_id = 1 OR (discontinued AND unit_price < 20)`: **every category-1 product regardless of price** (Cote de Blaye at 263.50), while expensive discontinued products stay out.",
              },
            ],
            output: {
              kind: "table",
              columns: ["product_name", "with_parens", "without_parens"],
              rows: [
                ["Alice Mutton", "false", "false"],
                ["Aniseed Syrup", "false", "false"],
                ["Chai", "true", "true"],
                ["Cote de Blaye", "false", "true"],
                ["Guarana", "true", "true"],
                ["Mishi Kobe Niku", "false", "false"],
              ],
            },
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT product_name\nFROM products\nWHERE NOT discontinued\n  AND product_name NOT LIKE 'C%'\nORDER BY product_name\nLIMIT 5;",
          caption: "`NOT` with booleans and patterns. As printed.",
          annotations: [{ line: 3, note: "A boolean column can be negated directly." }, { line: 4, note: "`NOT LIKE`: names not starting with C." }],
        },
      ],
    },
    {
      id: "three-valued",
      heading: "Three-valued logic in action",
      kicker: "4",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "NOT does not rescue NULL",
            desc: "For an unshipped order, shipped_date is NULL, so shipped_date > required_date is NULL. NOT of NULL is still NULL, so WHERE drops the row under both the condition and its negation. IS NOT TRUE turns NULL into TRUE.",
            direction: "right",
            nodes: [
              { id: "row", label: "unshipped order", sub: "shipped_date NULL" },
              { id: "cond", label: "shipped > required", sub: "gives NULL", shape: "diamond" },
              { id: "not", label: "NOT (...)", sub: "still NULL", tone: "warning" },
              { id: "isnt", label: "(...) IS NOT TRUE", sub: "gives TRUE", tone: "result" },
            ],
            edges: [{ from: "row", to: "cond" }, { from: "cond", to: "not", label: "dropped" }, { from: "cond", to: "isnt", label: "kept" }],
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT COUNT(*) FILTER (WHERE shipped_date > required_date)        AS late,\n       COUNT(*) FILTER (WHERE NOT (shipped_date > required_date))  AS not_late,\n       COUNT(*) FILTER (WHERE shipped_date IS NULL)                AS unknown,\n       COUNT(*)                                                    AS total\nFROM orders;",
          caption: "As printed: neither the condition nor its `NOT` keeps unshipped orders.",
          annotations: [
            { line: 1, note: "Late: TRUE only for shipped, late orders." },
            { line: 2, note: "`NOT` of NULL is NULL: unshipped orders are **not** counted here either.", tone: "warning" },
            { line: 3, note: "The unknown rows, counted separately." },
          ],
        },
        {
          type: "table",
          caption: "Re-run in PGlite on the site's Northwind data: late + not_late + unknown = total.",
          columns: ["late", "not_late", "unknown", "total"],
          rows: [["8", "77", "15", "100"]],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT COUNT(*) AS not_late_or_unknown\nFROM orders\nWHERE (shipped_date > required_date) IS NOT TRUE;",
          caption: "`IS NOT TRUE` turns NULL into a definite answer. As printed.",
        },
        {
          type: "table",
          caption: "Re-run in PGlite on the site's Northwind data: the not-late and the unknown orders together.",
          columns: ["not_late_or_unknown"],
          rows: [["92"]],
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
            title: "IS TRUE, IS NOT TRUE and IS UNKNOWN never return NULL",
            lang: "sql",
            code: "SELECT NULL::boolean IS TRUE      AS is_true,\n       NULL::boolean IS NOT TRUE  AS is_not_true,\n       NULL::boolean IS UNKNOWN   AS is_unknown,\n       NOT NULL::boolean          AS plain_not;",
            run: "pglite",
            walkthrough: [{ lines: [1, 3], md: "The `IS` forms always answer true or false." }, { lines: [4, 4], md: "Plain `NOT` of NULL stays NULL." }],
            output: { kind: "table", columns: ["is_true", "is_not_true", "is_unknown", "plain_not"], rows: [["false", "true", "true", null]] },
          },
        },
        {
          type: "example",
          example: {
            title: "CASE fixes the evaluation order",
            lang: "sql",
            setup: "CREATE TABLE ratios (id int, n int, d int);\nINSERT INTO ratios VALUES (1, 10, 2), (2, 7, 0);",
            code: "SELECT id,\n       CASE WHEN d = 0 THEN NULL ELSE n / d END AS safe_ratio\nFROM ratios\nORDER BY id;",
            run: "pglite",
            walkthrough: [
              {
                lines: [2, 2],
                md: "`CASE` checks `d = 0` **before** dividing. `WHERE d <> 0 AND n / d > 1` gives no such promise, because the planner may evaluate either side first.",
              },
            ],
            output: { kind: "table", columns: ["id", "safe_ratio"], rows: [["1", "5"], ["2", null]] },
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Boolean columns used directly: `WHERE discontinued`, `WHERE NOT discontinued`.",
            "Combining user filters: `status = ... AND region IN ...`.",
            "Exclusion rules: \"active and (VIP or recent buyer)\".",
            "Data-quality checks that count unknowns separately.",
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
            "`a OR b AND c` read as `(a OR b) AND c`.",
            "Expecting `NOT (x > y)` to return rows where x or y is NULL.",
            "`NOT IN` with a NULL in the list returns no rows.",
          ],
        },
        {
          type: "compare",
          left: {
            title: "Long OR chain",
            tone: "warning",
            blocks: [{ type: "code", lang: "sql", code: "WHERE country = 'UK' OR country = 'Ireland' OR country = 'France'" }],
          },
          right: { title: "Clearer", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE country IN ('UK', 'Ireland', 'France')" }] },
          verdict: "Same rows; `IN (...)` is easier to read for one column.",
        },
        {
          type: "callout",
          tone: "advanced",
          title: "Performance",
          md: "`AND` conditions can each use an index, or be combined by bitmap scans. `OR` across **different columns** can prevent a single index scan; PostgreSQL may use a **BitmapOr**, or a `UNION` rewrite can be faster.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the precedence of AND, OR and NOT?",
        "What is TRUE AND NULL? TRUE OR NULL?",
        "Why can NOT (condition) miss rows?",
        "Does PostgreSQL short-circuit AND/OR?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Precedence of AND, OR and NOT?", md: "`NOT` first, then `AND`, then `OR`. Use parentheses to be explicit." },
            { title: "TRUE AND NULL? TRUE OR NULL?", md: "`TRUE AND NULL` is **NULL**. `TRUE OR NULL` is **TRUE**." },
            { title: "Why can NOT (condition) miss rows?", md: "When the condition is NULL, `NOT NULL` is still NULL, so `WHERE` discards the row." },
            {
              title: "Does PostgreSQL short-circuit?",
              md: "Not reliably. Use `CASE` when evaluation order matters, for example to avoid division by zero.",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Precedence: NOT, AND, OR.",
    "Always parenthesise mixed AND/OR.",
    "Three-valued logic: NULL is \"unknown\".",
    "`NOT NULL` is NULL, so negations skip NULL rows.",
    "`IS TRUE` / `IS NOT TRUE` remove the unknown case.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
