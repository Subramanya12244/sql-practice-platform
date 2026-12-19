import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data: Northwind rows with their real values (frontend/public/data/northwind.sql), fewer columns and rows. */
const NW = `CREATE TABLE employees (employee_id integer PRIMARY KEY, last_name text NOT NULL, first_name text NOT NULL);
CREATE TABLE customers (customer_id varchar(10) PRIMARY KEY, company_name text NOT NULL, contact_name text,
  city text, region text, postal_code text);
CREATE TABLE categories (category_id integer PRIMARY KEY, category_name text NOT NULL);
CREATE TABLE products (product_id integer PRIMARY KEY, product_name text NOT NULL, category_id integer REFERENCES categories);
INSERT INTO employees VALUES (1, 'Davolio', 'Nancy'), (2, 'Fuller', 'Andrew'), (3, 'Leverling', 'Janet'),
  (4, 'Peacock', 'Margaret'), (5, 'Buchanan', 'Steven');
INSERT INTO customers VALUES
  ('ALFKI', 'Alfreds Futterkiste', 'Maria Anders', 'Berlin', NULL, '12209'),
  ('ANATR', 'Ana Trujillo Emparedados y helados', 'Ana Trujillo', 'México D.F.', NULL, '05021'),
  ('AROUT', 'Around the Horn', 'Thomas Hardy', 'London', NULL, 'WA1 1DP'),
  ('BERGS', 'Berglunds snabbköp', 'Christina Berglund', 'Luleå', NULL, 'S-958 22'),
  ('BONAP', 'Bon app''', 'Laurence Lebihan', 'Marseille', NULL, '13008'),
  ('GREAL', 'Great Lakes Food Market', 'Howard Snyder', 'Eugene', 'OR', '97403'),
  ('WHITC', 'White Clover Markets', 'Karl Jablonski', 'Seattle', 'WA', '98128');
INSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (3, 'Confections'), (7, 'Produce');
INSERT INTO products VALUES (1, 'Chai', 1), (2, 'Chang', 1), (3, 'Aniseed Syrup', 2),
  (4, 'Chef Anton''s Cajun Seasoning', 2), (7, 'Uncle Bob''s Organic Dried Pears', 7), (14, 'Tofu', 7),
  (20, 'Sir Rodney''s Marmalade', 3), (21, 'Sir Rodney''s Scones', 3), (39, 'Chartreuse verte', 1);`;

