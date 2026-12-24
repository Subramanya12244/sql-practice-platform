import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d047.md (Daily day 47). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d047",
  sourceHash: "71f6edf92c71",
  title: "Day 47: Set operators: UNION, UNION ALL, INTERSECT, EXCEPT",
  summary: "Set operators stack the rows of two whole queries instead of matching columns: UNION keeps distinct rows from either, UNION ALL keeps every row and is faster, INTERSECT keeps the distinct rows in both, and EXCEPT keeps the distinct rows of the first that are not in the second (order matters); the queries need the same number of columns with compatible types matched by position, names come from the first query, two NULLs count as equal, ORDER BY goes once at the end, and INTERSECT binds tighter than UNION and EXCEPT.",
  author: "TC06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX1", notes: ["lead: fixed revision walkthrough steps 2-3 lines ([9, 14] -> [9, 15], [16, 20] -> [17, 22]) per HTC06 [minor].", "Content: passed. Read side by side with d047.md in full. All 13 printed fences found verbatim in the note; every ##/### heading in covers. The note's own pglite examples re-run in fresh PGlite 0.5.10 (PostgreSQL 18): all match the stored output exactly. Verified: country split 12 both / 9 customers only / 4 suppliers only of 25; customers EXCEPT orders customer_id = FISSA, PARIS; both UNION error texts word for word; employees only in USA and UK. Revision summary: q1 95 cities from Aachen, Albuquerque, Anchorage; q2 the 9 listed countries; q3 first Alejandra Camino (customer, Romero y tomillo), 120 rows before LIMIT.", "Visual (text evidence only): changes-requested. Diagram specs read for edge direction, labels and tones; annotation and walkthrough line numbers checked mechanically. dualQaPdfTn (daily-common-06): PDF renders and reads back, every heading present, 0 code lines missing, 0 out-of-page, 0 overlaps, 0 blank pages. dualQaStaticTn: 0 broken ids, 0 long labels, 0 crowded.", "[minor] revision-task / example \"One possible solution\" walkthrough steps 2 and 3 | `lines: [9, 14]` and `lines: [16, 20]` (step 3 starts on blank line 16 and misses ORDER BY / LIMIT on lines 21-22; step 2 misses ORDER BY on line 15) | `lines: [9, 15]` and `lines: [17, 22]`", "Limitation: the lead's DOM scan (qa/tn or qa/dl daily-common-06-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from DOM evidence. No screenshots taken (round rule).", "HX1 re-check: diff = review block plus the 2 walkthrough ranges only. Rendered code string has 22 lines; [9, 15] = '-- (2)' through 'ORDER BY country;' and [17, 22] = '-- (3)' through 'LIMIT 5;'; neither range includes the blank separator lines 8 or 16. Range [1, 7] unchanged and right. gate handwrittenNotes day:d047 passed; static and PDF checks passed (dl-fix-1); DOM visual JSON dl-fix-1-visual-desktop/mobile.json was not present at check time (limitation, not blocking a content-only fix)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Combine the rows of two queries with `UNION` and `UNION ALL`, and say when duplicates are removed.",
            "Find the rows two queries share with `INTERSECT`, and the rows only the first has with `EXCEPT`.",
            "Apply the column rules: same number of columns, compatible types, names from the first query.",
            "Place `ORDER BY` correctly and use parentheses to control several set operators.",
            "Choose between a set operator, a join and a subquery.",
          ],
        },
      ],
    },
    {
      id: "stacking",
      heading: "Stacking results instead of matching columns",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Stacking results instead of matching columns"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Join (days 40 to 42)",
            tone: "graphite",
            blocks: [{ type: "prose", md: "Puts the **columns** of two tables side by side, matching rows by a key." }],
          },
          right: {
            title: "Set operator",
            tone: "definition",
            blocks: [
              {
                type: "prose",
                md: "Stacks the **rows** of two whole queries into one result, like two lists of names on one sheet. Union: in either. Intersection: in both. Difference: in the first, not the second.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "union",
      heading: "UNION and UNION ALL",
      kicker: "3",
      layout: "wide",
      covers: ["UNION and UNION ALL"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Countries of customers and suppliers",
            desc: "Customers have 91 rows and suppliers 29. UNION ALL keeps all 120 country rows. UNION removes duplicates and leaves 25 different countries. Of those, 9 have only customers, 12 have both, and 4 have only suppliers.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "c", label: "customers.country", sub: "91 rows", shape: "db" },
              { id: "s", label: "suppliers.country", sub: "29 rows", shape: "db" },
              { id: "ua", label: "UNION ALL", sub: "120 rows: all kept", tone: "definition" },
              { id: "u", label: "UNION", sub: "25 distinct", tone: "result" },
              { id: "co", label: "customers only", sub: "9 countries" },
              { id: "b", label: "in both", sub: "12 countries", tone: "result" },
              { id: "so", label: "suppliers only", sub: "4 countries" },
            ],
            edges: [
              { from: "c", to: "ua" },
              { from: "s", to: "ua" },
              { from: "c", to: "u" },
              { from: "s", to: "u" },
              { from: "u", to: "co" },
              { from: "u", to: "b" },
              { from: "u", to: "so" },
            ],
            caption: "The 25 distinct countries split as 9 + 12 + 4. Counts from the lesson (91, 29, 120, 25, 12, 9, 4), all re-checked in PGlite on the course's Northwind copy.",
          },
        },
        {
          type: "comparison",
          title: "Which one?",
          columns: [{ title: "Duplicates" }, { title: "Cost" }],
          rows: [
            { label: "`UNION ALL`", cells: ["kept", "faster: no duplicate search"], verdict: "good" },
            { label: "`UNION`", cells: ["removed", "sorts or hashes every row"] },
          ],
          note: "Use `UNION ALL` to stack rows, `UNION` when you want a distinct list. `UNION` out of habit hides duplicates you may need and costs time on big data.",
        },
      ],
    },
    {
      id: "intersect-except",
      heading: "INTERSECT and EXCEPT",
      kicker: "4",
      layout: "wide",
      covers: ["INTERSECT and EXCEPT"],
      blocks: [
        {
          type: "comparison",
          title: "Two more operators (countries)",
          columns: [{ title: "Returns" }, { title: "Result" }],
          rows: [
            { label: "`customers INTERSECT suppliers`", cells: ["distinct rows in both", "12 countries"] },
            { label: "`customers EXCEPT suppliers`", cells: ["distinct rows of the first, not in the second", "9 countries"] },
            { label: "`suppliers EXCEPT customers`", cells: ["the opposite question", "4 countries"], verdict: "bad" },
          ],
          note: "Order matters only for `EXCEPT`. `SELECT customer_id FROM customers EXCEPT SELECT customer_id FROM orders` is a quick anti-join (day 41): FISSA and PARIS (PGlite re-run).",
        },
        {
          type: "example",
          example: {
            title: "With and without ALL, on lists with duplicates",
            lang: "sql",
            setup: "CREATE TABLE a (v TEXT);\nCREATE TABLE b (v TEXT);\nINSERT INTO a VALUES ('x'), ('x'), ('x'), ('y');\nINSERT INTO b VALUES ('x'), ('y'), ('y');",
            code: "SELECT 'UNION' AS operator, string_agg(v, ' ' ORDER BY v) AS rows FROM (SELECT v FROM a UNION SELECT v FROM b) s\nUNION ALL\nSELECT 'UNION ALL', string_agg(v, ' ' ORDER BY v) FROM (SELECT v FROM a UNION ALL SELECT v FROM b) s\nUNION ALL\nSELECT 'INTERSECT', string_agg(v, ' ' ORDER BY v) FROM (SELECT v FROM a INTERSECT SELECT v FROM b) s\nUNION ALL\nSELECT 'INTERSECT ALL', string_agg(v, ' ' ORDER BY v) FROM (SELECT v FROM a INTERSECT ALL SELECT v FROM b) s\nUNION ALL\nSELECT 'EXCEPT', string_agg(v, ' ' ORDER BY v) FROM (SELECT v FROM a EXCEPT SELECT v FROM b) s\nUNION ALL\nSELECT 'EXCEPT ALL', string_agg(v, ' ' ORDER BY v) FROM (SELECT v FROM a EXCEPT ALL SELECT v FROM b) s;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["operator", "rows"],
              rows: [
                ["UNION", "x y"],
                ["UNION ALL", "x x x x y y y"],
                ["INTERSECT", "x y"],
                ["INTERSECT ALL", "x y"],
                ["EXCEPT", null],
                ["EXCEPT ALL", "x x"],
              ],
            },
            walkthrough: [
              { lines: [1, 1], md: "`a` holds x x x y, `b` holds x y y. `UNION`: distinct x y." },
              { lines: [2, 3], md: "`UNION ALL`: all seven rows." },
              { lines: [4, 7], md: "`INTERSECT`: x y. `INTERSECT ALL` counts: x min(3, 1) = 1, y min(1, 2) = 1." },
              {
                lines: [8, 11],
                md: "`EXCEPT`: every distinct value of `a` is in `b`, so no rows (NULL from `string_agg`). `EXCEPT ALL` subtracts counts: x 3 - 1 = 2.",
              },
            ],
          },
        },
        { type: "margin", md: "`INTERSECT ALL` and `EXCEPT ALL` keep duplicates by counting them. You will rarely need them." },
      ],
    },
    {
      id: "row-comparison",
      heading: "How rows are compared",
      kicker: "5",
      layout: "wide",
      covers: ["How rows are compared"],
      blocks: [
        {
          type: "comparison",
          title: "Two NULLs",
          columns: [{ title: "Equal?" }],
          rows: [
            { label: "`NULL = NULL` in `WHERE`", cells: ["unknown: never matches"], verdict: "bad" },
            { label: "set operators", cells: ["**equal**: treated as the same value"], verdict: "good" },
          ],
          note: "Set operators compare whole rows, value by value. All `region` values are NULL, yet `SELECT region FROM customers UNION SELECT region FROM suppliers` returns one NULL row (Example 5). This makes `EXCEPT` and `INTERSECT` handy for lists with missing values.",
        },
      ],
    },
    {
      id: "column-rules",
      heading: "The column rules",
      kicker: "6",
      layout: "wide",
      covers: ["The column rules"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Columns are matched by position",
            desc: "The first column of the first query lines up with the first column of the second query, whatever they are called, and so on. The result takes its column names from the first query. Different column counts or incompatible types in one position stop the query.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q1", label: "query 1", sub: "'customer' AS kind, name", tone: "definition" },
              { id: "q2", label: "query 2", sub: "'supplier', company_name" },
              { id: "pos", label: "match by position", sub: "1st with 1st, 2nd...", shape: "diamond" },
              { id: "res", label: "result columns", sub: "kind, name, country", tone: "result" },
              { id: "err", label: "error", sub: "count or type differs", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "q1", to: "pos" },
              { from: "q2", to: "pos" },
              { from: "pos", to: "res", label: "names from query 1" },
              { from: "pos", to: "err", label: "mismatch", style: "dashed" },
            ],
            caption: "Errors reproduced in PGlite: `each UNION query must have the same number of columns`; `UNION types character varying and integer cannot be matched`.",
          },
        },
        {
          type: "margin",
          md: "A constant column labels each row's source: `SELECT 'customer' AS kind, company_name, country FROM customers UNION ALL SELECT 'supplier', company_name, country FROM suppliers`.",
        },
      ],
    },
    {
      id: "order-precedence",
      heading: "ORDER BY, LIMIT and precedence",
      kicker: "7",
      layout: "wide",
      covers: ["ORDER BY, LIMIT and precedence"],
      blocks: [
        {
          type: "comparison",
          title: "Where things go",
          columns: [{ title: "Rule" }],
          rows: [
            { label: "`ORDER BY`, `LIMIT`", cells: ["once, at the very end; they apply to the combined result"] },
            { label: "sort keys", cells: ["names (from the first query) or positions of the result's columns"] },
            { label: "sort or limit one part first", cells: ["wrap that query in parentheses"] },
            {
              label: "several operators",
              cells: ["`INTERSECT` binds tighter than `UNION` and `EXCEPT` (like `AND` before `OR`); the others group left to right"],
            },
          ],
        },
        {
          type: "example",
          example: {
            title: "INTERSECT binds first",
            lang: "sql",
            setup: "CREATE TABLE t1 (a INTEGER);\nCREATE TABLE t2 (a INTEGER);\nCREATE TABLE t3 (a INTEGER);\nINSERT INTO t1 VALUES (1), (2);\nINSERT INTO t2 VALUES (3);\nINSERT INTO t3 VALUES (1), (3);",
            code: "SELECT 'no parentheses' AS written, string_agg(a::text, ' ' ORDER BY a) AS result\nFROM (SELECT a FROM t1 UNION SELECT a FROM t2 INTERSECT SELECT a FROM t3) s\nUNION ALL\nSELECT '(t1 UNION t2) INTERSECT t3', string_agg(a::text, ' ' ORDER BY a)\nFROM ((SELECT a FROM t1 UNION SELECT a FROM t2) INTERSECT SELECT a FROM t3) s;",
            run: "pglite",
            output: { kind: "table", columns: ["written", "result"], rows: [["no parentheses", "1 2 3"], ["(t1 UNION t2) INTERSECT t3", "1 3"]] },
            walkthrough: [
              { lines: [1, 2], md: "Read as `t1 UNION (t2 INTERSECT t3)`: {1, 2} with {3} = 1 2 3." },
              { lines: [3, 5], md: "Parentheses first: {1, 2, 3} intersect {1, 3} = 1 3." },
            ],
          },
        },
      ],
    },
    {
      id: "set-or-join",
      heading: "Set operators or joins?",
      kicker: "8",
      covers: ["Set operators or joins?"],
      blocks: [
        {
          type: "comparison",
          title: "Choose by the question",
          columns: [{ title: "Use" }],
          rows: [
            { label: "add columns from another table", cells: ["a join"] },
            { label: "stack rows of the same shape from several tables or sources", cells: ["`UNION ALL`"] },
            { label: "compare two lists", cells: ["`INTERSECT` / `EXCEPT`"] },
            {
              label: "several columns together define a match",
              cells: ["set operators: shorter than `IN` / `NOT IN` or an anti-join, since they compare whole rows"],
              verdict: "good",
            },
          ],
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "9",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "\"UNION just glues results together\"",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "It also sorts or hashes the combined rows to remove duplicates, so it can silently **reduce** the row count, and it is slower than `UNION ALL`. And columns are **not** matched by name: a different order puts values in the wrong columns.",
              },
            ],
          },
          right: {
            title: "Why it matters",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "Data lives in several places: a table per year, per country, per source system. Stacking with `UNION ALL`, comparing with `EXCEPT` and overlapping with `INTERSECT` is daily reconciliation, deduplication and master-data work.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "10",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT column_a, column_b FROM table_1\nUNION [ALL]\nSELECT column_x, column_y FROM table_2\nORDER BY 1\nLIMIT 10;\n\nSELECT column_a FROM table_1 INTERSECT SELECT column_x FROM table_2;\nSELECT column_a FROM table_1 EXCEPT SELECT column_x FROM table_2;\n\n(SELECT a FROM t1 UNION SELECT a FROM t2) INTERSECT SELECT a FROM t3;",
          caption: "As printed in the lesson.",
          annotations: [
            { line: 2, note: "`ALL` keeps duplicates" },
            { line: 4, note: "once, at the end" },
            { line: 8, note: "first minus second" },
            { line: 10, note: "parentheses decide the grouping" },
          ],
        },
        {
          type: "comparison",
          title: "Operators",
          columns: [{ title: "Returns" }, { title: "Duplicates" }, { title: "Order of queries matters" }],
          rows: [
            { label: "`UNION`", cells: ["rows in either query", "removed", "no"] },
            { label: "`UNION ALL`", cells: ["all rows of both queries", "kept", "no (except for row order)"] },
            { label: "`INTERSECT`", cells: ["rows in both queries", "removed", "no"] },
            { label: "`EXCEPT`", cells: ["rows in the first but not the second", "removed", "yes"] },
          ],
        },
        {
          type: "comparison",
          title: "Rules",
          columns: [{ title: "Detail" }],
          rows: [
            { label: "Number of columns", cells: ["must be equal in both queries"] },
            { label: "Types", cells: ["must be compatible position by position"] },
            { label: "Column names", cells: ["taken from the first query"] },
            { label: "`ORDER BY` / `LIMIT`", cells: ["once, at the end, on the combined result"] },
            { label: "Precedence", cells: ["`INTERSECT` before `UNION` and `EXCEPT`; use parentheses"] },
            { label: "NULL", cells: ["two NULLs count as equal"] },
          ],
        },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: UNION against UNION ALL, a labelled directory",
      kicker: "11",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: UNION against UNION ALL", "Example 2: A labelled directory"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT (SELECT COUNT(*) FROM (SELECT country FROM customers\n                              UNION\n                              SELECT country FROM suppliers) u) AS union_rows,\n       (SELECT COUNT(*) FROM (SELECT country FROM customers\n                              UNION ALL\n                              SELECT country FROM suppliers) a) AS union_all_rows;",
          caption: "Example 1: both operators on the same two lists.",
          annotations: [{ line: 2, note: "duplicates removed" }, { line: 5, note: "all rows kept" }],
        },
        {
          type: "code",
          lang: "text",
          code: "union_rows | union_all_rows\n25 | 120",
          caption: "Output shown in the lesson (re-run in PGlite on the course's Northwind copy: same). 120 - 25 = 95 duplicates removed.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT 'customer' AS kind, company_name AS name, country\nFROM customers\nWHERE country = 'Spain'\nUNION ALL\nSELECT 'supplier', company_name, country\nFROM suppliers\nWHERE country = 'Spain'\nORDER BY kind, name;",
          caption: "Example 2: a constant column records the source.",
          annotations: [{ line: 1, note: "names come from this query" }, { line: 4, note: "stack, keep all" }, { line: 8, note: "sorts the whole result" }],
        },
        {
          type: "code",
          lang: "text",
          code: "kind | name | country\ncustomer | Bólido Comidas preparadas | Spain\ncustomer | FISSA Fabrica Inter. Salchichas | Spain\ncustomer | Galería del gastrónomo | Spain\ncustomer | Godos Cocina Típica | Spain\ncustomer | Romero y tomillo | Spain\nsupplier | Cooperativa de Quesos | Spain",
          caption: "Output shown in the lesson (re-run: same).",
        },
        {
          type: "dataframe",
          name: "Example 2 as stacked rows",
          columns: ["kind", "name", "country"],
          rows: [
            ["customer", "Bólido Comidas preparadas", "Spain"],
            ["customer", "FISSA Fabrica Inter. Salchichas", "Spain"],
            ["customer", "Galería del gastrónomo", "Spain"],
            ["customer", "Godos Cocina Típica", "Spain"],
            ["customer", "Romero y tomillo", "Spain"],
            ["supplier", "Cooperativa de Quesos", "Spain"],
          ],
          highlight: { rows: [5], tone: "definition" },
          caption: "Five rows from the first query, one from the second (highlighted): the printed output of Example 2.",
        },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: INTERSECT, EXCEPT",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: INTERSECT, what both lists share", "Example 4: EXCEPT, what only the first list has"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT city FROM customers\nINTERSECT\nSELECT city FROM suppliers\nORDER BY city;",
          caption: "Example 3: cities among both customers and suppliers.",
          annotations: [{ line: 2, note: "in both, distinct" }, { line: 4, note: "sorts the final result" }],
        },
        {
          type: "code",
          lang: "text",
          code: "city\nBerlin\nLondon\nMontréal\nParis\nSão Paulo",
          caption: "Output shown in the lesson (re-run: same). Without a set operator: a join on `city` plus `DISTINCT`.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT country FROM suppliers\nEXCEPT\nSELECT country FROM customers\nORDER BY country;",
          caption: "Example 4: countries with suppliers but no customers.",
          annotations: [{ line: 2, note: "first minus second" }],
        },
        {
          type: "code",
          lang: "text",
          code: "country\nAustralia\nJapan\nNetherlands\nSingapore",
          caption: "Output shown in the lesson (re-run: same). Swapped, the query gives the nine countries with customers but no supplier.",
        },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: NULLs count as equal, a stacked summary",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: NULLs count as equal", "Example 6: A summary stacked from several tables"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT region FROM customers\nUNION\nSELECT region FROM suppliers;",
          caption: "Example 5: every `region` in both tables is NULL.",
          annotations: [{ line: 2, note: "two NULLs are one value here" }],
        },
        { type: "code", lang: "text", code: "region\nNULL", caption: "Output shown in the lesson (re-run: same): exactly one row." },
        {
          type: "code",
          lang: "sql",
          code: "SELECT 'customers' AS entity, COUNT(*) AS records FROM customers\nUNION ALL\nSELECT 'suppliers', COUNT(*) FROM suppliers\nUNION ALL\nSELECT 'employees', COUNT(*) FROM employees\nORDER BY records DESC;",
          caption: "Example 6: one row per query, same two columns.",
          annotations: [{ line: 1, note: "names from the first query" }, { line: 6, note: "the alias works at the end" }],
        },
        {
          type: "code",
          lang: "text",
          code: "entity | records\ncustomers | 91\nsuppliers | 29\nemployees | 9",
          caption: "Output shown in the lesson (re-run: same). A record-count check across tables.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        {
          type: "comparison",
          title: "Where set operators appear",
          columns: [{ title: "Operator" }, { title: "Use" }],
          rows: [
            {
              label: "Combining partitioned data",
              cells: ["`UNION ALL` + label (Examples 2, 6)", "tables split by year, region or source become one analysis set"],
            },
            { label: "Reconciliation", cells: ["`EXCEPT` both ways (Example 4)", "what one system has and the other lacks; inactive customers"] },
            { label: "Overlap analysis", cells: ["`INTERSECT` (Example 3)", "common cities, products or customers of two groups"] },
            { label: "Master lists", cells: ["`UNION` (Example 1)", "distinct lists for dropdowns and dimension tables"] },
          ],
        },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "15",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Wrong",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "`UNION` where `UNION ALL` is meant: rows lost, sort paid.",
                  "Columns in a different order in the two queries.",
                  "Different column counts: `each UNION query must have the same number of columns`.",
                  "Text and numbers in one position: `UNION types character varying and integer cannot be matched`.",
                  "`ORDER BY` after the first query.",
                  "Expecting `EXCEPT` to be symmetric.",
                  "`UNION` and `INTERSECT` mixed without parentheses.",
                ],
              },
            ],
          },
          right: {
            title: "Right",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "`UNION ALL` unless you want distinct rows.",
                  "Same order: matching is by position.",
                  "Equal column lists.",
                  "Cast with `::text`.",
                  "Once, after the last query, on result names or positions.",
                  "`A EXCEPT B` differs from `B EXCEPT A`.",
                  "Parentheses: `INTERSECT` binds first.",
                ],
              },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Operators", md: "`UNION` distinct, `UNION ALL` all rows, `INTERSECT` common, `EXCEPT` first minus second" },
            { term: "Columns", md: "positions, not names; names from the first query" },
            { term: "Sorting", md: "`ORDER BY` at the end only" },
            { term: "Numbers", md: "91 + 29 = 120 rows; 25 distinct countries; 12 common countries" },
          ],
        },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 48 preview",
      kicker: "16",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Query 1", md: "A distinct, alphabetical list of every city in `customers`, `suppliers` or `employees`." },
            { title: "Query 2", md: "Countries with customers but neither suppliers nor employees." },
            {
              title: "Query 3",
              md: "A directory `kind`, `contact_name`, `company` stacking customers and suppliers with a source label, by `contact_name`, 5 rows.",
            },
            { title: "Check", md: "120 directory rows before `LIMIT`; query 2 returns 9 countries, none in `suppliers` or `employees`." },
          ],
        },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1)\nSELECT city FROM customers\nUNION\nSELECT city FROM suppliers\nUNION\nSELECT city FROM employees\nORDER BY city;\n\n-- (2)\nSELECT country FROM customers\nEXCEPT\nSELECT country FROM suppliers\nEXCEPT\nSELECT country FROM employees\nORDER BY country;\n\n-- (3)\nSELECT 'customer' AS kind, contact_name, company_name AS company FROM customers\nUNION ALL\nSELECT 'supplier', contact_name, company_name FROM suppliers\nORDER BY contact_name\nLIMIT 5;",
            run: "none",
            output: {
              kind: "text",
              text: "query 1: 95 cities, from Aachen, Albuquerque, Anchorage ...\nquery 2: Argentina, Austria, Belgium, Ireland, Mexico, Poland, Portugal, Switzerland, Venezuela\nquery 3: 120 rows before LIMIT; first Alejandra Camino (customer, Romero y tomillo)",
            },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run against the course's Northwind copy.",
            walkthrough: [
              { lines: [1, 7], md: "`UNION` twice: one distinct list." },
              { lines: [9, 15], md: "`EXCEPT` groups left to right: minus suppliers, then minus employees." },
              { lines: [17, 22], md: "Names and the label from the first query." },
            ],
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 48 (EXISTS and anti-joins)",
          md: "Re-read your day 41 anti-join and today's `EXCEPT`: two ways to find customers without orders. Tomorrow adds a third, and the `NOT IN` NULL trap.",
        },
      ],
    },
  ],
  takeaways: [
    "Set operators stack the rows of two queries; joins add columns.",
    "`UNION` removes duplicates, `UNION ALL` keeps them and is faster; `INTERSECT` is the common rows; `EXCEPT` is first minus second and depends on order.",
    "Same number of columns, compatible types, matched by position, names from the first query.",
    "Two NULLs count as equal in set operations.",
    "`ORDER BY` and `LIMIT` go once at the end; use parentheses for several operators because `INTERSECT` binds first.",
  ],
});
