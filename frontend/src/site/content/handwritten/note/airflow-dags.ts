import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-dags.md (/notes/airflow-dags). Converter D3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-dags",
  sourceHash: "35803edfe584",
  title: "Airflow DAGs: declaring tasks, order and schedule in Python",
  summary: "A DAG is a declarative Python definition of tasks and acyclic dependencies; its start_date, schedule and catchup decide which DAG runs the scheduler creates, and each DAG run executes the whole graph for one data interval.",
  author: "D3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. Side-by-side read; code verbatim; every diagram edge checked (including the cycle example direction and exercise-2 timeline); topological-sort example output re-run and matches; line refs counted.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 9 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): none."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a graph that declares, not does",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "DAG (directed acyclic graph)", md: "A collection of **tasks** with **directed dependencies** and **no cycles**. It has a `dag_id`, a `start_date`, a `schedule`, and optional defaults for its tasks. The DAG file is plain Python that **declares structure**; it does not do the work when parsed." },
        {
          type: "comparison",
          title: "DAG vs DAG run",
          columns: [{ title: "DAG" }, { title: "DAG run" }],
          rows: [
            { label: "What", cells: ["the **definition**", "**one execution** of it"] },
            { label: "Scope", cells: ["all tasks + arrows", "one logical date / data interval"] },
            { label: "State", cells: ["none of its own", "its own task instance states"] },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "**Acyclicity** guarantees a valid execution order.",
            "`start_date`, `schedule`, `catchup` decide **how many runs** Airflow creates: the source of many production surprises.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: from file to runs",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How a DAG file becomes DAG runs",
            desc: "The scheduler imports the file and registers any DAG object found at module level. start_date plus schedule define data intervals; a run is created when an interval ends. catchup decides whether every missed interval since start_date gets a run or only the latest. default_args are passed to every task.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "file", label: "DAG file", shape: "doc" },
              { id: "imp", label: "scheduler imports it", sub: "registers module-level DAG objects" },
              { id: "iv", label: "start_date + schedule", sub: "→ data intervals", tone: "definition" },
              { id: "cu", label: "catchup?", shape: "diamond" },
              { id: "all", label: "a run per missed interval", sub: "since start_date", tone: "warning" },
              { id: "last", label: "only the latest interval", tone: "result" },
            ],
            edges: [
              { from: "file", to: "imp" },
              { from: "imp", to: "iv" },
              { from: "iv", to: "cu", label: "interval ends" },
              { from: "cu", to: "all", label: "True" },
              { from: "cu", to: "last", label: "False" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "@daily from 2024-01-01: the first run starts after the first interval",
            desc: "With schedule @daily and start_date 2024-01-01 the first data interval is 2024-01-01 00:00 to 2024-01-02 00:00. The first run starts after 2024-01-02 00:00, and its logical date is 2024-01-01.",
            provenance: "conceptual",
            nodes: [
              { id: "s", label: "2024-01-01 00:00", sub: "start_date = logical date", tone: "definition" },
              { id: "e", label: "2024-01-02 00:00", sub: "interval ends" },
              { id: "r", label: "first run starts", sub: "logical date 2024-01-01", tone: "result" },
            ],
            edges: [
              { from: "s", to: "e", label: "first data interval" },
              { from: "e", to: "r", label: "then" },
            ],
            caption: "Dates from the printed note's exercise 2.",
          },
        },
        {
          type: "comparison",
          title: "The catchup default",
          columns: [{ title: "Airflow 2.x" }, { title: "Airflow 3" }],
          rows: [{ label: "`catchup` default", cells: ["`True` (unless changed in config)", "`False`"] }],
          note: "`default_args` (owner, retries, retry_delay...) are passed to **every task**.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: two ways to write the same DAG",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from datetime import datetime, timedelta\nfrom airflow import DAG\nfrom airflow.operators.bash import BashOperator\n\nwith DAG(\n    dag_id=\"daily_sales\",\n    start_date=datetime(2024, 1, 1),\n    schedule=\"@daily\",\n    catchup=False,\n    default_args={\"owner\": \"data\", \"retries\": 2, \"retry_delay\": timedelta(minutes=5)},\n    tags=[\"sales\"],\n    max_active_runs=1,\n) as dag:\n    extract = BashOperator(task_id=\"extract\", bash_command=\"echo extract {{ ds }}\")\n    load = BashOperator(task_id=\"load\", bash_command=\"echo load {{ ds }}\")\n    extract >> load",
          caption: "Context manager style.",
          annotations: [
            { line: 6, note: "`dag_id`: the identity of the history. Do not rename casually.", tone: "warning" },
            { line: 7, note: "Static start date." },
            { line: 9, note: "Explicit `catchup`." },
            { line: 10, note: "Defaults copied to every task." },
            { line: 12, note: "No overlapping runs." },
            { line: 16, note: "`extract` must finish before `load`.", tone: "result" },
          ],
        },
        {
          type: "code", lang: "python",
          code: "import pendulum\nfrom airflow.decorators import dag, task\n\n@dag(schedule=\"@daily\", start_date=pendulum.datetime(2024, 1, 1, tz=\"UTC\"), catchup=False)\ndef daily_sales():\n    @task\n    def extract() -> list[int]:\n        return [1, 2, 3]\n\n    @task\n    def load(rows: list[int]) -> None:\n        print(f\"loading {len(rows)} rows\")\n\n    load(extract())\n\ndaily_sales()   # calling the function registers the DAG",
          caption: "TaskFlow style.",
          annotations: [
            { line: 4, note: "Timezone-aware start date with `pendulum`." },
            { line: 14, note: "Passing the return value **creates the dependency** extract → load." },
            { line: 16, note: "Must be called, or no DAG is registered.", tone: "warning" },
          ],
        },
        {
          type: "comparison",
          title: "Context manager or TaskFlow? Both create the same DAG",
          columns: [{ title: "`with DAG(...)`" }, { title: "`@dag` / `@task`" }],
          rows: [
            { label: "Natural for", cells: ["operator-heavy DAGs", "Python tasks"] },
            { label: "Data passing", cells: ["explicit XCom", "return values"] },
            { label: "Mix them?", cells: ["yes", "yes"] },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: why acyclic matters, as a topological sort",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "The order the scheduler implicitly relies on",
            lang: "python",
            code: "from graphlib import TopologicalSorter, CycleError\n\ngraph = {\"load\": {\"transform\"}, \"transform\": {\"extract\"}, \"report\": {\"load\"}}\nprint(list(TopologicalSorter(graph).static_order()))\n\ntry:\n    list(TopologicalSorter({\"a\": {\"b\"}, \"b\": {\"a\"}}).static_order())\nexcept CycleError:\n    print(\"cycle detected: not a valid DAG\")",
            run: "cpython",
            output: { kind: "text", text: "['extract', 'transform', 'load', 'report']\ncycle detected: not a valid DAG" },
            walkthrough: [
              { lines: [3, 3], md: "Each key maps a task to the set of tasks it **depends on**." },
              { lines: [4, 4], md: "`static_order()` yields a valid execution order." },
              { lines: [6, 9], md: "A two-task cycle has no start point: `CycleError`." },
            ],
          },
        },
        {
          type: "compare",
          left: {
            title: "Valid DAG: an order exists",
            tone: "result",
            blocks: [{
              type: "flow", direction: "right",
              nodes: [{ id: "e", label: "extract" }, { id: "t", label: "transform" }, { id: "l", label: "load" }, { id: "r", label: "report", tone: "result" }],
              edges: [{ from: "e", to: "t" }, { from: "t", to: "l" }, { from: "l", to: "r" }],
            }],
          },
          right: {
            title: "Cycle: no start point",
            tone: "warning",
            blocks: [{
              type: "flow", direction: "right",
              nodes: [{ id: "a", label: "a", tone: "warning" }, { id: "b", label: "b", tone: "warning" }],
              edges: [{ from: "b", to: "a", label: "a depends on b" }, { from: "a", to: "b", label: "b depends on a", dashed: true }],
            }],
          },
          verdict: "Airflow rejects cyclic DAGs at parse time.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: one run executes the whole graph",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "extract → transform → load → report",
            desc: "Each box is a task; each arrow means must finish before. One DAG run executes this whole graph for one data interval.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "extract", label: "extract", shape: "pill" },
              { id: "transform", label: "transform" },
              { id: "load", label: "load", tone: "definition" },
              { id: "report", label: "report", tone: "result" },
            ],
            edges: [
              { from: "extract", to: "transform", label: "must finish before" },
              { from: "transform", to: "load" },
              { from: "load", to: "report" },
            ],
            caption: "Box = task. Arrow = *must finish before*. One DAG run = this graph for one data interval.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: the catchup flood",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Deployed in 2024 with start_date 2023-01-01 and catchup=True",
            desc: "The DAG has start_date 2023-01-01, schedule @daily and catchup True. It is deployed in 2024. Every daily interval from 2023-01-01 up to the deploy is missed, so the scheduler immediately creates hundreds of runs.",
            provenance: "conceptual",
            nodes: [
              { id: "sd", label: "2023-01-01", sub: "start_date", tone: "definition" },
              { id: "gap", label: "hundreds of daily intervals", sub: "none ran yet", tone: "warning" },
              { id: "dep", label: "deploy in 2024", sub: "catchup=True" },
              { id: "flood", label: "hundreds of runs created", tone: "warning" },
            ],
            edges: [
              { from: "sd", to: "gap" },
              { from: "gap", to: "dep" },
              { from: "dep", to: "flood", label: "immediately" },
            ],
          },
        },
        { type: "callout", tone: "result", title: "Fix", md: "Set `catchup=False` and use an **explicit backfill** when history is really needed. See [Backfilling](/notes/airflow-backfilling)." },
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "start_date=datetime.now()" }, { type: "prose", md: "Moving start date: intervals unpredictable, runs may never be created." }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "start_date=datetime(2024, 1, 1)" }, { type: "prose", md: "Static start date." }] },
        },
        {
          type: "compare",
          left: { title: "Deprecated", tone: "warning", blocks: [{ type: "code", lang: "python", code: "schedule_interval=\"@daily\"" }, { type: "prose", md: "Deprecated in 2.4+, removed in Airflow 3." }] },
          right: { title: "Current", tone: "result", blocks: [{ type: "code", lang: "python", code: "schedule=\"@daily\"" }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Forgetting `catchup=False` and **flooding the scheduler** with historic runs.",
            "Changing `dag_id` casually, which **orphans history**.",
            "Doing real work (queries, API calls) at the **top level** of the DAG file.",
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
          type: "bullets", style: "check",
          items: [
            "**One DAG per file**, named after the `dag_id`.",
            "`max_active_runs` stops overlapping runs that **fight over the same table**.",
            "Shared settings in `default_args`.",
            "**Timezone-aware** start dates (`pendulum`).",
            "`tags` and `doc_md` for discoverability.",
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
        "Why must a DAG be acyclic?",
        "What is the difference between a DAG and a DAG run?",
        "What does catchup do?",
        "Context manager or TaskFlow?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "The `@dag` function is never called. What happens?", md: "No DAG object exists at module level, so Airflow **does not register** the DAG." },
            { title: "`@daily`, `start_date` 2024-01-01: when does the first run start?", md: "After **2024-01-02 00:00**, at the end of the first interval; its logical date is 2024-01-01." },
            { title: "Why a static `start_date`, not `datetime.now()`?", md: "A moving start date makes intervals unpredictable and runs may never be created." },
            { title: "Why must a DAG be acyclic?", md: "A cycle has no valid start point, so no execution order. Airflow rejects cyclic DAGs at parse time." },
            { title: "DAG vs DAG run?", md: "The DAG is the definition; a DAG run is one execution for a specific logical date / data interval, with its own task instance states." },
            { title: "What does catchup do?", md: "`True`: runs for every interval between `start_date` (or the last run) and now. `False`: only the most recent interval." },
            { title: "Context manager or TaskFlow?", md: "Same DAG. TaskFlow is cleaner for Python tasks and passes data via return values; `with DAG` suits operator-heavy DAGs. They can be mixed." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "DAG = tasks + dependencies, no cycles.",
    "DAG run = one execution for one data interval.",
    "Use static `start_date`, `schedule=`, explicit `catchup`.",
    "`default_args` apply to every task.",
    "`@dag` function must be called to register.",
    "Keep DAG files declarative and cheap to parse.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the flow diagram in section 5 with the same nodes and edges." }],
});
