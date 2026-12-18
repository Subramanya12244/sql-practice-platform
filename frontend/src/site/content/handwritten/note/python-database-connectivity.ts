import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-database-connectivity.md (/notes/python-database-connectivity). Converter D1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-database-connectivity",
  sourceHash: "99ce3d265041",
  title: "Database connectivity: the DB-API lifecycle",
  summary: "Every Python database driver follows DB-API 2.0: connect, cursor, execute with bound parameters, fetch, commit or roll back; learn it with sqlite3 and it transfers to PostgreSQL via psycopg.",
  author: "D1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1r", notes: ["Content FAIL 1 (section 'mistakes', example 'Why the comma matters, and what injection looks like'): walkthrough line refs are off by one. Line 13 is blank, 14 is `evil = ...`, 15 is the f-string query, 16 is the parameterised query. Fix: [13,14] -> [14,15] and [15,15] -> [16,16]. As written, 'Bound as a parameter it is just an odd id' highlights the injection line.", "Content FAIL 2 (section 'examples', state diagram 'with conn: one failure rolls back the whole batch'): edge ins1 -> committed ('block ends cleanly') implies the block can commit right after the first INSERT. In the code both INSERTs are inside the block, so the success path must leave ins2 (e.g. ins2 -> committed, label 'if no error'), not ins1.", "Otherwise checked and OK: all headings + 4 interview ### taught; DB-API definition, 5-step lifecycle, placeholder styles, context-manager behaviour (psycopg 3 closes, sqlite3 does not), mistakes and performance match the source; both psycopg/COPY blocks verbatim with correct annotation lines; examples 2,3,5 verbatim; all 4 cpython examples run and match; upsert transform values correct; Mermaid (app -> DB-API -> sqlite3/psycopg -> file/PostgreSQL) redrawn with same nodes and edges; takeaways = Quick revision verbatim (6/6).", "Visual: passed. Screenshots legible in light/dark at 1280 and 390, no flags. PDF 11 pages, no issues.", "X1: fixed walkthrough line refs [13,14]->[14,15] and [15,15]->[16,16], and moved the success edge from ins1 to ins2 on 2026-12-16; awaiting QA re-check", "H1r: re-checked X1 fixes, all resolved"] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "DB-API 2.0 (PEP 249)", md: "The standard interface for Python database drivers. Every driver has the same shape: **connect, cursor, execute, fetch, commit**." },
        {
          type: "glossary",
          items: [
            { term: "connection", md: "Owns a **session and a transaction**: `commit`, `rollback`, `close`.", tone: "definition" },
            { term: "cursor", md: "**Runs statements and fetches rows**: `execute`, `executemany`, `fetchone/fetchmany/fetchall`.", tone: "definition" },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "Loading and extracting data is the **core of ETL**: a pipeline that cannot read or write a database is a script.",
            "**Parameterised queries** prevent SQL injection and type bugs.",
            "**Transaction handling** decides whether a failed load leaves half-written data.",
          ],
        },
      ],
    },
    {
      id: "lifecycle",
      heading: "How it works: one session, start to finish",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "DB-API lifecycle: connect → execute → fetch → commit → close",
            desc: "The pipeline opens a connection (a session). The driver starts a transaction implicitly before the first write. The cursor sends SQL with parameters bound separately and fetches rows. commit makes changes durable, rollback discards them, and close ends the session.",
            provenance: "conceptual",
            lanes: [
              { id: "app", label: "Python pipeline" },
              { id: "cur", label: "cursor" },
              { id: "db", label: "database" },
            ],
            nodes: [
              { id: "app", label: "Python pipeline", sub: "holds the connection", lane: "app", shape: "actor" },
              { id: "cur", label: "cursor", sub: "conn.cursor()", lane: "cur" },
              { id: "db", label: "database", sub: "session + transaction", lane: "db", shape: "db" },
            ],
            edges: [
              { id: "c1", from: "app", to: "db", label: "connect(...): open a session", kind: "message" },
              { id: "c2", from: "app", to: "cur", label: "conn.cursor()", kind: "message" },
              { id: "c3", from: "cur", to: "db", label: "execute(sql, params): values bound separately", kind: "message", tone: "definition" },
              { id: "c4", from: "db", to: "cur", label: "rows", kind: "return" },
              { id: "c5", from: "cur", to: "app", label: "fetchone / fetchmany(n) / fetchall", kind: "return" },
              { id: "c6", from: "app", to: "db", label: "commit(): durable  ·  rollback(): discarded", kind: "message", tone: "result" },
              { id: "c7", from: "app", to: "db", label: "close() (ideally via with)", kind: "message" },
            ],
            steps: [
              { label: "Open a session", show: ["app", "cur", "db", "c1", "c2"] },
              { label: "Send SQL with bound values; a write starts a transaction implicitly", show: ["c3"] },
              { label: "Read rows", show: ["c4", "c5"] },
              { label: "Finish the transaction, then close", show: ["c6", "c7"] },
            ],
          },
        },
        {
          type: "comparison",
          title: "Placeholder style depends on the driver",
          columns: [{ title: "Positional" }, { title: "Named" }],
          rows: [
            { label: "sqlite3", cells: ["`?`", "`:name`"] },
            { label: "psycopg", cells: ["`%s`", "`%(name)s`"] },
          ],
          note: "psycopg and sqlite3 both start a transaction **implicitly** before the first write.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: psycopg and COPY",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import psycopg   # pip install \"psycopg[binary]\"\n\nwith psycopg.connect(\"host=localhost dbname=northwind user=etl password=...\") as conn:\n    with conn.cursor() as cur:\n        cur.execute(\"SELECT order_id, order_date FROM orders WHERE customer_id = %s\",\n                    (\"ALFKI\",))\n        rows = cur.fetchall()\n        cur.executemany(\n            \"INSERT INTO staging_orders (order_id, amount) VALUES (%s, %s)\",\n            [(1, 10.5), (2, 20.0)],\n        )\n    # leaving the with-block commits; an exception rolls back",
          annotations: [
            { line: 3, note: "Connection as context manager: commit or roll back at the end." },
            { line: 5, note: "`%s` placeholder; the value goes separately." },
            { line: 6, note: "A **one-element tuple**: note the comma.", tone: "warning" },
            { line: 8, note: "`executemany`: one statement, many parameter rows." },
            { line: 12, note: "Leaving the block commits; an exception rolls back." },
          ],
        },
        {
          type: "code", lang: "python",
          code: "# Bulk load into PostgreSQL with COPY (much faster than INSERTs)\nwith conn.cursor() as cur, cur.copy(\"COPY staging_orders (order_id, amount) FROM STDIN\") as copy:\n    for row in rows:\n        copy.write_row(row)",
          annotations: [
            { line: 2, note: "`cur.copy(...)` streams rows through `COPY ... FROM STDIN`." },
            { line: 4, note: "One `write_row` per tuple: much faster than INSERTs." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: query, then a rolled-back batch",
      kicker: "4",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Create, insert with parameters, query (sqlite3 in memory)",
            lang: "python",
            code: "import sqlite3\n\nconn = sqlite3.connect(\":memory:\")\ncur = conn.cursor()\ncur.execute(\"CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id TEXT, amount REAL)\")\ncur.executemany(\"INSERT INTO orders VALUES (?, ?, ?)\",\n                [(1, \"ALFKI\", 120.5), (2, \"ANATR\", 80.0), (3, \"ALFKI\", 45.0)])\nconn.commit()\n\ncur.execute(\"SELECT customer_id, SUM(amount) FROM orders WHERE amount > ? GROUP BY customer_id ORDER BY 1\", (50,))\nprint(cur.fetchall())\nconn.close()",
            run: "cpython",
            output: { kind: "text", text: "[('ALFKI', 120.5), ('ANATR', 80.0)]" },
            walkthrough: [
              { lines: [3, 4], md: "`:memory:` = a throwaway database; then a cursor." },
              { lines: [6, 8], md: "`executemany` with `?` placeholders, then `commit`." },
              { lines: [10, 11], md: "`amount > 50` drops the 45.0 row before grouping." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "with conn: one failure rolls back the whole batch",
            desc: "Entering the block, the first INSERT succeeds inside the open transaction. The second INSERT violates NOT NULL and raises IntegrityError, so the context manager rolls back; the table is left with 0 rows. Without an error it would commit.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "open", label: "transaction open", sub: "with conn:" },
              { id: "ins1", label: "INSERT (1, 'a')", sub: "ok, not yet durable" },
              { id: "ins2", label: "INSERT (2, NULL)", sub: "IntegrityError", tone: "warning" },
              { id: "rb", label: "rolled back", sub: "COUNT(*) = 0", tone: "warning" },
              { id: "cm", label: "committed", sub: "only if no error", tone: "result" },
            ],
            edges: [
              { from: "open", to: "ins1" },
              { from: "ins1", to: "ins2" },
              { from: "ins2", to: "rb", label: "exception" },
              { from: "ins2", to: "cm", label: "block ends cleanly", style: "dashed" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Transactions: a failure rolls back the whole batch",
            lang: "python",
            code: "import sqlite3\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT NOT NULL)\")\ntry:\n    with conn:                       # commits on success, rolls back on error\n        conn.execute(\"INSERT INTO t VALUES (1, 'a')\")\n        conn.execute(\"INSERT INTO t VALUES (2, NULL)\")   # violates NOT NULL\nexcept sqlite3.IntegrityError as e:\n    print(\"rolled back:\", e)\nprint(conn.execute(\"SELECT COUNT(*) FROM t\").fetchone()[0])\nconn.close()",
            run: "cpython",
            output: { kind: "text", text: "rolled back: NOT NULL constraint failed: t.v\n0" },
            walkthrough: [
              { lines: [6, 8], md: "Both INSERTs run in one transaction; the second violates `NOT NULL`." },
              { lines: [9, 10], md: "The context manager rolled back before the exception reached us." },
              { lines: [11, 11], md: "Row 1 was never committed: count is 0." },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: one API, many drivers",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Same DB-API calls, different drivers underneath",
            desc: "The Python pipeline calls connect, cursor and execute. The sqlite3 driver talks to an SQLite file or memory database; the psycopg driver talks to a PostgreSQL server.",
            provenance: "conceptual",
            groups: [
              { id: "py", label: "your process" },
              { id: "store", label: "storage", style: "dashed" },
            ],
            nodes: [
              { id: "app", label: "Python pipeline", shape: "actor", group: "py" },
              { id: "api", label: "DB-API", sub: "connect · cursor · execute", tone: "definition", group: "py" },
              { id: "sqlite", label: "sqlite3 driver", sub: "? placeholders", shape: "service", group: "py" },
              { id: "pg", label: "psycopg driver", sub: "%s placeholders", shape: "service", group: "py" },
              { id: "file", label: "SQLite file or memory", shape: "db", group: "store" },
              { id: "postgres", label: "PostgreSQL server", shape: "db", group: "store" },
            ],
            edges: [
              { from: "app", to: "api" },
              { from: "api", to: "sqlite" },
              { from: "api", to: "pg" },
              { from: "sqlite", to: "file" },
              { from: "pg", to: "postgres", label: "network" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: idempotent upsert, read into pandas",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customer_id", "country", "updated_at"], rows: [["ALFKI", "Germany", "2024-01-01"], ["ANATR", "Mexico", "2024-01-01"]], caption: "after the first upsert" },
            { type: "table", columns: ["customer_id", "country", "updated_at"], rows: [["ALFKI", "Germany", "2024-02-01"], ["BONAP", "France", "2024-02-01"]], caption: "second batch" },
          ],
          op: "INSERT ... ON CONFLICT (customer_id) DO UPDATE SET ... = excluded.*",
          opLang: "sql",
          output: { type: "dataframe", columns: ["customer_id", "country", "updated_at"], index: [0, 1, 2], rows: [["ALFKI", "Germany", "2024-02-01"], ["ANATR", "Mexico", "2024-01-01"], ["BONAP", "France", "2024-02-01"]], highlight: { cells: [[0, 2]], rows: [2], tone: "result" } },
          caption: "Existing key ALFKI is **updated**, new key BONAP is **inserted**, ANATR is untouched: rerunning a batch never duplicates rows.",
        },
        {
          type: "example",
          example: {
            title: "Rerun-safe upsert batch, then pd.read_sql_query",
            lang: "python",
            code: "import sqlite3\nimport pandas as pd\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE customers (customer_id TEXT PRIMARY KEY, country TEXT, updated_at TEXT)\")\n\ndef upsert(rows):\n    with conn:\n        conn.executemany(\n            \"\"\"INSERT INTO customers (customer_id, country, updated_at) VALUES (?, ?, ?)\n               ON CONFLICT (customer_id) DO UPDATE\n               SET country = excluded.country, updated_at = excluded.updated_at\"\"\",\n            rows,\n        )\n\nupsert([(\"ALFKI\", \"Germany\", \"2024-01-01\"), (\"ANATR\", \"Mexico\", \"2024-01-01\")])\nupsert([(\"ALFKI\", \"Germany\", \"2024-02-01\"), (\"BONAP\", \"France\", \"2024-02-01\")])  # rerun-safe\n\ndf = pd.read_sql_query(\"SELECT * FROM customers ORDER BY customer_id\", conn)\nprint(df)\nconn.close()",
            run: "cpython",
            output: { kind: "text", text: "  customer_id  country  updated_at\n0       ALFKI  Germany  2024-02-01\n1       ANATR   Mexico  2024-01-01\n2       BONAP   France  2024-02-01" },
            walkthrough: [
              { lines: [8, 8], md: "Each batch is one transaction." },
              { lines: [10, 12], md: "On a duplicate key, update from `excluded` (the row that was proposed)." },
              { lines: [17, 17], md: "ALFKI again: updated, not duplicated." },
              { lines: [19, 20], md: "Query result straight into a DataFrame." },
            ],
          },
        },
        { type: "margin", tone: "definition", md: "The same `INSERT ... ON CONFLICT ... DO UPDATE` works in PostgreSQL with `%s` placeholders." },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "cur.execute(f\"... WHERE id = '{user_id}'\")" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "cur.execute(\"... WHERE id = ?\", (user_id,))" }] },
          verdict: "f-strings allow SQL injection and break on quotes; parameters let the driver handle quoting and types.",
        },
        {
          type: "example",
          example: {
            title: "Why the comma matters, and what injection looks like",
            lang: "python",
            code: "import sqlite3\n\nprint(type((\"ALFKI\")).__name__, type((\"ALFKI\",)).__name__)\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE c (id TEXT)\")\nconn.execute(\"INSERT INTO c VALUES ('ALFKI')\")\ntry:\n    conn.execute(\"SELECT * FROM c WHERE id = ?\", (\"ALFKI\"))\nexcept sqlite3.ProgrammingError as e:\n    print(\"error:\", e)\nprint(conn.execute(\"SELECT * FROM c WHERE id = ?\", (\"ALFKI\",)).fetchall())\n\nevil = \"x' OR '1'='1\"\nprint(conn.execute(f\"SELECT * FROM c WHERE id = '{evil}'\").fetchall())\nprint(conn.execute(\"SELECT * FROM c WHERE id = ?\", (evil,)).fetchall())\nconn.close()",
            run: "cpython",
            output: { kind: "text", text: "str tuple\nerror: Incorrect number of bindings supplied. The current statement uses 1, and there are 5 supplied.\n[('ALFKI',)]\n[('ALFKI',)]\n[]" },
            walkthrough: [
              { lines: [3, 3], md: "`(\"ALFKI\")` is just a string; `(\"ALFKI\",)` is a tuple." },
              { lines: [8, 11], md: "A bare string is treated as a sequence of 5 characters = 5 bindings." },
              { lines: [14, 15], md: "Formatted into the SQL, `' OR '1'='1` makes the filter always true: every row leaks." },
              { lines: [16, 16], md: "Bound as a parameter it is just an odd id: no match." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "String-formatting values into SQL.",
            "Forgetting `commit()`: **writes vanish** when the connection closes.",
            "Passing a single parameter as `(\"x\")` instead of the tuple `(\"x\",)`.",
            "Opening a **new connection per row**.",
            "Hard-coding passwords: read them from environment variables or a secret store.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "8",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Bulk load path: stage, validate, merge",
            desc: "Rows are bulk loaded with executemany or COPY into a staging table, validated there, and then merged into the target table.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "batch of rows" },
              { id: "stage", label: "staging table", sub: "executemany / COPY", shape: "db" },
              { id: "check", label: "validate", shape: "diamond", tone: "warning" },
              { id: "target", label: "target table", sub: "merge / upsert", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "rows", to: "stage", label: "bulk" },
              { from: "stage", to: "check" },
              { from: "check", to: "target", label: "ok" },
            ],
          },
        },
        {
          type: "bullets", style: "check",
          items: [
            "Batch with `executemany`, or `COPY` for bulk PostgreSQL loads.",
            "Reuse connections; use a **pool** (psycopg_pool, SQLAlchemy) in services.",
            "Set **statement timeouts** for long-running extracts.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "9",
      covers: [
        "Exercises",
        "Interview questions",
        "What are the main DB-API objects?",
        "How do you prevent SQL injection in Python?",
        "What is the fastest way to load a million rows into PostgreSQL from Python?",
        "What does using a connection as a context manager do?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why is an f-string in `cur.execute` dangerous?", md: "SQL injection, and it breaks on quotes. Pass values as parameters: `cur.execute(\"... WHERE id = ?\", (user_id,))`." },
            { title: "500-row load fails on row 300: avoid partial data?", md: "One transaction (`with conn:`) so the error rolls everything back, plus idempotent upserts." },
            { title: "Read a big query without loading every row?", md: "Loop over `cur.fetchmany(10_000)`, or `pd.read_sql_query(sql, conn, chunksize=10_000)`. In psycopg, a named (server-side) cursor." },
            { title: "Main DB-API objects?", md: "Connection (session and transaction: `commit`, `rollback`, `close`) and cursor (`execute`, `executemany`, `fetchone/fetchmany/fetchall`)." },
            { title: "Prevent SQL injection?", md: "Placeholders, values passed separately; the driver handles quoting and types." },
            { title: "Fastest load of a million rows into PostgreSQL?", md: "`COPY ... FROM STDIN` via psycopg's `cursor.copy`, ideally into a staging table." },
            { title: "Connection as a context manager?", md: "sqlite3 and psycopg 3: commit on success, roll back on exception. psycopg 3 **also closes** the connection; sqlite3 **does not**." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "DB-API: connect, cursor, execute, fetch, commit.",
    "Placeholders: `?` in sqlite3, `%s` in psycopg; never f-strings.",
    "`with conn:` gives commit-or-rollback.",
    "`executemany` / `COPY` for bulk loads.",
    "`ON CONFLICT DO UPDATE` makes loads rerun-safe.",
    "`pd.read_sql_query(sql, conn)` straight into a DataFrame.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 4, reason: "Mermaid flowchart source; redrawn as the architecture diagram in section 5 with the same nodes and edges." }],
});
