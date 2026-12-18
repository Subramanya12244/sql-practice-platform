import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e117.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "ROW_NUMBER() OVER (PARTITION BY key ORDER BY updated_at DESC, tie_breaker)\nSUM(x) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)\nSUM(x) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)\nLAG(x, 1) OVER (ORDER BY day)",
  /* 1 */ "conn.row_factory = sqlite3.Row                       # rows readable by name\ncols = [d[0] for d in cur.description]               # column names of the last query\nrows = [dict(zip(cols, r)) for r in cur.fetchall()]  # list of dicts\nwhile batch := cur.fetchmany(1000): ...              # bounded memory",
  /* 2 */ "CREATE TABLE feed (version_id int, order_id int, status text, updated_at date);\nINSERT INTO feed VALUES (1, 1, 'created', '2025-03-01'), (2, 1, 'paid', '2025-03-02'), (3, 2, 'created', '2025-03-02'),\n                        (4, 1, 'refunded', '2025-03-05'), (5, 2, 'paid', '2025-03-03'), (6, 3, 'created', '2025-03-04');\nSELECT order_id, status, updated_at\nFROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY updated_at DESC, version_id DESC) AS rn FROM feed) t\nWHERE rn = 1\nORDER BY order_id;",
  /* 3 */ "order_id | status | updated_at\n1 | refunded | 2025-03-05\n2 | paid | 2025-03-03\n3 | created | 2025-03-04",
  /* 4 */ "CREATE TABLE daily_rev (day date, cents int);\nINSERT INTO daily_rev VALUES ('2025-03-01', 1200), ('2025-03-02', 900), ('2025-03-03', 1500), ('2025-03-04', 1500),\n                             ('2025-03-05', 700), ('2025-03-06', 2100), ('2025-03-07', 1000);\nSELECT day, cents,\n       SUM(cents) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,\n       cents - LAG(cents) OVER (ORDER BY day) AS change,\n       SUM(cents) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS moving3\nFROM daily_rev\nORDER BY day;",
  /* 5 */ "day | cents | running | change | moving3\n2025-03-01 | 1200 | 1200 | NULL | 1200\n2025-03-02 | 900 | 2100 | -300 | 2100\n2025-03-03 | 1500 | 3600 | 600 | 3600\n2025-03-04 | 1500 | 5100 | 0 | 3900\n2025-03-05 | 700 | 5800 | -800 | 3700\n2025-03-06 | 2100 | 7900 | 1400 | 4300\n2025-03-07 | 1000 | 8900 | -1100 | 3800",
  /* 6 */ "import sqlite3\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE daily_rev (day TEXT, cents INTEGER)\")\nconn.executemany(\"INSERT INTO daily_rev VALUES (?, ?)\", [(\"2025-03-01\", 1200), (\"2025-03-02\", 900), (\"2025-03-03\", 1500), (\"2025-03-04\", 1500)])\nsql = \"SELECT day, cents, cents - LAG(cents) OVER (ORDER BY day) AS change FROM daily_rev ORDER BY day\"\ncur = conn.execute(sql)\ncols = [d[0] for d in cur.description]\nrows = [dict(zip(cols, r)) for r in cur.fetchall()]\nprint(cols)\nfor r in rows:\n    print(r[\"day\"], r[\"cents\"], \"no previous day\" if r[\"change\"] is None else r[\"change\"])\nconn.row_factory = sqlite3.Row\nfirst = conn.execute(sql).fetchone()\nprint(first[\"day\"], first[\"cents\"])",
  /* 7 */ "['day', 'cents', 'change']\n2025-03-01 1200 no previous day\n2025-03-02 900 -300\n2025-03-03 1500 600\n2025-03-04 1500 0\n2025-03-01 1200",
  /* 8 */ "import sqlite3\nimport pandas as pd\n\ndata = [(\"2025-03-01\", 1200), (\"2025-03-02\", 900), (\"2025-03-03\", 1500), (\"2025-03-04\", 1500), (\"2025-03-05\", 700)]\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE daily_rev (day TEXT, cents INTEGER)\")\nconn.executemany(\"INSERT INTO daily_rev VALUES (?, ?)\", data)\nsql = pd.read_sql(\"\"\"SELECT day, cents,\n    SUM(cents) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,\n    SUM(cents) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS moving3\n    FROM daily_rev ORDER BY day\"\"\", conn)\npdf = pd.DataFrame(data, columns=[\"day\", \"cents\"]).sort_values(\"day\")\npdf[\"running\"] = pdf[\"cents\"].cumsum()\npdf[\"moving3\"] = pdf[\"cents\"].rolling(3, min_periods=1).sum().astype(int)\nprint(sql[\"running\"].tolist() == pdf[\"running\"].tolist(), sql[\"moving3\"].tolist() == pdf[\"moving3\"].tolist())\nprint(sql[\"moving3\"].tolist())",
  /* 9 */ "True True\n[1200, 2100, 3600, 3900, 3700]",
  /* 10 */ "import sqlite3\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE events (event_id INTEGER, customer_id INTEGER, cents INTEGER)\")\nconn.executemany(\"INSERT INTO events VALUES (?,?,?)\", ((i, 1 + i % 5, 100 + i % 7) for i in range(1, 10001)))\ncur = conn.execute(\"\"\"SELECT event_id, customer_id,\n    SUM(cents) OVER (PARTITION BY customer_id ORDER BY event_id) AS running\n    FROM events ORDER BY event_id\"\"\")\nbatches, rows, top = 0, 0, 0\nwhile True:\n    batch = cur.fetchmany(4000)\n    if not batch:\n        break\n    batches += 1\n    rows += len(batch)\n    top = max(top, max(r[2] for r in batch))\nprint(\"batches:\", batches, \"rows:\", rows, \"largest running total:\", top)",
  /* 11 */ "batches: 3 rows: 10000 largest running total: 206004",
];

