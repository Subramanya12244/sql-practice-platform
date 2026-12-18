import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e114.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "cur.execute(\"SELECT ... WHERE status = ? AND amount_cents >= ?\", (\"paid\", 3000))   # sqlite3, positional\ncur.execute(\"SELECT ... WHERE status = :s\", {\"s\": \"paid\"})                          # sqlite3, named\ndf = pd.read_sql(\"SELECT ... WHERE status = ?\", conn, params=(\"paid\",))",
  /* 1 */ "import psycopg\n\nwith psycopg.connect(\"dbname=shop\") as conn:\n    rows = conn.execute(\"SELECT order_id FROM orders WHERE status = %s\", (\"paid\",)).fetchall()\n    named = conn.execute(\"SELECT order_id FROM orders WHERE status = %(s)s\", {\"s\": \"paid\"}).fetchall()",
  /* 2 */ "from sqlalchemy import create_engine, text\n\nengine = create_engine(\"postgresql+psycopg://user:password@localhost/shop\")\nwith engine.connect() as conn:\n    rows = conn.execute(text(\"SELECT order_id FROM orders WHERE status = :s\"), {\"s\": \"paid\"}).fetchall()",
  /* 3 */ "import sqlite3\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE accounts (name TEXT, secret TEXT)\")\nconn.executemany(\"INSERT INTO accounts VALUES (?, ?)\", [(\"ada\", \"s1\"), (\"bob\", \"s2\"), (\"O'Brien\", \"s3\")])\n\ndef find_unsafe(name):\n    sql = f\"SELECT name, secret FROM accounts WHERE name = '{name}'\"\n    return conn.execute(sql).fetchall()\n\nprint(find_unsafe(\"ada\"))\ntry:\n    find_unsafe(\"O'Brien\")\nexcept sqlite3.OperationalError as exc:\n    print(\"error:\", type(exc).__name__)\nprint(find_unsafe(\"x' OR '1'='1\"))",
  /* 4 */ "[('ada', 's1')]\nerror: OperationalError\n[('ada', 's1'), ('bob', 's2'), (\"O'Brien\", 's3')]",
  /* 5 */ "import sqlite3\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE accounts (name TEXT, secret TEXT)\")\nconn.executemany(\"INSERT INTO accounts VALUES (?, ?)\", [(\"ada\", \"s1\"), (\"bob\", \"s2\"), (\"O'Brien\", \"s3\")])\n\ndef find_safe(name):\n    return conn.execute(\"SELECT name, secret FROM accounts WHERE name = ?\", (name,)).fetchall()\n\nprint(find_safe(\"ada\"))\nprint(find_safe(\"O'Brien\"))\nprint(find_safe(\"x' OR '1'='1\"))\nprint(conn.execute(\"SELECT name FROM accounts WHERE name = :n OR secret = :s ORDER BY name\", {\"n\": \"bob\", \"s\": \"s3\"}).fetchall())",
  /* 6 */ "[('ada', 's1')]\n[(\"O'Brien\", 's3')]\n[]\n[(\"O'Brien\",), ('bob',)]",
  /* 7 */ "import sqlite3\nimport math\n\ndef make_orders():\n    statuses = [\"paid\", \"paid\", \"paid\", \"refunded\", \"paid\", \"failed\"]\n    rows = []\n    for i in range(1, 121):\n        rows.append({\n            \"order_id\": i,\n            \"customer_id\": 1 + (i * 5) % 17,\n            \"amount_cents\": 500 + (i * 37) % 89 * 50,\n            \"currency\": \"EUR\" if i % 5 else \"USD\",\n            \"status\": statuses[i % 6],\n            \"created_at\": f\"2025-03-{1 + (i * 13) % 28:02d}T{(i * 3) % 24:02d}:{(i * 11) % 60:02d}:00Z\",\n        })\n    return rows\n\nORDERS = make_orders()\n\ndef get_orders(page, page_size, api_key):\n    \"\"\"Stand-in for GET /orders?page=N&page_size=P, header X-Api-Key.\"\"\"\n    if api_key != \"demo-key\":\n        return {\"error\": \"unauthorized\"}\n    total_pages = math.ceil(len(ORDERS) / page_size)\n    start = (page - 1) * page_size\n    return {\"data\": ORDERS[start:start + page_size], \"page\": page, \"total_pages\": total_pages}\n\n\ndef make_conn():\n    conn = sqlite3.connect(\":memory:\")\n    conn.execute(\"\"\"CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER,\n        amount_cents INTEGER, currency TEXT, status TEXT, created_at TEXT)\"\"\")\n    conn.executemany(\"INSERT INTO orders VALUES (:order_id,:customer_id,:amount_cents,:currency,:status,:created_at)\", ORDERS)\n    return conn\n\nconn = make_conn()\nrows_param = conn.execute(\"SELECT order_id, amount_cents FROM orders WHERE order_id <= 4 ORDER BY ?\", (\"amount_cents\",)).fetchall()\nprint(\"placeholder order:\", rows_param)\n\nALLOWED = {\"order_id\", \"amount_cents\"}\n\ndef top_orders(order_by, limit):\n    if order_by not in ALLOWED:\n        raise ValueError(f\"cannot order by {order_by!r}\")\n    sql = f\"SELECT order_id, amount_cents FROM orders WHERE order_id <= 4 ORDER BY {order_by} DESC LIMIT ?\"\n    return conn.execute(sql, (limit,)).fetchall()\n\nprint(\"allowlist order:\", top_orders(\"amount_cents\", 3))\ntry:\n    top_orders(\"amount_cents; DROP TABLE orders\", 3)\nexcept ValueError as exc:\n    print(\"rejected:\", exc)",
  /* 8 */ "placeholder order: [(1, 2350), (2, 4200), (3, 1600), (4, 3450)]\nallowlist order: [(2, 4200), (4, 3450), (1, 2350)]\nrejected: cannot order by 'amount_cents; DROP TABLE orders'",
  /* 9 */ "import sqlite3\nimport pandas as pd\nimport math\n\ndef make_orders():\n    statuses = [\"paid\", \"paid\", \"paid\", \"refunded\", \"paid\", \"failed\"]\n    rows = []\n    for i in range(1, 121):\n        rows.append({\n            \"order_id\": i,\n            \"customer_id\": 1 + (i * 5) % 17,\n            \"amount_cents\": 500 + (i * 37) % 89 * 50,\n            \"currency\": \"EUR\" if i % 5 else \"USD\",\n            \"status\": statuses[i % 6],\n            \"created_at\": f\"2025-03-{1 + (i * 13) % 28:02d}T{(i * 3) % 24:02d}:{(i * 11) % 60:02d}:00Z\",\n        })\n    return rows\n\nORDERS = make_orders()\n\ndef get_orders(page, page_size, api_key):\n    \"\"\"Stand-in for GET /orders?page=N&page_size=P, header X-Api-Key.\"\"\"\n    if api_key != \"demo-key\":\n        return {\"error\": \"unauthorized\"}\n    total_pages = math.ceil(len(ORDERS) / page_size)\n    start = (page - 1) * page_size\n    return {\"data\": ORDERS[start:start + page_size], \"page\": page, \"total_pages\": total_pages}\n\n\ndef make_conn():\n    conn = sqlite3.connect(\":memory:\")\n    conn.execute(\"\"\"CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER,\n        amount_cents INTEGER, currency TEXT, status TEXT, created_at TEXT)\"\"\")\n    conn.executemany(\"INSERT INTO orders VALUES (:order_id,:customer_id,:amount_cents,:currency,:status,:created_at)\", ORDERS)\n    return conn\n\nconn = make_conn()\ndf = pd.read_sql(\n    \"SELECT order_id, customer_id, amount_cents, status FROM orders WHERE status = ? AND amount_cents >= ? ORDER BY order_id LIMIT 5\",\n    conn, params=(\"paid\", 4000))\nprint(df.to_string(index=False))\nprint(len(df), \"rows\")",
  /* 10 */ " order_id  customer_id  amount_cents status\n        2           11          4200   paid\n        7            2          4550   paid\n       12           10          4900   paid\n       14            3          4150   paid\n       19           11          4500   paid\n5 rows",
  /* 11 */ "import sqlite3\nimport pandas as pd\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE refunds (refund_id INTEGER, order_id INTEGER, refunded_at TEXT, reviewer_id INTEGER)\")\nconn.executemany(\"INSERT INTO refunds VALUES (?,?,?,?)\", [(1, 10, \"2025-03-04T10:00:00\", 7), (2, 11, \"2025-03-05T12:30:00\", None), (3, 12, \"2025-03-06T09:15:00\", 7)])\nsql = \"SELECT * FROM refunds WHERE refund_id >= ? ORDER BY refund_id\"\nraw = pd.read_sql(sql, conn, params=(1,))\nprint({c: str(t) for c, t in raw.dtypes.items() if c in (\"refunded_at\", \"reviewer_id\")})\ntyped = pd.read_sql(sql, conn, params=(1,), parse_dates=[\"refunded_at\"], dtype={\"reviewer_id\": \"Int64\"})\nprint({c: str(t) for c, t in typed.dtypes.items() if c in (\"refunded_at\", \"reviewer_id\")})\nprint(typed[\"reviewer_id\"].tolist())\nprint(typed[\"refunded_at\"].dt.day.tolist())",
  /* 12 */ "{'refunded_at': 'object', 'reviewer_id': 'float64'}\n{'refunded_at': 'datetime64[ns]', 'reviewer_id': 'Int64'}\n[7, <NA>, 7]\n[4, 5, 6]",
];

