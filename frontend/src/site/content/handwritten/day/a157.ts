import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a157.md (Daily analyst day 157). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a157",
  sourceHash: "252b8c3a1fce",
  title: "Day 157: SQL from Python: DB-API, parameters, SQL injection and read_sql",
  summary: "Python reaches a database through a DB-API driver (connect, cursor, execute with parameters, fetch, commit, close); values always travel as parameters so they can never change the statement, identifiers go through a whitelist, read_sql_query loads a parameterised result into pandas, and the lesson's sqlite3 stand-in differs from PostgreSQL with psycopg in placeholders, types, functions, transactions and credentials.",
  author: "TA08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTA08", notes: ["Content: read side by side with daily/days/a157.md in full; every ##/### heading taught. Gate (handwrittenNotes, incl. sourceHash and verbatim code) passed. The 4 printed python run blocks and the sql run block (Northwind in PGlite) re-run: identical. The python local Example 5 re-run with SQLAlchemy in .venv-daily: identical. New ('ana') vs ('ana',) example re-run by the gate (ProgrammingError, 3 bindings supplied); walkthrough [7,7], [10,11] covers the final statement. Injection diagram, whitelist diagram and the sqlite3 vs psycopg table match the source. Every annotation line ref lands on the intended line.", "Visual (text evidence only): static check (TN_LABEL=daily-analyst-08) 7 drawn diagrams, broken/longLines/crowded all empty. PDF 17 pages: every heading and every code first/last line present, no out-of-page text, no overlaps, no blank pages. Diagram specs read: edges follow the real flow, tones match the content.", "DOM (lead's scan qa/tn/daily-analyst-08-visual-{desktop,mobile}.json, 390 and 1280 px, light and dark): status 200, overflow 0, switcher present, one h1, no heading skips, 8 SVGs none empty, clipped or overlapping, no contrast findings, no console errors. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Connect from Python, run a query, fetch the rows and close, with the standard-library `sqlite3` as a stand-in for PostgreSQL.",
          "Pass values with **parameters** instead of building the SQL text, and explain what happens to the value.",
          "Demonstrate **SQL injection** on an unsafe function; fix it with a parameter and a **whitelist** for identifiers.",
          "Read a result into pandas with `read_sql` and `params`.",
          "Say where `sqlite3` differs from PostgreSQL with `psycopg`, so the code can be moved.",
        ] },
      ],
    },
    {
      id: "why-sql-from-python",
      heading: "Why analysts run SQL from Python",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Why analysts run SQL from Python"],
      blocks: [
        { type: "prose", md: "SQL selects and aggregates **inside the database**; Python models, charts, schedules and reports. The bridge is a **database driver**: it sends SQL text and returns Python objects. Python's standard driver interface, the **DB-API**, makes the code look much the same for every database: `psycopg` (version 3) for PostgreSQL, the built-in `sqlite3` for SQLite." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The DB-API workflow",
            desc: "Create a connection, take a cursor from it, call execute with the SQL and its parameters, fetch rows with fetchone, fetchmany or fetchall, commit if you wrote anything, and close the connection.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "conn", label: "connect()", sub: "connection", tone: "definition" },
              { id: "cur", label: "cursor()" },
              { id: "ex", label: "execute(sql, params)", tone: "result" },
              { id: "fe", label: "fetchone / fetchall", sub: "tuples" },
              { id: "cm", label: "commit()", sub: "only if you wrote" },
              { id: "cl", label: "close()", tone: "warning" },
            ],
            edges: [
              { from: "conn", to: "cur" },
              { from: "cur", to: "ex" },
              { from: "ex", to: "fe" },
              { from: "fe", to: "cm" },
              { from: "cm", to: "cl" },
            ],
          },
        },
      ],
    },
    {
      id: "tool",
      heading: "The tool used in this lesson: sqlite3 vs psycopg",
      kicker: "3",
      layout: "wide",
      covers: ["The tool used in this lesson"],
      blocks: [
        { type: "prose", md: "A PostgreSQL server cannot run in the browser sandbox or the automated checks, so the runnable examples use `sqlite3` with an **in-memory** database: a different engine, and the differences matter." },
        { type: "comparison", title: "Moving code from sqlite3 to PostgreSQL", rowHeader: "Topic", columns: [{ title: "sqlite3 (SQLite)" }, { title: "psycopg (PostgreSQL)" }], rows: [
          { label: "Placeholders", cells: ["`?` positional, `:name` named", "`%s` positional, `%(name)s` named; a literal `%` is written `%%`"] },
          { label: "Types", cells: ["loose: a type \"affinity\", but accepts other types (Example 4 stores text in an `INTEGER` column)", "enforced: `'abc'` into an integer column is an **error**"], verdict: "bad" },
          { label: "Dates, functions", cells: ["no real date type (text or numbers); no `date_trunc`", "full date types and functions: test PostgreSQL SQL on PostgreSQL"] },
          { label: "Transactions", cells: ["implicit transaction; `commit()` to save; close explicitly with `close()`", "implicit transaction; `commit()`, or a `with` block that commits at the end (and closes, in psycopg 3)"] },
          { label: "Server", cells: ["a local file or memory", "a server: host, port, database, user, password, kept in environment variables or a secrets store, **never in code**"] },
        ], note: "Code that works on SQLite can hide type errors PostgreSQL would raise. Code that needs a real server is shown in untagged blocks, with the same logic proven on `sqlite3`." },
      ],
    },
    {
      id: "parameters",
      heading: "Parameterised queries",
      kicker: "4",
      layout: "two-col",
      covers: ["Parameterised queries"],
      blocks: [
        { type: "callout", tone: "definition", title: "The habit of this lesson", md: "**Never build a query by pasting values into the SQL text.** Write placeholders; pass the values separately." },
        { type: "code", lang: "python", code: `cur.execute("SELECT * FROM orders WHERE customer = ? AND amount >= ?", (customer, minimum))`, caption: "From the lesson." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Statement and values travel separately",
            desc: "The statement with placeholders is parsed as SQL first. The values are then bound as data into the parsed statement. A value can therefore never change the structure of the statement, whatever characters it contains.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "sql", label: "SQL with ? markers", tone: "definition", shape: "doc" },
              { id: "vals", label: "values tuple", sub: "(customer, minimum)", shape: "doc" },
              { id: "parse", label: "1. parse statement", sub: "structure fixed here" },
              { id: "bind", label: "2. bind values as data", tone: "result" },
              { id: "run", label: "execute", shape: "pill" },
            ],
            edges: [
              { from: "sql", to: "parse" },
              { from: "parse", to: "bind" },
              { from: "vals", to: "bind" },
              { from: "bind", to: "run" },
            ],
          },
        },
        { type: "bullets", style: "check", items: [
          "No quoting problems: a customer named **O'Brien** just works.",
          "The database can **reuse the plan** for the statement.",
        ] },
      ],
    },
    {
      id: "injection",
      heading: "SQL injection",
      kicker: "5",
      layout: "two-col",
      covers: ["SQL injection"],
      blocks: [
        { type: "callout", tone: "warning", title: "SQL injection", md: "Text supplied by a user ends up **inside the SQL statement as code**. Among the most common and most damaging security flaws: read other tables (`UNION`), delete data, even run commands." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How a name becomes code",
            desc: "A function builds WHERE customer = quote plus name plus quote. With the name x' OR '1'='1 the statement becomes WHERE customer = 'x' OR '1'='1', which is true for every row, so every order is returned.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "in", label: "x' OR '1'='1", sub: "typed as a name", tone: "warning", shape: "doc" },
              { id: "glue", label: "\"... = '\" + name + \"'\"", sub: "string pasting" },
              { id: "stmt", label: "WHERE customer = 'x'", sub: "OR '1'='1'" },
              { id: "all", label: "true for every row", sub: "all orders returned", tone: "warning" },
            ],
            edges: [
              { from: "in", to: "glue" },
              { from: "glue", to: "stmt", label: "becomes" },
              { from: "stmt", to: "all" },
            ],
          },
        },
        { type: "comparison", title: "What parameters cover", rowHeader: "Part of the SQL", columns: [{ title: "Defence" }], rows: [
          { label: "values", cells: ["parameters: simple and complete"], verdict: "good" },
          { label: "identifiers (table, column)", cells: ["**cannot** be parameters: compare with a fixed list (whitelist) and insert only the item from **your** list"], verdict: "neutral" },
          { label: "keywords (`ASC`, `DESC`)", cells: ["same: whitelist"], verdict: "neutral" },
        ] },
      ],
    },
    {
      id: "read-sql",
      heading: "read_sql and the analyst's workflow",
      kicker: "6",
      layout: "two-col",
      covers: ["`read_sql` and the analyst's workflow"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Heavy work in the database, small result in pandas",
            desc: "pandas.read_sql_query sends the parameterised query through the connection. The database filters, joins and aggregates. Only the small result comes back as a DataFrame, where pandas adds the last steps.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "db", label: "database", sub: "filter, join, aggregate", shape: "db", tone: "definition" },
              { id: "rs", label: "read_sql_query", sub: "sql, conn, params=" },
              { id: "df", label: "small DataFrame", sub: "pandas finishes", tone: "result" },
            ],
            edges: [
              { from: "db", to: "rs", label: "result rows" },
              { from: "rs", to: "df" },
            ],
          },
        },
        { type: "bullets", style: "arrow", items: [
          "`params` takes the **driver's** placeholders: `?` for `sqlite3`, `%s` for `psycopg`.",
          "**SQLAlchemy** wraps drivers behind one interface: an engine from a URL (`sqlite://` in memory, `postgresql+psycopg://user:password@host/dbname`), SQL in `text()`, named parameters `:name`. It needs installing, so its example is local-only.",
        ] },
      ],
    },
    {
      id: "misconception",
      heading: "Common misconception",
      kicker: "7",
      covers: ["Common misconception"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconceptions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Escaping or \"cleaning\" the string (replacing quotes) is as good as a parameter.", "Internal tools do not need this."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Escaping rules differ by database and encoding, are easy to get subtly wrong, and one forgotten path is enough. The defence is **structural**: the value never becomes statement text.", "Data in your database may come from a web form, an upload or a partner system; today's analyst tool serves a wider group tomorrow."] }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3
conn = sqlite3.connect(":memory:")                 # connection
cur = conn.cursor()                                # cursor
cur.execute("SELECT ... WHERE x = ?", (value,))    # parameters as a tuple
rows = cur.fetchall()                              # list of tuples
conn.commit(); conn.close()`, caption: "The DB-API steps with `sqlite3` (from the lesson).", annotations: [
          { line: 4, note: "One value still needs a tuple: `(value,)`." },
        ] },
        { type: "code", lang: "python", code: `# the same logic with psycopg 3 and PostgreSQL (needs a server, not run here)
import os
import psycopg

with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
    rows = conn.execute(
        "SELECT order_id, amount FROM orders WHERE customer = %s AND amount >= %s",
        (customer, minimum),
    ).fetchall()`, caption: "From the lesson; needs a PostgreSQL server, so not run.", annotations: [
          { line: 5, note: "Credentials from the environment, never in code; the `with` block commits and closes." },
          { line: 7, note: "`%s` markers: psycopg's placeholder." },
        ] },
        { type: "table", columns: ["Function", "Returns or does"], rows: [
          ["`sqlite3.connect(path)`", "A connection; `\":memory:\"` is a temporary database."],
          ["`conn.execute(sql, params)`", "Runs one statement and returns a cursor."],
          ["`conn.executemany(sql, seq)`", "Runs a statement once for each parameter set."],
          ["`cur.fetchone()` / `fetchall()`", "One row or a list of all remaining rows (tuples)."],
          ["`conn.row_factory = sqlite3.Row`", "Rows that can be read by column name."],
          ["`pd.read_sql_query(sql, conn, params=...)`", "A DataFrame from a query."],
          ["`conn.commit()` / `conn.close()`", "Save changes / release the connection."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: connect, load, query with parameters",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Connect, load, query with parameters"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer TEXT, amount REAL, status TEXT)")
conn.executemany("INSERT INTO orders (customer, amount, status) VALUES (?, ?, ?)", [
    ("ana", 120.0, "paid"), ("ben", 35.5, "paid"), ("ana", 80.0, "refunded"),
    ("cy", 210.0, "paid"), ("ben", 15.0, "failed"), ("cy", 60.0, "paid"),
])
conn.execute("CREATE TABLE secrets (name TEXT, value TEXT)")
conn.execute("INSERT INTO secrets VALUES ('api_key', 'k-12345')")
conn.commit()
conn.row_factory = sqlite3.Row
rows = conn.execute(
    "SELECT order_id, amount FROM orders WHERE customer = ? AND status = ? AND amount >= ? ORDER BY order_id",
    ("ana", "paid", 100),
).fetchall()
print("rows:", len(rows))
for r in rows:
    print(r["order_id"], r["amount"])
total = conn.execute("SELECT customer, SUM(amount) FROM orders GROUP BY customer ORDER BY customer").fetchall()
print([tuple(t) for t in total])
conn.close()`, caption: "From the lesson.", annotations: [
          { line: 5, note: "`executemany`: one statement, six parameter sets." },
          { line: 9, note: "A `secrets` table: the target of Example 2's attack." },
          { line: 12, note: "Rows readable by column name." },
          { line: 15, note: "The three `?` are filled from this tuple, in order." },
          { line: 20, note: "The database groups; Python receives three rows." },
        ] },
        { type: "code", lang: "text", code: "rows: 1\n1 120.0\n[('ana', 200.0), ('ben', 50.5), ('cy', 270.0)]", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "table", columns: ["order_id", "customer", "amount", "status"], rows: [[1, "ana", 120.0, "paid"], [2, "ben", 35.5, "paid"], [3, "ana", 80.0, "refunded"], [4, "cy", 210.0, "paid"], [5, "ben", 15.0, "failed"], [6, "cy", 60.0, "paid"]], highlightRows: [0], caption: "The `orders` table every example builds (ids from `INTEGER PRIMARY KEY`). Only order 1 is ana, paid and at least 100." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: SQL injection, demonstrated",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: SQL injection, demonstrated"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer TEXT, amount REAL, status TEXT)")
conn.executemany("INSERT INTO orders (customer, amount, status) VALUES (?, ?, ?)", [
    ("ana", 120.0, "paid"), ("ben", 35.5, "paid"), ("ana", 80.0, "refunded"),
    ("cy", 210.0, "paid"), ("ben", 15.0, "failed"), ("cy", 60.0, "paid"),
])
conn.execute("CREATE TABLE secrets (name TEXT, value TEXT)")
conn.execute("INSERT INTO secrets VALUES ('api_key', 'k-12345')")
conn.commit()
def unsafe(name):
    sql = f"SELECT order_id, customer FROM orders WHERE customer = '{name}'"
    return conn.execute(sql).fetchall()

def safe(name):
    return conn.execute("SELECT order_id, customer FROM orders WHERE customer = ?", (name,)).fetchall()

print("normal:", len(unsafe("ana")))
print("injected OR:", len(unsafe("x' OR '1'='1")))
print("injected UNION:", unsafe("x' UNION SELECT 0, value FROM secrets --"))
print("safe, same text:", safe("x' OR '1'='1"))
try:
    conn.execute("SELECT 1; DROP TABLE orders")
except Exception as e:
    print("two statements:", type(e).__name__)
conn.close()`, caption: "A deliberately unsafe function (from the lesson).", annotations: [
          { line: 13, note: "UNSAFE: the name is pasted into the SQL text." },
          { line: 17, note: "Safe: the name is a parameter." },
          { line: 20, note: "`WHERE customer = 'x' OR '1'='1'`: every row." },
          { line: 21, note: "`UNION` adds rows from another table; `--` comments out the closing quote." },
          { line: 22, note: "Same text as a parameter: just an unknown name." },
          { line: 24, note: "Two statements in one call are refused." },
        ] },
        { type: "code", lang: "text", code: "normal: 2\ninjected OR: 6\ninjected UNION: [(0, 'k-12345')]\nsafe, same text: []\ntwo statements: ProgrammingError", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "compare",
          left: { title: "unsafe(\"x' OR '1'='1\")", tone: "warning", blocks: [{ type: "prose", md: "All **6** orders; the `UNION` variant returns the API key `k-12345` from `secrets`." }] },
          right: { title: "safe(\"x' OR '1'='1\")", tone: "result", blocks: [{ type: "prose", md: "`[]`: the whole text is one customer name that does not exist." }] },
          verdict: "`sqlite3` refusing two statements blocks some attacks but **not** these two: do not rely on it.",
        },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: read_sql_query with parameters",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: `read_sql_query` with parameters"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer TEXT, amount REAL, status TEXT)")
