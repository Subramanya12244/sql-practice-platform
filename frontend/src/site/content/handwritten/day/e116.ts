import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e116.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "def query_orders(conn, status, start, end):\n    return pd.read_sql(\"SELECT ... WHERE status = ? AND created_at >= ? AND created_at < ?\",\n                       conn, params=(status, start, end), parse_dates=[\"created_at\"])\n\ndef add_amounts(df):\n    return df.assign(amount=df[\"amount_cents\"] / 100)\n\ndef summarise(df):\n    return df.groupby(\"currency\", as_index=False).agg(orders=(\"order_id\", \"count\"), revenue=(\"amount\", \"sum\"))\n\nresult = query_orders(conn, \"paid\", \"2025-03-01\", \"2025-04-01\").pipe(add_amounts).pipe(summarise)",
  /* 1 */ "import sqlite3\nimport pandas as pd\nimport math\n\ndef make_orders():\n    statuses = [\"paid\", \"paid\", \"paid\", \"refunded\", \"paid\", \"failed\"]\n    rows = []\n    for i in range(1, 121):\n        rows.append({\n            \"order_id\": i,\n            \"customer_id\": 1 + (i * 5) % 17,\n            \"amount_cents\": 500 + (i * 37) % 89 * 50,\n            \"currency\": \"EUR\" if i % 5 else \"USD\",\n            \"status\": statuses[i % 6],\n            \"created_at\": f\"2025-03-{1 + (i * 13) % 28:02d}T{(i * 3) % 24:02d}:{(i * 11) % 60:02d}:00Z\",\n        })\n    return rows\n\nORDERS = make_orders()\n\ndef get_orders(page, page_size, api_key):\n    \"\"\"Stand-in for GET /orders?page=N&page_size=P, header X-Api-Key.\"\"\"\n    if api_key != \"demo-key\":\n        return {\"error\": \"unauthorized\"}\n    total_pages = math.ceil(len(ORDERS) / page_size)\n    start = (page - 1) * page_size\n    return {\"data\": ORDERS[start:start + page_size], \"page\": page, \"total_pages\": total_pages}\n\n\ndef make_conn():\n    conn = sqlite3.connect(\":memory:\")\n    conn.execute(\"\"\"CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER,\n        amount_cents INTEGER, currency TEXT, status TEXT, created_at TEXT)\"\"\")\n    conn.executemany(\"INSERT INTO orders VALUES (:order_id,:customer_id,:amount_cents,:currency,:status,:created_at)\", ORDERS)\n    return conn\n\ndef query_orders(conn, status, start, end):\n    sql = (\"SELECT order_id, customer_id, amount_cents, currency, status, created_at FROM orders \"\n           \"WHERE status = ? AND created_at >= ? AND created_at < ? ORDER BY order_id\")\n    return pd.read_sql(sql, conn, params=(status, start, end), parse_dates=[\"created_at\"])\n\nconn = make_conn()\ndf = query_orders(conn, \"paid\", \"2025-03-01\", \"2025-03-08\")\nprint(df.shape)\nprint(df.head(5).to_string(index=False))",
  /* 2 */ "(20, 6)\n order_id  customer_id  amount_cents currency status                created_at\n       13           15          2300      EUR   paid 2025-03-02 15:23:00+00:00\n       22            9          1150      EUR   paid 2025-03-07 18:02:00+00:00\n       24            2          4850      EUR   paid 2025-03-05 00:24:00+00:00\n       26           12          4100      EUR   paid 2025-03-03 06:46:00+00:00\n       28            5          3350      EUR   paid 2025-03-01 12:08:00+00:00",
  /* 3 */ "import sqlite3\nimport pandas as pd\nimport math\n\ndef make_orders():\n    statuses = [\"paid\", \"paid\", \"paid\", \"refunded\", \"paid\", \"failed\"]\n    rows = []\n    for i in range(1, 121):\n        rows.append({\n            \"order_id\": i,\n            \"customer_id\": 1 + (i * 5) % 17,\n            \"amount_cents\": 500 + (i * 37) % 89 * 50,\n            \"currency\": \"EUR\" if i % 5 else \"USD\",\n            \"status\": statuses[i % 6],\n            \"created_at\": f\"2025-03-{1 + (i * 13) % 28:02d}T{(i * 3) % 24:02d}:{(i * 11) % 60:02d}:00Z\",\n        })\n    return rows\n\nORDERS = make_orders()\n\ndef get_orders(page, page_size, api_key):\n    \"\"\"Stand-in for GET /orders?page=N&page_size=P, header X-Api-Key.\"\"\"\n    if api_key != \"demo-key\":\n        return {\"error\": \"unauthorized\"}\n    total_pages = math.ceil(len(ORDERS) / page_size)\n    start = (page - 1) * page_size\n    return {\"data\": ORDERS[start:start + page_size], \"page\": page, \"total_pages\": total_pages}\n\n\ndef make_conn():\n    conn = sqlite3.connect(\":memory:\")\n    conn.execute(\"\"\"CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER,\n        amount_cents INTEGER, currency TEXT, status TEXT, created_at TEXT)\"\"\")\n    conn.executemany(\"INSERT INTO orders VALUES (:order_id,:customer_id,:amount_cents,:currency,:status,:created_at)\", ORDERS)\n    return conn\n\ndef query_orders(conn, status, start, end):\n    sql = (\"SELECT order_id, amount_cents, currency, created_at FROM orders \"\n           \"WHERE status = ? AND created_at >= ? AND created_at < ? ORDER BY order_id\")\n    return pd.read_sql(sql, conn, params=(status, start, end), parse_dates=[\"created_at\"])\n\ndef add_amounts(df):\n    return df.assign(amount=df[\"amount_cents\"] / 100, day=df[\"created_at\"].dt.strftime(\"%Y-%m-%d\"))\n\nraw = query_orders(make_conn(), \"paid\", \"2025-03-01\", \"2025-03-04\")\nout = add_amounts(raw)\nprint(list(raw.columns))\nprint(list(out.columns))\nprint(out[[\"order_id\", \"amount\", \"day\"]].head(3).to_string(index=False))",
  /* 4 */ "['order_id', 'amount_cents', 'currency', 'created_at']\n['order_id', 'amount_cents', 'currency', 'created_at', 'amount', 'day']\n order_id  amount        day\n       13    23.0 2025-03-02\n       26    41.0 2025-03-03\n       28    33.5 2025-03-01",
  /* 5 */ "import pandas as pd\n\ndef summarise(df):\n    return (df.groupby(\"currency\", as_index=False)\n              .agg(orders=(\"order_id\", \"count\"), revenue=(\"amount\", \"sum\"))\n              .sort_values(\"currency\", kind=\"stable\")\n              .reset_index(drop=True))\n\nframe = pd.DataFrame({\"order_id\": [1, 2, 3, 4], \"currency\": [\"EUR\", \"USD\", \"EUR\", \"EUR\"], \"amount\": [10.0, 5.5, 20.0, 4.5]})\nprint(summarise(frame).to_string(index=False))",
  /* 6 */ "currency  orders  revenue\n     EUR       3     34.5\n     USD       1      5.5",
  /* 7 */ "import sqlite3\nimport pandas as pd\nimport math\n\ndef make_orders():\n    statuses = [\"paid\", \"paid\", \"paid\", \"refunded\", \"paid\", \"failed\"]\n    rows = []\n    for i in range(1, 121):\n        rows.append({\n            \"order_id\": i,\n            \"customer_id\": 1 + (i * 5) % 17,\n            \"amount_cents\": 500 + (i * 37) % 89 * 50,\n            \"currency\": \"EUR\" if i % 5 else \"USD\",\n            \"status\": statuses[i % 6],\n            \"created_at\": f\"2025-03-{1 + (i * 13) % 28:02d}T{(i * 3) % 24:02d}:{(i * 11) % 60:02d}:00Z\",\n        })\n    return rows\n\nORDERS = make_orders()\n\ndef get_orders(page, page_size, api_key):\n    \"\"\"Stand-in for GET /orders?page=N&page_size=P, header X-Api-Key.\"\"\"\n    if api_key != \"demo-key\":\n        return {\"error\": \"unauthorized\"}\n    total_pages = math.ceil(len(ORDERS) / page_size)\n    start = (page - 1) * page_size\n    return {\"data\": ORDERS[start:start + page_size], \"page\": page, \"total_pages\": total_pages}\n\n\ndef make_conn():\n    conn = sqlite3.connect(\":memory:\")\n    conn.execute(\"\"\"CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER,\n        amount_cents INTEGER, currency TEXT, status TEXT, created_at TEXT)\"\"\")\n    conn.executemany(\"INSERT INTO orders VALUES (:order_id,:customer_id,:amount_cents,:currency,:status,:created_at)\", ORDERS)\n    return conn\n\ndef query_orders(conn, status, start, end):\n    sql = (\"SELECT order_id, amount_cents, currency, created_at FROM orders \"\n           \"WHERE status = ? AND created_at >= ? AND created_at < ?\")\n    return pd.read_sql(sql, conn, params=(status, start, end), parse_dates=[\"created_at\"])\n\ndef add_amounts(df):\n    return df.assign(amount=df[\"amount_cents\"] / 100)\n\ndef summarise(df):\n    return (df.groupby(\"currency\", as_index=False)\n              .agg(orders=(\"order_id\", \"count\"), revenue=(\"amount\", \"sum\"))\n              .sort_values(\"currency\", kind=\"stable\").reset_index(drop=True))\n\nresult = query_orders(make_conn(), \"paid\", \"2025-03-01\", \"2025-04-01\").pipe(add_amounts).pipe(summarise)\nprint(result.to_string(index=False))",
  /* 8 */ "currency  orders  revenue\n     EUR      64   1884.0\n     USD      16    466.0",
  /* 9 */ "import sqlite3\nimport pandas as pd\n\ndef query_orders(conn, status):\n    return pd.read_sql(\"SELECT order_id, amount_cents, currency FROM orders WHERE status = ? ORDER BY order_id\", conn, params=(status,))\n\ndef add_amounts(df):\n    return df.assign(amount=df[\"amount_cents\"] / 100)\n\ndef summarise(df):\n    return df.groupby(\"currency\", as_index=False).agg(orders=(\"order_id\", \"count\"), revenue=(\"amount\", \"sum\"))\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE orders (order_id INTEGER, amount_cents INTEGER, currency TEXT, status TEXT)\")\nconn.executemany(\"INSERT INTO orders VALUES (?,?,?,?)\",\n                 [(1, 1000, \"EUR\", \"paid\"), (2, 250, \"EUR\", \"paid\"), (3, 400, \"USD\", \"paid\"), (4, 999, \"EUR\", \"failed\"), (5, 100, \"USD\", \"refunded\")])\n\nraw = query_orders(conn, \"paid\")\nassert len(raw) == 3\nbefore = list(raw.columns)\nadded = add_amounts(raw)\nassert list(raw.columns) == before and \"amount\" in added.columns\nout = summarise(added).set_index(\"currency\")\nassert out.loc[\"EUR\", \"revenue\"] == 12.5 and out.loc[\"USD\", \"orders\"] == 1\nprint(\"all steps pass\")",
  /* 10 */ "all steps pass",
];

