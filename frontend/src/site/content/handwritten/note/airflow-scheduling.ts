import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-scheduling.md (/notes/airflow-scheduling). Converter D3b. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-scheduling",
  sourceHash: "b51a78bc71f9",
  title: "Airflow scheduling: data intervals, logical dates and schedule=",
  summary: "Airflow schedules data intervals and runs each one after it closes: the logical date ({{ ds }}) is the interval start, schedule= takes a preset, cron, timedelta, Datasets or None, and tasks should query their interval, never now().",
  author: "D3b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. (1) practical section, compare right 'After: the run's own slice' (:260-261): the code shows only `WHERE updated_at >= '{{ data_interval_start }}'`, yet the bullets claim 'Each run covers exactly its own slice' and 'Late runs, reruns, backfills: same rows'. With no upper bound a late run or rerun also reads every newer row, so the claims are false for the code shown. Fix: add `AND updated_at < '{{ data_interval_end }}'`, as in the source (airflow-scheduling.md:61-63) and the verdict line itself. (2) how-it-works flow (:84-91): the 'missed intervals?' diamond has only the catchup=True branch. Source .md:35: '`catchup` decides whether missed intervals are created'. Add the catchup=False branch (only the latest interval gets a run).", "Everything else checked: interval alignment, data_interval_end trigger, timetables/cron presets, max_active_runs; cpython example re-run and matches; line refs correct.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 7 pages, title and all 12 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-A dataset sequence actor headers (schedule/r, DAG consume/r, outlets=[or/ders]).", "X4: fixed upper bound added to \"After\" SQL (data_interval_end), catchup=False branch added to missed-intervals flow (how-it-works)", "HP1 re-check: 'After' SQL has AND updated_at < '{{ data_interval_end }}' (airflow-scheduling.md:61-63); missed-intervals diamond has both branches (catchup=True creates them; catchup=False -> only the latest interval). Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: Airflow schedules intervals, not days",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "warning", title: "The most confusing fact", md: "A **daily** DAG run **for 2024-01-01 starts on 2024-01-02**. Airflow schedules **data intervals** and runs each one **after it has closed**." },
        {
          type: "glossary",
          items: [
            { term: "schedule", md: "A preset (`\"@daily\"`, `\"@hourly\"`), a **cron** string, a `timedelta`, a **Timetable**, a list of **Datasets**, or `None` (manual only)." },
            { term: "Data interval", md: "`[data_interval_start, data_interval_end)`: the slice of time the run covers. Start included, end excluded.", tone: "definition" },
            { term: "Logical date", md: "Formerly `execution_date`. Equals `data_interval_start`; `{{ ds }}` is its date. It **labels** the run.", tone: "definition" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "One @daily run: label at the start, execution after the end",
            desc: "The data interval runs from 2024-01-01 00:00 (data_interval_start, the logical date, ds = 2024-01-01) to 2024-01-02 00:00 (data_interval_end, excluded). Only when the interval has closed does the scheduler create the run, which therefore starts on 2024-01-02.",
            provenance: "conceptual",
            nodes: [
              { id: "s", label: "2024-01-01 00:00", sub: "data_interval_start = logical date", tone: "definition" },
              { id: "e", label: "2024-01-02 00:00", sub: "data_interval_end (excluded)" },
              { id: "r", label: "run starts", sub: "ds = 2024-01-01", tone: "result" },
            ],
            edges: [
              { from: "s", to: "e", label: "data interval [start, end)" },
              { from: "e", to: "r", label: "interval closed" },
            ],
            caption: "Same run, two different times: **labelled** 2024-01-01, **executed** on 2024-01-02.",
          },
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: deterministic incremental loads",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Filter on \"now\"", tone: "warning", blocks: [{ type: "prose", md: "The rows a run reads depend on **when** it happens to execute. Reruns and backfills read different rows." }] },
          right: { title: "Filter on the data interval", tone: "result", blocks: [{ type: "prose", md: "Every run, **rerun and backfill** reads exactly its own slice: **deterministic**." }] },
          verdict: "Incremental loads should filter on the data interval, not on \"now\".",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: from start_date to a created run",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How the scheduler turns a schedule into DAG runs",
            desc: "Intervals are aligned from start_date using the schedule. When data_interval_end passes, the scheduler creates the run. catchup decides whether missed intervals are created too. max_active_runs limits how many runs of one DAG execute at once.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "align", label: "align intervals", sub: "from start_date + schedule", tone: "definition" },
              { id: "end", label: "data_interval_end passes" },
              { id: "create", label: "scheduler creates the run", tone: "result" },
              { id: "cu", label: "missed intervals?", shape: "diamond" },
              { id: "latest", label: "only the latest interval" },
              { id: "mar", label: "max_active_runs", sub: "limits concurrent runs", tone: "advanced" },
            ],
            edges: [
              { from: "align", to: "end" },
              { from: "end", to: "create" },
              { from: "align", to: "cu", label: "DAG turned on late" },
              { from: "cu", to: "create", label: "catchup=True: create them" },
              { from: "cu", to: "latest", label: "catchup=False: skip the rest" },
              { from: "latest", to: "create" },
              { from: "create", to: "mar", label: "then run, at most N at once" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "Dataset (data-aware) scheduling",
            desc: "A producer task declares outlets=[orders]. When it succeeds, the Dataset s3://lake/orders/ is marked updated. The scheduler sees the update and triggers the consumer DAG, whose schedule is [orders].",
            provenance: "conceptual",
            lanes: [
              { id: "prod", label: "producer task" },
              { id: "ds", label: "Dataset orders" },
              { id: "sch", label: "scheduler" },
              { id: "cons", label: "DAG consumer" },
            ],
            nodes: [
              { id: "prod", label: "producer task", sub: "outlets=[orders]", lane: "prod", shape: "actor" },
              { id: "ds", label: "Dataset orders", sub: "s3://lake/orders/", lane: "ds", shape: "db" },
              { id: "sch", label: "scheduler", lane: "sch", shape: "service" },
              { id: "cons", label: "DAG consumer", sub: "schedule=[orders]", lane: "cons" },
            ],
            edges: [
              { id: "m1", from: "prod", to: "ds", label: "task succeeds: dataset updated", kind: "message" },
              { id: "m2", from: "ds", to: "sch", label: "update event", kind: "async" },
              { id: "m3", from: "sch", to: "cons", label: "create a DAG run", kind: "message", tone: "result" },
            ],
          },
        },
        { type: "margin", tone: "advanced", md: "Dataset schedules: **Airflow 2.4+**. In **Airflow 3** Datasets are renamed **Assets**." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: five ways to say when",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from datetime import datetime, timedelta\nimport pendulum\nfrom airflow import DAG\nfrom airflow.datasets import Dataset\n\nwith DAG(\"hourly\", start_date=datetime(2024, 1, 1), schedule=\"@hourly\", catchup=False): ...\nwith DAG(\"weekdays_6am\", start_date=pendulum.datetime(2024, 1, 1, tz=\"Europe/London\"),\n         schedule=\"0 6 * * 1-5\", catchup=False): ...\nwith DAG(\"every_4h\", start_date=datetime(2024, 1, 1), schedule=timedelta(hours=4), catchup=False): ...\nwith DAG(\"manual_only\", start_date=datetime(2024, 1, 1), schedule=None): ...\n\norders = Dataset(\"s3://lake/orders/\")\nwith DAG(\"consumer\", start_date=datetime(2024, 1, 1), schedule=[orders], catchup=False): ...",
          annotations: [
            { line: 6, note: "Preset: every hour." },
            { line: 7, note: "Timezone-aware start with `pendulum`.", tone: "definition" },
            { line: 8, note: "Cron: 06:00, Monday to Friday." },
            { line: 9, note: "`timedelta`: every 4 hours." },
            { line: 10, note: "`None`: manual or API-triggered only." },
            { line: 13, note: "Runs when the `orders` Dataset is updated.", tone: "result" },
          ],
        },
        {
          type: "comparison",
          title: "The schedule kinds side by side",
          columns: [{ title: "Value" }, { title: "Runs" }],
          rows: [
            { label: "Preset", cells: ["`\"@hourly\"`, `\"@daily\"`", "fixed wall-clock periods"] },
            { label: "Cron", cells: ["`\"0 6 * * 1-5\"`", "aligned to wall-clock times"] },
            { label: "timedelta", cells: ["`timedelta(hours=4)`", "fixed duration from the previous interval"] },
            { label: "Datasets", cells: ["`[orders]`", "when producers update them"] },
            { label: "None", cells: ["`None`", "only manual or API-triggered"] },
          ],
          note: "A **Timetable** is also accepted for custom rules.",
        },
        {
          type: "code", lang: "sql",
          code: "SELECT *\nFROM orders\nWHERE updated_at >= '{{ data_interval_start }}'\n  AND updated_at <  '{{ data_interval_end }}';",
          caption: "Templated interval in SQL: each run reads exactly its own slice.",
          annotations: [
            { line: 3, note: "`>=` start: included." },
            { line: 4, note: "`<` end: excluded, so adjacent runs never overlap.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: when daily runs fire and what they cover",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Three daily intervals from 2024-01-01",
            lang: "python",
            code: "from datetime import datetime, timedelta\n\nstart = datetime(2024, 1, 1)\nstep = timedelta(days=1)\nfor i in range(3):\n    s = start + i * step\n    e = s + step\n    print(f\"logical_date={s.date()} interval=[{s:%Y-%m-%d}, {e:%Y-%m-%d}) runs_after={e:%Y-%m-%d %H:%M}\")",
            run: "cpython",
            output: { kind: "text", text: "logical_date=2024-01-01 interval=[2024-01-01, 2024-01-02) runs_after=2024-01-02 00:00\nlogical_date=2024-01-02 interval=[2024-01-02, 2024-01-03) runs_after=2024-01-03 00:00\nlogical_date=2024-01-03 interval=[2024-01-03, 2024-01-04) runs_after=2024-01-04 00:00" },
            walkthrough: [
              { lines: [3, 4], md: "`start_date` and a one-day step, like `@daily`." },
              { lines: [6, 7], md: "Interval *i* starts at `start + i*step` and ends one step later." },
              { lines: [8, 8], md: "The logical date is the **start**; the run fires **after the end**." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Each run fires when its own interval closes",
            desc: "Interval 1 is 2024-01-01 to 2024-01-02 with logical date 2024-01-01; its run fires after 2024-01-02 00:00. Interval 2 is 2024-01-02 to 2024-01-03; its run fires after 2024-01-03 00:00. Interval 3 is 2024-01-03 to 2024-01-04; its run fires after 2024-01-04 00:00.",
            provenance: "conceptual",
            nodes: [
              { id: "d1", label: "01-02 00:00", sub: "run ds=2024-01-01 fires" },
              { id: "d2", label: "01-03 00:00", sub: "run ds=2024-01-02 fires" },
              { id: "d3", label: "01-04 00:00", sub: "run ds=2024-01-03 fires", tone: "result" },
            ],
            edges: [
              { from: "d1", to: "d2", label: "interval [01-02, 01-03)" },
              { from: "d2", to: "d3", label: "interval [01-03, 01-04)" },
            ],
            caption: "Values from the executed example above. The run labelled with a date always fires one day later.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: interval closes, then the run queries it",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From a closed interval to tasks that query it",
            desc: "The interval 2024-01-01 closes; the scheduler creates the run; the DAG run has ds 2024-01-01; its tasks query that interval.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "interval", label: "interval 2024-01-01 closes", shape: "pill" },
              { id: "scheduler", label: "Scheduler creates run", shape: "service" },
              { id: "run", label: "DAG run", sub: "ds = 2024-01-01", tone: "definition" },
              { id: "query", label: "tasks query that interval", tone: "result" },
            ],
            edges: [
              { from: "interval", to: "scheduler" },
              { from: "scheduler", to: "run" },
              { from: "run", to: "query" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn. The run is **labelled with the interval start** but **executes after the interval ends**.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: now() vs the data interval",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Before: relative to now()",
            tone: "warning",
            blocks: [
              { type: "code", lang: "sql", code: "WHERE updated_at > now() - interval '1 day'" },
              { type: "bullets", style: "cross", items: ["A **late run** misses rows.", "A **rerun** picks up different rows."] },
            ],
          },
          right: {
            title: "After: the run's own slice",
            tone: "result",
            blocks: [
              { type: "code", lang: "sql", code: "WHERE updated_at >= '{{ data_interval_start }}'\n  AND updated_at <  '{{ data_interval_end }}'" },
              { type: "bullets", style: "check", items: ["Each run covers **exactly its own slice**.", "Late runs, reruns, backfills: same rows."] },
            ],
          },
          verdict: "Switching to `data_interval_start` / `data_interval_end` makes every run deterministic.",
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
          left: { title: "Old", tone: "warning", blocks: [{ type: "code", lang: "python", code: "schedule_interval=\"@daily\"" }] },
          right: { title: "New code", tone: "result", blocks: [{ type: "code", lang: "python", code: "schedule=\"@daily\"" }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Expecting the run **for a day** to start **on that day**.",
            "Filtering on `now()` instead of the data interval.",
            "**Naive datetimes** and DST surprises; use `pendulum` with a timezone.",
            "Changing the schedule of a DAG **with history** without considering catchup.",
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
            "**Stagger** many DAGs instead of scheduling all at `0 0 * * *`.",
            "`max_active_runs=1` for DAGs writing to the **same table**.",
            "Prefer **Datasets** over polling sensors between internal DAGs.",
            "`dagrun_timeout` for runs that must not overlap the next interval.",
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
        "What is the logical date?",
        "Why does Airflow run after the interval ends?",
        "What is data-aware scheduling?",
        "Cron vs timedelta schedules?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "A `@daily` run has `ds` = 2024-03-10. When did it start?", md: "Shortly after **2024-03-11 00:00** (in the DAG's timezone)." },
            { title: "What does `schedule=None` mean?", md: "No automatic runs; only manual or API-triggered." },
            { title: "How do you run a DAG at 06:00 on weekdays?", md: "`schedule=\"0 6 * * 1-5\"`." },
            { title: "What is the logical date?", md: "The **start** of the run's data interval. It labels the run; it is **not** the time the run started." },
            { title: "Why does Airflow run after the interval ends?", md: "The data for an interval is only **complete** once the interval is over." },
            { title: "What is data-aware scheduling?", md: "Scheduling a DAG on **Datasets**: it runs when producer tasks (with `outlets=[dataset]`) update them, instead of on a time schedule." },
          ],
        },
        {
          type: "comparison",
          title: "Cron vs timedelta schedules",
          columns: [{ title: "Cron" }, { title: "timedelta" }],
          rows: [{ label: "Repeats", cells: ["aligned to **wall-clock** times", "a **fixed duration** from the previous interval"] }],
        },
      ],
    },
  ],
  takeaways: [
    "`schedule=` preset, cron, timedelta, Datasets or None.",
    "Run for an interval starts after it ends.",
    "Logical date = `data_interval_start` = `{{ ds }}`.",
    "Query by interval, not `now()`.",
    "`catchup`, `max_active_runs` control run creation.",
    "Use timezone-aware start dates.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the flow diagram in section 6 with the same four nodes." }],
});