conn.executemany("INSERT INTO orders (customer, amount, status) VALUES (?, ?, ?)", [
    ("ana", 120.0, "paid"), ("ben", 35.5, "paid"), ("ana", 80.0, "refunded"),
    ("cy", 210.0, "paid"), ("ben", 15.0, "failed"), ("cy", 60.0, "paid"),
])
conn.execute("CREATE TABLE secrets (name TEXT, value TEXT)")
conn.execute("INSERT INTO secrets VALUES ('api_key', 'k-12345')")
conn.commit()
import pandas as pd

df = pd.read_sql_query(
    "SELECT customer, SUM(amount) AS revenue, COUNT(*) AS orders FROM orders WHERE status = ? GROUP BY customer ORDER BY customer",
    conn, params=("paid",),
)
df["share_pct"] = (df["revenue"] / df["revenue"].sum() * 100).round(1)
print(df.to_string(index=False))
conn.close()`, caption: "From the lesson.", annotations: [
          { line: 15, note: "Filter and aggregation run in the database." },
          { line: 16, note: "`params`: the driver's `?` style." },
          { line: 18, note: "pandas only adds a column." },
        ] },
        { type: "code", lang: "text", code: "customer  revenue  orders  share_pct\n     ana    120.0       1       28.2\n     ben     35.5       1        8.3\n      cy    270.0       2       63.5", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["customer", "amount", "status"], rows: [["ana", 120.0, "paid"], ["ben", 35.5, "paid"], ["ana", 80.0, "refunded"], ["cy", 210.0, "paid"], ["ben", 15.0, "failed"], ["cy", 60.0, "paid"]] }],
          op: "WHERE status = ? GROUP BY customer",
          opLang: "sql",
          output: { type: "dataframe", columns: ["customer", "revenue", "orders", "share_pct"], rows: [["ana", 120.0, 1, 28.2], ["ben", 35.5, 1, 8.3], ["cy", 270.0, 2, 63.5]], highlight: { cols: [3], tone: "result" } },
          caption: "Six rows in the database, three rows in pandas; `share_pct` is the pandas step (lesson output).",
        },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: loose types, and identifiers that cannot be parameters",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: Loose types, and identifiers that cannot be parameters"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE t (a INTEGER, b TEXT)")
conn.execute("INSERT INTO t VALUES (?, ?)", ("not a number", "x"))
print(conn.execute("SELECT a, typeof(a) FROM t").fetchall())

conn.executemany("INSERT INTO t VALUES (?, ?)", [(3, "c"), (1, "a"), (2, "b")])
ALLOWED = {"a": "a", "b": "b"}

def sorted_rows(column):
    col = ALLOWED.get(column)
    if col is None:
        raise ValueError("column not allowed: " + column)
    return conn.execute(f"SELECT a, b FROM t WHERE typeof(a) = 'integer' ORDER BY {col}").fetchall()

print(sorted_rows("b"))
try:
    sorted_rows("a; DROP TABLE t")
except ValueError as e:
    print(e)
conn.close()`, caption: "From the lesson.", annotations: [
          { line: 5, note: "Text into an `INTEGER` column: SQLite accepts it; PostgreSQL would reject it." },
          { line: 9, note: "The whitelist: user input maps to **our** names." },
          { line: 12, note: "Unknown input gives `None`, then an error." },
          { line: 15, note: "The f-string inserts the value from `ALLOWED`, never the user's string." },
        ] },
        { type: "code", lang: "text", code: "[('not a number', 'text')]\n[(1, 'a'), (2, 'b'), (3, 'c')]\ncolumn not allowed: a; DROP TABLE t", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A whitelist for a column name",
            desc: "The user's column text is looked up in ALLOWED. If it is found, the program's own name for that column is inserted into ORDER BY. If not, a ValueError is raised and no SQL runs.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "u", label: "user's column text", shape: "doc" },
              { id: "chk", label: "in ALLOWED?", shape: "diamond" },
              { id: "ok", label: "ORDER BY our name", tone: "result" },
              { id: "no", label: "ValueError", sub: "no SQL runs", tone: "warning" },
            ],
            edges: [
              { from: "u", to: "chk" },
              { from: "chk", to: "ok", label: "yes" },
              { from: "chk", to: "no", label: "no" },
            ],
          },
        },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: SQLAlchemy with named parameters",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: SQLAlchemy with named parameters"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd
from sqlalchemy import create_engine, text

engine = create_engine("sqlite://")
with engine.begin() as conn:
    conn.execute(text("CREATE TABLE orders (customer TEXT, amount REAL, status TEXT)"))
    conn.execute(text("INSERT INTO orders VALUES (:c, :a, :s)"),
                 [{"c": "ana", "a": 120.0, "s": "paid"}, {"c": "ben", "a": 35.5, "s": "paid"}, {"c": "ana", "a": 80.0, "s": "refunded"}])

with engine.connect() as conn:
    df = pd.read_sql(text("SELECT customer, SUM(amount) AS revenue FROM orders WHERE status = :s GROUP BY customer ORDER BY customer"), conn, params={"s": "paid"})
print(df.to_string(index=False))
engine.dispose()`, caption: "Needs `pip install sqlalchemy`; local-only in the lesson.", annotations: [
          { line: 4, note: "`sqlite://` = in-memory SQLite." },
          { line: 5, note: "`engine.begin()` commits at the end of the block." },
          { line: 7, note: "Named parameters `:c`, `:a`, `:s`; a list of dicts inserts several rows." },
          { line: 11, note: "`text()` + `params` as a dict." },
        ] },
        { type: "code", lang: "text", code: "customer  revenue\n     ana    120.0\n     ben     35.5", caption: "Output shown in the lesson (re-run here with SQLAlchemy 2.1.10 from `.venv-daily`: identical)." },
        { type: "callout", tone: "result", title: "Moving to PostgreSQL", md: "Only the URL changes (`postgresql+psycopg://user:password@host:5432/dbname`), and the SQL must be valid PostgreSQL." },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: PostgreSQL SQL on the browser database",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 6: PostgreSQL SQL on the browser database"],
      blocks: [
        { type: "prose", md: "SQL with PostgreSQL features cannot run on `sqlite3`, so it runs on the PostgreSQL-compatible browser database (Northwind). A script would send it with `%s` placeholders; the value is written into the text **only** because the browser runner has no parameters. Never do this with user input." },
        { type: "code", lang: "sql", code: `SELECT date_trunc('quarter', o.order_date)::date AS quarter,
       COUNT(*) AS orders,
       COUNT(*) FILTER (WHERE o.shipped_date IS NULL) AS unshipped
FROM orders o
WHERE o.order_date >= DATE '1998-01-01'
GROUP BY 1
ORDER BY 1;`, caption: "From the lesson.", annotations: [
          { line: 1, note: "`date_trunc`: PostgreSQL only (SQLite has `strftime`)." },
          { line: 3, note: "`FILTER`: count only unshipped orders." },
          { line: 5, note: "In a script: `>= %s` with the date as a parameter." },
        ] },
        { type: "code", lang: "text", code: "quarter | orders | unshipped\n1998-01-01 | 9 | 2\n1998-04-01 | 8 | 1\n1998-07-01 | 8 | 1\n1998-10-01 | 8 | 1", caption: "Output shown in the lesson (re-run here on the Northwind data in PGlite: identical)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "SQL from Python at work", columns: [{ title: "How" }], rows: [
          { label: "Scheduled reports", cells: ["a parameterised query for the reporting month, `read_sql`, format, send (Example 3)"] },
          { label: "Internal tools", cells: ["a search box passes the typed text as a parameter (Example 2's `safe`), so nobody reads other tables"] },
          { label: "Prototyping against a copy", cells: ["test the logic on `sqlite3` or SQLAlchemy locally, then point the code at PostgreSQL: change the placeholder or URL, recheck SQL features"] },
          { label: "Auditing code", cells: ["any f-string, `%` formatting or `+` inside an `execute` call is flagged as a possible injection"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "16",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", items: [
          "Building SQL with an f-string or `+`: fine until someone types a quote. Use placeholders.",
          "`(\"ana\")` instead of `(\"ana\",)`: without the comma it is just a string (see below).",
          "`%s` with `sqlite3` or `?` with `psycopg`: syntax or binding error. Use the driver's marker.",
          "No `commit()` after an insert: the rows vanish when the connection closes.",
          "Not closing the connection: connections are limited. Close them or use a context manager.",
        ] },
        { type: "example", example: {
          title: "The missing comma: a string is a sequence of characters",
          lang: "python",
          code: `import sqlite3

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE orders (customer TEXT, amount REAL)")
conn.execute("INSERT INTO orders VALUES ('ana', 120.0)")
try:
    conn.execute("SELECT amount FROM orders WHERE customer = ?", ("ana"))
except sqlite3.ProgrammingError as e:
    print("('ana')  ->", e)
print("('ana',) ->", conn.execute("SELECT amount FROM orders WHERE customer = ?", ("ana",)).fetchall())
conn.close()`,
          run: "cpython",
          output: { kind: "text", text: "('ana')  -> Incorrect number of bindings supplied. The current statement uses 1, and there are 3 supplied.\n('ana',) -> [(120.0,)]" },
          walkthrough: [
            { lines: [7, 7], md: "`(\"ana\")` is the string `\"ana\"`: three characters, so three bindings for one `?`." },
            { lines: [10, 11], md: "The trailing comma makes a one-element tuple: one binding. Then close." },
          ],
        } },
        { type: "glossary", items: [
          { term: "workflow", md: "connect, cursor, execute with parameters, fetch, commit if you wrote, close" },
          { term: "placeholders", md: "`?` / `:name` (sqlite3), `%s` / `%(name)s` (psycopg)" },
          { term: "identifiers", md: "never parameters: whitelist them" },
          { term: "into pandas", md: "`pd.read_sql_query(sql, conn, params=(...))`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 158 preview",
      kicker: "17",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "In-memory `sqlite3` orders table" },
          { title: "One function with parameters", md: "orders of a customer with a minimum amount." },
          { title: "Call it with `x' OR '1'='1`" },
          { title: "Check yourself", md: "an empty list; an f-string version returns all rows, which proves the difference.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 158 (SQL or pandas)", md: "A table has 50 million rows and you need one total per customer: download the rows and group in pandas, or send the grouping to the database?" },
      ],
    },
  ],
  takeaways: [
    "DB-API: connect, cursor, execute with parameters, fetch, commit if you wrote, close.",
    "Values go in parameters, never in the SQL text: `?` / `:name` in sqlite3, `%s` / `%(name)s` in psycopg.",
    "Parameters bind values only; whitelist column names and sort directions.",
    "`read_sql_query` with `params` loads a result into pandas; let the database do the heavy work.",
    "`sqlite3` is loosely typed and lacks PostgreSQL features: test PostgreSQL SQL against PostgreSQL.",
  ],
});