const EX_A = "import pandas as pd\n\ndef add_amounts_impure(df):\n    df[\"amount\"] = df[\"amount_cents\"] / 100    # mutates the caller's frame\n    return df\n\ndef summarise(df):\n    missing = {\"currency\", \"order_id\", \"amount\"} - set(df.columns)\n    if missing:\n        raise ValueError(f\"summarise: missing columns {sorted(missing)}\")\n    return df.groupby(\"currency\", as_index=False).agg(orders=(\"order_id\", \"count\"), revenue=(\"amount\", \"sum\"))\n\nraw = pd.DataFrame({\"order_id\": [1, 2], \"amount_cents\": [1000, 250]})\nadd_amounts_impure(raw)\nprint(list(raw.columns))\n\ntry:\n    summarise(raw)\nexcept ValueError as exc:\n    print(exc)";
const EX_A_OUT = "['order_id', 'amount_cents', 'amount']\nsummarise: missing columns ['currency']";

/** Handwritten counterpart of content/daily/days/e116.md (Daily engineer path, day 116). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e116",
  sourceHash: "e320658916fb",
  title: "Day 116: A combined SQL and pandas workflow",
  summary: "Reporting code becomes three small functions with explicit inputs and outputs: a query function that alone touches the database and returns a typed frame, pure transforms that return a new frame, and a summary that only aggregates and sorts; DataFrame.pipe chains them in reading order, column contracts are checked at each boundary, and a tiny in-memory database tests every step.",
  author: "F10r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HRE", notes: ["Content: passed. sourceHash matches; read side by side with daily/days/e116.md in full; annotations checked line by line; 5 python run blocks re-run with .venv-daily (all match: (20, 6), 64 EUR + 16 USD, EUR 12.5); mutation/contract example re-run by the gate. PARKED flag (only 2 diagrams): 2 diagrams + 2 transforms + compares/tables carry the visuals; enough for the source.", "Visual: passed. Preview :4500 (dist-site-rv), e2e/dual-qa-hre.spec.ts at 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 page overflow, switcher once, no empty or clipped figure, no overlaps, no low contrast, no heading skips; PDF 19 pages, every section, nothing outside the page, no blank page (src/test/dualQaPdfHre.test.ts)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Split a SQL-plus-pandas job into three functions: **query, transform, summarise**.",
          "Write a query function that takes the **connection and parameters** and returns a **typed** DataFrame.",
          "Write transforms as **pure functions** that return a new frame and leave the input unchanged.",
          "Chain the steps with `DataFrame.pipe` and **test each step** on a tiny in-memory database.",
        ] },
      ],
    },
    {
      id: "three-steps",
      heading: "Query, transform, summarise",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Query, transform, summarise"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three functions, one job each, columns as the contract",
            desc: "query_orders(conn, status, start, end) is the only step that touches the database; it returns a typed frame with order_id, amount_cents, currency and created_at. add_amounts takes that frame and returns a new one with amount added. summarise takes currency, order_id and amount and returns one row per currency with orders and revenue, which a chart function (Day 118) can take as input.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "db", label: "conn + params", sub: "\"paid\", start, end", shape: "db" },
              { id: "q", label: "query_orders", sub: "only DB access", tone: "definition" },
              { id: "t", label: "add_amounts", sub: "pure: new frame", tone: "highlight" },
              { id: "s", label: "summarise", sub: "groupby + sort", tone: "result" },
              { id: "out", label: "small table", sub: "print, chart (Day 118)", shape: "note" },
            ],
            edges: [
              { from: "db", to: "q" },
              { from: "q", to: "t", label: "amount_cents, currency" },
              { from: "t", to: "s", label: "+ amount" },
              { from: "s", to: "out", label: "orders, revenue" },
            ],
          },
        },
        { type: "compare",
          left: { title: "One long script", tone: "warning", blocks: [{ type: "prose", md: "Works once." }] },
          right: { title: "Three functions", tone: "result", blocks: [{ type: "prose", md: "Tested, reused for another month or status, read by a colleague in a minute." }] },
          verdict: "Day 115 decided **where** the work goes; today gives it a **shape**.",
        },
      ],
    },
    {
      id: "query-step",
      heading: "The query step",
      kicker: "3",
      layout: "wide",
      covers: ["The query step"],
      blocks: [
        { type: "comparison", title: "The query function's rules", columns: [{ title: "Rule" }, { title: "Why" }], rows: [
          { label: "Signature", cells: ["`query_orders(conn, status, start, end)`", "the connection is an **argument**: production in a pipeline, in-memory `sqlite3` in a test"] },
          { label: "Inside", cells: ["parameterised `read_sql` (Day 114), only the needed columns", "safety and less data moved"] },
          { label: "Types", cells: ["`parse_dates` once", "nobody downstream has to guess"] },
          { label: "Never", cells: ["format or summarise", "presentation logic in the SQL = the step does too much"], verdict: "bad" },
        ] },
      ],
    },
    {
      id: "transform-step",
      heading: "The transform step",
      kicker: "4",
      layout: "wide",
      covers: ["The transform step"],
      blocks: [
        { type: "callout", tone: "definition", title: "Pure function", md: "The output depends only on the input, and the function changes **nothing outside itself**." },
        { type: "compare",
          left: { title: "Mutating the argument", tone: "warning", blocks: [
            { type: "code", lang: "python", code: "df[\"amount\"] = df[\"amount_cents\"] / 100", caption: "The caller's frame changes behind its back; a second run differs." },
          ] },
          right: { title: "Returning a new frame", tone: "result", blocks: [
            { type: "code", lang: "python", code: "return df.assign(amount=df[\"amount_cents\"] / 100)", caption: "Or work on `df.copy()`." },
          ] },
        },
        { type: "margin", tone: "definition", md: "Keep transforms small and named for what they do (`add_amounts`, `drop_failed`): chainable, and each testable with three rows." },
      ],
    },
    {
      id: "summarise-step",
      heading: "The summarise step",
      kicker: "5",
      layout: "wide",
      covers: ["The summarise step"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "frame", columns: ["order_id", "currency", "amount"], rows: [[1, "EUR", 10.0], [2, "USD", 5.5], [3, "EUR", 20.0], [4, "EUR", 4.5]] }],
          op: "groupby(\"currency\", as_index=False).agg(orders=(\"order_id\", \"count\"), revenue=(\"amount\", \"sum\")).sort_values(...)",
          opLang: "python",
          output: { type: "dataframe", columns: ["currency", "orders", "revenue"], rows: [["EUR", 3, 34.5], ["USD", 1, 5.5]] },
          caption: "Example 3's input and printed output. The summary only counts, sums and reshapes: no query, no row changes, a stable order.",
        },
      ],
    },
    {
      id: "pipe",
      heading: "Composing with pipe",
      kicker: "6",
      layout: "wide",
      covers: ["Composing with pipe"],
      blocks: [
        { type: "comparison", title: "Same calls, two ways to write them", columns: [{ title: "Reads" }], rows: [
          { label: "Nested", cells: ["`summarise(add_amounts(query_orders(conn, \"paid\", start, end)))`: inside out"] },
          { label: "`pipe`", cells: ["`query_orders(conn, \"paid\", start, end).pipe(add_amounts).pipe(summarise)`: left to right"], verdict: "good" },
        ], note: "`df.pipe(func, *args)` returns `func(df, *args)`: nothing magical, but the workflow's shape is visible and one step can be commented out to see its effect." },
      ],
    },
    {
      id: "testing",
      heading: "Testing the steps",
      kicker: "7",
      layout: "wide",
      covers: ["Testing the steps"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three small tests on rows whose answers you know",
            desc: "Build an in-memory sqlite3 database with five rows. Call the query function and assert on the rows (3 paid). Hand its frame to the transform and assert on the columns (the input unchanged, amount added). Hand the transformed frame to the summary and assert on the totals (EUR revenue 12.5, USD 1 order). This is Example 5.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "db", label: "5-row sqlite3", sub: "known answers", shape: "db" },
              { id: "q", label: "query", sub: "assert 3 rows" },
              { id: "t", label: "transform", sub: "input unchanged, + amount" },
              { id: "s", label: "summarise", sub: "EUR 12.5, USD 1 order" },
              { id: "ok", label: "all steps pass", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "db", to: "q" },
              { from: "q", to: "t" },
              { from: "t", to: "s" },
              { from: "s", to: "ok" },
            ],
          },
        },
        { type: "compare",
          left: { title: "Misconceptions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Testing needs the real database.", "A pipeline is \"just a script\"."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["It needs rows with a known result and a matching schema.", "Three functions cost a few lines; the first changed date range repays them."] }] },
        },
      ],
    },
    {
      id: "contract",
      heading: "The contract between steps",
      kicker: "8",
      layout: "wide",
      covers: ["The contract between steps"],
      blocks: [
        { type: "table", columns: ["Step", "Expects", "Promises"], rows: [
          ["`query_orders`", "conn, status, start, end", "`order_id`, `amount_cents`, `currency`, `created_at`"],
          ["`add_amounts`", "`amount_cents`", "`amount`"],
          ["`summarise`", "`currency`, `order_id`, `amount`", "`currency`, `orders`, `revenue`"],
        ], caption: "If the query stops returning `currency`, the failure shows two steps later as a `KeyError`: far from its cause." },
        {
          type: "example",
          example: {
            title: "A mutating transform, and a contract check that names the step",
            lang: "python",
            code: EX_A,
            run: "cpython",
            output: { kind: "text", text: EX_A_OUT },
            walkthrough: [
              { lines: [3, 5], md: "The common mistake: `df[\"amount\"] = ...` writes into the caller's frame." },
              { lines: [7, 11], md: "The fix for contracts: check the expected columns at the boundary and fail with a message that names the step." },
              { lines: [13, 15], md: "After the call, `raw` itself has gained `amount`: the side effect is visible." },
              { lines: [17, 20], md: "`currency` is missing: the error says `summarise` and which column, not a bare `KeyError`." },
            ],
          },
        },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters in data work",
      kicker: "9",
      covers: ["Why it matters in data work"],
      blocks: [
        { type: "callout", tone: "result", title: "Changes become arguments", md: "Reports are rewritten many times (new filter, currency, period). Small functions turn that into a changed argument or one changed function, and give obvious places to log counts between steps (Day 129)." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "10",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: SRC[0], caption: "The three functions and the chain (template: `...` stands for the column list).", annotations: [
          { line: 1, note: "Connection and question as arguments." },
          { line: 3, note: "Values bound; dates typed once." },
          { line: 6, note: "New frame, input untouched." },
          { line: 9, note: "Named aggregations." },
          { line: 11, note: "Left-to-right chain." },
        ] },
        { type: "table", columns: ["Item", "What it does or returns"], rows: [
          ["`df.assign(col=expr)`", "Returns a new DataFrame with the column added; the original is untouched."],
          ["`df.copy()`", "An independent copy that is safe to modify."],
          ["`df.pipe(f, *args)`", "Returns `f(df, *args)`; chains steps left to right."],
          ["`groupby(...).agg(name=(col, func))`", "Named aggregations; returns one row per group."],
          ["`as_index=False`", "Keeps the group keys as ordinary columns."],
          ["`sort_values(by, kind=\"stable\")`", "A deterministic order for ties."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: the query function",
      kicker: "11",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The query function"],
      blocks: [
        { type: "code", lang: "python", code: SRC[1], caption: "Example 1: 120 stand-in orders (`get_orders`, lines 21-27, is the shared API stand-in and is not called).", annotations: [
          { line: 30, note: "Test-style connection factory." },
          { line: 37, note: "Connection + question in." },
          { line: 39, note: "ISO text compares like dates." },
          { line: 40, note: "Bound values; datetimes once." },
          { line: 43, note: "Paid orders, 1-7 March." },
        ] },
        { type: "code", lang: "text", code: SRC[2], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches). 20 rows, 6 columns; `created_at` is now UTC datetimes." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: a pure transform",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 2: A pure transform"],
      blocks: [
        { type: "code", lang: "python", code: SRC[3], caption: "Example 2: `add_amounts` returns a new frame.", annotations: [
          { line: 38, note: "Only the columns the next steps need." },
          { line: 43, note: "`assign`: two new columns." },
          { line: 47, note: "Input columns after the call." },
          { line: 48, note: "Output columns." },
        ] },
        { type: "code", lang: "text", code: SRC[4], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "raw (unchanged)", columns: ["order_id", "amount_cents", "currency", "created_at"], rows: [[13, 2300, "EUR", "2025-03-02 15:23:00+00:00"]] }],
          op: "add_amounts(raw)",
          opLang: "python",
          output: { type: "dataframe", name: "out", columns: ["order_id", "amount", "day"], rows: [[13, 23.0, "2025-03-02"], [26, 41.0, "2025-03-03"], [28, 33.5, "2025-03-01"]] },
          caption: "Printed: `raw` keeps its 4 columns; `out` has 6 (`amount`, `day` added). Order 13's input values are those Example 1 prints; output rows are Example 2's printed head.",
        },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: the summary",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 3: The summary"],
      blocks: [
        { type: "code", lang: "python", code: SRC[5], caption: "Example 3: four hand-made rows.", annotations: [
          { line: 4, note: "Keys stay columns." },
          { line: 5, note: "Named aggregations." },
          { line: 6, note: "Stable order." },
        ] },
        { type: "code", lang: "text", code: SRC[6], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches). Drawn in section 5." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: the whole workflow with pipe",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 4: The whole workflow with pipe"],
      blocks: [
        { type: "code", lang: "python", code: SRC[7], caption: "Example 4: query, transform, summarise for March.", annotations: [
          { line: 37, note: "Query step." },
          { line: 42, note: "Transform step." },
          { line: 45, note: "Summary step." },
          { line: 50, note: "The chain, read left to right." },
        ] },
        { type: "code", lang: "text", code: SRC[8], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches): 80 paid March orders, 64 EUR and 16 USD." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: testing the steps on a tiny database",
      kicker: "15",
      layout: "two-col",
      covers: ["Example 5: Testing the steps on a tiny database"],
      blocks: [
        { type: "code", lang: "python", code: SRC[9], caption: "Example 5: five rows, answers computable by hand.", annotations: [
          { line: 13, note: "Tiny in-memory database." },
          { line: 16, note: "3 paid, 1 failed, 1 refunded." },
          { line: 19, note: "Query: 3 rows." },
          { line: 22, note: "Transform: input unchanged." },
          { line: 24, note: "Summary: 10.00 + 2.50 = 12.5 EUR." },
        ] },
        { type: "code", lang: "text", code: SRC[10], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "16",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "The pattern at work", columns: [{ title: "How" }], rows: [
          { label: "Monthly and per-segment reports", cells: ["Change the arguments, not a copied script."] },
          { label: "Testing before a deploy", cells: ["Example 5's tiny database lets CI check SQL and transform without production data."] },
          { label: "Logging between steps", cells: ["Log `len(df)` after each step to find where rows disappear (Day 129)."] },
          { label: "Handing a result to charts", cells: ["The summary frame feeds a chart function (Day 118)."] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "17",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Mutating the caller's frame in a transform.",
            "Opening a connection inside the function with a hard-coded path.",
            "A summary that also queries.",
            "Forgetting `as_index=False`: `currency` becomes the index.",
            "Unsorted summary output.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`assign` or `copy()`.",
            "Pass `conn` in.",
            "One job per step.",
            "Keep keys as columns.",
            "Sort explicitly.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Shapes", md: "`query(conn, params) -> df`, `transform(df) -> df`, `summarise(df) -> df`" },
          { term: "Pure", md: "`df.assign(...)` does not mutate" },
          { term: "pipe", md: "`df.pipe(f)` equals `f(df)`" },
          { term: "Tests", md: "a five-row `sqlite3` table whose answers you can compute; sort the final output" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 117 preview",
      kicker: "18",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "visits(visit_id, page, seconds, visited_at)", md: "Query visits after a date; add `minutes`; summarise visits and minutes by page; chain with `pipe`." },
          { title: "Check yourself on five rows", md: "Input frame unchanged; summary counts add up to rows queried; minutes = seconds / 60." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 117 (window functions from Python)", md: "Write one question that needs \"within each customer\" or \"up to this day\" logic: each customer's latest order, or a running revenue total." },
      ],
    },
  ],
  takeaways: [
    "Query, transform and summarise are three functions with explicit inputs and outputs.",
    "The query function takes the connection and parameters, returns a typed frame, and alone touches the database.",
    "Transforms are pure: they return a new frame (`assign`, `copy()`) and never change their argument.",
    "`pipe` writes the workflow in reading order; a small database of known rows tests each step.",
    "Columns are the contract between steps: check them at the boundary and name the step in the error.",
  ],
});
