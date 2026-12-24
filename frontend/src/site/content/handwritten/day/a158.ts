import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a158.md (Daily analyst day 158). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a158",
  sourceHash: "64ee5d1e20b7",
  title: "Day 158: SQL or pandas: where to do the work",
  summary: "The same aggregation gives the same answer in SQL and in pandas, so the choice rests on what moves and what is maintained: push filters, column lists, joins and aggregations into the database when the result is much smaller than the input, use pandas for row-wise Python logic, modelling and interactive work on the reduced result, read large results in chunks only for operations that combine, and weigh reuse, reproducibility, readability, database load and error risk, measured rather than assumed.",
  author: "TA08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed trade-offs column titles (SQL side / pandas side) per HTA08 [minor].", "HX2 re-check: comparison column titles are now \"SQL side\" and \"pandas side\", equal to HTA08's right text; every row cell lists a point for each side, not only leanings. One-line change. Gate day:a158 passed; static/PDF dl-fix-4 clean. DOM dl-fix-4 JSON not available at re-check time (content-only fix).", "Content: read side by side with daily/days/a158.md in full; every ##/### heading taught. Gate (handwrittenNotes, incl. sourceHash and verbatim code) passed. The 4 printed python run blocks and the sql run block (Northwind in PGlite) re-run: identical. New median-of-chunk-medians example re-run by the gate (5.0 vs true 4.0; sums 315 = 315). Chunk diagram (provenance real): 997121.91 matches. Example 5 lines column sums to 250. Every annotation and walkthrough line ref lands on the intended line.", "[minor] content | trade-offs / comparison 'Speed is one factor...', column titles (a158.ts:140) | wrong: columns: [{ title: \"Leans to SQL\" }, { title: \"Leans to pandas\" }] | right: columns: [{ title: \"SQL side\" }, { title: \"pandas side\" }]. The cells list each tool's pros and cons: 'a long CTE chain can be hard for some readers', 'SQL differs between databases' and 'easy to multiply rows in a join' sit under 'Leans to SQL', so the headers contradict the cells.", "Visual (text evidence only): static check (TN_LABEL=daily-analyst-08) 7 drawn diagrams, broken/longLines/crowded all empty. PDF 15 pages: every heading and every code first/last line present, no out-of-page text, no overlaps, no blank pages. Diagram specs read: edges follow the real flow, tones match the content. The two flow blocks nested in the 'where-work-runs' compare: no clipping, overlap or overflow at 390 px in the DOM scan.", "DOM (lead's scan qa/tn/daily-analyst-08-visual-{desktop,mobile}.json, 390 and 1280 px, light and dark): status 200, overflow 0, switcher present, one h1, no heading skips, 8 SVGs none empty, clipped or overlapping, no contrast findings, no console errors. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Choose, for each step, **SQL** (inside the database) or **pandas** (in Python memory), and justify it.",
          "Show the same aggregation gives the same answer in both, and **measure** how much data each moves.",
          "**Push down** filters, column selection and aggregation so only the needed data reaches Python.",
          "Process a result in **chunks** when it is too large to hold at once.",
          "Name the trade-offs of volume, reuse, readability and team skills.",
        ] },
      ],
    },
    {
      id: "question",
      heading: "The question behind the choice",
      kicker: "2",
      covers: ["Understand", "The question behind the choice"],
      blocks: [
        { type: "callout", tone: "definition", title: "Same result, different everything else", md: "Group and sum in a query, or load the rows and `groupby` in pandas: the result is often **identical**. The decision is about how much data moves, where the computation runs, who must read and maintain it, and whether it can be repeated. Measure what is measurable (rows and cells moved) instead of quoting rules. Builds on Day 157." },
      ],
    },
    {
      id: "where-work-runs",
      heading: "Where the work runs, and what moves",
      kicker: "3",
      layout: "wide",
      covers: ["Where the work runs, and what moves"],
      blocks: [
        {
          type: "compare",
          left: { title: "SELECT * then pandas", tone: "warning", blocks: [
            { type: "flow", direction: "down", nodes: [
              { id: "t", label: "table: 50 million rows", shape: "db" },
              { id: "w", label: "all rows over the wire", tone: "warning" },
              { id: "m", label: "Python objects in RAM" },
              { id: "g", label: "groupby: 5 totals" },
            ], edges: [{ from: "t", to: "w" }, { from: "w", to: "m" }, { from: "m", to: "g" }] },
          ] },
          right: { title: "Aggregate in SQL", tone: "result", blocks: [
            { type: "flow", direction: "down", nodes: [
              { id: "t2", label: "table: 50 million rows", shape: "db" },
              { id: "a", label: "scan, filter, aggregate", sub: "near the data, indexes", tone: "definition" },
              { id: "r", label: "5 result rows travel", tone: "result" },
              { id: "p", label: "pandas on 5 rows" },
            ], edges: [{ from: "t2", to: "a" }, { from: "a", to: "r" }, { from: "r", to: "p" }] },
          ] },
          verdict: "**Move the computation to the data when the result is much smaller than the input.** Filters and aggregations shrink data, so they usually belong in SQL. A join of two large tables too: the database can use indexes; pandas needs both tables in memory.",
        },
      ],
    },
    {
      id: "when-pandas",
      heading: "When pandas is the better place",
      kicker: "4",
      layout: "two-col",
      covers: ["When pandas is the better place"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Split the job between the two tools",
            desc: "SQL selects, filters, joins and aggregates inside the database, producing a reduced result. pandas then shapes, models, checks and presents that result, and can also take data that is not in a database, such as a CSV file or an API response.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "db", label: "SQL", sub: "filter, join, aggregate", shape: "db", tone: "definition" },
              { id: "small", label: "reduced result", sub: "fits in memory" },
              { id: "pd", label: "pandas", sub: "shape, model, present", tone: "result" },
              { id: "files", label: "CSV / API data", sub: "not in a database", shape: "doc" },
            ],
            edges: [
              { from: "db", to: "small" },
              { from: "small", to: "pd" },
              { from: "files", to: "pd", style: "dashed" },
            ],
          },
        },
        { type: "bullets", style: "check", items: [
          "Arbitrary Python per row: parsing messy text, calling a library.",
          "Statistical modelling and plotting.",
          "Reshaping you explore interactively; re-exploring a small result without asking the database again.",
        ] },
      ],
    },
    {
      id: "volume",
      heading: "Data volume and memory",
      kicker: "5",
      layout: "two-col",
      covers: ["Data volume and memory"],
      blocks: [
        { type: "callout", tone: "warning", title: "No universal row limit", md: "pandas holds the whole DataFrame in memory, often a **multiple** of the raw size (Python objects, intermediate copies). When it \"stops working\" depends on columns, types, operations and machine: **measure** (rows x columns returned, a test on a sample) instead of guessing." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "When the data does not fit",
            desc: "Three routes. Reduce it in the database by aggregating, filtering, selecting columns or sampling. Process it in chunks, reading a fixed number of rows at a time and combining partial results. Or move to a tool built for larger data, which later days discuss.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "big", label: "does not fit", tone: "warning", shape: "pill" },
              { id: "red", label: "reduce in the database", sub: "agg, filter, columns", tone: "result" },
              { id: "ch", label: "read in chunks", sub: "combine partials" },
              { id: "tool", label: "larger-data tool", sub: "later days" },
            ],
            edges: [
              { from: "big", to: "red", label: "1" },
              { from: "big", to: "ch", label: "2" },
              { from: "big", to: "tool", label: "3" },
            ],
          },
        },
      ],
    },
    {
      id: "trade-offs",
      heading: "Trade-offs beyond speed",
      kicker: "6",
      layout: "wide",
      covers: ["Trade-offs beyond speed"],
      blocks: [
        { type: "comparison", title: "Speed is one factor; an unmeasured speed claim is a poor reason", rowHeader: "Factor", columns: [{ title: "SQL side" }, { title: "pandas side" }], rows: [
          { label: "Single source of truth", cells: ["a metric in a view or query is shared by every tool", "logic copied into several notebooks drifts apart"] },
          { label: "Reproducibility", cells: ["fixed filters + pinned dataset: easy to rerun", "fine as a clean script; not with hidden step-by-step notebook state"] },
          { label: "Readability and skills", cells: ["a long CTE chain can be hard for some readers", "a few pandas lines can be hard for others: choose what the team maintains"] },
          { label: "Load on a shared database", cells: ["a heavy query slows other users: use a replica or quiet times", "work on a reduced copy does not touch the database"] },
          { label: "Dialect and portability", cells: ["SQL differs between databases", "pandas does not care where the data came from"] },
          { label: "Cost of error", cells: ["easy to **multiply rows** in a join", "easy to **lose rows** in a merge or convert types silently"] },
        ], note: "Whichever you choose: check row counts after joins and merges." },
      ],
    },
    {
      id: "misconception",
      heading: "Why it matters, and the misconception",
      kicker: "7",
      covers: ["Why it matters, and the misconception"],
      blocks: [
        { type: "prose", md: "Wrong placement makes reports slow, pipelines fragile, databases overloaded and analysis hard to repeat." },
        {
          type: "compare",
          left: { title: "Misconceptions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["SQL is for \"simple\" work, pandas for \"real\" analysis (or the reverse).", "Fetching everything first is safer: you can always filter later."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Both are complete for aggregation; follow the questions above.", "Fetching everything costs transfer and memory, and can leak data the analysis never needed."] }] },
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
        { type: "code", lang: "python", code: `# push work down: select columns, filter, aggregate in the query
df = pd.read_sql_query(
    "SELECT region, SUM(amount) AS total FROM sales WHERE amount > ? GROUP BY region ORDER BY region",
    conn, params=(40,))

# process in chunks and combine partial results
total = 0.0
for chunk in pd.read_sql_query("SELECT amount FROM sales", conn, chunksize=5000):
    total += chunk["amount"].sum()`, caption: "From the lesson.", annotations: [
          { line: 3, note: "Columns, filter and aggregation all inside the query." },
          { line: 8, note: "`chunksize`: an iterator of DataFrames of up to 5,000 rows." },
          { line: 9, note: "Combine the partial sums." },
        ] },
        { type: "table", columns: ["Function", "Returns or does"], rows: [
          ["`pd.read_sql_query(sql, conn, params=...)`", "A DataFrame from a query."],
          ["`pd.read_sql_query(..., chunksize=n)`", "An iterator of DataFrames of up to `n` rows."],
          ["`df.to_sql(name, conn, index=False)`", "Writes a DataFrame to a table."],
          ["`df.groupby(key)[col].agg(...)`", "The pandas version of `GROUP BY`."],
          ["`df.shape`", "(rows, columns): a measure of the data moved."],
          ["`SUM(x) OVER (PARTITION BY g)`", "A group total attached to every row, like `transform(\"sum\")`."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: the same aggregation, two places",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The same aggregation, two places"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3
import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
n = 20000
regions = np.array(["central", "east", "north", "south", "west"])
df = pd.DataFrame({
    "region": regions[rng.integers(0, 5, n)],
    "product": rng.integers(1, 41, n),
    "amount": rng.normal(50, 15, n).round(2),
})
conn = sqlite3.connect(":memory:")
df.to_sql("sales", conn, index=False)
in_sql = pd.read_sql_query("SELECT region, ROUND(SUM(amount), 2) AS total FROM sales GROUP BY region ORDER BY region", conn)
everything = pd.read_sql_query("SELECT * FROM sales", conn)
in_pandas = everything.groupby("region", as_index=False)["amount"].sum().rename(columns={"amount": "total"})
in_pandas["total"] = in_pandas["total"].round(2)
print("same result:", bool(np.allclose(in_sql["total"], in_pandas["total"])))
print("rows moved: SQL", in_sql.shape[0], "| pandas", everything.shape[0])
print("cells moved: SQL", in_sql.shape[0] * in_sql.shape[1], "| pandas", everything.shape[0] * everything.shape[1])
print(in_sql.to_string(index=False))
conn.close()`, caption: "20,000 seeded sales rows in an in-memory `sqlite3` database (from the lesson).", annotations: [
          { line: 14, note: "`to_sql` writes the DataFrame to a table." },
          { line: 15, note: "Route 1: aggregate in SQL." },
          { line: 16, note: "Route 2: load everything ..." },
          { line: 17, note: "... then `groupby` in pandas." },
          { line: 21, note: "Cells = rows x columns: the data moved." },
        ] },
        { type: "code", lang: "text", code: "same result: True\nrows moved: SQL 5 | pandas 20000\ncells moved: SQL 10 | pandas 60000\n region     total\ncentral 201568.44\n   east 202756.18\n  north 193589.97\n  south 198262.97\n   west 200944.35", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "comparison", title: "What reached Python (lesson output)", rowHeader: "Route", columns: [{ title: "Rows" }, { title: "Cells" }], rows: [
          { label: "aggregate in SQL", cells: ["5", "10"], verdict: "good" },
          { label: "SELECT * + groupby", cells: ["20,000", "60,000"], verdict: "bad" },
        ], note: "Identical totals. With a hundred times more rows, the SQL result would still be five rows." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: push the filter and the columns down",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: Push the filter and the columns down"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3
import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
n = 20000
regions = np.array(["central", "east", "north", "south", "west"])
df = pd.DataFrame({
    "region": regions[rng.integers(0, 5, n)],
    "product": rng.integers(1, 41, n),
    "amount": rng.normal(50, 15, n).round(2),
})
conn = sqlite3.connect(":memory:")
df.to_sql("sales", conn, index=False)
wide = pd.read_sql_query("SELECT * FROM sales", conn)
kept = wide[(wide["amount"] > 60) & (wide["region"].isin(["north", "south"]))]["amount"]
narrow = pd.read_sql_query("SELECT amount FROM sales WHERE amount > ? AND region IN (?, ?)", conn, params=(60, "north", "south"))
print("same count and sum:", len(kept) == len(narrow), round(float(kept.sum()), 2) == round(float(narrow["amount"].sum()), 2))
print("cells moved: load all", wide.shape[0] * wide.shape[1], "| pushed down", narrow.shape[0] * narrow.shape[1])
conn.close()`, caption: "Same 20,000 rows; only amounts above 60 in two regions are needed (from the lesson).", annotations: [
          { line: 15, note: "Load all rows and columns ..." },
          { line: 16, note: "... and filter in pandas." },
          { line: 17, note: "Pushed down: one column, `WHERE`, three parameters." },
        ] },
        { type: "code", lang: "text", code: "same count and sum: True True\ncells moved: load all 60000 | pushed down 1978", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "callout", tone: "result", title: "About 97% fewer cells", md: "1,978 cells instead of 60,000, with the same answer. Unneeded columns, which may hold sensitive data, also stay out of the notebook." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: percent of total within a group, both ways",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Both tools can do it: percent of total within a group"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3
import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
n = 20000
regions = np.array(["central", "east", "north", "south", "west"])
df = pd.DataFrame({
    "region": regions[rng.integers(0, 5, n)],
    "product": rng.integers(1, 41, n),
    "amount": rng.normal(50, 15, n).round(2),
})
conn = sqlite3.connect(":memory:")
df.to_sql("sales", conn, index=False)
q = pd.read_sql_query(
    "SELECT rowid AS id, region, amount, amount * 100.0 / SUM(amount) OVER (PARTITION BY region) AS pct FROM sales ORDER BY rowid", conn)
d = pd.read_sql_query("SELECT rowid AS id, region, amount FROM sales ORDER BY rowid", conn)
d["pct"] = d["amount"] * 100 / d.groupby("region")["amount"].transform("sum")
print(q.head(5).round(4).to_string(index=False))
print("agree on all rows:", bool(np.allclose(q["pct"], d["pct"])))
print("result rows: SQL window", len(q), "| pandas", len(d))
conn.close()`, caption: "Each sale's share of its region's total (from the lesson).", annotations: [
          { line: 16, note: "SQL window: region total attached to every row." },
          { line: 18, note: "pandas `transform(\"sum\")`: the same, per row." },
          { line: 21, note: "Both keep all 20,000 rows." },
        ] },
        { type: "code", lang: "text", code: " id region  amount    pct\n  1   west   34.05 0.0169\n  2  south   57.30 0.0289\n  3  south   46.95 0.0237\n  4   west   41.94 0.0209\n  5  north   59.94 0.0310\nagree on all rows: True\nresult rows: SQL window 20000 | pandas 20000", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["id", "region", "amount"], rows: [[1, "west", 34.05], [2, "south", 57.3], [3, "south", 46.95], [4, "west", 41.94], [5, "north", 59.94]], caption: "first 5 of 20,000" }],
          op: "amount * 100 / region total",
          opLang: "text",
          output: { type: "table", columns: ["id", "region", "pct"], rows: [[1, "west", 0.0169], [2, "south", 0.0289], [3, "south", 0.0237], [4, "west", 0.0209], [5, "north", 0.031]], highlightCols: [2] },
          caption: "One output row per input row: **no reduction**, so the choice rests on the other factors, such as where the next step runs and what the team can read (lesson output).",
        },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: chunks when the result is large",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: Chunks when the result is large"],
      blocks: [
        { type: "code", lang: "python", code: `import sqlite3
import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
n = 20000
regions = np.array(["central", "east", "north", "south", "west"])
df = pd.DataFrame({
    "region": regions[rng.integers(0, 5, n)],
    "product": rng.integers(1, 41, n),
    "amount": rng.normal(50, 15, n).round(2),
})
conn = sqlite3.connect(":memory:")
df.to_sql("sales", conn, index=False)
total, rows, chunks = 0.0, 0, 0
for chunk in pd.read_sql_query("SELECT amount FROM sales ORDER BY rowid", conn, chunksize=5000):
    chunks += 1
    rows += len(chunk)
    total += float(chunk["amount"].sum())
print("chunks:", chunks, "| rows:", rows)
print("sum in chunks:", round(total, 2), "| sum in the database:", round(conn.execute("SELECT SUM(amount) FROM sales").fetchone()[0], 2))
conn.close()`, caption: "From the lesson.", annotations: [
          { line: 16, note: "Only one 5,000-row chunk is in memory at a time." },
          { line: 19, note: "Partial sums combine into the total." },
          { line: 21, note: "Check against the database's own sum." },
        ] },
        { type: "code", lang: "text", code: "chunks: 4 | rows: 20000\nsum in chunks: 997121.91 | sum in the database: 997121.91", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Four chunks, one combined sum",
            desc: "The query result of 20,000 rows is read as four chunks of 5,000 rows. Each chunk's sum is added to a running total, which equals the database sum of 997121.91.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "q", label: "20,000-row result", shape: "db" },
              { id: "c", label: "4 chunks x 5,000", sub: "one in memory" },
              { id: "p", label: "partial sums", sub: "total += chunk sum" },
              { id: "t", label: "997121.91", sub: "= database SUM", tone: "result" },
            ],
            edges: [
              { from: "q", to: "c", label: "chunksize" },
              { from: "c", to: "p" },
              { from: "p", to: "t" },
            ],
          },
        },
        { type: "example", example: {
          title: "Sums combine across chunks; medians do not",
          lang: "python",
          code: `import numpy as np

values = np.array([1, 2, 3, 4, 5, 100, 200])
chunks = [values[0:3], values[3:6], values[6:7]]
print("chunk medians:", [float(np.median(c)) for c in chunks])
print("median of chunk medians:", float(np.median([np.median(c) for c in chunks])))
print("true median:", float(np.median(values)))
print("sum of chunk sums:", int(sum(c.sum() for c in chunks)), "| true sum:", int(values.sum()))`,
          run: "cpython",
          output: { kind: "text", text: "chunk medians: [2.0, 5.0, 200.0]\nmedian of chunk medians: 5.0\ntrue median: 4.0\nsum of chunk sums: 315 | true sum: 315" },
          walkthrough: [
            { lines: [3, 4], md: "Seven values in three chunks of unequal size." },
            { lines: [5, 7], md: "The median of the chunk medians (5.0) is not the median (4.0)." },
            { lines: [8, 8], md: "Sums combine exactly; so do counts, minimums and maximums." },
          ],
        } },
        { type: "margin", md: "A median has to be pushed into the database or approximated." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: pushing the aggregation in PostgreSQL",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: Pushing the aggregation in PostgreSQL"],
      blocks: [
        { type: "code", lang: "sql", code: `SELECT c.category_name,
       COUNT(*) AS lines,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 0) AS revenue
FROM order_details od
JOIN products p ON p.product_id = od.product_id
JOIN categories c ON c.category_id = p.category_id
GROUP BY c.category_name
ORDER BY revenue DESC, c.category_name;`, caption: "Northwind: `order_details` has one line per product per order (from the lesson).", annotations: [
          { line: 2, note: "How many order lines lie behind each category." },
          { line: 5, note: "Joins run in the database." },
          { line: 7, note: "250 lines reduced to 8 rows." },
        ] },
        { type: "code", lang: "text", code: "category_name | lines | revenue\nBeverages | 31 | 29336\nConfections | 49 | 20512\nMeat/Poultry | 18 | 18705\nDairy Products | 36 | 18330\nSeafood | 39 | 16579\nCondiments | 36 | 15177\nProduce | 16 | 11841\nGrains/Cereals | 25 | 7840", caption: "Output shown in the lesson (re-run here on the Northwind data in PGlite: identical)." },
        { type: "dataframe", name: "revenue by category", columns: ["lines", "revenue"], index: ["Beverages", "Confections", "Meat/Poultry", "Dairy Products", "Seafood", "Condiments", "Produce", "Grains/Cereals"], rows: [[31, 29336], [49, 20512], [18, 18705], [36, 18330], [39, 16579], [36, 15177], [16, 11841], [25, 7840]], highlight: { cols: [0], tone: "result" }, caption: "The `lines` column sums to **250**: the database read and joined them all; Python would receive **8** rows. Reduce in the database, continue in pandas with the small table (lesson output)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Placing the work in practice", columns: [{ title: "How" }], rows: [
          { label: "Reporting pipelines", cells: ["nightly aggregation queries in the warehouse; small results into pandas for formatting, not raw events"] },
          { label: "Data exploration", cells: ["a one-percent sample via `WHERE` or `LIMIT` explored in pandas; the final logic runs on the full data in SQL"] },
          { label: "Large exports", cells: ["read a big table in chunks, write each piece to a file: memory stays flat"] },
          { label: "Code review", cells: ["spot `SELECT *` followed by a pandas filter; push the filter into the query"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "15",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", items: [
          "`SELECT *` then a pandas filter: everything travels first. Put `WHERE` and the column list in the query.",
          "A median of chunk medians is not the median. Combine only sums, counts, minimums, maximums, or push it to SQL.",
          "A SQL join without a row-count check silently multiplies rows. Compare counts before and after.",
          "\"This is faster\" without measuring on your data. Test with a sample and report the numbers.",
          "The same business logic copied into many notebooks. Put shared definitions in one view or query.",
        ] },
        { type: "glossary", items: [
          { term: "rule of thumb", md: "reduce in SQL (filter, join, aggregate); explore in pandas" },
          { term: "tools", md: "`read_sql_query(..., params=...)` and `chunksize=`" },
          { term: "check", md: "same answer both ways; compare rows and cells moved" },
          { term: "size limit", md: "none fixed: measure" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 159 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "In-memory `sqlite3` table of 10,000 rows" },
          { title: "Total per group in SQL and in pandas", md: "show they agree; print the rows each moved." },
          { title: "Check yourself", md: "totals match to two decimals; the SQL route moves one row per group.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 159 (combined workflow)", md: "Take the Example 5 query: which parts would you keep in SQL, and which would you do on the eight returned rows in pandas?" },
      ],
    },
  ],
  takeaways: [
    "Move the computation to the data when the result is much smaller than the input: filters, joins, aggregations in SQL.",
    "Use pandas for row-wise Python logic, modelling, plotting and interactive work on a reduced result.",
    "Measure data moved in rows and cells; pandas has no universal size limit.",
    "Chunking handles results that do not fit, for operations that combine across chunks.",
    "Weigh reuse, reproducibility, readability, database load and skills, not speed alone.",
  ],
});