/** Handwritten counterpart of content/notes/advanced-sql/string-functions.md (/notes/string-functions). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:string-functions",
  sourceHash: "3c9078f809cf",
  title: "String functions: build, match, split, clean",
  summary: "PostgreSQL's text toolkit: concatenation and its NULL trap (|| vs CONCAT), case and length, 1-based slicing, LIKE, ILIKE and regex matching, SPLIT_PART, REGEXP_REPLACE for cleaning, STRING_AGG for lists, and which patterns an index can serve.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX3", notes: ["lead: fixed HTS1 [minor] walkthrough line 2 now says LIMIT 3 without ORDER BY returns any three rows (reviewer's exact text). Please re-check.", 
    "Content: changes requested, 1 [minor] defect. Everything else verified: all 9 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; sample rows use real Northwind values (contact names, postal codes, regions OR/WA); `LENGTH('Luleå')` 5 vs `OCTET_LENGTH` 6, `SPLIT_PART(..., 3)` = '' and the LIKE/ILIKE/_ cases match the runs; the 'split a contact name' walkthrough labels its unordered `LIMIT 5`; gate handwrittenNotes -t note:string-functions passed (all PGlite outputs re-run); walkthrough and annotation line refs counted.",
    "1. [minor] section `advanced-examples` / example 'NULL behaviour: || vs CONCAT_WS', walkthrough line 2 (string-functions.ts:316) | '`region` is NULL for these customers, so the **whole** label is lost.' | '`region` is NULL for these customers, so the **whole** label is lost. `LIMIT 3` without `ORDER BY` returns any three rows; these are the ones PGlite returned.' The printed query has no ORDER BY, so which rows (and their order) come back is not guaranteed; the note labels this on the 'split' example but not here.",
    "Visual: passed. Diagram spec read: 'One space splits the name' positions (space at 6, 1 to 5, 7 to end) match the run and the printed ruler. Static: 0 broken/long/crowded. PDF (re-run): 16 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so pixel-level rendering is unverified.",
    "HX3 re-check: content passed. Diff vs pre-fix copy shows only the fix lines and the review block changed. walkthrough line 2 carries the LIMIT 3 without ORDER BY caveat (exact text). qa/tn/sql-note-01-fix-static.json and -fix-pdf.json clean (0 broken/long/crowded; 0 missing/outOfPage/overlaps/blank); DOM unchanged by text-only edits (qa/tn/sql-note-01-visual-*.json bad []). Gate handwrittenNotes.test.ts -t note:(indexes|primary-foreign-keys|string-functions|temporary-tables): 100 passed.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: tidy text inside the query",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "String functions", md: "Functions and operators over `text`/`varchar`. Real data has messy names, codes and free text; string functions **build labels, match patterns, split fields and clean values** directly in SQL." },
        {
          type: "mindmap",
          center: "text toolkit",
          branches: [
            { label: "concatenate", tone: "definition", children: ["||", "CONCAT"] },
            { label: "case", children: ["UPPER", "LOWER", "INITCAP"] },
            { label: "length", children: ["LENGTH"] },
            { label: "slice", children: ["LEFT", "RIGHT", "SUBSTRING"] },
            { label: "search", tone: "result", children: ["POSITION", "LIKE", "ILIKE", "~"] },
            { label: "split", children: ["SPLIT_PART", "string_to_array"] },
            { label: "clean", tone: "warning", children: ["TRIM", "REPLACE", "REGEXP_REPLACE"] },
            { label: "aggregate", tone: "advanced", children: ["STRING_AGG"] },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "**Display columns**: full names, initials, \"City, Country\".",
            "**Filters**: names starting with or containing something.",
            "**Data cleaning** before joining or de-duplicating.",
            "Interviews often test **NULL behaviour of `||` vs `CONCAT`**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: five rules",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "compare",
          left: { title: "a || b", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "'Maria' || NULL" }, { type: "prose", md: "**NULL** if either side is NULL." }] },
          right: { title: "CONCAT(a, b)", tone: "result", blocks: [{ type: "code", lang: "sql", code: "CONCAT('Maria', NULL)" }, { type: "prose", md: "`'Maria'`: NULL is treated as an empty string." }] },
        },
        {
          type: "bullets", style: "arrow",
          items: [
            "`LIKE` is **case-sensitive**; `%` matches any run of characters, `_` **exactly one**.",
            "`SUBSTRING(s FROM start FOR len)` is **1-based**.",
            "`SPLIT_PART(s, delim, n)` returns the nth piece, or `''` if missing.",
            "`STRING_AGG(expr, sep ORDER BY ...)` concatenates values in a group.",
          ],
        },
        {
          type: "example",
          example: {
            title: "LIKE, ILIKE, % and _",
            lang: "sql",
            code: `SELECT 'Chai' LIKE 'chai%'  AS like_lower,
       'Chai' ILIKE 'chai%' AS ilike_lower,
       'Chai' LIKE 'Ch_i'   AS one_char,
       'Chai' LIKE 'C_i'    AS too_short;`,
            run: "pglite",
            output: { kind: "table", columns: ["like_lower", "ilike_lower", "one_char", "too_short"], rows: [["false", "true", "true", "false"]] },
            walkthrough: [
              { lines: [1, 2], md: "`LIKE` cares about case; `ILIKE` does not." },
              { lines: [3, 4], md: "Each `_` stands for exactly one character: `C_i` cannot match four letters." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "3",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: `first_name || ' ' || last_name
CONCAT(a, ' ', b)               CONCAT_WS(', ', a, b, c)
UPPER(s)  LOWER(s)  INITCAP(s)  LENGTH(s)
LEFT(s, n)  RIGHT(s, n)  SUBSTRING(s FROM i FOR n)
POSITION(' ' IN s)  SPLIT_PART(s, ' ', 2)
TRIM(s)  REPLACE(s, 'a', 'b')  REGEXP_REPLACE(s, pattern, repl, 'g')
s LIKE 'A%'   s ILIKE '%market%'   s ~ '^[0-9]+$'
STRING_AGG(col, ', ' ORDER BY col)`,
          caption: "As printed: a cheat list of expressions, one family per line.",
          annotations: [
            { line: 2, note: "`CONCAT_WS`: **w**ith **s**eparator, first argument." },
            { line: 4, note: "Positions count from 1." },
            { line: 6, note: "`'g'`: replace **every** match, not only the first." },
            { line: 7, note: "`~`: POSIX regular expression match.", tone: "definition" },
          ],
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple examples: names and patterns",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Full name and initials",
            lang: "sql",
            setup: NW,
            code: `SELECT first_name || ' ' || last_name           AS full_name,
       LEFT(first_name, 1) || LEFT(last_name, 1) AS initials,
       UPPER(last_name)                          AS last_upper
FROM employees
ORDER BY last_name;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["full_name", "initials", "last_upper"],
              rows: [["Steven Buchanan", "SB", "BUCHANAN"], ["Nancy Davolio", "ND", "DAVOLIO"], ["Andrew Fuller", "AF", "FULLER"], ["Janet Leverling", "JL", "LEVERLING"], ["Margaret Peacock", "MP", "PEACOCK"]],
            },
            walkthrough: [
              { lines: [1, 1], md: "Glue three strings with `||`. Both names are `NOT NULL`, so no NULL trap here." },
              { lines: [2, 2], md: "First letter of each name." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Pattern matching with ILIKE and LIKE",
            lang: "sql",
            setup: NW,
            code: `SELECT customer_id, company_name
FROM customers
WHERE company_name ILIKE '%market%'
   OR company_name LIKE 'B_r%';`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "company_name"], rows: [["BERGS", "Berglunds snabbköp"], ["GREAL", "Great Lakes Food Market"], ["WHITC", "White Clover Markets"]] },
            walkthrough: [
              { lines: [3, 3], md: "`ILIKE` (PostgreSQL-only): `Market` and `Markets` match `%market%` regardless of case." },
              { lines: [4, 4], md: "`B`, any one character, `r`, anything: **Ber**glunds." },
            ],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: split and measure",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Split a contact name",
            lang: "sql",
            setup: NW,
            code: `SELECT contact_name,
       SPLIT_PART(contact_name, ' ', 1) AS first_word,
       SUBSTRING(contact_name FROM POSITION(' ' IN contact_name) + 1) AS rest
FROM customers
WHERE POSITION(' ' IN contact_name) > 0
LIMIT 5;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["contact_name", "first_word", "rest"],
              rows: [["Maria Anders", "Maria", "Anders"], ["Ana Trujillo", "Ana", "Trujillo"], ["Thomas Hardy", "Thomas", "Hardy"], ["Christina Berglund", "Christina", "Berglund"], ["Laurence Lebihan", "Laurence", "Lebihan"]],
            },
            walkthrough: [
              { lines: [2, 2], md: "First piece before the first space." },
              { lines: [3, 3], md: "Everything **after** the first space: start one past its position." },
              { lines: [5, 5], md: "Skip names without a space. `LIMIT` without `ORDER BY`: any five rows." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Longest product names",
            lang: "sql",
            setup: NW,
            code: `SELECT product_name, LENGTH(product_name) AS len
FROM products
ORDER BY len DESC, product_name
LIMIT 5;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["product_name", "len"],
              rows: [["Uncle Bob's Organic Dried Pears", "31"], ["Chef Anton's Cajun Seasoning", "28"], ["Sir Rodney's Marmalade", "22"], ["Sir Rodney's Scones", "19"], ["Chartreuse verte", "16"]],
            },
            walkthrough: [{ lines: [3, 3], md: "Sort by the alias; the name breaks ties." }],
          },
        },
      ],
    },
    {
      id: "advanced-examples",
      heading: "Advanced: lists, regex, NULLs",
      kicker: "6",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Product list per category",
            lang: "sql",
            setup: NW,
            code: `SELECT c.category_name,
       COUNT(*) AS products,
       STRING_AGG(p.product_name, ', ' ORDER BY p.product_name) AS product_list
FROM categories c
JOIN products p ON p.category_id = c.category_id
GROUP BY c.category_name
ORDER BY c.category_name;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["category_name", "products", "product_list"],
              rows: [
                ["Beverages", "3", "Chai, Chang, Chartreuse verte"],
                ["Condiments", "2", "Aniseed Syrup, Chef Anton's Cajun Seasoning"],
                ["Confections", "2", "Sir Rodney's Marmalade, Sir Rodney's Scones"],
                ["Produce", "2", "Tofu, Uncle Bob's Organic Dried Pears"],
              ],
            },
            walkthrough: [{ lines: [3, 3], md: "One string per group; `ORDER BY` **inside** the aggregate fixes the list order." }],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["category_name", "product_name"], rows: [["Beverages", "Chai"], ["Beverages", "Chang"], ["Beverages", "Chartreuse verte"]] }],
          op: "GROUP BY + STRING_AGG(..., ', ' ORDER BY ...)",
          opLang: "sql",
          output: { type: "table", columns: ["category_name", "product_list"], rows: [["Beverages", "Chai, Chang, Chartreuse verte"]] },
          caption: "Three rows in, one string out (the Beverages group from the run above).",
        },
        {
          type: "example",
          example: {
            title: "Validate and clean postal codes",
            lang: "sql",
            setup: NW,
            code: `SELECT customer_id, postal_code,
       postal_code ~ '^[0-9]+$'                   AS digits_only,
       REGEXP_REPLACE(postal_code, '[^0-9A-Za-z]', '', 'g') AS cleaned
FROM customers
WHERE postal_code IS NOT NULL
ORDER BY digits_only, customer_id
LIMIT 8;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["customer_id", "postal_code", "digits_only", "cleaned"],
              rows: [["AROUT", "WA1 1DP", "false", "WA11DP"], ["BERGS", "S-958 22", "false", "S95822"], ["ALFKI", "12209", "true", "12209"], ["ANATR", "05021", "true", "05021"], ["BONAP", "13008", "true", "13008"], ["GREAL", "97403", "true", "97403"], ["WHITC", "98128", "true", "98128"]],
            },
            walkthrough: [
              { lines: [2, 2], md: "`^` start, `[0-9]+` one or more digits, `$` end: the **whole** value is digits." },
              { lines: [3, 3], md: "Delete every character that is not a letter or digit (`'g'` = all matches)." },
              { lines: [6, 6], md: "`false` sorts before `true`: the codes that need attention come first." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "NULL behaviour: || vs CONCAT_WS",
            lang: "sql",
            setup: NW,
            code: `SELECT customer_id,
       city || ', ' || region        AS with_pipes,
       CONCAT_WS(', ', city, region) AS with_concat_ws
FROM customers
LIMIT 3;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "with_pipes", "with_concat_ws"], rows: [["ALFKI", null, "Berlin"], ["ANATR", null, "México D.F."], ["AROUT", null, "London"]] },
            walkthrough: [
              { lines: [2, 2], md: "`region` is NULL for these customers, so the **whole** label is lost. `LIMIT 3` without `ORDER BY` returns any three rows; these are the ones PGlite returned." },
              { lines: [3, 3], md: "`CONCAT_WS` skips the NULL **and its separator**: no dangling comma." },
            ],
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world scenarios and PostgreSQL specifics",
      kicker: "7",
      layout: "two-col",
      covers: ["Real-world scenarios", "PostgreSQL specifics"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "Building **mailing labels** or display names.",
            "**Normalising** emails/codes (`LOWER(TRIM(email))`) before de-duplication.",
            "**Parsing delimited fields** from legacy imports.",
            "**Comma-separated lists** in reports with `STRING_AGG`.",
          ],
        },
        {
          type: "comparison",
          title: "Concatenation by engine",
          rowHeader: "Engine",
          columns: [{ title: "Concatenate with" }, { title: "List aggregate" }],
          rows: [
            { label: "PostgreSQL", cells: ["`||`, `CONCAT`", "`STRING_AGG`"] },
            { label: "Standard SQL", cells: ["`||`", "`LISTAGG`"] },
            { label: "MySQL", cells: ["`CONCAT` (its `||` is logical OR by default)", "not covered by the source"] },
            { label: "SQL Server", cells: ["`+`", "`STRING_AGG`"] },
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "`ILIKE`, `~`, `~*`, `SPLIT_PART`, `STRING_AGG` and `REGEXP_*` are **PostgreSQL**. Standard SQL has `LIKE`, `SUBSTRING`, `POSITION`, `TRIM`, `||` and `LISTAGG`.",
            "`LENGTH` counts **characters**; `OCTET_LENGTH` counts **bytes**.",
            "Comparisons and `ORDER BY` follow the database **collation**.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Characters vs bytes",
            lang: "sql",
            code: `SELECT LENGTH('Luleå') AS chars, OCTET_LENGTH('Luleå') AS bytes;`,
            run: "pglite",
            output: { kind: "table", columns: ["chars", "bytes"], rows: [["5", "6"]] },
            walkthrough: [{ lines: [1, 1], md: "`å` is one character but two bytes in UTF-8." }],
          },
        },
      ],
    },
    {
      id: "visual",
      heading: "Visual: taking 'Maria Anders' apart",
      kicker: "8",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "code", lang: "text",
          code: `contact_name = 'Maria Anders'
               123456789012
POSITION(' ' IN ..)          -> 6
LEFT(.., 5)                  -> 'Maria'
SUBSTRING(.. FROM 7)         -> 'Anders'
SPLIT_PART(.., ' ', 2)       -> 'Anders'
'Maria' || NULL              -> NULL
CONCAT('Maria', NULL)        -> 'Maria'`,
          caption: "As printed. The digit row under the name is a 1-based position ruler.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One space splits the name",
            desc: "In 'Maria Anders' the space is at position 6. LEFT with 5 characters gives Maria, the part before the space. SUBSTRING from position 7 gives Anders, the part after. SPLIT_PART on a space, piece 2, also gives Anders.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "s", label: "'Maria Anders'", sub: "12 characters", shape: "pill", tone: "definition" },
              { id: "p", label: "space at 6", sub: "POSITION(' ' IN s)" },
              { id: "l", label: "'Maria'", sub: "LEFT(s, 5)", tone: "result" },
              { id: "r", label: "'Anders'", sub: "SUBSTRING(s FROM 7)", tone: "result" },
            ],
            edges: [
              { from: "s", to: "p" },
              { from: "p", to: "l", label: "before: 1 to 5" },
              { from: "p", to: "r", label: "after: 7 to end" },
            ],
            caption: "Values from the run below.",
          },
        },
        {
          type: "example",
          example: {
            title: "Every line of the visual, executed",
            lang: "sql",
            code: `WITH t AS (SELECT 'Maria Anders'::text AS contact_name)
SELECT POSITION(' ' IN contact_name)          AS pos,
       LEFT(contact_name, 5)                  AS left_5,
       SUBSTRING(contact_name FROM 7)         AS from_7,
       SPLIT_PART(contact_name, ' ', 2)       AS part_2,
       SPLIT_PART(contact_name, ' ', 3)       AS part_3,
       'Maria' || NULL                        AS pipes_null,
       CONCAT('Maria', NULL)                  AS concat_null
FROM t;`,
            run: "pglite",
            output: { kind: "table", columns: ["pos", "left_5", "from_7", "part_2", "part_3", "pipes_null", "concat_null"], rows: [["6", "Maria", "Anders", "Anders", "", null, "Maria"]] },
            walkthrough: [
              { lines: [6, 6], md: "There is no third piece: `SPLIT_PART` returns an empty string, not NULL." },
              { lines: [7, 8], md: "`||` with NULL gives NULL; `CONCAT` ignores it." },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "9",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Expecting `LIKE` to be **case-insensitive** (it is in MySQL's default collation, not in PostgreSQL).",
            "Losing whole values because **one part of `||` is NULL**.",
            "**Off-by-one** with 1-based `SUBSTRING`.",
            "Forgetting `ORDER BY` inside `STRING_AGG`, so the **list order is arbitrary**.",
            "`LIKE '%x%'` on a huge table and expecting an index to help.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance: which patterns an index can serve",
      kicker: "10",
      covers: ["Performance"],
      blocks: [
        {
          type: "comparison",
          rowHeader: "Filter",
          columns: [{ title: "Index that helps" }],
          rows: [
            { label: "`LIKE 'abc%'` (prefix)", cells: ["B-tree, but only with the `C` collation or a `text_pattern_ops` index"], verdict: "good" },
            { label: "`LIKE '%abc%'` (leading wildcard)", cells: ["a **trigram** index (`pg_trgm` extension, GIN)"], verdict: "neutral" },
            { label: "`WHERE LOWER(email) = ...`", cells: ["an **expression index** on `LOWER(email)`"], verdict: "good" },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "11",
      covers: [
        "Interview questions",
        "What is the difference between `||` and `CONCAT`?",
        "How do you do a case-insensitive search?",
        "How do you turn rows into a comma-separated list?",
        "How do you extract the last name from \"First Last\"?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What is the difference between || and CONCAT?", md: "`||` returns NULL if **any** operand is NULL. `CONCAT` skips NULLs. `CONCAT_WS` also skips NULLs **and their separators**." },
            { title: "How do you do a case-insensitive search?", md: "In PostgreSQL, `ILIKE` or `LOWER(col) LIKE LOWER(pattern)`. The second is **portable** and can use an expression index." },
            { title: "How do you turn rows into a comma-separated list?", md: "`STRING_AGG(col, ', ' ORDER BY col)` with `GROUP BY`. Standard SQL calls it `LISTAGG`." },
            { title: "How do you extract the last name from \"First Last\"?", md: "`SPLIT_PART(name, ' ', 2)`, or `SUBSTRING(name FROM POSITION(' ' IN name) + 1)` to keep **everything after the first space**." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`||` propagates NULL; `CONCAT`/`CONCAT_WS` do not.",
    "`LIKE` case-sensitive; `ILIKE` is PostgreSQL's case-insensitive version.",
    "`%` any length, `_` one character.",
    "Strings are 1-based.",
    "`STRING_AGG(x, sep ORDER BY ...)` for lists.",
    "Leading `%` defeats B-tree indexes.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