const EX_B = "SELECT version_id, updated_at::text AS updated_at,\n       RANK() OVER (PARTITION BY order_id ORDER BY updated_at DESC) AS rnk,\n       ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY updated_at DESC, version_id DESC) AS rn,\n       SUM(cents) OVER (ORDER BY updated_at) AS running_default,\n       SUM(cents) OVER (ORDER BY updated_at, version_id\n                        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_rows\nFROM feed\nORDER BY version_id;";
const EX_B_SETUP = "CREATE TABLE feed (version_id int, order_id int, updated_at date, cents int);\nINSERT INTO feed VALUES (1, 1, '2025-03-01', 100), (2, 1, '2025-03-02', 200), (3, 1, '2025-03-02', 300);";

/** Handwritten counterpart of content/daily/days/e117.md (Daily engineer path, day 117). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e117",
  sourceHash: "b97d7708611a",
  title: "Day 117: Window functions from Python",
  summary: "Pipelines push three window jobs into SQL (latest row per key with ROW_NUMBER and a tie-breaker, running totals and moving windows with an explicit ROWS frame, day-over-day change with LAG), then handle the result in Python by column name, with the first LAG's NULL handled explicitly, in fetchmany batches, and checked against the pandas twin.",
  author: "F10r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HRE", notes: ["HRE re-check 2026-12-18: frames-ties note now `ORDER BY updated_at DESC, version_id DESC` (verified); row label 'Stated `ROWS` frame'; rebuilt :4500 at 1280/390: 200, 0 page overflow (was 7 px), 0 console errors; gate and PDF pass. Content and visual passed.", "lead: fixed HRE [minor] (2026-12-18): tie-breaker example is now ORDER BY updated_at DESC, version_id DESC; row label shortened to 'Stated `ROWS` frame' (1280 px overflow).", "Content: changes-requested [minor]. sourceHash matches; read side by side with daily/days/e117.md in full; annotations checked line by line; 2 sql run on PGlite and 3 python run on .venv-daily all match; ties example re-run by the gate; transform rn values (4/2/1, 5/3, 6) re-derived.", "frames-ties / comparison note | 'Fix for ties in `ROW_NUMBER`: a complete ordering, e.g. `ORDER BY updated_at DESC, order_id`.' | 'Fix for ties in `ROW_NUMBER`: a complete ordering, e.g. `ORDER BY updated_at DESC, version_id DESC` (a column that differs inside the partition; `order_id` is the partition key, so it cannot break a tie).' [minor] (PGlite: with `..., order_id` two versions dated 2025-03-02 still RANK 1 and 1; the lesson's line 20 has the same slip)", "Visual: changes-requested [minor]. 1280 px light and dark: page overflows 7 px; cause: frames-ties comparison row label is the nowrap code `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. 390 px clean; PDF 14 pages clean.", "frames-ties / comparison row 2 label | '`ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`' | 'Stated `ROWS` frame' [minor] (DOM test at 1280: scrollWidth 1287 -> 1280 with this label; do not move the long clause into a cell, inline code there does not wrap either)"] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Use `ROW_NUMBER`, running `SUM`, `LAG` and a moving window in queries that a **pipeline** runs.",
          "Choose a window query for **latest row per key** and **change from the previous row** instead of Python loops.",
          "Handle results from Python as **tuples, dictionaries, `fetchmany` batches and DataFrames**.",
          "**Check** a window query against the equivalent pandas calculation.",
        ] },
      ],
    },
    {
      id: "windows-in-pipeline",
      heading: "Windows in a pipeline",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Windows in a pipeline"],
      blocks: [
        { type: "callout", tone: "definition", title: "Window function", md: "A value **for each row** from a related set of rows (its window), **without collapsing** rows as `GROUP BY` does: `function() OVER (PARTITION BY ... ORDER BY ...)`." },
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "feed + ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY updated_at DESC, version_id DESC)", columns: ["version_id", "order_id", "status", "updated_at", "rn"], rows: [
            [4, 1, "refunded", "2025-03-05", 1], [2, 1, "paid", "2025-03-02", 2], [1, 1, "created", "2025-03-01", 3],
            [5, 2, "paid", "2025-03-03", 1], [3, 2, "created", "2025-03-02", 2],
            [6, 3, "created", "2025-03-04", 1],
          ], highlight: { rows: [0, 3, 5], tone: "result" } }],
          op: "WHERE rn = 1",
          opLang: "sql",
          output: { type: "table", columns: ["order_id", "status", "updated_at"], rows: [[1, "refunded", "2025-03-05"], [2, "paid", "2025-03-03"], [3, "created", "2025-03-04"]] },
          caption: "Job 1, **deduplicate to the latest row**, on Example 1's feed. `rn` values computed by running the inner query on PGlite; the output is the lesson's printed result.",
        },
        { type: "comparison", title: "Three jobs in almost every pipeline", columns: [{ title: "Window" }], rows: [
          { label: "Latest row per key", cells: ["`ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY updated_at DESC)`, keep `rn = 1`"] },
          { label: "Running total / moving window", cells: ["`SUM(cents) OVER (ORDER BY day)`; seven days: `ROWS BETWEEN 6 PRECEDING AND CURRENT ROW`"] },
          { label: "Change from the previous row", cells: ["`cents - LAG(cents) OVER (ORDER BY day)`"] },
        ] },
      ],
    },
    {
      id: "why-sql",
      heading: "Why push these into SQL",
      kicker: "3",
      layout: "wide",
      covers: ["Why push these into SQL"],
      blocks: [
        { type: "compare",
          left: { title: "Python loop", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["tracks \"latest row seen per key\" by hand", "longer, slower on big tables", "easy to get wrong on ties and ordering"] }] },
          right: { title: "Window query", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["runs next to the data", "returns only the final rows", "states the intent in one line"] }] },
          verdict: "Day 115's pushdown rule: per-key ranking or ordered running values over millions of rows belong in SQL. Days 124-128 use it on upserted and feed-appended tables.",
        },
      ],
    },
    {
      id: "frames-ties",
      heading: "Frames and ties",
      kicker: "4",
      layout: "wide",
      covers: ["Frames and ties"],
      blocks: [
        { type: "comparison", title: "Default frame vs stated frame", columns: [{ title: "Frame" }, { title: "Tied ORDER BY values" }], rows: [
          { label: "`ORDER BY` only (default)", cells: ["first row to the current row, **peers included**", "share one running total (PostgreSQL and SQLite)"], verdict: "neutral" },
          { label: "Stated `ROWS` frame", cells: ["strictly row by row", "each row its own running value"], verdict: "good" },
          { label: "`ROW_NUMBER` without a tie-breaker", cells: ["", "arbitrary but valid numbering: two runs may keep **different rows**"], verdict: "bad" },
        ], note: "Fix for ties in `ROW_NUMBER`: a complete ordering, e.g. `ORDER BY updated_at DESC, version_id DESC`." },
        {
          type: "example",
          example: {
            title: "Ties checked on PGlite: RANK vs ROW_NUMBER, default vs ROWS frame",
            lang: "sql",
            setup: EX_B_SETUP,
            code: EX_B,
            run: "pglite",
            output: { kind: "table", columns: ["version_id", "updated_at", "rnk", "rn", "running_default", "running_rows"], rows: [
              [1, "2025-03-01", 3, 3, 100, 100],
              [2, "2025-03-02", 1, 2, 600, 300],
              [3, "2025-03-02", 1, 1, 600, 600],
            ] },
            walkthrough: [
              { lines: [2, 2], md: "Versions 2 and 3 tie on `updated_at`: `RANK` gives both 1, so `WHERE rnk = 1` would keep **two** rows for order 1." },
              { lines: [3, 3], md: "`ROW_NUMBER` with the tie-breaker `version_id DESC` gives 1 only to version 3." },
              { lines: [4, 4], md: "Default frame: the tied rows are peers and both show 600." },
              { lines: [5, 6], md: "Stated `ROWS` frame (with a tie-breaker in the order): 300, then 600, row by row." },
            ],
          },
        },
      ],
    },
    {
      id: "ranking-function",
      heading: "Choosing the ranking function",
      kicker: "5",
      layout: "wide",
      covers: ["Choosing the ranking function"],
      blocks: [
        { type: "comparison", title: "For deduplication", columns: [{ title: "Tied rows get" }, { title: "Filter on 1 keeps" }], rows: [
          { label: "`ROW_NUMBER`", cells: ["different numbers, always", "exactly one row per key"], verdict: "good" },
          { label: "`RANK`", cells: ["the same number", "possibly two rows: the duplicate you wanted to remove"], verdict: "bad" },
          { label: "`DENSE_RANK`", cells: ["the same number", "possibly two rows"], verdict: "bad" },
        ], note: "The cost shows up late: a primary key rejects the duplicate or, worse, there is none and it flows into every total." },
      ],
    },
    {
      id: "results-python",
      heading: "Handling results from Python",
      kicker: "6",
      layout: "wide",
      covers: ["Handling results from Python"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Four ways to take rows out of a cursor",
            desc: "A query's rows arrive by default as tuples, read by position, which breaks when the select list changes. Setting conn.row_factory = sqlite3.Row makes rows readable by column name; dictionaries built from cursor.description do the same. fetchmany(n) in a loop, or iterating the cursor, holds one batch; fetchall pulls everything. pd.read_sql gives a DataFrame with named, typed columns. The first LAG of a window arrives as None and must be handled before arithmetic, because None - 5 raises TypeError.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cur", label: "cursor", shape: "db" },
              { id: "tup", label: "tuple (default)", sub: "by position: fragile", tone: "warning" },
              { id: "row", label: "sqlite3.Row / dict", sub: "by column name", tone: "result" },
              { id: "fm", label: "fetchmany(n)", sub: "one batch in memory", tone: "result" },
              { id: "df", label: "pd.read_sql", sub: "named, typed columns", tone: "result" },
              { id: "none", label: "first LAG = None", sub: "handle before arithmetic", shape: "note", tone: "warning" },
            ],
            edges: [
              { from: "cur", to: "tup" },
              { from: "cur", to: "row" },
              { from: "cur", to: "fm" },
              { from: "cur", to: "df" },
              { from: "row", to: "none", style: "dashed" },
            ],
          },
        },
      ],
    },
    {
      id: "pandas-check",
      heading: "Checking against pandas",
      kicker: "7",
      layout: "wide",
      covers: ["Checking against pandas"],
      blocks: [
        { type: "comparison", title: "Each window function has a pandas twin", columns: [{ title: "SQL" }, { title: "pandas" }], rows: [
          { label: "Row numbering", cells: ["`ROW_NUMBER()`", "`rank(method=\"first\")` or `cumcount()`"] },
          { label: "Running total", cells: ["`SUM(x) OVER (ORDER BY ...)`", "`cumsum()`"] },
          { label: "Previous row", cells: ["`LAG(x)`", "`shift(1)`"] },
          { label: "Moving sum", cells: ["`ROWS BETWEEN 2 PRECEDING AND CURRENT ROW`", "`rolling(3, min_periods=1).sum()`"] },
          { label: "Partition", cells: ["`PARTITION BY`", "`groupby`"] },
        ], note: "Compute both on a small table and compare: the way to trust a window query and catch an **off-by-one frame** (3 preceding instead of 2)." },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters in data work",
      kicker: "8",
      covers: ["Why it matters in data work"],
      blocks: [
        { type: "callout", tone: "result", title: "The first two transformations after loading", md: "Latest-record-per-key and day-over-day change. In SQL they keep the heavy part in the database and the definitions in one place, and give Python a small, typed result to chart or load further." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[0], caption: "The four window forms (syntax template).", annotations: [
          { line: 1, note: "Dedupe with a tie-breaker." },
          { line: 2, note: "Strict running total." },
          { line: 3, note: "3-row moving sum." },
          { line: 4, note: "Previous row." },
        ] },
        { type: "code", lang: "python", code: SRC[1], caption: "Result handling (template: `conn`, `cur` from your code; `...` is the batch work).", annotations: [
          { line: 1, note: "Rows by name." },
          { line: 2, note: "Column names." },
          { line: 3, note: "List of dicts." },
          { line: 4, note: "Bounded memory." },
        ] },
        { type: "table", columns: ["Item", "What it does or returns"], rows: [
          ["`ROW_NUMBER() OVER (...)`", "1, 2, 3 within each partition in the stated order; ties are broken only by extra ORDER BY columns."],
          ["`SUM(x) OVER (ORDER BY ...)`", "Running total; state the frame for row-by-row behaviour."],
          ["`LAG(x, n)`", "The value n rows earlier in the window; NULL when there is none."],
          ["`cur.description`", "Sequence of column descriptors; first item of each is the name."],
          ["`cur.fetchmany(n)`", "Next n rows, empty list at the end."],
          ["`sqlite3.Row`", "Row type readable by index and by column name."],
          ["`cumsum()`, `shift(1)`, `rolling(n)`", "The pandas twins of running sum, `LAG` and moving window."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: latest row per key (PostgreSQL, PGlite)",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Latest row per key (PostgreSQL, PGlite)"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[2], caption: "Example 1: order 1 sent three times, order 2 twice.", annotations: [
          { line: 5, note: "Newest first; `version_id` breaks ties." },
          { line: 6, note: "Filter outside: windows run after `WHERE`." },
        ] },
        { type: "code", lang: "text", code: SRC[3], caption: "Output shown in the lesson (re-run on PGlite: matches). Drawn in section 2." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why rn = 1 needs a subquery",
            desc: "WHERE runs before window functions, so WHERE rn = 1 in the same SELECT fails: rn does not exist yet. The inner query computes rn over the feed; the outer query filters rn = 1 and orders the result.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "f", label: "FROM feed" },
              { id: "w", label: "WHERE", sub: "rn not known yet", tone: "warning" },
              { id: "win", label: "ROW_NUMBER() ... AS rn", tone: "highlight" },
              { id: "outer", label: "outer: WHERE rn = 1", tone: "result" },
            ],
            edges: [
              { from: "f", to: "w" },
              { from: "w", to: "win" },
              { from: "win", to: "outer", label: "subquery t" },
            ],
          },
        },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: running total, change and moving sum (PostgreSQL, PGlite)",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 2: Running total, change and moving sum (PostgreSQL, PGlite)"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[4], caption: "Example 2: seven days of revenue.", annotations: [
          { line: 5, note: "Strict running total." },
          { line: 6, note: "Change; NULL on day 1." },
          { line: 7, note: "3-day moving sum, explicit frame." },
        ] },
        { type: "code", lang: "text", code: SRC[5], caption: "Output shown in the lesson (re-run on PGlite: matches)." },
        {
          type: "dataframe",
          name: "frame for 2025-03-04",
          columns: ["day", "cents", "running", "change", "moving3"],
          rows: [
            ["2025-03-01", 1200, 1200, null, 1200],
            ["2025-03-02", 900, 2100, -300, 2100],
            ["2025-03-03", 1500, 3600, 600, 3600],
            ["2025-03-04", 1500, 5100, 0, 3900],
            ["2025-03-05", 700, 5800, -800, 3700],
          ],
          highlight: { rows: [1, 2, 3], tone: "highlight" },
          caption: "`ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` on 03-04: 900 + 1500 + 1500 = 3900. The first two moving sums use fewer than three rows.",
        },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: the same window from Python, with named results",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: The same window from Python, with named results"],
      blocks: [
        { type: "code", lang: "python", code: SRC[6], caption: "Example 3: `sqlite3`, same window syntax.", annotations: [
          { line: 8, note: "Names from `cursor.description`." },
          { line: 9, note: "Rows as dictionaries." },
          { line: 12, note: "`None` labelled before arithmetic." },
          { line: 13, note: "Rows readable by name." },
          { line: 15, note: "`first[\"day\"]`, not `first[0]`." },
        ] },
        { type: "code", lang: "text", code: SRC[7], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: check the window against pandas",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 4: Check the window against pandas"],
      blocks: [
        { type: "code", lang: "python", code: SRC[8], caption: "Example 4: SQL window and pandas twin on the same five days.", annotations: [
          { line: 9, note: "SQL running total." },
          { line: 10, note: "SQL 3-row moving sum." },
          { line: 13, note: "pandas twin: `cumsum`." },
          { line: 14, note: "pandas twin: `rolling(3, min_periods=1)`." },
          { line: 15, note: "Compare both columns." },
        ] },
        { type: "code", lang: "text", code: SRC[9], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: stream a window result in batches",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 5: Stream a window result in batches"],
      blocks: [
        { type: "code", lang: "python", code: SRC[10], caption: "Example 5: 10,000 events, batches of 4,000.", annotations: [
          { line: 7, note: "Running total per customer." },
          { line: 11, note: "One batch at a time." },
          { line: 12, note: "Empty list = end." },
          { line: 16, note: "Result kept in Python." },
        ] },
        { type: "code", lang: "text", code: SRC[11], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches): 4,000 + 4,000 + 2,000 rows." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Windows at work", columns: [{ title: "How" }], rows: [
          { label: "Deduplicating a feed", cells: ["Example 1's `ROW_NUMBER` filter: one current row per key before loading."] },
          { label: "Trend monitoring", cells: ["Running totals, change and moving sums (Example 2) feed charts and catch sudden drops."] },
          { label: "Typed results", cells: ["Rows by name or as dicts (Example 3) survive a changed select list."] },
          { label: "Trusting a rewrite", cells: ["Compare the window query with pandas (Example 4) when a calculation moves."] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "16",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`WHERE rn = 1` in the same `SELECT`.",
            "`ROW_NUMBER` ordered only by a tied timestamp.",
            "Default frame: equal running totals on ties.",
            "Arithmetic on the first `LAG`'s `None`.",
            "`fetchall()` on millions of rows.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Wrap in a subquery or CTE.",
            "Add a tie-breaker.",
            "State `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`.",
            "Handle it or use `COALESCE`.",
            "`fetchmany` or a chunked `read_sql`.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Dedupe", md: "`ROW_NUMBER() OVER (PARTITION BY key ORDER BY updated_at DESC, id DESC)`, keep `rn = 1`" },
          { term: "Running", md: "`SUM(x) OVER (ORDER BY d ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)`; change: `x - LAG(x)`" },
          { term: "Names", md: "`sqlite3.Row` or `cursor.description`" },
          { term: "Twins", md: "`cumsum`, `shift(1)`, `rolling(n, min_periods=1)`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 118 preview",
      kicker: "17",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "readings(sensor, ts, value)", md: "Eight rows over two sensors." },
          { title: "Two queries", md: "Latest reading per sensor; each reading with the change from that sensor's previous one." },
          { title: "Check with pandas", md: "`groupby().tail(1)` after sorting and `groupby().diff()`: agree row by row." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 118 (charts with Matplotlib)", md: "Run `python -c \"import matplotlib; print(matplotlib.__version__)\"` on your machine; `pip install matplotlib` if it fails." },
      ],
    },
  ],
  takeaways: [
    "A window function adds a value to every row from related rows; `GROUP BY` collapses rows.",
    "`ROW_NUMBER() ... = 1` keeps the latest row per key; add a tie-breaker; never `RANK` for dedupe.",
    "State the frame (`ROWS BETWEEN ...`) when a running or moving value must be strictly row by row.",
    "Read results by column name, handle the NULL of `LAG`, and stream big results with `fetchmany`.",
    "Compare a window query with its pandas twin on small data.",
  ],
});
