import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-batch-processing.md (/notes/etl-batch-processing). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:etl-batch-processing",
  sourceHash: "b72c401bace4",
  title: "Batch processing: bounded windows, logical dates, overwritten partitions",
  summary: "A batch job processes a bounded window of data (a day, a file, a partition) for a logical date supplied by the scheduler, reads it in chunks, overwrites that window's output partition so reruns and backfills are safe, and marks it complete for downstream jobs.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. Five-step run flow, batch-size grid, monthly partition overwrite on labelled Northwind sample (May 1997 = 5636.96 re-added), printed chunked pandas job run unchanged; chunk diagram values come from the program; TEMP DROP guard present.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a bounded input, a complete output",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Batch processing", md: "Runs a job over a **bounded** set of data (a time window, a file, a partition) on a schedule or trigger, producing a **complete output** for that set before the job ends." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One run, one window",
            desc: "The scheduler starts a run for one bounded window, for example last night's orders. The job processes exactly that window and ends with a complete output for it.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "w", label: "bounded window", sub: "last night's orders", shape: "db" },
              { id: "j", label: "batch job", sub: "scheduled or triggered", tone: "definition" },
              { id: "o", label: "complete output", sub: "for that window", tone: "result" },
            ],
            edges: [
              { from: "w", to: "j", label: "read all of it" },
              { from: "j", to: "o", label: "job ends" },
            ],
            caption: "Batch trades **latency** for simplicity, throughput and easy reruns.",
          },
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "**Simple** to reason about: each run has a clear input and output.",
            "**High throughput and cheap**: resources are used only while the job runs.",
            "**Reruns and backfills** are natural: just re-run a window.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: logical date to completed partition",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The five steps of a batch run",
            desc: "1. A scheduler triggers a run for a logical date such as 2024-05-01. 2. The job reads exactly that window. 3. It processes in chunks that fit in memory. 4. It overwrites that window's output partition, which makes it idempotent. 5. Downstream jobs depend on the partition being complete.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "s", label: "1 trigger", sub: "logical date 2024-05-01", shape: "pill" },
              { id: "r", label: "2 read the window", sub: "only that date" },
              { id: "c", label: "3 process in chunks", sub: "fit in memory" },
              { id: "w", label: "4 overwrite partition", sub: "idempotent", tone: "result" },
              { id: "d", label: "5 downstream", sub: "waits for complete" },
            ],
            edges: [
              { from: "s", to: "r" },
              { from: "r", to: "c" },
              { from: "c", to: "w" },
              { from: "w", to: "d", label: "complete" },
            ],
          },
        },
        {
          type: "comparison",
          title: "Batch size is a trade-off",
          columns: [{ title: "Bigger batches" }, { title: "Smaller batches" }],
          rows: [
            { label: "Throughput", cells: ["better", "lower"] },
            { label: "Latency", cells: ["higher", "lower"] },
            { label: "A rerun redoes", cells: ["more data", "less data"] },
          ],
          note: "Size batches to meet the latency SLA, not larger.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: a cron schedule and a window query",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          caption: "A cron schedule and a run parameterised by logical date.",
          code: "job: daily_sales\nschedule: \"0 3 * * *\"      # 03:00 every day\nparams:\n  run_date: \"{{ ds }}\"     # logical date supplied by the scheduler\nmax_active_runs: 1\ncatchup: true              # backfill missed days",
          annotations: [
            { line: 4, note: "The window comes from the scheduler, **never the wall clock**.", tone: "definition" },
            { line: 5, note: "No two runs write the same partition at once.", tone: "warning" },
            { line: 6, note: "Missed days are run later, one window each.", tone: "result" },
          ],
        },
        {
          type: "code", lang: "sql",
          caption: "The window query (syntax sketch: `SUM(...)` and `:run_date` are placeholders).",
          code: "DELETE FROM daily_sales WHERE sales_date = :run_date;\nINSERT INTO daily_sales\nSELECT order_date, SUM(...) FROM orders WHERE order_date = :run_date GROUP BY order_date;",
          annotations: [
            { line: 1, note: "Empty this window's partition first.", tone: "warning" },
            { line: 3, note: "Then rebuild it from exactly that window.", tone: "result" },
          ],
        },
        { type: "margin", tone: "advanced", md: "Run the `DELETE` and `INSERT` in **one transaction** so readers never see an empty day." },
      ],
    },
    {
      id: "examples",
      heading: "Example: one monthly partition, safe to repeat",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Overwrite the May 1997 partition (as printed)",
            lang: "sql",
            setup: "DROP TABLE IF EXISTS pg_temp.monthly_sales;\nCREATE TABLE orders (order_id int PRIMARY KEY, order_date date);\nINSERT INTO orders VALUES (10520, '1997-04-29'), (10521, '1997-04-29'), (10522, '1997-04-30'), (10523, '1997-05-01'), (10524, '1997-05-01'), (10560, '1997-06-06');\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount real);\nINSERT INTO order_details VALUES\n (10520, 24, 4.50, 8, 0), (10522, 1, 18.00, 40, 0.2),\n (10523, 17, 39.00, 25, 0.1), (10523, 20, 81.00, 15, 0.1), (10523, 37, 26.00, 18, 0.1), (10523, 41, 9.65, 6, 0.1),\n (10524, 10, 31.00, 2, 0), (10524, 30, 25.89, 10, 0), (10524, 43, 46.00, 60, 0), (10524, 54, 7.45, 15, 0),\n (10560, 30, 25.89, 20, 0);",
            code: "CREATE TEMP TABLE monthly_sales (month DATE PRIMARY KEY, orders INT, revenue NUMERIC);\n\nDELETE FROM monthly_sales WHERE month = DATE '1997-05-01';\nINSERT INTO monthly_sales\nSELECT date_trunc('month', o.order_date)::date,\n       COUNT(DISTINCT o.order_id),\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2)\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id\nWHERE o.order_date >= DATE '1997-05-01' AND o.order_date < DATE '1997-06-01'\nGROUP BY 1\nRETURNING *",
            run: "pglite",
            output: { kind: "table", columns: ["month", "orders", "revenue"], rows: [["1997-05-01", "2", "5636.96"]] },
            walkthrough: [
              { lines: [3, 3], md: "**Overwrite**: clear the May partition, so a rerun cannot double it." },
              { lines: [10, 10], md: "**Bounded window**: `>=` the first of May, `<` the first of June." },
              { lines: [5, 7], md: "One row per month: orders and net revenue." },
              { lines: [12, 12], md: "`RETURNING *` shows the row that was written." },
            ],
            outputNote: "The SQL is the printed note's. The six orders (two of them in May 1997) and their lines are a Northwind sample; April and June rows are outside the window and ignored. The setup's first line only clears a temp table left by an earlier run.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: each run owns one partition",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From scheduler to downstream jobs",
            desc: "The scheduler and the landing partition both feed the run for a logical date. The run processes in chunks, overwrites the output partition, marks the partition complete, and downstream jobs start from that marker.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "sch", label: "Scheduler", shape: "service" },
              { id: "land", label: "Landing partition", shape: "db" },
              { id: "run", label: "Run for logical date", tone: "definition" },
              { id: "chunk", label: "Process in chunks" },
              { id: "write", label: "Overwrite output", sub: "partition" },
              { id: "done", label: "Mark complete", sub: "partition marker", shape: "pill", tone: "result" },
              { id: "down", label: "Downstream jobs" },
            ],
            edges: [
              { from: "sch", to: "run" },
              { from: "land", to: "run" },
              { from: "run", to: "chunk" },
              { from: "chunk", to: "write" },
              { from: "write", to: "done" },
              { from: "done", to: "down" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges. Downstream waits for the **completion marker** instead of guessing.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: chunked pandas batch, rerun safely",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Read in chunks, aggregate per day, overwrite partitions (as printed)",
            lang: "python",
            code: "import io\nimport numpy as np\nimport pandas as pd\n\nrng = np.random.default_rng(42)\nn = 50_000\ncsv = io.StringIO()\npd.DataFrame({\n    \"order_date\": rng.choice(pd.date_range(\"2024-05-01\", periods=3).strftime(\"%Y-%m-%d\"), n),\n    \"amount\": rng.integers(1, 100, n),\n}).to_csv(csv, index=False)\ncsv.seek(0)\n\npartitions = {}  # output store: one entry per logical date\n\ndef run_batch(source, chunksize=10_000):\n    totals = {}\n    for chunk in pd.read_csv(source, chunksize=chunksize):\n        for day, amt in chunk.groupby(\"order_date\")[\"amount\"].sum().items():\n            totals[day] = totals.get(day, 0) + int(amt)\n    for day, amt in totals.items():\n        partitions[day] = amt  # overwrite, never append: reruns are safe\n\nrun_batch(csv)\nfirst = dict(partitions)\ncsv.seek(0)\nrun_batch(csv)  # rerun same input\nassert partitions == first\nprint(partitions)",
            run: "cpython",
            output: { kind: "text", text: "{'2024-05-01': 840155, '2024-05-02': 824178, '2024-05-03': 837142}" },
            walkthrough: [
              { lines: [5, 12], md: "A 50,000-row CSV over three days, built in memory with a fixed seed." },
              { lines: [18, 20], md: "Read **10,000 rows at a time**; add each chunk's per-day sums to running totals." },
              { lines: [21, 22], md: "**Overwrite** each day's partition with its total." },
              { lines: [24, 28], md: "Run twice on the same input: the partitions are identical, so the `assert` passes." },
            ],
            outputNote: "The printed note's program, run unchanged with the sheet's Python, pandas and NumPy; the printed note does not show its output.",
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Chunks combine into per-day totals",
            desc: "50,000 rows are read in 5 chunks of 10,000. Each chunk is grouped by order_date and its sums are added to running totals. When all chunks are done, each day's total overwrites that day's partition.",
            provenance: "simulated",
            direction: "right",
            nodes: [
              { id: "csv", label: "CSV, 50,000 rows", shape: "doc" },
              { id: "ch", label: "5 chunks", sub: "10,000 rows each" },
              { id: "tot", label: "running totals", sub: "per order_date", tone: "definition" },
              { id: "p", label: "3 partitions", sub: "overwritten", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "csv", to: "ch", label: "read_csv(chunksize)" },
              { from: "ch", to: "tot", label: "groupby + sum" },
              { from: "tot", to: "p", label: "partitions[day] =" },
            ],
            caption: "Memory holds one chunk plus three totals, never the whole file.",
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "8",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Append", tone: "warning", blocks: [{ type: "prose", md: "The job failed half-way and was retried: the partial rows of the first attempt are **duplicated**." }] },
          right: { title: "Overwrite the partition", tone: "result", blocks: [{ type: "prose", md: "Delete + insert the day **in one transaction**: any number of retries gives the same result." }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "`now()` or `today()` inside the job instead of the **logical date**.",
            "Loading a whole file into memory instead of **chunking**.",
            "Downstream jobs starting before upstream partitions are **complete**.",
            "Overlapping runs writing the same partition: set `max_active_runs`.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "9",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "**Partition by date** so each run touches only its window.",
            "Chunk large inputs; vectorised operations within chunks.",
            "Overwrite partitions for **idempotency**.",
            "Completion markers or sensors for dependencies.",
            "Size batches to meet the **latency SLA**, not larger.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "10",
      covers: [
        "Exercises",
        "Interview questions",
        "What are the trade-offs between batch and streaming?",
        "How do you backfill a year of data in a batch pipeline?",
        "How do you process a file larger than memory in Python?",
      ],
      blocks: [
        {
          type: "comparison",
          title: "Batch vs streaming",
          columns: [{ title: "Batch" }, { title: "Streaming" }],
          rows: [
            { label: "Latency", cells: ["hours-level", "seconds"] },
            { label: "Cost", cells: ["cheaper: runs only when scheduled", "always-on"] },
            { label: "Complexity", cells: ["simpler, easy reruns", "ordering, state, exactly-once concerns"] },
            { label: "Choose when", cells: ["reports, daily marts", "fraud, alerting, live dashboards"] },
          ],
        },
        {
          type: "steps",
          items: [
            { title: "What is a logical date, and why not the wall clock?", md: "The data window a run is responsible for. Reruns and backfills then process the **same window** whenever they run." },
            { title: "A daily job appends, failed half-way and was retried.", md: "Partial rows are duplicated. **Overwrite** the day's partition (delete + insert in one transaction)." },
            { title: "When switch to streaming?", md: "When consumers need data in seconds or minutes and always-on cost is justified." },
            { title: "Backfill a year?", md: "Run the job once per logical date over the range, in parallel with a concurrency limit; idempotent overwrites make it safe." },
            { title: "File larger than memory in Python?", md: "Stream it in chunks (`pd.read_csv(chunksize=...)` or line iteration), aggregate incrementally, combine partial results." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Batch: bounded input, scheduled run, complete output.",
    "Parameterise by logical date, not wall clock.",
    "Overwrite output partitions for safe reruns.",
    "Chunk large inputs.",
    "Backfill by running past windows.",
    "Batch for hours-level latency; streaming for seconds.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the scheduler-to-downstream diagram in section 6 with the same nodes and edges." }],
});
