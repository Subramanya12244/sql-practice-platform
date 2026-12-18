import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e115.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "df = pd.read_sql(\"SELECT status, SUM(amount_cents) AS cents FROM events GROUP BY status\", conn)   # pushdown\ndf = pd.read_sql(\"SELECT * FROM events\", conn).groupby(\"status\")[\"amount_cents\"].sum()             # fetch all\nfor chunk in pd.read_sql(\"SELECT ... FROM events\", conn, chunksize=5000):                         # chunked\n    total += chunk[\"amount_cents\"].sum()",
  /* 1 */ "import sqlite3\nimport pandas as pd\n\ndef build_events(n):\n    conn = sqlite3.connect(\":memory:\")\n    conn.execute(\"\"\"CREATE TABLE events (event_id INTEGER PRIMARY KEY, customer_id INTEGER,\n        amount_cents INTEGER, status TEXT, created_at TEXT)\"\"\")\n    statuses = [\"paid\", \"paid\", \"paid\", \"refunded\", \"paid\", \"failed\"]\n    conn.executemany(\"INSERT INTO events VALUES (?,?,?,?,?)\",\n        ((i, 1 + (i * 5) % 97, 500 + (i * 37) % 89 * 50, statuses[i % 6], f\"2025-03-{1 + (i * 13) % 28:02d}\") for i in range(1, n + 1)))\n    return conn\n\nconn = build_events(12000)\nplan_a = pd.read_sql(\"SELECT status, SUM(amount_cents) AS cents FROM events GROUP BY status ORDER BY status\", conn)\nall_rows = pd.read_sql(\"SELECT * FROM events\", conn)\nplan_b = all_rows.groupby(\"status\")[\"amount_cents\"].sum().reset_index(name=\"cents\").sort_values(\"status\")\nprint(plan_a.to_string(index=False))\nprint(\"same answer:\", plan_a[\"cents\"].tolist() == plan_b[\"cents\"].tolist())\nprint(\"plan A moved\", plan_a.shape, \"plan B moved\", all_rows.shape)",
  /* 2 */ "  status    cents\n  failed  5405350\n    paid 21620400\nrefunded  5379000\nsame answer: True\nplan A moved (3, 2) plan B moved (12000, 5)",
  /* 3 */ "import sqlite3\nimport pandas as pd\n\ndef build_events(n):\n    conn = sqlite3.connect(\":memory:\")\n    conn.execute(\"\"\"CREATE TABLE events (event_id INTEGER PRIMARY KEY, customer_id INTEGER,\n        amount_cents INTEGER, status TEXT, created_at TEXT)\"\"\")\n    statuses = [\"paid\", \"paid\", \"paid\", \"refunded\", \"paid\", \"failed\"]\n    conn.executemany(\"INSERT INTO events VALUES (?,?,?,?,?)\",\n        ((i, 1 + (i * 5) % 97, 500 + (i * 37) % 89 * 50, statuses[i % 6], f\"2025-03-{1 + (i * 13) % 28:02d}\") for i in range(1, n + 1)))\n    return conn\n\nconn = build_events(12000)\nplans = {\n    \"fetch everything\": \"SELECT * FROM events\",\n    \"needed columns, paid rows\": \"SELECT created_at, amount_cents FROM events WHERE status = 'paid'\",\n    \"aggregate in SQL\": \"SELECT created_at, SUM(amount_cents) AS cents FROM events WHERE status = 'paid' GROUP BY created_at\",\n}\nfor name, sql in plans.items():\n    df = pd.read_sql(sql, conn)\n    print(f\"{name}: {df.shape[0]} rows x {df.shape[1]} columns = {df.shape[0] * df.shape[1]} cells\")",
  /* 4 */ "fetch everything: 12000 rows x 5 columns = 60000 cells\nneeded columns, paid rows: 8000 rows x 2 columns = 16000 cells\naggregate in SQL: 28 rows x 2 columns = 56 cells",
  /* 5 */ "import sqlite3\nimport pandas as pd\n\ndef build_events(n):\n    conn = sqlite3.connect(\":memory:\")\n    conn.execute(\"\"\"CREATE TABLE events (event_id INTEGER PRIMARY KEY, customer_id INTEGER,\n        amount_cents INTEGER, status TEXT, created_at TEXT)\"\"\")\n    statuses = [\"paid\", \"paid\", \"paid\", \"refunded\", \"paid\", \"failed\"]\n    conn.executemany(\"INSERT INTO events VALUES (?,?,?,?,?)\",\n        ((i, 1 + (i * 5) % 97, 500 + (i * 37) % 89 * 50, statuses[i % 6], f\"2025-03-{1 + (i * 13) % 28:02d}\") for i in range(1, n + 1)))\n    return conn\n\nconn = build_events(12000)\ntotal, chunks, biggest = 0, 0, 0\nfor chunk in pd.read_sql(\"SELECT amount_cents FROM events WHERE status = 'paid'\", conn, chunksize=5000):\n    chunks += 1\n    biggest = max(biggest, len(chunk))\n    total += int(chunk[\"amount_cents\"].sum())\ndirect = conn.execute(\"SELECT SUM(amount_cents) FROM events WHERE status = 'paid'\").fetchone()[0]\nprint(\"chunks:\", chunks, \"largest chunk:\", biggest)\nprint(\"chunked total == SQL total:\", total == direct)",
  /* 6 */ "chunks: 2 largest chunk: 5000\nchunked total == SQL total: True",
  /* 7 */ "import sqlite3\nimport pandas as pd\n\ndef build_events(n):\n    conn = sqlite3.connect(\":memory:\")\n    conn.execute(\"\"\"CREATE TABLE events (event_id INTEGER PRIMARY KEY, customer_id INTEGER,\n        amount_cents INTEGER, status TEXT, created_at TEXT)\"\"\")\n    statuses = [\"paid\", \"paid\", \"paid\", \"refunded\", \"paid\", \"failed\"]\n    conn.executemany(\"INSERT INTO events VALUES (?,?,?,?,?)\",\n        ((i, 1 + (i * 5) % 97, 500 + (i * 37) % 89 * 50, statuses[i % 6], f\"2025-03-{1 + (i * 13) % 28:02d}\") for i in range(1, n + 1)))\n    return conn\n\nconn = build_events(12000)\ndaily = pd.read_sql(\"SELECT created_at AS day, SUM(amount_cents) AS cents FROM events WHERE status = 'paid' GROUP BY created_at\", conn, parse_dates=[\"day\"])\nnames = {0: \"Mon\", 1: \"Tue\", 2: \"Wed\", 3: \"Thu\", 4: \"Fri\", 5: \"Sat\", 6: \"Sun\"}\ndaily[\"weekday\"] = daily[\"day\"].dt.dayofweek.map(names)\nby_weekday = daily.groupby(\"weekday\")[\"cents\"].sum().sort_values(ascending=False, kind=\"stable\")\nprint(len(daily), \"daily rows moved\")\nprint(by_weekday.head(3).to_string())",
  /* 8 */ "28 daily rows moved\nweekday\nSat    3090850\nFri    3090500\nThu    3089450",
  /* 9 */ "import sqlite3\nimport pandas as pd\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE t (grp TEXT, v INTEGER)\")\nconn.executemany(\"INSERT INTO t VALUES (?, ?)\", [(\"a\", 10), (\"a\", None), (\"b\", None)])\nprint(conn.execute(\"SELECT grp, AVG(v), SUM(v) FROM t GROUP BY grp ORDER BY grp\").fetchall())\ndf = pd.read_sql(\"SELECT * FROM t\", conn)\nprint(df.groupby(\"grp\")[\"v\"].agg([\"mean\", \"sum\"]).reset_index().values.tolist())",
  /* 10 */ "[('a', 10.0, 10), ('b', None, None)]\n[['a', 10.0, 10.0], ['b', nan, 0.0]]",
];

