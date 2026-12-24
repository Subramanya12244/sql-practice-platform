import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a159.md (Daily analyst day 159). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a159",
  sourceHash: "9982295f0c6a",
  title: "Day 159: Combined SQL and pandas workflow: query, transform, summarise",
  summary: "An analysis becomes three small functions (query in SQL at a checked grain, transform in pandas on a copy, summarise to a small table); a join to a table that is not unique on the key fans out and inflates totals unless the many side is aggregated first and totals are reconciled; and explicit parameters, a deterministic order, no hidden state and a run log make the result reproducible.",
  author: "TA08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTA08", notes: ["Content: read side by side with daily/days/a159.md in full; every ##/### heading taught. Gate (handwrittenNotes, incl. sourceHash and verbatim code) passed. The 4 printed python run blocks and the sql run block (Northwind in PGlite) re-run: identical. New half-open vs <= example re-run by the gate (closed_range 0, half_open 2); walkthrough [1,1], [2,4] covers the final statement. Trace values [110, 220, 330] and [121, 242, 363] are labelled 'computed here'; the totals 660.0 and 726.0 match the output. Fan-out transform: join rows correct; 550 labelled lesson output and the row order labelled not guaranteed. Example 1 dataframe caption (one month-country pair with no paid order) is consistent with UK February 0.0 in Example 2. Every annotation line ref lands on the intended line.", "Visual (text evidence only): static check (TN_LABEL=daily-analyst-08) 5 drawn diagrams, broken/longLines/crowded all empty. PDF 15 pages: every heading and every code first/last line present, no out-of-page text, no overlaps, no blank pages. Diagram specs read: edges follow the real flow, tones match the content.", "DOM (lead's scan qa/tn/daily-analyst-08-visual-{desktop,mobile}.json, 390 and 1280 px, light and dark): status 200, overflow 0, switcher present, one h1, no heading skips, 6 SVGs none empty, clipped or overlapping, no contrast findings, no console errors. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Build an analysis as three small functions, **query, transform, summarise**, each runnable, testable and reusable.",
          "Choose the **grain** of the SQL result for the pandas step, and check it with an assertion.",
          "Detect and fix a join that multiplies rows (**fan-out**) and silently inflates totals.",
          "Make it **reproducible**: explicit parameters, deterministic order, no hidden state, a run log.",
          "Combine a PostgreSQL query with a pandas follow-up and say where each part belongs.",
        ] },
      ],
    },
    {
      id: "three-verbs",
      heading: "One workflow, three verbs",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "One workflow, three verbs"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Query, transform, summarise",
            desc: "Query asks the database for the rows needed, already filtered, joined and aggregated. Transform reshapes and enriches that small result in pandas. Summarise reduces it to the table, numbers or file a reader sees. Each step has its own kind of mistake: wrong rows, wrong columns, wrong message.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "db", label: "database", shape: "db" },
              { id: "q", label: "query (SQL)", sub: "mistake: wrong rows", tone: "definition" },
              { id: "t", label: "transform (pandas)", sub: "mistake: wrong columns" },
              { id: "s", label: "summarise", sub: "mistake: wrong message", tone: "result" },
              { id: "r", label: "reader", shape: "pill" },
            ],
            edges: [
              { from: "db", to: "q", label: "filter, join, agg" },
              { from: "q", to: "t", label: "small result" },
              { from: "t", to: "s", label: "share, change, pivot" },
              { from: "s", to: "r", label: "table or file" },
            ],
          },
        },
        { type: "compare",
          left: { title: "Prep station = database", tone: "definition", blocks: [{ type: "prose", md: "Big sacks, large knives, cold storage: it peels and chops (filters and aggregates)." }] },
          right: { title: "Cooking station = pandas", tone: "result", blocks: [{ type: "prose", md: "Takes the prepared portions and combines them into the dish." }] },
          verdict: "Carrying whole sacks to the cooker is slow; asking the prep station to plate is awkward. Push heavy reduction down, shape flexibly in Python (Day 158).",
        },
      ],
    },
    {
      id: "grain",
      heading: "Choosing the grain",
      kicker: "3",
      layout: "two-col",
      covers: ["Choosing the grain"],
      blocks: [
        { type: "callout", tone: "definition", title: "Grain", md: "What **one row** represents: one order, one customer per month, one country per month. The query returns the grain the next step needs, **and no finer**." },
        { type: "comparison", title: "Two opposite grain mistakes", rowHeader: "Mistake", columns: [{ title: "What happens" }], rows: [
          { label: "too fine", cells: ["every order returned and grouped later in pandas: far more data moved for no benefit"], verdict: "bad" },
          { label: "too coarse (aggregated too early)", cells: ["a later share of each customer inside a country is impossible: the customer is gone"], verdict: "bad" },
          { label: "right", cells: ["write the final table on paper; pick the **smallest grain** it can be computed from"], verdict: "good" },
        ] },
        { type: "code", lang: "python", code: "assert not df.duplicated([\"month\", \"country\"]).any()", caption: "A one-line grain check: exactly one row per month and country (from the lesson). When it fails, something upstream made extra rows: cheapest to find right there." },
      ],
    },
    {
      id: "fan-out",
      heading: "The fan-out trap",
      kicker: "4",
      layout: "wide",
      covers: ["The fan-out trap"],
      blocks: [
        { type: "callout", tone: "warning", title: "Fan-out", md: "A join where one left row matches **several** right rows, so the left row repeats. Nothing fails; totals are simply too high, often by a plausible amount. Symptom: the total after the join differs from the total of the table alone." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "amount"], rows: [[1, 100.0], [2, 200.0], [3, 50.0]], caption: "orders: sum 350" },
            { type: "table", columns: ["order_id", "paid"], rows: [[1, 100.0], [2, 120.0], [2, 80.0], [3, 50.0]], caption: "payments: order 2 twice" },
          ],
          op: "JOIN payments p ON p.order_id = o.order_id",
          opLang: "sql",
          output: { type: "table", columns: ["order_id", "amount", "paid"], rows: [[1, 100.0, 100.0], [2, 200.0, 120.0], [2, 200.0, 80.0], [3, 50.0, 50.0]], highlightRows: [1, 2], caption: "SUM(amount) = 550, not 350" },
          caption: "Example 3's data: order 2 was paid in two instalments, so its 200 is counted twice after the join (550 is the lesson's printed result; join rows shown without a guaranteed order).",
        },
        { type: "steps", items: [
          { title: "Grain check", md: "the assertion above." },
          { title: "Reconcile totals", md: "before and after every join (Day 162 builds a full report)." },
          { title: "Aggregate the many side first", md: "to the grain of the one side, then join.", tone: "result" },
        ] },
      ],
    },
    {
      id: "reproducible",
      heading: "Reproducible analysis",
      kicker: "5",
      layout: "two-col",
      covers: ["Reproducible analysis"],
      blocks: [
        { type: "callout", tone: "definition", title: "Reproducible", md: "Someone else, or you next month, runs it from the start and gets the **same numbers**, and any difference can be explained." },
        { type: "steps", items: [
          { title: "Explicit parameters", md: "start date, end date, status filter; never edited numbers in code or an implicit today's date." },
          { title: "Deterministic order", md: "`GROUP BY` without `ORDER BY` returns groups in no guaranteed order." },
          { title: "No hidden state", md: "a function that changes a global DataFrame in place differs the second time: the \"cells run in a different order\" bug. Receive data, return a **new** object." },
          { title: "A run log", md: "parameters, row count, total of the key measure. Same log: very likely the same result; different: it tells you where to look.", tone: "result" },
        ] },
      ],
    },
    {
      id: "misconception",
      heading: "Why it matters, and the misconception",
      kicker: "6",
      covers: ["Why it matters, and the misconception"],
      blocks: [
        { type: "prose", md: "Reports are rerun: next week, with a new month, by a colleague. Named functions with parameters turn a one-off notebook into a **tool**." },
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Doing everything in pandas, or everything in SQL, is \"simpler\"."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["One tool is simple to explain but often forces large downloads or unreadable SQL.", "This workflow is simple differently: every step has a clear input and output you can print and check."] }] },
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
        { type: "code", lang: "python", code: `def extract(conn, start, end):
    sql = "SELECT ... WHERE order_date >= ? AND order_date < ? GROUP BY ... ORDER BY ..."
    return pd.read_sql_query(sql, conn, params=(start, end))

def transform(df):
    out = df.copy()              # never change the caller's DataFrame
    out["share_pct"] = ...
    return out

def summarise(df):
    return df.groupby("country", as_index=False).agg(revenue=("revenue", "sum"))`, caption: "The shape of the three functions (sketch from the lesson). Each takes its input and returns a new object.", annotations: [
          { line: 2, note: "Half-open range, grouped and ordered in SQL." },
          { line: 6, note: "`copy()`: the input stays untouched." },
          { line: 11, note: "A small table for the reader." },
        ] },
        { type: "code", lang: "python", code: `import os
import pandas as pd
import psycopg

with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
    df = pd.read_sql_query(
        "SELECT date_trunc('month', order_date)::date AS month, SUM(amount) AS revenue "
        "FROM orders WHERE order_date >= %s AND order_date < %s GROUP BY 1 ORDER BY 1",
        conn, params=(start, end),
    )`, caption: "The same extract step on PostgreSQL with `psycopg` (from the lesson; needs a server, not run). Only the connection and the placeholder marker change.", annotations: [
          { line: 7, note: "`date_trunc`: PostgreSQL's month bucket." },
          { line: 8, note: "`%s` placeholders, half-open range." },
        ] },
        { type: "table", columns: ["Function", "Returns or does"], rows: [
          ["`pd.read_sql_query(sql, conn, params=...)`", "DataFrame from a parameterised query."],
          ["`df.copy()`", "An independent copy, so a transform does not change its input."],
          ["`df.pivot_table(index, columns, values, aggfunc, fill_value)`", "A wide table with one row per index value and one column per column value."],
          ["`df.pct_change(fill_method=None)`", "Relative change from the previous row."],
          ["`df.duplicated(subset)`", "Boolean Series marking repeated key combinations (grain check)."],
          ["`df.groupby(key, as_index=False).agg(name=(col, func))`", "Named aggregates with the key kept as a column."],
          ["`pd.testing.assert_frame_equal(a, b)`", "Raises when two DataFrames differ; silent when equal."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: query, transform, summarise",
      kicker: "8",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Query, transform, summarise"],
      blocks: [
        { type: "prose", md: "Every SQLite example uses `make_db()`: 9 customers in 3 countries, 54 orders January to June 2025 from a fixed formula, identical on every run. `sqlite3` stands in for PostgreSQL: `?` instead of `%s`, loose types, and `substr` takes the month from a text date where PostgreSQL would use `date_trunc`." },
        { type: "code", lang: "python", code: `import sqlite3
import pandas as pd

def make_db():
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE customers (customer_id INTEGER PRIMARY KEY, name TEXT, country TEXT)")
    conn.execute("CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER, order_date TEXT, amount REAL, status TEXT)")
    countries = ["DE", "FR", "UK"]
    conn.executemany("INSERT INTO customers VALUES (?, ?, ?)", [(i, f"cust{i:02d}", countries[i % 3]) for i in range(1, 10)])
    rows, x = [], 7
    for k in range(1, 55):
        x = (x * 75 + 74) % 65537
        status = "refunded" if k % 11 == 0 else ("failed" if k % 13 == 0 else "paid")
        rows.append((k, x % 9 + 1, f"2025-{(x // 9) % 6 + 1:02d}-{(x // 54) % 28 + 1:02d}", float(20 + (x // 1512) % 180), status))
    conn.executemany("INSERT INTO orders VALUES (?, ?, ?, ?, ?)", rows)
    conn.commit()
    return conn

def extract(conn, start, end):
    sql = """SELECT substr(o.order_date, 1, 7) AS month, c.country,
                    COUNT(*) AS orders, SUM(o.amount) AS revenue
             FROM orders o JOIN customers c ON c.customer_id = o.customer_id
             WHERE o.status = 'paid' AND o.order_date >= ? AND o.order_date < ?
             GROUP BY month, c.country ORDER BY month, c.country"""
    return pd.read_sql_query(sql, conn, params=(start, end))

def transform(df):
    out = df.copy()
    out["avg_order"] = (out["revenue"] / out["orders"]).round(2)
    return out

def summarise(df):
    s = df.groupby("country", as_index=False).agg(orders=("orders", "sum"), revenue=("revenue", "sum"))
    return s.sort_values("revenue", ascending=False, kind="stable")

conn = make_db()
raw = extract(conn, "2025-01-01", "2025-04-01")
print(raw.shape, "grain ok:", not raw.duplicated(["month", "country"]).any())
print(transform(raw).head(4).to_string(index=False))
print(summarise(transform(raw)).to_string(index=False))
conn.close()`, caption: "From the lesson.", annotations: [
          { line: 12, note: "A fixed formula instead of a random generator: the same data on every run." },
          { line: 20, note: "Query at the grain month x country, paid orders only." },
          { line: 23, note: "Half-open range: `>= start` and `< end` never double counts the boundary day." },
          { line: 28, note: "Transform on a copy." },
          { line: 34, note: "`kind=\"stable\"`: a deterministic order for ties." },
          { line: 38, note: "Grain check before any transformation." },
        ] },
        { type: "code", lang: "text", code: "(8, 4) grain ok: True\n  month country  orders  revenue  avg_order\n2025-01      DE       4    165.0      41.25\n2025-01      FR       2     53.0      26.50\n2025-01      UK       3    125.0      41.67\n2025-02      DE       4    138.0      34.50\ncountry  orders  revenue\n     UK       8    364.0\n     FR       9    356.0\n     DE       9    342.0", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "summarise(transform(raw)), Jan to Mar", columns: ["country", "orders", "revenue"], rows: [["UK", 8, 364.0], ["FR", 9, 356.0], ["DE", 9, 342.0]], highlight: { cols: [2], tone: "result" }, caption: "8 rows at the month x country grain (one month-country pair has no paid order) reduce to 3. `transform` did not change `raw`, so it can feed other views (lesson output)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: a pivot and a month-on-month change",
      kicker: "9",
      layout: "two-col",
      covers: ["Example 2: A pivot and a month-on-month change"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3
import pandas as pd

def make_db():
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE customers (customer_id INTEGER PRIMARY KEY, name TEXT, country TEXT)")
    conn.execute("CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER, order_date TEXT, amount REAL, status TEXT)")
    countries = ["DE", "FR", "UK"]
    conn.executemany("INSERT INTO customers VALUES (?, ?, ?)", [(i, f"cust{i:02d}", countries[i % 3]) for i in range(1, 10)])
    rows, x = [], 7
    for k in range(1, 55):
        x = (x * 75 + 74) % 65537
        status = "refunded" if k % 11 == 0 else ("failed" if k % 13 == 0 else "paid")
        rows.append((k, x % 9 + 1, f"2025-{(x // 9) % 6 + 1:02d}-{(x // 54) % 28 + 1:02d}", float(20 + (x // 1512) % 180), status))
    conn.executemany("INSERT INTO orders VALUES (?, ?, ?, ?, ?)", rows)
    conn.commit()
    return conn

conn = make_db()
long = pd.read_sql_query(
    """SELECT substr(o.order_date, 1, 7) AS month, c.country, SUM(o.amount) AS revenue
       FROM orders o JOIN customers c ON c.customer_id = o.customer_id
       WHERE o.status = 'paid' GROUP BY month, c.country ORDER BY month, c.country""", conn)
wide = long.pivot_table(index="month", columns="country", values="revenue", aggfunc="sum", fill_value=0)
wide["total"] = wide.sum(axis=1)
wide["mom_pct"] = (wide["total"].pct_change(fill_method=None) * 100).round(1)
print(wide.to_string())
conn.close()`, caption: "Same `make_db()` (from the lesson).", annotations: [
          { line: 20, note: "SQL aggregates to month x country: 18 rows at most." },
          { line: 24, note: "Long to wide; `fill_value=0` for a missing month-country pair." },
          { line: 26, note: "Growth of the total from the previous month." },
        ] },
        { type: "code", lang: "text", code: "country     DE     FR     UK  total  mom_pct\nmonth                                       \n2025-01  165.0   53.0  125.0  343.0      NaN\n2025-02  138.0  158.0    0.0  296.0    -13.7\n2025-03   39.0  145.0  239.0  423.0     42.9\n2025-04  225.0   22.0   79.0  326.0    -22.9\n2025-05   90.0   51.0   46.0  187.0    -42.6\n2025-06   83.0  119.0   85.0  287.0     53.5", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "wide", columns: ["DE", "FR", "UK", "total", "mom_pct"], index: ["2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06"], rows: [[165.0, 53.0, 125.0, 343.0, "NaN"], [138.0, 158.0, 0.0, 296.0, -13.7], [39.0, 145.0, 239.0, 423.0, 42.9], [225.0, 22.0, 79.0, 326.0, -22.9], [90.0, 51.0, 46.0, 187.0, -42.6], [83.0, 119.0, 85.0, 287.0, 53.5]], highlight: { cells: [[0, 4], [1, 2]], tone: "warning" }, caption: "January has no previous month: `NaN`. UK February is `0.0` because of `fill_value=0`, not `NaN`. The pivot and growth are pandas work, awkward in plain SQL (lesson output)." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: a fan-out, caught and fixed",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: A fan-out, caught and fixed"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE orders (order_id INTEGER PRIMARY KEY, amount REAL)")
conn.execute("CREATE TABLE payments (order_id INTEGER, paid REAL)")
conn.executemany("INSERT INTO orders VALUES (?, ?)", [(1, 100.0), (2, 200.0), (3, 50.0)])
conn.executemany("INSERT INTO payments VALUES (?, ?)", [(1, 100.0), (2, 120.0), (2, 80.0), (3, 50.0)])

truth = conn.execute("SELECT SUM(amount) FROM orders").fetchone()[0]
fanned = conn.execute("SELECT SUM(o.amount) FROM orders o JOIN payments p ON p.order_id = o.order_id").fetchone()[0]
fixed = conn.execute("""SELECT SUM(o.amount) FROM orders o
                        JOIN (SELECT order_id, SUM(paid) AS paid FROM payments GROUP BY order_id) p
                          ON p.order_id = o.order_id""").fetchone()[0]
print("orders only:", truth)
print("after join:", fanned, "inflated" if fanned != truth else "ok")
print("after aggregating payments first:", fixed, "inflated" if fixed != truth else "ok")
conn.close()`, caption: "From the lesson.", annotations: [
          { line: 7, note: "Order 2 paid in two instalments." },
          { line: 9, note: "The single-table total: the reconciliation target." },
          { line: 10, note: "Join then sum: order 2 counted twice." },
          { line: 12, note: "Aggregate payments to one row per order first." },
        ] },
        { type: "code", lang: "text", code: "orders only: 350.0\nafter join: 550.0 inflated\nafter aggregating payments first: 350.0 ok", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "callout", tone: "result", title: "Rule of thumb", md: "Before summing a measure across a join, ask: is the other table **unique on the join key**? If not, aggregate it first, or sum a measure that belongs to the many side." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: hidden state and a run log",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 4: Hidden state and a run log"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

base = pd.DataFrame({"month": ["2025-01", "2025-02", "2025-03"], "revenue": [100.0, 200.0, 300.0]})

def adjust_in_place(df, rate):
    df["revenue"] = df["revenue"] * (1 + rate)
    return df["revenue"].sum()

def adjust_pure(df, rate):
    out = df.copy()
    out["revenue"] = out["revenue"] * (1 + rate)
    return out

shared = base.copy()
print("in place, run 1:", round(adjust_in_place(shared, 0.1), 2))
print("in place, run 2:", round(adjust_in_place(shared, 0.1), 2))

first = adjust_pure(base, 0.1)
second = adjust_pure(base, 0.1)
pd.testing.assert_frame_equal(first, second)
log = {"rate": 0.1, "rows": len(first), "total": round(float(first["revenue"].sum()), 2)}
print("pure, both runs equal; log:", log)
print("input untouched:", base["revenue"].tolist())`, caption: "From the lesson.", annotations: [
          { line: 6, note: "Writes into the caller's DataFrame: hidden state." },
          { line: 10, note: "Works on a copy and returns it." },
          { line: 16, note: "Same call, different answer: the change compounds." },
          { line: 20, note: "Silent when equal: the pure function is repeatable." },
          { line: 21, note: "Run log: parameters, rows, total." },
        ] },
        { type: "code", lang: "text", code: "in place, run 1: 660.0\nin place, run 2: 726.0\npure, both runs equal; log: {'rate': 0.1, 'rows': 3, 'total': 660.0}\ninput untouched: [100.0, 200.0, 300.0]", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "trace",
          code: "shared = base.copy()\nadjust_in_place(shared, 0.1)\nadjust_in_place(shared, 0.1)",
          steps: [
            { line: 1, vars: { "shared.revenue": "[100, 200, 300]" } },
            { line: 2, vars: { "shared.revenue": "[110, 220, 330]", "returned": "660.0" } },
            { line: 3, vars: { "shared.revenue": "[121, 242, 363]", "returned": "726.0" }, note: "The second call starts from the first call's result." },
          ],
          caption: "Why run 2 differs: the in-place version changes `shared` each time (totals from the lesson output; per-month values computed here, rounded to 2 decimals).",
        },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: the same workflow against PostgreSQL SQL",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: The same workflow against PostgreSQL SQL"],
      blocks: [
        { type: "prose", md: "PostgreSQL features (`date_trunc`, CTEs, window functions) run on the browser's Northwind database. `LAG` for the previous month is natural inside SQL; a script would load it with `read_sql_query` and `%s` placeholders. Dates are in the text only because the browser runner has no parameters." },
        { type: "code", lang: "sql", code: `WITH monthly AS (
  SELECT date_trunc('month', order_date)::date AS month, COUNT(*) AS orders
  FROM orders
  WHERE order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01'
  GROUP BY 1
)
SELECT month, orders, LAG(orders) OVER (ORDER BY month) AS prev_orders
FROM monthly
ORDER BY month
LIMIT 5;`, caption: "From the lesson.", annotations: [
          { line: 4, note: "Half-open range for 1997." },
          { line: 7, note: "`LAG`: the previous row's count." },
        ] },
        { type: "code", lang: "text", code: "month | orders | prev_orders\n1997-02-01 | 9 | NULL\n1997-05-01 | 8 | 9\n1997-08-01 | 8 | 8\n1997-11-01 | 8 | 8", caption: "Output shown in the lesson (re-run here on the Northwind data in PGlite: identical)." },
        { type: "callout", tone: "warning", title: "Only four months", md: "The synthetic Northwind data has 1997 orders in four months only, so `LIMIT 5` returns four rows and \"previous month\" means previous **row** (February for May). The first row has no previous: `NULL`. `LAG` in SQL or `shift` in pandas is the Day 158 question." },
        { type: "example", example: {
          title: "Half-open range vs <= on a timestamp column",
          lang: "sql",
          setup: "CREATE TABLE orders (order_id int, ordered_at timestamp);\nINSERT INTO orders VALUES (1, '2025-03-31 09:00'), (2, '2025-03-31 18:30'), (3, '2025-04-01 00:00');",
          code: "SELECT COUNT(*) FILTER (WHERE ordered_at <= DATE '2025-03-31') AS closed_range,\n       COUNT(*) FILTER (WHERE ordered_at < DATE '2025-04-01') AS half_open\nFROM orders\nWHERE ordered_at >= DATE '2025-03-01';",
          run: "pglite",
          output: { kind: "table", columns: ["closed_range", "half_open"], rows: [["0", "2"]] },
          walkthrough: [
            { lines: [1, 1], md: "`<= DATE '2025-03-31'` means up to 31 March **00:00**: both orders later that day are lost." },
            { lines: [2, 4], md: "`< next day` keeps all of 31 March and excludes 1 April." },
          ],
        } },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "The workflow at work", columns: [{ title: "How" }], rows: [
          { label: "Monthly revenue pack", cells: ["`extract` one month by parameters, `transform` adds growth and shares, `summarise` makes the report table; next month only the parameters change (Ex. 1, 2)"] },
          { label: "Total checks after joins", cells: ["compare totals before and after joining a dimension or payments table, before the numbers reach a dashboard (Ex. 3)"] },
          { label: "Handover", cells: ["a colleague reruns the functions and compares run logs instead of arguing about whose numbers are right (Ex. 4)"] },
          { label: "Audit questions", cells: ["parameters and log show whether the data, the date range or the code changed"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", items: [
          "Join first, sum after, without a uniqueness check: too high and no error. Reconcile with the single-table total.",
          "`<=` with an end date on a timestamp column loses later rows of that day. Use `>= start AND < next_day`.",
          "Changing a DataFrame inside a function without copying: the caller's data changes. Use `df.copy()`.",
          "Relying on `GROUP BY` order: add `ORDER BY`.",
          "`pivot_table` without `fill_value`: missing combinations become `NaN` and break later arithmetic.",
        ] },
        { type: "glossary", items: [
          { term: "workflow", md: "query (SQL, grain), transform (pandas, `copy()`), summarise (small table)" },
          { term: "grain check", md: "`df.duplicated(keys).any()` must be `False`" },
          { term: "fan-out", md: "aggregate the many side first; compare totals" },
          { term: "run log", md: "parameters, rows, total" },
          { term: "half-open range", md: "`>= start AND < end`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 160 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "In-memory `orders` (month, region, amount), about 20 rows" },
          { title: "`extract`, `transform`, `summarise`", md: "revenue per region, a share of total, the top region." },
          { title: "Check yourself", md: "shares sum to 100 within rounding; two runs give identical output; the input is unchanged after `transform`.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 160 (Excel to DataFrame to PostgreSQL)", md: "Open any Excel file as a data engineer would: headers on the first row? merged cells or totals rows? columns mixing numbers and text?" },
      ],
    },
  ],
  takeaways: [
    "Split an analysis into query, transform and summarise functions with explicit inputs and outputs.",
    "Choose the smallest grain that still allows the final table, and assert it.",
    "A join to a table not unique on the key repeats rows and inflates sums: compare totals before and after.",
    "Reproducible = parameters, deterministic order, no in-place changes of shared data, a run log.",
    "Let the database aggregate; let pandas reshape.",
  ],
});