const EX_A = "import sqlite3\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE orders (order_id INTEGER, status TEXT)\")\nconn.executemany(\"INSERT INTO orders VALUES (?, ?)\", [(1, \"paid\"), (2, \"refunded\"), (3, \"paid\"), (4, \"failed\")])\n\nids = [1, 3, 4]\nmarkers = \",\".join(\"?\" * len(ids))\nprint(markers)\nprint(conn.execute(f\"SELECT order_id, status FROM orders WHERE order_id IN ({markers})\", ids).fetchall())\n\nprint(conn.execute(\"SELECT order_id FROM orders WHERE status = '?'\", ()).fetchall())\ntry:\n    conn.execute(\"SELECT order_id FROM orders WHERE status = ?\", (\"paid\"))\nexcept sqlite3.ProgrammingError as exc:\n    print(\"error:\", exc)\nprint(conn.execute(\"SELECT order_id FROM orders WHERE status = ?\", (\"paid\",)).fetchall())";
const EX_A_OUT = "?,?,?\n[(1, 'paid'), (3, 'paid'), (4, 'failed')]\n[]\nerror: Incorrect number of bindings supplied. The current statement uses 1, and there are 4 supplied.\n[(1,), (3,)]";

/** Handwritten counterpart of content/daily/days/e114.md (Daily engineer path, day 114). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e114",
  sourceHash: "58f80d4b0b7a",
  title: "Day 114: Parameterised queries and typed results",
  summary: "Values pasted into SQL text break on apostrophes and let input rewrite the query (SQL injection); placeholders (?, :name, %s) send values separately so they are always literals, names that must vary are checked against an allowlist because placeholders carry values only, and read_sql with params returns a DataFrame whose dtypes you repair with parse_dates and dtype.",
  author: "F10r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HRE", notes: ["Content: passed. sourceHash matches; read side by side with daily/days/e114.md in full; annotations checked line by line; 5 python run blocks re-run with .venv-daily (all match); the IN-list / quoted '?' / ('paid') example re-run by the gate (4 bindings error confirmed); get_orders lines 20-26 checked.", "Visual: passed. Preview :4500 (dist-site-rv), e2e/dual-qa-hre.spec.ts at 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 page overflow, switcher once, no empty or clipped figure, no overlaps, no low contrast, no heading skips; PDF 16 pages, every section, nothing outside the page, no blank page (src/test/dualQaPdfHre.test.ts)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Pass values to SQL with **placeholders** (`?`, `:name`, `%s`) instead of building query strings.",
          "Demonstrate **SQL injection** against a string-built query; show that a placeholder blocks it.",
          "Load query results into pandas with `read_sql` and `params`.",
          "Control result types with `parse_dates`, `dtype` and nullable integers.",
          "What a placeholder **cannot** do (table and column names) and the safe alternative.",
        ] },
      ],
    },
    {
      id: "why-not-paste",
      heading: "Why values must not be pasted into SQL",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Why values must not be pasted into SQL"],
      blocks: [
        { type: "table", columns: ["Input `status`", "SQL text after the f-string", "Result"], rows: [
          ["`paid`", "`... WHERE status = 'paid'`", "works"],
          ["`O'Brien`", "`... WHERE status = 'O'Brien'`", "the apostrophe closes the string early: **syntax error**"],
          ["`x' OR '1'='1`", "`... WHERE status = 'x' OR '1'='1'`", "extra text becomes **query logic**: true for every row"],
        ], caption: "`f\"SELECT * FROM orders WHERE status = '{status}'\"` with three inputs." },
        { type: "callout", tone: "definition", title: "SQL injection", md: "Data is interpreted as **code**, because code and data were mixed in **one string**." },
      ],
    },
    {
      id: "placeholder",
      heading: "What a placeholder does",
      kicker: "3",
      layout: "wide",
      covers: ["What a placeholder does"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "lanes",
            title: "One string vs two channels",
            desc: "String building: the f-string pastes the input into the SQL text, the database parses the whole text, so the quote in x' OR '1'='1 ends the literal and OR '1'='1' is parsed as a condition: every row matches. Placeholder: the statement text with ? is sent, the value is passed separately (or escaped correctly by the driver); the database parses only the text, and the value is bound as one literal, so x' OR '1'='1 is a status that matches nothing.",
            provenance: "conceptual",
            direction: "right",
            lanes: [{ id: "str", label: "f-string" }, { id: "ph", label: "placeholder" }],
            nodes: [
              { id: "s1", label: "text + input", sub: "one string", lane: "str" },
              { id: "s2", label: "parse everything", lane: "str" },
              { id: "s3", label: "OR '1'='1' is logic", sub: "every row", lane: "str", tone: "warning" },
              { id: "p1", label: "text with ?", sub: "value sent apart", lane: "ph" },
              { id: "p2", label: "parse text only", lane: "ph" },
              { id: "p3", label: "value = one literal", sub: "matches nothing", lane: "ph", tone: "result" },
            ],
            edges: [
              { from: "s1", to: "s2" },
              { from: "s2", to: "s3" },
              { from: "p1", to: "p2" },
              { from: "p2", to: "p3", label: "bind value" },
            ],
          },
        },
        { type: "comparison", title: "Same idea, driver-specific marker", columns: [{ title: "Positional" }, { title: "Named" }], rows: [
          { label: "`sqlite3`", cells: ["`?`", "`:name`"] },
          { label: "`psycopg` (PostgreSQL)", cells: ["`%s`", "`%(name)s`"] },
          { label: "SQLAlchemy `text()`", cells: ["", "`:name`"] },
        ], note: "Never put quotes around a placeholder: the driver adds the quoting. Runnable code today uses `sqlite3` in memory (no PostgreSQL server)." },
        { type: "margin", tone: "result", md: "One move, two wins: **correctness** (apostrophes just work) and **safety**." },
      ],
    },
    {
      id: "cannot-do",
      heading: "What a placeholder cannot do",
      kicker: "4",
      layout: "wide",
      covers: ["What a placeholder cannot do"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Values bind; names go through an allowlist",
            desc: "A placeholder stands for a value, not for SQL structure: ORDER BY ? sorts by a constant string, and a table name cannot be bound. When a name must vary, check the requested name against a fixed set of permitted names written in the code. If it is in the set, format it into the SQL text; values still go through placeholders. Otherwise raise an error. psycopg can also compose identifiers with sql.Identifier, which quotes names correctly.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "in", label: "requested name", sub: "config / user", shape: "pill" },
              { id: "chk", label: "in ALLOWED?", shape: "diamond" },
              { id: "fmt", label: "format into SQL text", sub: "values still bound", tone: "result" },
              { id: "err", label: "raise ValueError", tone: "warning" },
              { id: "alt", label: "psycopg: sql.Identifier", shape: "note" },
            ],
            edges: [
              { from: "in", to: "chk" },
              { from: "chk", to: "fmt", label: "yes" },
              { from: "chk", to: "err", label: "no" },
              { from: "in", to: "alt", label: "or", style: "dashed" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "IN lists and two placeholder mistakes, run on sqlite3",
            lang: "python",
            code: EX_A,
            run: "cpython",
            output: { kind: "text", text: EX_A_OUT },
            walkthrough: [
              { lines: [7, 10], md: "`IN (?)` takes one value: generate one marker per item, then pass the list. The values are still bound." },
              { lines: [12, 12], md: "A quoted `'?'` is the literal text `?`: the query returns nothing (common mistake 1)." },
              { lines: [13, 16], md: "`(\"paid\")` is a string, not a tuple: 4 characters, 4 bindings (common mistake 2)." },
              { lines: [17, 17], md: "`(\"paid\",)` is a one-item tuple: orders 1 and 3." },
            ],
          },
        },
      ],
    },
    {
      id: "read-sql",
      heading: "read_sql and typed results",
      kicker: "5",
      layout: "wide",
      covers: ["read_sql and typed results"],
      blocks: [
        { type: "callout", tone: "definition", title: "pandas.read_sql(sql, connection, params=...)", md: "Runs a query and returns a DataFrame. Same placeholders and `params` as the driver. What arrives depends on the **driver**: check `dtypes` first, because a silent `object` column breaks sorting, arithmetic and date logic." },
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "raw = read_sql(sql, conn, params=(1,))", columns: ["refunded_at", "reviewer_id"], rows: [["2025-03-04T10:00:00", "7.0"], ["2025-03-05T12:30:00", "NaN"], ["2025-03-06T09:15:00", "7.0"]], dtypes: ["object", "float64"] }],
          op: "parse_dates=[\"refunded_at\"], dtype={\"reviewer_id\": \"Int64\"}",
          opLang: "python",
          output: { type: "dataframe", name: "typed", columns: ["refunded_at", "reviewer_id"], rows: [["2025-03-04 10:00:00", 7], ["2025-03-05 12:30:00", "<NA>"], ["2025-03-06 09:15:00", 7]], dtypes: ["datetime64[ns]", "Int64"] },
          caption: "Example 5: dtypes as printed; values from the inserted rows (`[7, <NA>, 7]` and days `[4, 5, 6]` printed). SQLite stores dates as text; pandas integers cannot be missing, so NULL forces `float64` unless `Int64`.",
        },
      ],
    },
    {
      id: "misconceptions",
      heading: "Two misconceptions",
      kicker: "6",
      tone: "warning",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "compare",
          left: { title: "Belief", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Escaping by hand (`value.replace(\"'\", \"''\")`) is just as safe.",
            "Injection needs a stacked `DROP TABLE`.",
          ] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Fragile: encodings, backslashes and database-specific rules cause bypasses; one forgotten call reopens the hole.",
            "Most real attacks only change a `WHERE` clause to read data they should not see: hence the always-true demo.",
          ] }] },
        },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters in data work",
      kicker: "7",
      covers: ["Why it matters in data work"],
      blocks: [
        { type: "comparison", title: "Untrusted input in pipelines", columns: [{ title: "Ends up in SQL as" }], rows: [
          { label: "Watermark from a state table", cells: ["a value: bind it"] },
          { label: "Table name from a config", cells: ["a name: allowlist it"] },
          { label: "Customer name from a CSV", cells: ["a value: bind it"] },
        ], note: "Files, configs and APIs are untrusted like a web form. Placeholders also make queries **reusable**: same text, different values; the database can cache the plan." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: SRC[0], caption: "sqlite3 and pandas forms (template; `...` stands for the column list).", annotations: [
          { line: 1, note: "Positional: a tuple." },
          { line: 2, note: "Named: a dict." },
          { line: 3, note: "Same `params` in pandas." },
        ] },
        { type: "code", lang: "python", code: SRC[1], caption: "psycopg (PostgreSQL), shown as code: no server runs here.", annotations: [
          { line: 4, note: "`%s` positional." },
          { line: 5, note: "`%(s)s` named." },
        ] },
        { type: "code", lang: "python", code: SRC[2], caption: "SQLAlchemy, shown as code: no server runs here.", annotations: [
          { line: 5, note: "`text()` with `:s`." },
        ] },
        { type: "table", columns: ["Item", "What it does or returns"], rows: [
          ["`?` / `:name` (sqlite3)", "Positional and named placeholders; values passed as a tuple or dict."],
          ["`%s` / `%(name)s` (psycopg)", "The PostgreSQL driver's markers; also values in a tuple or dict."],
          ["`pd.read_sql(sql, conn, params=)`", "Runs the query and returns a DataFrame."],
          ["`parse_dates=[\"col\"]`", "Converts text columns to datetimes."],
          ["`dtype={\"col\": \"Int64\"}`", "Forces a column type; `Int64` keeps NULLs as `<NA>`."],
          ["`df.dtypes`", "Shows what type each column arrived as."],
          ["allowlist", "A fixed set of allowed names for identifiers, checked before building SQL."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: the query that string-building breaks",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The query that string-building breaks"],
      blocks: [
        { type: "code", lang: "python", code: SRC[3], caption: "Example 1: a tiny `accounts` table with a secret.", annotations: [
          { line: 5, note: "Inserted safely, with placeholders." },
          { line: 8, note: "The value is pasted into the text." },
          { line: 11, note: "Normal name: works." },
          { line: 13, note: "Apostrophe: broken statement." },
          { line: 16, note: "Always-true input." },
        ] },
        { type: "code", lang: "text", code: SRC[4], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches). The attack returns every account, secrets included." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: the same lookup with placeholders",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: The same lookup with placeholders"],
      blocks: [
        { type: "code", lang: "python", code: SRC[5], caption: "Example 2: the value moves to the second argument.", annotations: [
          { line: 8, note: "`?` plus a one-item tuple." },
          { line: 11, note: "Apostrophe now works." },
          { line: 12, note: "Attack string: just a name nobody has." },
          { line: 13, note: "Named placeholders with a dict." },
        ] },
        { type: "code", lang: "text", code: SRC[6], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
        { type: "comparison", title: "Same three inputs, two functions", columns: [{ title: "find_unsafe" }, { title: "find_safe" }], rows: [
          { label: "`ada`", cells: ["`[('ada', 's1')]`", "`[('ada', 's1')]`"], verdict: "neutral" },
          { label: "`O'Brien`", cells: ["`OperationalError`", "`[(\"O'Brien\", 's3')]`"], verdict: "good" },
          { label: "`x' OR '1'='1`", cells: ["all three accounts", "`[]`"], verdict: "good" },
        ], note: "Printed outputs of Examples 1 and 2." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: names cannot be placeholders",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Names cannot be placeholders"],
      blocks: [
        { type: "code", lang: "python", code: SRC[7], caption: "Example 3: 120 stand-in orders (`get_orders`, lines 20-26, is the shared API stand-in and is not called here).", annotations: [
          { line: 37, note: "`ORDER BY ?`: a constant string." },
          { line: 40, note: "The allowlist." },
          { line: 43, note: "Check the name first." },
          { line: 45, note: "Allowed name formatted in; `LIMIT` still bound." },
          { line: 50, note: "Injection attempt via a name." },
        ] },
        { type: "code", lang: "text", code: SRC[8], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches). The placeholder order is unchanged (ids 1, 2, 3, 4); the allowlist order sorts by amount." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: read_sql with params",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: read_sql with params"],
      blocks: [
        { type: "code", lang: "python", code: SRC[9], caption: "Example 4: two parameters, straight into a DataFrame.", annotations: [
          { line: 38, note: "`read_sql` with a query..." },
          { line: 39, note: "...two `?` markers..." },
          { line: 40, note: "...and `params` for them." },
        ] },
        { type: "code", lang: "text", code: SRC[10], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
        { type: "dataframe", name: "df (status = 'paid', amount_cents >= 4000)", columns: ["order_id", "customer_id", "amount_cents", "status"], rows: [[2, 11, 4200, "paid"], [7, 2, 4550, "paid"], [12, 10, 4900, "paid"], [14, 3, 4150, "paid"], [19, 11, 4500, "paid"]], caption: "The printed frame: ready for pandas work." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: typed results",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: Typed results"],
      blocks: [
        { type: "code", lang: "python", code: SRC[11], caption: "Example 5: defaults, then repaired types.", annotations: [
          { line: 6, note: "One NULL reviewer." },
          { line: 8, note: "Defaults." },
          { line: 10, note: "Ask for dates and nullable ints." },
          { line: 13, note: "Date logic now works." },
        ] },
        { type: "code", lang: "text", code: SRC[12], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches). Drawn as a transform in section 5." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Placeholders at work", columns: [{ title: "How" }], rows: [
          { label: "Incremental extracts", cells: ["Watermark passed as a parameter (`WHERE created_at > ?`): one statement for every run; a corrupt value cannot rewrite the query."] },
          { label: "Loading from files", cells: ["`executemany` with placeholders loads apostrophes and SQL-looking text as data."] },
          { label: "Report endpoints and notebooks", cells: ["A dashboard filter is untrusted input; `read_sql` with `params` returns a typed DataFrame."] },
          { label: "Config-driven pipelines", cells: ["A configured table or sort column goes through an allowlist (Example 3)."] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "15",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Quoted placeholder `'?'`: compares to the text `?`.",
            "`execute(sql, (\"paid\"))`: a string, wrong number of bindings.",
            "`ORDER BY ?` or `FROM ?`: orders by a constant or fails.",
            "An f-string \"just for the number\".",
            "Date column left as `object` text.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "The bare marker.",
            "`(\"paid\",)`.",
            "Allowlist the name and format it into the text.",
            "Cast to `int` or bind it.",
            "`parse_dates`.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Calls", md: "`execute(sql, (value,))`, `execute(sql, {\"name\": value})`, `read_sql(sql, conn, params=...)`" },
          { term: "Markers", md: "`?` and `:name` in sqlite3, `%s` in psycopg, `:name` in SQLAlchemy `text()`" },
          { term: "Rule", md: "values bind, names allowlist" },
          { term: "Types", md: "NULL ints arrive as float unless `dtype=\"Int64\"`; dates arrive as text unless `parse_dates`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 115 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build people(name, city)", md: "In-memory `sqlite3`, with a name containing an apostrophe." },
          { title: "Two finders", md: "One with an f-string, one with a placeholder; call both with `O'Brien` and `x' OR '1'='1`." },
          { title: "Check yourself", md: "Unsafe: fails on the apostrophe, returns every row for the attack. Safe: exact match, then an empty list." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 115 (SQL or pandas?)", md: "Write paid revenue by currency twice: a `GROUP BY` query, and `read_sql(\"SELECT * FROM orders\")` plus a pandas `groupby`. Note how many rows each brings into Python." },
      ],
    },
  ],
  takeaways: [
    "Never build SQL by pasting values into strings; pass values separately with placeholders.",
    "A placeholder carries a value, never an identifier: use an allowlist for names.",
    "The marker depends on the driver (`?`, `:name`, `%s`); the principle is the same.",
    "`read_sql(..., params=...)` returns a DataFrame: check `dtypes`, repair with `parse_dates` and `dtype`.",
    "Escaping by hand is fragile; placeholders are the reliable fix.",
  ],
});