const EX_A = "import pandas as pd\n\ndf = pd.DataFrame({\"grp\": [\"a\", \"a\", \"b\"], \"v\": [10, None, None]})\nprint(df.groupby(\"grp\")[\"v\"].sum().tolist())\nprint(df.groupby(\"grp\")[\"v\"].sum(min_count=1).tolist())";
const EX_A_OUT = "[10.0, 0.0]\n[10.0, nan]";

/** Handwritten counterpart of content/daily/days/e115.md (Daily engineer path, day 115). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e115",
  sourceHash: "795b46f093bf",
  title: "Day 115: SQL or pandas: where should the work happen?",
  summary: "The same answer can be computed in the database or in pandas after fetching; pushdown (filter, aggregate, select columns in SQL) moves fewer cells (rows times columns), chunked reading bounds memory but still moves every row, a hybrid plan does the heavy work in SQL and finishes small results in pandas, and moved logic must be compared because details such as NULL sums differ.",
  author: "F10r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HRE", notes: ["Content: passed. sourceHash matches; read side by side with daily/days/e115.md in full; annotations checked line by line; 5 python run blocks re-run with .venv-daily (all match: (3, 2) vs (12000, 5); 60000/16000/56 cells; 2 chunks, largest 5000; Sat/Fri/Thu); min_count example re-run by the gate.", "Visual: passed. Preview :4500 (dist-site-rv), e2e/dual-qa-hre.spec.ts at 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 page overflow, switcher once, no empty or clipped figure, no overlaps, no low contrast, no heading skips; PDF 16 pages, every section, nothing outside the page, no blank page (src/test/dualQaPdfHre.test.ts)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "**Pushdown**: let the database filter, aggregate and join before data reaches Python.",
          "Measure a plan's cost as **rows and cells moved** into Python; compare two plans for the same answer.",
          "Read a large result in **chunks** with `read_sql(chunksize=...)` to keep memory bounded.",
          "Decide, per step, whether **SQL, pandas or a split** is the right place.",
        ] },
      ],
    },
    {
      id: "two-places",
      heading: "Two places to compute",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Two places to compute"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Same answer, two plans: what crosses into Python",
            desc: "The database (PostgreSQL in production, sqlite3 in the runnable code) holds the 12,000 events. Plan A runs GROUP BY status in the database and sends back 3 rows by 2 columns. Plan B runs SELECT * and sends 12,000 rows by 5 columns, then groups in pandas on the worker. Both give the same three totals (Example 1).",
            provenance: "real",
            direction: "right",
            groups: [{ id: "db", label: "database", style: "dashed" }, { id: "py", label: "Python + pandas", style: "dashed" }],
            nodes: [
              { id: "ev", label: "events", sub: "12,000 rows", shape: "db", group: "db" },
              { id: "gb", label: "GROUP BY status", sub: "in SQL", group: "db", tone: "result" },
              { id: "a", label: "plan A: (3, 2)", sub: "6 cells moved", group: "py", tone: "result" },
              { id: "all", label: "plan B: (12000, 5)", sub: "60,000 cells moved", group: "py", tone: "warning" },
              { id: "pg", label: "groupby in pandas", sub: "same 3 totals", group: "py" },
            ],
            edges: [
              { from: "ev", to: "gb" },
              { from: "gb", to: "a", label: "3 rows" },
              { from: "ev", to: "all", label: "SELECT *: every row", style: "dashed" },
              { from: "all", to: "pg" },
            ],
          },
        },
      ],
    },
    {
      id: "pushdown",
      heading: "Pushdown",
      kicker: "3",
      layout: "wide",
      covers: ["Pushdown"],
      blocks: [
        { type: "callout", tone: "definition", title: "Pushdown", md: "Move work **down to the database**, close to the data, so less data travels: `WHERE`, `GROUP BY`, a column list instead of `SELECT *`, joins of tables that live together." },
        { type: "steps", items: [
          { title: "Read", md: "every fetched row is read from storage" },
          { title: "Serialise and send", md: "over the network" },
          { title: "Turn into Python objects", md: "and hold them in memory" },
        ] },
        { type: "margin", tone: "definition", md: "The database uses **indexes** and compiled code on stored pages, and sends back only the result: 50 million rows cannot fit a laptop DataFrame, but their `GROUP BY` returns a few hundred rows in seconds." },
        { type: "comparison", title: "Cells moved = rows × columns (machine-independent, so no timings)", columns: [{ title: "Rows" }, { title: "Columns" }, { title: "Cells" }], rows: [
          { label: "Fetch everything", cells: ["12000", "5", "60000"], verdict: "bad" },
          { label: "Needed columns, paid rows", cells: ["8000", "2", "16000"], verdict: "neutral" },
          { label: "Aggregate in SQL", cells: ["28", "2", "56"], verdict: "good" },
        ], note: "\"Paid revenue per day\", three plans: Example 2's printed output." },
      ],
    },
    {
      id: "chunking",
      heading: "Memory and chunking",
      kicker: "4",
      layout: "wide",
      covers: ["Memory and chunking"],
      blocks: [
        { type: "bullets", style: "number", items: [
          "**Push the aggregation into SQL.**",
          "Select only the needed **columns** and filter **rows**.",
          "Read in **chunks**: the fallback when SQL cannot express the logic.",
        ] },
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "Chunked reading: one chunk in memory, a running result",
            desc: "pd.read_sql(sql, conn, chunksize=5000) returns an iterator of DataFrames of up to 5000 rows. Each chunk updates the running total and is then dropped, so only one chunk is held at a time. In Example 3 the 8,000 paid rows arrive as 2 chunks (largest 5,000) and the total equals the SQL total. Collecting every chunk in a list would rebuild the whole table in memory.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "read_sql(chunksize=5000)", shape: "pill" },
              { id: "c", label: "chunk ≤ 5000 rows", tone: "highlight" },
              { id: "t", label: "total += chunk sum" },
              { id: "done", label: "iterator exhausted", sub: "total == SQL total", tone: "result" },
              { id: "bad", label: "never: list of chunks", sub: "whole table again", shape: "note", tone: "warning" },
            ],
            edges: [
              { from: "q", to: "c", label: "next()" },
              { from: "c", to: "t" },
              { from: "t", to: "c", label: "next chunk" },
              { from: "t", to: "done", label: "no more" },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "A DataFrame lives entirely in RAM, and pandas often needs more than the raw size while it works (copies in `merge` or `sort`). Chunking bounds memory but **still moves every row**." },
      ],
    },
    {
      id: "when-pandas",
      heading: "When pandas is the right place",
      kicker: "5",
      layout: "wide",
      covers: ["When pandas is the right place"],
      blocks: [
        { type: "comparison", title: "Which place for which job", columns: [{ title: "SQL" }, { title: "pandas" }], rows: [
          { label: "Data size", cells: ["large", "already small, used many times"] },
          { label: "Logic", cells: ["expressible in SQL; an index applies", "regex with custom rules, a Python function, a small in-memory list (exchange rates from a config)"] },
          { label: "Sharing", cells: ["many people need the same metric definition (a view or query)", "quick local exploration"] },
          { label: "Consistency", cells: ["must agree with other database consumers", ""] },
        ], note: "Good default: **hybrid**. Push down the filter and heavy aggregation; bring the small result into pandas for final reshaping and charting." },
      ],
    },
    {
      id: "trade-offs",
      heading: "Trade-offs to keep in mind",
      kicker: "6",
      layout: "wide",
      covers: ["Trade-offs to keep in mind"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three questions before choosing",
            desc: "Ask how many rows the table has now and in a year, and how many the answer needs. If the two numbers are far apart, push down. Then ask whether the logic exists in SQL or needs something only Python has. If it needs Python, push down as far as the SQL stays simple, then finish in pandas; otherwise keep it in SQL.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q1", label: "rows now / in a year?", shape: "diamond" },
              { id: "q2", label: "rows the answer needs?", shape: "diamond" },
              { id: "pd", label: "push down", tone: "result" },
              { id: "q3", label: "logic needs Python?", shape: "diamond" },
              { id: "sql", label: "keep it in SQL", tone: "result" },
              { id: "hy", label: "simple SQL, then pandas", tone: "highlight" },
            ],
            edges: [
              { from: "q1", to: "q2" },
              { from: "q2", to: "pd", label: "far apart" },
              { from: "pd", to: "q3" },
              { from: "q3", to: "sql", label: "no" },
              { from: "q3", to: "hy", label: "yes" },
            ],
          },
        },
        { type: "comparison", title: "Costs on each side", columns: [{ title: "SQL logic" }, { title: "pandas logic" }], rows: [
          { label: "Strength", cells: ["versioned with the database, fast", "easy to unit test in Python"] },
          { label: "Weakness", cells: ["harder to unit test line by line", "may fetch too much"] },
          { label: "As the table grows", cells: ["pushdown plan usually stays flat", "fetch-everything plan slows linearly"] },
        ], note: "Aggregates can differ in NULL handling, integer division and rounding, and tie order: **compare results** when logic moves. \"Fast on my sample\" is not evidence." },
        { type: "compare",
          left: { title: "\"SQL is always faster\"", tone: "warning", blocks: [{ type: "prose", md: "A query with no usable index that scans a huge table repeatedly can be slower than one fetch and a pandas pass." }] },
          right: { title: "\"pandas is easier, fetch everything\"", tone: "warning", blocks: [{ type: "prose", md: "The one that crashes pipelines at scale." }] },
          verdict: "Think in terms of **what moves**, not which tool feels familiar.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "7",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: SRC[0], caption: "Three plans side by side (template: `conn`, `total` and the column list are yours).", annotations: [
          { line: 1, note: "Pushdown: 3 rows back." },
          { line: 2, note: "Fetch all, group in pandas." },
          { line: 3, note: "Chunked: iterator of DataFrames." },
          { line: 4, note: "Running result per chunk." },
        ] },
        { type: "table", columns: ["Item", "What it does or returns"], rows: [
          ["`pd.read_sql(sql, conn)`", "Runs the query and returns a DataFrame."],
          ["`chunksize=n`", "Returns an iterator of DataFrames with up to n rows each."],
          ["`df.shape`", "`(rows, columns)`; rows times columns is the cells moved."],
          ["`df.groupby(col)[x].sum()`", "The pandas version of `GROUP BY` with `SUM`."],
          ["`WHERE`, `GROUP BY`, column list", "The SQL tools of pushdown: fewer rows, fewer columns, aggregated."],
          ["`df[col].map(dict)`", "Looks values up in a Python dict, work that SQL cannot reach."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: the same answer from two plans",
      kicker: "8",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The same answer from two plans"],
      blocks: [
        { type: "code", lang: "python", code: SRC[1], caption: "Example 1: 12,000 events, two plans.", annotations: [
          { line: 4, note: "Synthetic `events` table." },
          { line: 14, note: "Plan A: `GROUP BY` in SQL." },
          { line: 15, note: "Plan B: fetch every row..." },
          { line: 16, note: "...and group in pandas." },
          { line: 19, note: "What moved: the shapes." },
        ] },
        { type: "code", lang: "text", code: SRC[2], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches). Drawn in section 2." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: cells moved",
      kicker: "9",
      layout: "two-col",
      covers: ["Example 2: Cells moved"],
      blocks: [
        { type: "code", lang: "python", code: SRC[3], caption: "Example 2: three plans for \"paid revenue per day\".", annotations: [
          { line: 15, note: "Every row, every column." },
          { line: 16, note: "Two columns, paid rows." },
          { line: 17, note: "Whole aggregation pushed down." },
          { line: 21, note: "rows × columns." },
        ] },
        { type: "code", lang: "text", code: SRC[4], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches). Fewer rows and fewer columns both cut the cost." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: chunked reading",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Chunked reading"],
      blocks: [
        { type: "code", lang: "python", code: SRC[5], caption: "Example 3: never more than 5,000 rows at once.", annotations: [
          { line: 15, note: "Iterator of DataFrames." },
          { line: 17, note: "Largest chunk seen." },
          { line: 18, note: "Running total, chunk dropped." },
          { line: 19, note: "Reference total in SQL." },
        ] },
        { type: "code", lang: "text", code: SRC[6], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches): 8,000 paid rows = 5,000 + 3,000." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: hybrid, pushdown then pandas",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 4: Hybrid, pushdown then pandas"],
      blocks: [
        { type: "code", lang: "python", code: SRC[7], caption: "Example 4: SQL reduces, pandas enriches.", annotations: [
          { line: 14, note: "12,000 rows → 28 daily totals." },
          { line: 15, note: "A lookup the database does not have." },
          { line: 16, note: "`map(dict)` in pandas." },
          { line: 17, note: "Reshape by weekday." },
        ] },
        { type: "code", lang: "text", code: SRC[8], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["daily (from SQL)", "rows"], rows: [["day, cents (paid)", 28]] }],
          op: "daily[\"day\"].dt.dayofweek.map(names); groupby(\"weekday\").sum()",
          opLang: "python",
          output: { type: "table", columns: ["weekday", "cents"], rows: [["Sat", 3090850], ["Fri", 3090500], ["Thu", 3089450]] },
          caption: "The printed top three weekdays. Volume handled by SQL, shape and the small lookup by pandas.",
        },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: same logic, different NULL behaviour",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: Same logic, different NULL behaviour"],
      blocks: [
        { type: "code", lang: "python", code: SRC[9], caption: "Example 5: group `b` holds only NULL.", annotations: [
          { line: 6, note: "a: 10 and NULL; b: NULL only." },
          { line: 7, note: "SQL aggregates." },
          { line: 9, note: "pandas aggregates." },
        ] },
        { type: "code", lang: "text", code: SRC[10], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
        { type: "comparison", title: "Group b (all NULL)", columns: [{ title: "SQL" }, { title: "pandas" }], rows: [
          { label: "average", cells: ["`None`", "`nan`"], verdict: "neutral" },
          { label: "sum", cells: ["`None` (NULL)", "`0.0`"], verdict: "bad" },
        ], note: "Both ignore the NULL in group a's average (10.0)." },
        {
          type: "example",
          example: {
            title: "Making pandas match SQL's NULL sum with min_count",
            lang: "python",
            code: EX_A,
            run: "cpython",
            output: { kind: "text", text: EX_A_OUT },
            walkthrough: [
              { lines: [3, 4], md: "Default `sum`: an all-missing group sums to `0.0`." },
              { lines: [5, 5], md: "`min_count=1`: fewer than one real value gives `nan`, like SQL's NULL." },
            ],
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Placement at work", columns: [{ title: "How" }], rows: [
          { label: "Large fact tables", cells: ["Filter and group in the warehouse, bring back a few hundred rows (Example 2)."] },
          { label: "Enrichment with outside data", cells: ["Rates, holiday calendars, regex cleaning in Python, after pushdown (Example 4)."] },
          { label: "Huge extracts", cells: ["Chunked reading with a running state keeps memory flat (Example 3)."] },
          { label: "Migrating logic", cells: ["Compare the pandas report and the new view: NULL and rounding differences (Example 5)."] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`SELECT *` into a DataFrame, then `groupby`.",
            "Fetching every column when two are needed.",
            "Pushing everything into SQL, even Python-only logic.",
            "Assuming SQL and pandas aggregates match.",
            "Collecting every chunk in a list.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Push the `GROUP BY` down.",
            "Select the needed columns.",
            "Hybrid: unreadable SQL is a cost too.",
            "Check both (`SUM` of all-NULL: NULL vs 0).",
            "Keep a running result.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Pushdown", md: "filter early, aggregate in SQL, select only needed columns" },
          { term: "Cost", md: "cells moved = rows × columns" },
          { term: "Chunks", md: "`pd.read_sql(sql, conn, chunksize=n)` yields DataFrames of up to n rows" },
          { term: "Hybrid", md: "SQL for volume, pandas for shape and small lookups" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 116 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build a 5,000-row sqlite3 table", md: "Your own data, with a category column." },
          { title: "Three plans for \"total by category\"", md: "Fetch all + pandas, two columns, aggregate in SQL; print rows and columns moved." },
          { title: "Check yourself", md: "The SQL plan moves far fewer cells; all totals match to the cent." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 116 (combined workflow)", md: "Split Example 4 on paper into a query function, a transform function and a summary function: what does each take and return?" },
      ],
    },
  ],
  takeaways: [
    "Pushdown: filter, aggregate and select columns in the database so less data moves.",
    "Compare plans by cells moved (rows × columns), not by machine-dependent timings.",
    "`chunksize` bounds memory but still moves every row; keep a running result.",
    "A hybrid plan is common: heavy work in SQL, the small result finished in pandas.",
    "When logic changes place, compare the outputs, especially NULL handling.",
  ],
});
