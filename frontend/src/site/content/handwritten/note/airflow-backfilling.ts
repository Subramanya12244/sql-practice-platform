import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-backfilling.md (/notes/airflow-backfilling). Converter D3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-backfilling",
  sourceHash: "b00bfbf4c693",
  title: "Backfilling in Airflow: rerunning past data intervals safely",
  summary: "Backfilling creates one DAG run per past data interval, automatically through catchup or explicitly with the backfill command, and it is only safe when every task reads its own run's interval and overwrites its own partition.",
  author: "D3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. (1) Invalid CLI flag taught as fact. The printed note's '# Airflow 2.x' command uses `airflow dags backfill ... --max-active-runs 4` (airflow-backfilling.md:44-48; also :104, :113, :154). Airflow 2.x `airflow dags backfill` has no such flag: the Airflow 2.10.5 CLI definition (airflow/cli/cli_config.py, backfill ActionCommand args) lists dag_id, task_regex, start/end date, mark_success, local, donot_pickle, yes, continue_on_failures, disable_retry, ignore_dependencies, ignore_first_depends_on_past, subdir, pool, delay_on_limit, dry_run, verbose, conf, reset_dagruns, rerun_failed_tasks, run_backwards, treat_dag_as_regex, treat_dag_id_as_regex, and nothing else, so argparse rejects it. `--max-active-runs` exists only on Airflow 3 `airflow backfill create`. The sheet repeats the flag in the syntax code (:91), the practical timeline sub (:204), the 'command the team ran' callout (:216), the comparison row 'Protect shared systems' (:251), the interview answer (:275) and takeaways (:290). Fix (converter rule 6): keep the source code block verbatim but add a correction margin ('in 2.x, cap a backfill with the DAG's max_active_runs and pools; --max-active-runs belongs to Airflow 3 `airflow backfill create`'), and correct the sheet's own callout, timeline, comparison, interview and takeaway wording. Source issue for the lead to log in SOURCE_ISSUES.md.", "Everything else checked: catchup vs backfill, ds per run, idempotent partition overwrite and the Airflow 3 change match the source; 4 cpython examples re-run and match; line refs correct.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 7 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-A --reset-dagr/uns in the skipped node sub.", "X4: fixed removed Airflow 3-only --max-active-runs from sheet wording (syntax annotation line 5 + correction margin, practical timeline/callout, comparison row, interview, takeaway); source code block verbatim", "HP1 re-check: --max-active-runs kept only in the verbatim source block, with a warning annotation on line 5 and a correction margin; timeline, callout, comparison, interview and takeaway now use the DAG's max_active_runs and pools. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: runs for history",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Backfilling", md: "Running a DAG for a **range of past logical dates**: one DAG run per historical data interval. You need it after a **new DAG, a fixed bug or a new column**." },
        {
          type: "comparison",
          title: "Two mechanisms",
          columns: [{ title: "Catchup" }, { title: "Backfill command" }],
          rows: [
            { label: "Who starts it", cells: ["the **scheduler**, automatically", "**you**, with `airflow dags backfill`"] },
            { label: "Which runs", cells: ["missed runs since `start_date`", "an explicit date range"] },
            { label: "Needs `catchup=True`?", cells: ["yes, that is the switch", "**no**, it runs regardless of `catchup`"] },
          ],
        },
        {
          type: "compare",
          left: { title: "Breaks a backfill", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["task reads **today's** data (`now()`) for every past date", "plain inserts → **duplicates** on rerun"] }] },
          right: { title: "Makes it work", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["task **parameterised by the data interval** (`ds`)", "**idempotent** write per partition"] }] },
          verdict: "Why it matters: backfills only work if tasks are interval-parameterised and idempotent.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: one run per date, each with its own ds",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What the backfill does for each date in the range",
            desc: "For every date in the range: if a successful run already exists it is skipped, unless --reset-dagruns or clear is used. Otherwise a DAG run of run type backfill is created; its tasks receive that run's ds and data_interval_start/end. max_active_runs caps how many of these runs execute at once.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "date", label: "next date in range", shape: "pill" },
              { id: "exists", label: "successful run exists?", shape: "diamond" },
              { id: "skip", label: "skipped", sub: "unless --reset-dagruns / clear" },
              { id: "run", label: "DAG run", sub: "run type backfill", tone: "definition" },
              { id: "ctx", label: "tasks get ds", sub: "data_interval_start / end", tone: "result" },
              { id: "cap", label: "max_active_runs", sub: "limits parallel runs", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "date", to: "exists" },
              { from: "exists", to: "skip", label: "yes" },
              { from: "exists", to: "run", label: "no" },
              { from: "run", to: "ctx" },
              { from: "cap", to: "run", style: "dotted" },
            ],
          },
        },
        {
          type: "comparison",
          title: "Airflow 2.x vs Airflow 3",
          columns: [{ title: "Airflow 2.x" }, { title: "Airflow 3" }],
          rows: [
            { label: "Who runs it", cells: ["the CLI, from **your terminal process**", "the **scheduler** creates the runs"] },
            { label: "Command", cells: ["`airflow dags backfill`", "`airflow backfill create` (or UI/API)"] },
          ],
        },
        { type: "margin", tone: "warning", md: "`max_active_runs` limits parallel runs: downstream systems need headroom." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and configuration: commands and a backfill-friendly DAG",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "# Airflow 2.x\nairflow dags backfill daily_sales \\\n  --start-date 2024-01-01 \\\n  --end-date 2024-01-31 \\\n  --max-active-runs 4\n\n# rerun dates that already ran\nairflow dags backfill daily_sales -s 2024-01-01 -e 2024-01-31 --reset-dagruns --yes\n\n# rerun only one task (and downstream) for a range\nairflow tasks clear daily_sales -t \"^load$\" -s 2024-01-01 -e 2024-01-31 --downstream --yes",
          annotations: [
            { line: 2, note: "DAG id to backfill." },
            { line: 3, note: "Inclusive date range: one run per logical date." },
            { line: 5, note: "Not valid in Airflow 2.x: `airflow dags backfill` rejects this flag (see margin).", tone: "warning" },
            { line: 8, note: "`--reset-dagruns`: rerun dates that already ran.", tone: "definition" },
            { line: 11, note: "Clear one task (regex `^load$`) plus downstream for the range." },
          ],
        },
        { type: "margin", tone: "warning", md: "Source correction: in 2.x, cap a backfill with the DAG's `max_active_runs` and pools. `--max-active-runs` belongs to Airflow 3 `airflow backfill create`." },
        {
          type: "code", lang: "python",
          code: "from datetime import datetime\nfrom airflow import DAG\nfrom airflow.providers.common.sql.operators.sql import SQLExecuteQueryOperator\n\nwith DAG(\"daily_sales\", start_date=datetime(2024, 1, 1), schedule=\"@daily\",\n         catchup=False, max_active_runs=4):\n    SQLExecuteQueryOperator(\n        task_id=\"load\",\n        conn_id=\"warehouse\",\n        sql=\"\"\"\n            DELETE FROM fact_sales WHERE sale_date = '{{ ds }}';\n            INSERT INTO fact_sales\n            SELECT * FROM staging_sales WHERE sale_date = '{{ ds }}';\n        \"\"\",\n    )",
          caption: "A backfill-friendly DAG.",
          annotations: [
            { line: 6, note: "`catchup=False` (no surprise runs on deploy) and a parallel-run cap." },
            { line: 11, note: "Delete only **this run's** partition (`{{ ds }}`)...", tone: "result" },
            { line: 12, note: "...then re-insert it: rerunnable, idempotent.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: the runs a one-week backfill creates",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "One run per date, half-open intervals",
            lang: "python",
            code: "from datetime import date, timedelta\n\nstart, end = date(2024, 1, 1), date(2024, 1, 7)\nd = start\nwhile d <= end:\n    print(f\"run ds={d}  interval=[{d}, {d + timedelta(days=1)})\")\n    d += timedelta(days=1)",
            run: "cpython",
            output: { kind: "text", text: "run ds=2024-01-01  interval=[2024-01-01, 2024-01-02)\nrun ds=2024-01-02  interval=[2024-01-02, 2024-01-03)\nrun ds=2024-01-03  interval=[2024-01-03, 2024-01-04)\nrun ds=2024-01-04  interval=[2024-01-04, 2024-01-05)\nrun ds=2024-01-05  interval=[2024-01-05, 2024-01-06)\nrun ds=2024-01-06  interval=[2024-01-06, 2024-01-07)\nrun ds=2024-01-07  interval=[2024-01-07, 2024-01-08)" },
            walkthrough: [
              { lines: [3, 3], md: "Backfill range 2024-01-01 to 2024-01-07, inclusive." },
              { lines: [5, 7], md: "Each date `d` is one run: `ds = d`, interval `[d, d + 1 day)`." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Backfill runs line up with consecutive data intervals",
            desc: "From the run above: run ds=2024-01-01 covers [2024-01-01, 2024-01-02), run ds=2024-01-02 covers [2024-01-02, 2024-01-03), and so on to run ds=2024-01-07 covering [2024-01-07, 2024-01-08). Intervals touch but never overlap.",
            provenance: "real",
            nodes: [
              { id: "d1", label: "2024-01-01", sub: "run ds=2024-01-01", tone: "definition" },
              { id: "d2", label: "2024-01-02", sub: "run ds=2024-01-02", tone: "definition" },
              { id: "d3", label: "2024-01-03", sub: "run ds=2024-01-03", tone: "definition" },
              { id: "d7", label: "2024-01-07", sub: "run ds=2024-01-07", tone: "definition" },
              { id: "d8", label: "2024-01-08", sub: "end of last interval" },
            ],
            edges: [
              { from: "d1", to: "d2", label: "interval 1" },
              { from: "d2", to: "d3", label: "interval 2" },
              { from: "d3", to: "d7", label: "intervals 3 to 6", style: "dashed" },
              { from: "d7", to: "d8", label: "interval 7" },
            ],
            caption: "Dates taken from the executed output above.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: each run rewrites only its partition",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Backfill command → runs → tasks → partition rewrite",
            desc: "The airflow dags backfill command creates one DAG run per date. Tasks use the ds of their run. Each partition is rewritten with delete plus insert, so the backfill can be repeated safely.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cli", label: "airflow dags backfill", shape: "pill" },
              { id: "runs", label: "one DAG run per date", tone: "definition" },
              { id: "tasks", label: "tasks use ds of their run" },
              { id: "table", label: "partition rewritten", sub: "delete + insert", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "cli", to: "runs" },
              { from: "runs", to: "tasks" },
              { from: "tasks", to: "table" },
            ],
          },
        },
        { type: "callout", tone: "result", title: "Repeatable", md: "Each run overwrites **only its own partition**, so the backfill can be repeated safely." },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: repairing January revenue",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Bug, fix, backfill: January rewritten, February untouched",
            desc: "A currency-conversion bug corrupted January revenue. After the fix the team runs airflow dags backfill daily_sales from 2024-01-01 to 2024-01-31 with --reset-dagruns, while the DAG max_active_runs caps parallel runs. Because the load deletes and reinserts per ds, January partitions are rewritten and February is untouched.",
            provenance: "conceptual",
            nodes: [
              { id: "bug", label: "January revenue corrupted", sub: "currency-conversion bug", tone: "warning" },
              { id: "fix", label: "fix deployed" },
              { id: "bf", label: "backfill -s 2024-01-01 -e 2024-01-31", sub: "--reset-dagruns", tone: "definition" },
              { id: "jan", label: "31 January partitions rewritten", sub: "delete + insert per ds", tone: "result" },
              { id: "feb", label: "February untouched", tone: "result" },
            ],
            edges: [
              { from: "bug", to: "fix" },
              { from: "fix", to: "bf" },
              { from: "bf", to: "jan" },
              { from: "jan", to: "feb", style: "dotted" },
            ],
          },
        },
        { type: "callout", tone: "result", title: "The command the team ran", md: "`airflow dags backfill daily_sales -s 2024-01-01 -e 2024-01-31 --reset-dagruns`, with the DAG `max_active_runs` capping parallel runs. The load deletes and reinserts per `ds`, so only January changes." },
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
          type: "bullets", style: "cross",
          items: [
            "**Non-idempotent inserts**, which duplicate rows on rerun.",
            "Using **wall-clock time** in tasks.",
            "Running a huge range with **unlimited parallelism**.",
            "Leaving `catchup=True` and **accidentally triggering a backfill on deploy**.",
            "Backfilling while the **regular schedule writes to the same table**.",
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
          type: "comparison",
          title: "Backfill checklist",
          columns: [{ title: "Do" }, { title: "How" }],
          rows: [
            { label: "Overwrite partitions", cells: ["make every rerun replace, not append", "delete/insert, MERGE, `INSERT OVERWRITE`"], verdict: "good" },
            { label: "Go in chunks", cells: ["backfill a slice, watch the first few runs", "smaller `-s`/`-e` ranges"], verdict: "good" },
            { label: "Protect shared systems", cells: ["cap concurrent load", "DAG `max_active_runs`, pools"], verdict: "good" },
            { label: "Control history", cells: ["no surprise runs", "`catchup=False` plus explicit backfills"], verdict: "good" },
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
        "What is the difference between catchup and backfill?",
        "What makes a DAG safe to backfill?",
        "How do you rerun dates that already succeeded?",
        "How did backfills change in Airflow 3?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Does `airflow dags backfill` require `catchup=True`?", md: "**No.** Catchup only controls automatic scheduler runs." },
            { title: "Why would a backfill load the same rows into every date?", md: "The task filters on `now()` instead of the run's data interval." },
            { title: "How do you limit load on the warehouse during a backfill?", md: "In Airflow 2.x, the DAG `max_active_runs` and pools. (`--max-active-runs` exists only on Airflow 3 `airflow backfill create`.)" },
            { title: "Catchup vs backfill?", md: "Catchup: automatic run creation by the scheduler for missed intervals. Backfill: an explicit command for a chosen date range." },
            { title: "What makes a DAG safe to backfill?", md: "Tasks parameterised by the data interval and **idempotent writes per partition**." },
            { title: "Rerun dates that already succeeded?", md: "`airflow dags backfill ... --reset-dagruns`, or clear those runs/tasks." },
            { title: "How did backfills change in Airflow 3?", md: "Managed by the scheduler, created via `airflow backfill create` (or UI/API) instead of the 2.x client-side `airflow dags backfill`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Backfill = runs for past intervals.",
    "Catchup automatic; `airflow dags backfill` explicit.",
    "Each run uses its own `ds`.",
    "Idempotent partition overwrites.",
    "Limit with DAG `max_active_runs` and pools.",
    "`--reset-dagruns` reruns existing dates.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the flow diagram in section 5 with the same nodes and edges." }],
});
