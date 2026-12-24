import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d055.md (Daily day 55). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d055",
  sourceHash: "42f51f1e551a",
  title: "Day 55: Deduplication and gaps and islands",
  summary: "Define a duplicate key, find duplicated keys with GROUP BY ... HAVING COUNT(*) > 1, keep the latest row per key with ROW_NUMBER (or PostgreSQL's DISTINCT ON), find missing values with LEAD, and label runs of consecutive values with the value minus ROW_NUMBER difference to report each island's start, end and length.",
  author: "TC07",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC07", notes: ["Content: passed. Read side by side with d055.md in full. All printed fences (sql-syntax, sql run, output) found verbatim in the note (d054 Example 5 and d055 Example 2 outputs as dataframes with identical values); every ##/### heading in covers; nothing omitted. The note's own pglite examples pass the gate (94 tests for d050-d057). Revision solutions (run \"none\") re-run by HTC07 in a fresh PGlite 0.5.10 (PostgreSQL 18.6) on public/data/northwind.sql: pasted/summarised output matches. Verified: order ids 10248-10347 (100, continuous); employees 6 and 7: 11 islands of 3 (33 orders), 10 gaps of 6; `operator does not exist: date - bigint` exact. Island/gap transform values recomputed by hand.", "Visual (text evidence only): static check 0 broken, 0 label lines over 24, 0 crowded diagrams; PDF 14 pages, no missing heading or code line, no out-of-page text, overlaps or blank pages. Walkthrough ranges and annotation lines checked by script and by hand: no overlap, no blank start or end, the last statement is covered. Diagram edge directions, labels, tones and table/dataframe headers checked against the code and outputs.", "Limitation: the lead's DOM scan JSON (qa/tn/daily-common-07-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast and console errors at 390/1280 px are unverified. No screenshot taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Find duplicate keys with `GROUP BY ... HAVING COUNT(*) > 1`.",
          "Keep exactly one row per key, the latest, with `ROW_NUMBER` and with PostgreSQL's `DISTINCT ON`.",
          "Find missing numbers in a sequence with `LEAD` (gaps).",
          "Group consecutive values into runs with the row-number-difference trick (islands) and report each run's start, end and length.",
        ] },
      ],
    },
    {
      id: "duplicates",
      heading: "Duplicates: same real-world thing, several rows",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Duplicates: same real-world thing, several rows"],
      blocks: [
        { type: "callout", tone: "definition", title: "Duplicate", md: "A row that represents the **same real-world entity** as another row. Sources: repeated imports, double clicks, merging systems, free-text typing (`ana@x.com` and `ANA@x.com`). They inflate counts and revenue." },
        { type: "steps", items: [
          { title: "Define the key first", md: "the column or columns that identify an entity, such as a lower-cased email" },
          { title: "Exact duplicates", md: "identical in every column" },
          { title: "Near duplicates", md: "share the key but differ elsewhere (an update date): a **rule** decides which row to keep" },
        ] },
      ],
    },
    {
      id: "finding-and-keeping",
      heading: "Finding duplicates and keeping the latest row",
      kicker: "3",
      layout: "wide",
      covers: ["Finding duplicates", "Keeping the latest row"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From duplicated keys to one survivor",
            desc: "GROUP BY the key with HAVING COUNT(*) > 1 tells you which keys are duplicated and how often, but not which rows. ROW_NUMBER over PARTITION BY the key, ordered newest first with the id as tie-breaker, labels each row: 1 is the survivor, above 1 the duplicates. An outer query keeps rn = 1. DISTINCT ON is the PostgreSQL shortcut for the last two steps.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "grp", label: "GROUP BY key", sub: "HAVING COUNT(*) > 1", tone: "definition" },
              { id: "rank", label: "ROW_NUMBER()", sub: "per key, newest first" },
              { id: "keep", label: "outer WHERE rn = 1", sub: "one row per key", tone: "result" },
              { id: "don", label: "DISTINCT ON (key)", sub: "PostgreSQL shortcut", tone: "advanced" },
            ],
            edges: [
              { from: "grp", to: "rank", label: "which rows?" },
              { from: "rank", to: "keep", label: "filter outside" },
              { from: "don", to: "keep", label: "same rows", style: "dashed" },
            ],
            caption: "`HAVING` (day 37) filters groups after counting. The rank filter must be in an outer query, as for any window result (day 50).",
          },
        },
        { type: "callout", tone: "definition", title: "The rule in window form", md: "Newest `updated_on`, ties broken by the highest id: `ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY updated_on DESC, contact_id DESC) = 1`." },
        { type: "comparison", title: "Two ways to keep the latest row", columns: [{ title: "ROW_NUMBER, rn = 1", tone: "result" }, { title: "DISTINCT ON (key)", tone: "advanced" }], rows: [
          { label: "form", cells: ["rank in a subquery or CTE, filter outside", "`SELECT DISTINCT ON (key) ... ORDER BY key, updated_on DESC`"] },
          { label: "returns", cells: ["the row numbered 1 per key", "the first row of each key in the stated order"] },
          { label: "portability", cells: ["portable", "PostgreSQL-specific, shorter"] },
        ] },
        { type: "callout", tone: "warning", title: "Preview before you delete", md: "On a real table you `DELETE` the rows numbered above 1, after checking them with a `SELECT`. The lesson only selects, because its runner rolls statements back. Always preview the rows that would be removed." },
      ],
    },
    {
      id: "gaps-and-islands",
      heading: "Gaps and islands",
      kicker: "4",
      layout: "wide",
      covers: ["Gaps: what is missing in a sequence", "Islands: runs of consecutive values"],
      blocks: [
        {
          type: "compare",
          left: { title: "Gap", tone: "warning", blocks: [{ type: "prose", md: "A **missing value** in what should be continuous: invoice numbers, daily timestamps, order ids. Compare each value with the next (`LEAD`, day 51): `next_value - value > 1` means missing values from `value + 1` to `next_value - 1`, count `next_value - value - 1`." }] },
          right: { title: "Island", tone: "result", blocks: [{ type: "prose", md: "A **maximal run** of consecutive values with no gap inside: login days in a row, consecutive order ids, an uninterrupted status. Islands are the complement of gaps." }] },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["v"], rows: [[1], [2], [3], [5], [6], [9]] }],
          op: "v - ROW_NUMBER() OVER (ORDER BY v)",
          opLang: "sql",
          output: { type: "table", columns: ["v", "rn", "grp", "next_v"], rows: [[1, 1, 0, 2], [2, 2, 0, 3], [3, 3, 0, 5], [5, 4, 1, 6], [6, 5, 1, 9], [9, 6, 3, null]], highlightCols: [2], tone: "result" },
          caption: "Output of the example below. Inside a run, `v` and `rn` both grow by 1, so `grp` stays constant: 0, 0, 0 then 1, 1 then 3. Each `grp` value labels one island. Where `next_v - v > 1` (3 to 5, 6 to 9) there is a gap.",
        },
        {
          type: "example",
          example: {
            title: "The island label and the gap test side by side",
            lang: "sql",
            setup: "CREATE TABLE seq (v INTEGER PRIMARY KEY);\nINSERT INTO seq VALUES (1), (2), (3), (5), (6), (9);",
            code: "SELECT v,\n       ROW_NUMBER() OVER (ORDER BY v) AS rn,\n       v - ROW_NUMBER() OVER (ORDER BY v) AS grp,\n       LEAD(v) OVER (ORDER BY v) AS next_v\nFROM seq\nORDER BY v;",
            run: "pglite",
            output: { kind: "table", columns: ["v", "rn", "grp", "next_v"], rows: [["1", "1", "0", "2"], ["2", "2", "0", "3"], ["3", "3", "0", "5"], ["5", "4", "1", "6"], ["6", "5", "1", "9"], ["9", "6", "3", null]] },
            walkthrough: [
              { lines: [2, 3], md: "Number the rows in order; the difference jumps exactly where a value is skipped." },
              { lines: [4, 6], md: "The next value: compare it with `v` to find gaps. The last row has none." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Each gap as a missing range",
            lang: "sql",
            setup: "CREATE TABLE seq (v INTEGER PRIMARY KEY);\nINSERT INTO seq VALUES (1), (2), (3), (5), (6), (9);",
            code: "SELECT v + 1 AS missing_from, next_v - 1 AS missing_to, next_v - v - 1 AS missing_count\nFROM (SELECT v, LEAD(v) OVER (ORDER BY v) AS next_v FROM seq) AS t\nWHERE next_v - v > 1\nORDER BY v;",
            run: "pglite",
            output: { kind: "table", columns: ["missing_from", "missing_to", "missing_count"], rows: [["4", "4", "1"], ["7", "8", "2"]] },
            walkthrough: [
              { lines: [1, 1], md: "The missing range is `v + 1` to `next_v - 1`." },
              { lines: [2, 4], md: "`LEAD` in a subquery, the gap filter outside." },
            ],
          },
        },
        { type: "bullets", style: "arrow", items: [
          "Islands: group by the label and take `MIN`, `MAX`, `COUNT` for start, end and length.",
          "Dates: `login_date - ROW_NUMBER()::int` is a date that works as the label.",
          "Repeated values break the constant difference: **remove duplicates first**.",
          "`LEAD` finds gaps **between** existing values only; a gap before the first or after the last value needs a known expected start and end.",
        ] },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "5",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "example",
          example: {
            title: "SELECT DISTINCT keeps both versions",
            lang: "sql",
            setup: "CREATE TABLE contacts (contact_id INTEGER PRIMARY KEY, email TEXT, name TEXT, updated_on DATE);\nINSERT INTO contacts VALUES (1, 'ana@x.com', 'Ana', '2024-01-05'), (2, 'ana@x.com', 'Ana B', '2024-03-10');",
            code: "SELECT DISTINCT email, name, updated_on\nFROM contacts\nORDER BY updated_on;",
            run: "pglite",
            output: { kind: "table", columns: ["email", "name", "updated_on"], rows: [["ana@x.com", "Ana", "2024-01-05"], ["ana@x.com", "Ana B", "2024-03-10"]] },
            walkthrough: [
              { lines: [1, 3], md: "`DISTINCT` compares whole rows: these differ in `name` and `updated_on`, so both stay, and nothing chooses the latest." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Misconceptions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`SELECT DISTINCT` keeps the latest row: it compares whole rows and cannot choose.",
            "`MAX(updated_on)` with `GROUP BY` returns the latest row: it returns only the date; the other columns are lost unless you join back or use a window.",
          ] }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Duplicates silently double-count customers and revenue. Gaps show lost data (a failed load, a missing day). Islands measure streaks, uptime and activity periods, in data-quality checks and in engagement analytics." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "6",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "-- find duplicated keys\nSELECT key_expr, COUNT(*) FROM t GROUP BY key_expr HAVING COUNT(*) > 1;\n\n-- keep one row per key\nSELECT * FROM (\n  SELECT t.*, ROW_NUMBER() OVER (PARTITION BY key_expr ORDER BY ranking_column DESC, id DESC) AS rn\n  FROM t\n) AS x WHERE rn = 1;\n\n-- PostgreSQL shortcut\nSELECT DISTINCT ON (key_expr) * FROM t ORDER BY key_expr, ranking_column DESC;", caption: "Deduplication" },
        { type: "code", lang: "sql", code: "-- gaps\nSELECT value, LEAD(value) OVER (ORDER BY value) AS next_value FROM t;   -- gap if next_value - value > 1\n\n-- islands\nSELECT MIN(value), MAX(value), COUNT(*)\nFROM (SELECT value, value - ROW_NUMBER() OVER (ORDER BY value)::int AS grp FROM t) AS x\nGROUP BY grp;", caption: "Gaps and islands" },
        { type: "comparison", title: "Tools of the day", columns: [{ title: "Use" }], rows: [
          { label: "`GROUP BY ... HAVING COUNT(*) > 1`", cells: ["which keys are duplicated, and how many times"] },
          { label: "`ROW_NUMBER() OVER (PARTITION BY key ORDER BY ...)`", cells: ["number the rows of each key; 1 is the survivor"] },
          { label: "`DISTINCT ON (key)`", cells: ["PostgreSQL: first row per key in the `ORDER BY` order"] },
          { label: "`LEAD(v) - v > 1`", cells: ["gap detection"] },
          { label: "`v - ROW_NUMBER() OVER (ORDER BY v)`", cells: ["island label"] },
        ] },
      ],
    },
    {
      id: "examples-1-3",
      heading: "Examples 1 to 3: duplicated keys, the duplicate rows, the survivors",
      kicker: "7",
      layout: "wide",
      covers: ["Learn by example", "Example 1: find duplicated keys", "Example 2: see which rows are the duplicates", "Example 3: keep the latest row, two ways"],
      blocks: [
        { type: "code", lang: "sql", code: "WITH contacts (contact_id, email, name, updated_on) AS (\n  VALUES (1, 'ana@x.com', 'Ana', DATE '2024-01-05'),\n         (2, 'ANA@x.com', 'Ana B', DATE '2024-03-10'),\n         (3, 'bo@x.com', 'Bo', DATE '2024-02-01'),\n         (4, 'cy@x.com', 'Cy', DATE '2024-01-20'),\n         (5, 'cy@x.com', 'Cy L', DATE '2024-01-20'),\n         (6, 'di@x.com', 'Di', DATE '2024-04-02')\n)\nSELECT lower(email) AS email_key, COUNT(*) AS copies\nFROM contacts\nGROUP BY lower(email)\nHAVING COUNT(*) > 1\nORDER BY email_key;", caption: "Example 1: six contacts built inline with `VALUES`; the key is the lower-cased email.", annotations: [
          { line: 3, note: "same key as row 1" },
          { line: 5, note: "4 and 5: same key, same date" },
          { line: 11, note: "group by the key" },
          { line: 12, note: "keep repeated keys" },
        ] },
        { type: "code", lang: "text", code: "email_key | copies\nana@x.com | 2\ncy@x.com | 2", caption: "Output shown in the lesson (re-run on PGlite: identical)." },
        { type: "code", lang: "sql", code: "WITH contacts (contact_id, email, name, updated_on) AS (\n  VALUES (1, 'ana@x.com', 'Ana', DATE '2024-01-05'),\n         (2, 'ANA@x.com', 'Ana B', DATE '2024-03-10'),\n         (3, 'bo@x.com', 'Bo', DATE '2024-02-01'),\n         (4, 'cy@x.com', 'Cy', DATE '2024-01-20'),\n         (5, 'cy@x.com', 'Cy L', DATE '2024-01-20'),\n         (6, 'di@x.com', 'Di', DATE '2024-04-02')\n)\nSELECT contact_id, email, updated_on,\n       ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY updated_on DESC, contact_id DESC) AS rn\nFROM contacts\nORDER BY lower(email), rn;", caption: "Example 2: look at all rows before deleting anything.", annotations: [
          { line: 10, note: "newest first, id breaks ties" },
        ] },
        {
          type: "dataframe",
          name: "Example 2 output",
          columns: ["contact_id", "email", "updated_on", "rn"],
          rows: [[2, "ANA@x.com", "2024-03-10", 1], [1, "ana@x.com", "2024-01-05", 2], [3, "bo@x.com", "2024-02-01", 1], [5, "cy@x.com", "2024-01-20", 1], [4, "cy@x.com", "2024-01-20", 2], [6, "di@x.com", "2024-04-02", 1]],
          highlight: { rows: [1, 4], tone: "warning" },
          caption: "Output shown in the lesson (re-run: identical). `rn = 2` rows are the ones to discard. Contacts 4 and 5 tie on the date; the id tie-breaker keeps 5.",
        },
        { type: "code", lang: "sql", code: "WITH contacts (contact_id, email, name, updated_on) AS (\n  VALUES (1, 'ana@x.com', 'Ana', DATE '2024-01-05'),\n         (2, 'ANA@x.com', 'Ana B', DATE '2024-03-10'),\n         (3, 'bo@x.com', 'Bo', DATE '2024-02-01'),\n         (4, 'cy@x.com', 'Cy', DATE '2024-01-20'),\n         (5, 'cy@x.com', 'Cy L', DATE '2024-01-20'),\n         (6, 'di@x.com', 'Di', DATE '2024-04-02')\n), ranked AS (\n  SELECT *, ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY updated_on DESC, contact_id DESC) AS rn\n  FROM contacts\n), kept_window AS (\n  SELECT contact_id FROM ranked WHERE rn = 1\n), kept_distinct_on AS (\n  SELECT DISTINCT ON (lower(email)) contact_id\n  FROM contacts\n  ORDER BY lower(email), updated_on DESC, contact_id DESC\n)\nSELECT c.contact_id, c.name, c.updated_on,\n       c.contact_id IN (SELECT contact_id FROM kept_distinct_on) AS same_in_distinct_on\nFROM contacts AS c\nWHERE c.contact_id IN (SELECT contact_id FROM kept_window)\nORDER BY c.contact_id;", caption: "Example 3: the portable window version, checked against `DISTINCT ON`.", annotations: [
          { line: 12, note: "window: keep rn = 1" },
          { line: 14, note: "PostgreSQL shortcut" },
          { line: 16, note: "same order as the window" },
          { line: 19, note: "true if both agree" },
        ] },
        { type: "code", lang: "text", code: "contact_id | name | updated_on | same_in_distinct_on\n2 | Ana B | 2024-03-10 | true\n3 | Bo | 2024-02-01 | true\n5 | Cy L | 2024-01-20 | true\n6 | Di | 2024-04-02 | true", caption: "Output shown in the lesson (re-run: identical). One row per email; both methods keep the same rows." },
      ],
    },
    {
      id: "examples-4-6",
      heading: "Examples 4 to 6: gaps, islands, login streaks",
      kicker: "8",
      layout: "two-col",
      covers: ["Example 4: gaps with LEAD", "Example 5: islands with the row-number difference", "Example 6: login streaks per user"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT order_id AS gap_after, next_id AS next_present, next_id - order_id - 1 AS missing_count\nFROM (\n  SELECT order_id, LEAD(order_id) OVER (ORDER BY order_id) AS next_id\n  FROM orders\n  WHERE employee_id IN (1, 2, 3, 4)\n) AS t\nWHERE next_id - order_id > 1\nORDER BY order_id\nLIMIT 4;", caption: "Example 4: Northwind order ids are continuous (10248 to 10347, 100 orders), so only employees 1 to 4 are taken, to create gaps.", annotations: [
          { line: 3, note: "next id in the subset" },
          { line: 7, note: "a gap" },
        ] },
        { type: "code", lang: "text", code: "gap_after | next_present | missing_count\n10251 | 10257 | 5\n10260 | 10266 | 5\n10269 | 10275 | 5\n10278 | 10284 | 5", caption: "Output shown in the lesson (re-run: identical). The missing ids belong to other employees." },
        { type: "code", lang: "sql", code: "SELECT MIN(order_id) AS first_id, MAX(order_id) AS last_id, COUNT(*) AS island_size\nFROM (\n  SELECT order_id,\n         order_id - ROW_NUMBER() OVER (ORDER BY order_id) AS grp\n  FROM orders\n  WHERE employee_id IN (1, 2, 3, 4)\n) AS t\nGROUP BY grp\nORDER BY first_id\nLIMIT 4;", caption: "Example 5: same subset.", annotations: [
          { line: 4, note: "constant inside a run" },
          { line: 8, note: "one group per island" },
        ] },
        { type: "code", lang: "text", code: "first_id | last_id | island_size\n10248 | 10251 | 4\n10257 | 10260 | 4\n10266 | 10269 | 4\n10275 | 10278 | 4", caption: "Output shown in the lesson (re-run: identical). Each island ends where Example 4's gap starts." },
        { type: "code", lang: "sql", code: "WITH logins (user_id, login_date) AS (\n  VALUES ('u1', DATE '2024-01-01'), ('u1', DATE '2024-01-02'), ('u1', DATE '2024-01-03'),\n         ('u1', DATE '2024-01-05'), ('u1', DATE '2024-01-06'), ('u1', DATE '2024-01-09'),\n         ('u2', DATE '2024-01-10'), ('u2', DATE '2024-01-11'), ('u2', DATE '2024-01-12'),\n         ('u2', DATE '2024-01-13')\n), labelled AS (\n  SELECT user_id, login_date,\n         login_date - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY login_date))::int AS grp\n  FROM logins\n)\nSELECT user_id, MIN(login_date) AS streak_start, MAX(login_date) AS streak_end, COUNT(*) AS days\nFROM labelled\nGROUP BY user_id, grp\nORDER BY user_id, streak_start;", caption: "Example 6: numbered inside each user; `::int` so that date minus integer works.", annotations: [
          { line: 8, note: "a date label per streak" },
          { line: 13, note: "user and streak" },
        ] },
        { type: "code", lang: "text", code: "user_id | streak_start | streak_end | days\nu1 | 2024-01-01 | 2024-01-03 | 3\nu1 | 2024-01-05 | 2024-01-06 | 2\nu1 | 2024-01-09 | 2024-01-09 | 1\nu2 | 2024-01-10 | 2024-01-13 | 4", caption: "Output shown in the lesson (re-run: identical). u1's last login is a one-day island." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "9",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "The patterns at work", columns: [{ title: "Pattern" }, { title: "Use" }], rows: [
          { label: "Cleaning master data", cells: ["Examples 1 to 3", "customer, product and contact tables; event streams loaded twice by a pipeline"] },
          { label: "Missing records", cells: ["gaps, Example 4", "missing invoice numbers, days in a daily load, sensor readings: a completeness test"] },
          { label: "Streaks and uptime", cells: ["islands, Examples 5 and 6", "consecutive active days, uninterrupted subscriptions, longest run without errors"] },
          { label: "Sessions and periods", cells: ["one row per run", "a row per day collapsed to start and end: easier to join and report on"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "10",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`SELECT DISTINCT` expected to keep the latest row.",
            "`GROUP BY` with `MAX(updated_on)`: the row's other columns are lost.",
            "Raw email without `lower()`: misses `ANA@x.com`.",
            "No tie-breaker: tied rows kept or dropped arbitrarily.",
            "Islands on repeated values: wrong groups.",
            "`date - bigint`: `operator does not exist: date - bigint`.",
            "Expecting `LEAD` to find a gap before the first value.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`ROW_NUMBER ... rn = 1` or `DISTINCT ON`.",
            "A window keeps the whole row.",
            "Deduplicate on `lower(email)`.",
            "Add `id DESC` after the date.",
            "Deduplicate first.",
            "Cast the row number: `::int`.",
            "Compare with a known expected start.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Duplicate finder", md: "`GROUP BY key HAVING COUNT(*) > 1`" },
          { term: "Survivor", md: "`rn = 1` with newest first and an id tie-breaker; preview before deleting" },
          { term: "Gap / island", md: "gap: `next - current > 1`; island label: `value - ROW_NUMBER()`" },
          { term: "Dates", md: "cast the row number to `int`" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 56 preview",
      kicker: "11",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Query 1", md: "Orders of employees 6 and 7: islands of consecutive `order_id` as `first_id`, `last_id`, `island_size`, by `first_id`." },
          { title: "Query 2", md: "The gaps between islands: `gap_after`, `next_present`, `missing_count`." },
          { title: "Check", md: "`last_id - first_id + 1` = `island_size`; sizes add up to `SELECT COUNT(*) FROM orders WHERE employee_id IN (6, 7)`." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1) islands\nSELECT MIN(order_id) AS first_id, MAX(order_id) AS last_id, COUNT(*) AS island_size\nFROM (\n  SELECT order_id, order_id - ROW_NUMBER() OVER (ORDER BY order_id) AS grp\n  FROM orders\n  WHERE employee_id IN (6, 7)\n) AS t\nGROUP BY grp\nORDER BY first_id;\n\n-- (2) gaps\nSELECT order_id AS gap_after, next_id AS next_present, next_id - order_id - 1 AS missing_count\nFROM (\n  SELECT order_id, LEAD(order_id) OVER (ORDER BY order_id) AS next_id\n  FROM orders\n  WHERE employee_id IN (6, 7)\n) AS t\nWHERE next_id - order_id > 1\nORDER BY order_id;",
            run: "none",
            output: { kind: "text", text: "query 1: 11 islands of 3 ids each, 10252-10254 to 10342-10344 (33 orders = COUNT for employees 6 and 7)\nquery 2: 10 gaps of 6 missing ids each, 10254 > 10261 to 10335 > 10342" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run against the course's Northwind copy.",
            walkthrough: [
              { lines: [2, 9], md: "Island label `order_id - ROW_NUMBER()`, then `MIN`, `MAX`, `COUNT` per label." },
              { lines: [12, 19], md: "`LEAD` in a subquery, keep jumps above 1. 11 islands leave 10 gaps between them." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 56 (cohorts, retention, funnels)", md: "Run `SELECT customer_id, MIN(order_date) FROM orders GROUP BY customer_id ORDER BY 2, 1 LIMIT 5;` and think about what each customer's earliest date could be used for." },
      ],
    },
  ],
  takeaways: [
    "Define the duplicate key first; `GROUP BY key HAVING COUNT(*) > 1` finds duplicated keys.",
    "`ROW_NUMBER() OVER (PARTITION BY key ORDER BY newest DESC, id DESC)`: keep `rn = 1`; `DISTINCT ON` is the PostgreSQL shortcut.",
    "Preview duplicates before deleting; a deterministic tie-breaker avoids random survivors.",
    "A gap exists where `LEAD(v) - v > 1`; missing values are `v + 1` to `next - 1`.",
    "Islands: `value - ROW_NUMBER()` is constant inside a run; group by it for `MIN`, `MAX`, `COUNT`.",
    "Remove duplicate values before the island technique.",
  ],
});
