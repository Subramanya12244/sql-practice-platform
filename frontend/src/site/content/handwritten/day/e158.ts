import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e158.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "from datetime import datetime\nfrom airflow import DAG\nfrom airflow.operators.bash import BashOperator\nfrom airflow.operators.empty import EmptyOperator\nfrom airflow.operators.python import PythonOperator\n\n\ndef load_orders(ds, **context):\n    print(f\"loading {ds}\")\n\n\nwith DAG(\n    dag_id=\"orders_daily\",\n    start_date=datetime(2025, 1, 1),\n    schedule=\"@daily\",\n    catchup=True,\n    max_active_runs=1,\n) as dag:\n    start = EmptyOperator(task_id=\"start\")\n    extract = BashOperator(task_id=\"extract\", bash_command=\"echo extracting {{ ds }}\")\n    load = PythonOperator(task_id=\"load\", python_callable=load_orders)\n    start >> extract >> load",
  /* 1 */ "from datetime import datetime, timedelta\n\n\ndef next_boundary(moment, schedule):\n    if schedule == \"@hourly\":\n        return moment.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)\n    midnight = moment.replace(hour=0, minute=0, second=0, microsecond=0)\n    if schedule == \"@daily\":\n        return midnight + timedelta(days=1)\n    if schedule == \"@weekly\":\n        return midnight + timedelta(days=7 - (midnight.weekday() + 1) % 7)\n    if schedule == \"@monthly\":\n        return (midnight.replace(day=1) + timedelta(days=32)).replace(day=1)\n    raise ValueError(f\"unsupported schedule {schedule!r}\")\n\n\ndef intervals(start_date, schedule, now):\n    begin = next_boundary(start_date - timedelta(microseconds=1), schedule)\n    result = []\n    while True:\n        end = next_boundary(begin, schedule)\n        if end > now:\n            return result\n        result.append((begin, end))\n        begin = end\n\n\ndef planned_runs(start_date, schedule, now, catchup):\n    found = intervals(start_date, schedule, now)\n    return found if catchup else found[-1:]\n\n\ndef show(runs):\n    for begin, end in runs:\n        print(begin.strftime(\"%Y-%m-%d\"), \"ran after\", end.strftime(\"%Y-%m-%d %H:%M\"))\n\n\nnow = datetime(2025, 1, 4, 6, 0)\nprint(\"catchup=True\")\nshow(planned_runs(datetime(2025, 1, 1), \"@daily\", now, True))\nprint(\"catchup=False\")\nshow(planned_runs(datetime(2025, 1, 1), \"@daily\", now, False))",
  /* 2 */ "catchup=True\n2025-01-01 ran after 2025-01-02 00:00\n2025-01-02 ran after 2025-01-03 00:00\n2025-01-03 ran after 2025-01-04 00:00\ncatchup=False\n2025-01-03 ran after 2025-01-04 00:00",
  /* 3 */ "from datetime import datetime, timedelta\n\n\ndef next_boundary(moment, schedule):\n    if schedule == \"@hourly\":\n        return moment.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)\n    midnight = moment.replace(hour=0, minute=0, second=0, microsecond=0)\n    if schedule == \"@daily\":\n        return midnight + timedelta(days=1)\n    if schedule == \"@weekly\":\n        return midnight + timedelta(days=7 - (midnight.weekday() + 1) % 7)\n    if schedule == \"@monthly\":\n        return (midnight.replace(day=1) + timedelta(days=32)).replace(day=1)\n    raise ValueError(f\"unsupported schedule {schedule!r}\")\n\n\ndef intervals(start_date, schedule, now):\n    begin = next_boundary(start_date - timedelta(microseconds=1), schedule)\n    result = []\n    while True:\n        end = next_boundary(begin, schedule)\n        if end > now:\n            return result\n        result.append((begin, end))\n        begin = end\n\n\ndef planned_runs(start_date, schedule, now, catchup):\n    found = intervals(start_date, schedule, now)\n    return found if catchup else found[-1:]\n\n\nstart = datetime(2025, 1, 1)\nnow = datetime(2025, 1, 1, 23, 0)\nprint(len(intervals(start, \"@daily\", now)))\nprint(len(intervals(start, \"@hourly\", now)))\nprint(len(intervals(start, \"@daily\", datetime(2025, 1, 2, 0, 0))))",
  /* 4 */ "0\n23\n1",
  /* 5 */ "from datetime import datetime, timedelta\n\n\ndef next_boundary(moment, schedule):\n    if schedule == \"@hourly\":\n        return moment.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)\n    midnight = moment.replace(hour=0, minute=0, second=0, microsecond=0)\n    if schedule == \"@daily\":\n        return midnight + timedelta(days=1)\n    if schedule == \"@weekly\":\n        return midnight + timedelta(days=7 - (midnight.weekday() + 1) % 7)\n    if schedule == \"@monthly\":\n        return (midnight.replace(day=1) + timedelta(days=32)).replace(day=1)\n    raise ValueError(f\"unsupported schedule {schedule!r}\")\n\n\ndef intervals(start_date, schedule, now):\n    begin = next_boundary(start_date - timedelta(microseconds=1), schedule)\n    result = []\n    while True:\n        end = next_boundary(begin, schedule)\n        if end > now:\n            return result\n        result.append((begin, end))\n        begin = end\n\n\ndef planned_runs(start_date, schedule, now, catchup):\n    found = intervals(start_date, schedule, now)\n    return found if catchup else found[-1:]\n\n\ndef starts(start, schedule, now):\n    return [begin.strftime(\"%Y-%m-%d\") for begin, end in intervals(start, schedule, now)]\n\n\nprint(starts(datetime(2025, 1, 1), \"@weekly\", datetime(2025, 1, 20)))\nprint(starts(datetime(2025, 1, 15), \"@monthly\", datetime(2025, 5, 2)))\nprint(len(intervals(datetime(2025, 1, 1), \"@weekly\", datetime(2025, 3, 1))))",
  /* 6 */ "['2025-01-05', '2025-01-12']\n['2025-02-01', '2025-03-01', '2025-04-01']\n7",
  /* 7 */ "from datetime import datetime, timedelta\n\n\ndef next_boundary(moment, schedule):\n    if schedule == \"@hourly\":\n        return moment.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)\n    midnight = moment.replace(hour=0, minute=0, second=0, microsecond=0)\n    if schedule == \"@daily\":\n        return midnight + timedelta(days=1)\n    if schedule == \"@weekly\":\n        return midnight + timedelta(days=7 - (midnight.weekday() + 1) % 7)\n    if schedule == \"@monthly\":\n        return (midnight.replace(day=1) + timedelta(days=32)).replace(day=1)\n    raise ValueError(f\"unsupported schedule {schedule!r}\")\n\n\ndef intervals(start_date, schedule, now):\n    begin = next_boundary(start_date - timedelta(microseconds=1), schedule)\n    result = []\n    while True:\n        end = next_boundary(begin, schedule)\n        if end > now:\n            return result\n        result.append((begin, end))\n        begin = end\n\n\ndef planned_runs(start_date, schedule, now, catchup):\n    found = intervals(start_date, schedule, now)\n    return found if catchup else found[-1:]\n\nclass Operator:\n    def __init__(self, task_id):\n        self.task_id = task_id\n\n    def execute(self, context):\n        raise NotImplementedError\n\n\nclass EmptyOperator(Operator):\n    def execute(self, context):\n        return None\n\n\nclass PythonOperator(Operator):\n    def __init__(self, task_id, python_callable, op_kwargs=None):\n        super().__init__(task_id)\n        self.python_callable = python_callable\n        self.op_kwargs = op_kwargs or {}\n\n    def execute(self, context):\n        return self.python_callable(**self.op_kwargs)\n\n\nclass BashOperator(Operator):\n    def __init__(self, task_id, bash_command):\n        super().__init__(task_id)\n        self.bash_command = bash_command\n\n    def execute(self, context):\n        text = self.bash_command\n        for key, value in context.items():\n            text = text.replace(\"{{ \" + key + \" }}\", value)\n        return text\n\n\ndef load_orders(ds):\n    return f\"loading {ds}\"\n\n\ntasks = [\n    EmptyOperator(\"start\"),\n    BashOperator(\"extract\", \"echo extracting {{ ds }}\"),\n    PythonOperator(\"load\", load_orders, {\"ds\": \"2025-01-01\"}),\n]\nfor begin, end in planned_runs(datetime(2025, 1, 1), \"@daily\", datetime(2025, 1, 3), True):\n    context = {\"ds\": begin.strftime(\"%Y-%m-%d\")}\n    print(context[\"ds\"], [task.execute(context) for task in tasks])",
  /* 8 */ "2025-01-01 [None, 'echo extracting 2025-01-01', 'loading 2025-01-01']\n2025-01-02 [None, 'echo extracting 2025-01-02', 'loading 2025-01-01']",
];

const EX_REV = "from datetime import datetime, timedelta\n\nstart, now = datetime(2025, 3, 10), datetime(2025, 3, 14, 9, 0)\ndates = []\nbegin = start\nwhile begin + timedelta(days=1) <= now:\n    dates.append(begin.strftime(\"%Y-%m-%d\"))\n    begin += timedelta(days=1)\nprint(\"catchup=True \", dates)\nprint(\"catchup=False\", dates[-1:])";

/** Handwritten counterpart of content/daily/days/e158.md (Daily engineer path, day 158). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e158",
  sourceHash: "5f1ac8240a91",
  title: "Day 158: Airflow operators and schedules",
  summary: "Operators as task templates (Bash, Python, Empty, provider SQL operators, sensors), Jinja templating with {{ ds }}, schedules as presets, cron strings, time deltas or None, the data interval each run covers and why the first run starts only after the first interval ends, and how start_date and catchup decide which runs exist; checked with a pure-Python model of the schedule.",
  author: "TE08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTE08", notes: [
    "Content: passed (HTE08, 2026-12-23). sourceHash matches (gate); read side by side with daily/days/e158.md in full; all 9 source fences verbatim (script); 4 python run blocks re-run with .venv-daily -I (all match); revision check re-run (match); weekly (5 and 12 Jan, 7 by 1 March) and monthly (1 Feb, 1 Mar, 1 Apr) arithmetic re-derived; 'Lines 1 to 30 repeat' captions verified; dataframe highlight cell [1, 2] (0-based) is the second run's hard-coded load; annotations and walkthrough lines checked line by line.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (6 drawn); PDF JSON 16 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; DOM JSON qa/tn/daily-engineer-08-visual-{desktop,mobile}.json at 1280 and 390 px, light and dark: 200, overflow 0, switcher 1, 7 SVGs none empty/clipped/overlapping, no heading skips, no contrast flags, 0 console errors. Diagram specs read for edge direction and labels. Limitation: no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Choose an operator (`BashOperator`, `PythonOperator`, `EmptyOperator`, a provider SQL operator) and say what each does.",
          "Write a schedule as a **preset**, a **cron string** or a **time delta**; explain the **data interval** each run covers.",
          "Explain why the **first run starts after the first interval has ended**, and what `start_date` and `catchup` change.",
          "Verify the list of runs for a schedule, start date and current time with a pure-Python model.",
        ] },
      ],
    },
    {
      id: "operators",
      heading: "Operators",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Operators"],
      blocks: [
        { type: "callout", tone: "definition", title: "Operator vs task", md: "An **operator** is the template for a kind of work. A **task** is an operator used inside a DAG with a `task_id` (Day 157)." },
        { type: "comparison", title: "Operators to know", rowHeader: "Operator", columns: [{ title: "Does" }, { title: "Key argument" }], rows: [
          { label: "`BashOperator`", cells: ["runs a shell command", "`bash_command`"] },
          { label: "`PythonOperator`", cells: ["calls a Python function; context values such as `ds` are passed to a function that declares them", "`python_callable`, `op_kwargs`"] },
          { label: "`EmptyOperator`", cells: ["nothing: a start, end or join marker for a readable graph", "`task_id`"] },
          { label: "SQL, storage, service operators", cells: ["run SQL, copy files to cloud storage, call a service; mostly from **provider** packages, e.g. `apache-airflow-providers-common-sql`", "(per operator)"] },
          { label: "Sensors", cells: ["operators that **wait** for something, e.g. a file to appear", "(per sensor)"] },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "lanes",
            title: "Where the work really happens",
            desc: "Choosing an operator means choosing where the work runs. A transformation done inside the Airflow worker uses the worker's memory. An operator that submits SQL to the warehouse lets the warehouse do the work; the worker only sends the statement and waits.",
            provenance: "conceptual",
            direction: "right",
            lanes: [
              { id: "in", label: "work in the worker" },
              { id: "out", label: "work in the warehouse" },
            ],
            nodes: [
              { id: "w1", label: "worker", lane: "in", shape: "service" },
              { id: "m1", label: "transform in memory", sub: "worker's RAM", lane: "in", tone: "warning" },
              { id: "w2", label: "worker", lane: "out", shape: "service" },
              { id: "dw", label: "warehouse runs SQL", sub: "does the work", lane: "out", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "w1", to: "m1", label: "loads data" },
              { from: "w2", to: "dw", label: "submits SQL" },
            ],
          },
        },
        { type: "callout", tone: "result", title: "A good task", md: "Small, repeatable and **idempotent**: running it twice for the same interval gives the same result (the property that made incremental loads safe to rerun in the ETL days)." },
      ],
    },
    {
      id: "templating",
      heading: "Templating",
      kicker: "3",
      covers: ["Templating"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Rendered before the task runs",
            desc: "Templated arguments are rendered with Jinja and the run's context before the task runs. For the run whose logical date is 3 January 2025, ds is 2025-01-03, so echo {{ ds }} becomes echo 2025-01-03.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "t", label: "\"echo {{ ds }}\"", sub: "templated argument", shape: "doc" },
              { id: "c", label: "ds = 2025-01-03", sub: "run's context", tone: "definition" },
              { id: "r", label: "echo 2025-01-03", sub: "what runs", tone: "result" },
            ],
            edges: [
              { from: "t", to: "r", label: "Jinja render" },
              { from: "c", to: "r" },
            ],
          },
        },
        { type: "prose", md: "`ds` is the run's logical date as `YYYY-MM-DD`. One DAG processes **a different day on each run** without any code change, and reruns of old days become possible." },
      ],
    },
    {
      id: "schedules",
      heading: "Schedules",
      kicker: "4",
      covers: ["Schedules"],
      blocks: [
        { type: "comparison", title: "Four ways to write `schedule`", columns: [{ title: "Example" }, { title: "Means" }], rows: [
          { label: "Preset", cells: ["`\"@hourly\"`, `\"@daily\"`, `\"@weekly\"`, `\"@monthly\"`", "weekly = Sunday at midnight; monthly = the first of the month"] },
          { label: "Cron string", cells: ["`\"30 2 * * *\"`", "the five fields from Day 153"] },
          { label: "Time delta", cells: ["`timedelta(hours=6)`", "every six hours"] },
          { label: "`None`", cells: ["`schedule=None`", "only when someone triggers it"] },
        ] },
        { type: "margin", tone: "advanced", md: "Older Airflow 2 versions called it `schedule_interval`; current versions use `schedule`." },
      ],
    },
    {
      id: "data-intervals",
      heading: "Data intervals: why the first run waits",
      kicker: "5",
      layout: "wide",
      covers: ["Data intervals: why the first run waits"],
      blocks: [
        { type: "callout", tone: "definition", title: "Data interval and logical date", md: "Each scheduled run covers an interval with a start and an end. The run is created **after the interval ends**, when that day's data exists completely. Its **logical date** is the interval **start**." },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "@daily, start_date 1 Jan 2025",
            desc: "The first interval runs from 1 January 00:00 to 2 January 00:00. Nothing runs during 1 January: a learner who unpauses at noon on 1 January sees no run. At 2 January 00:00 the interval has ended and the first run starts, with logical date 1 January. The run for 3 January starts shortly after midnight on 4 January.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "s", label: "1 Jan 00:00", sub: "start_date", shape: "pill" },
              { id: "noon", label: "1 Jan 12:00", sub: "unpaused: no run yet", tone: "warning" },
              { id: "r1", label: "2 Jan 00:00", sub: "run, logical date 1 Jan", tone: "result" },
              { id: "r3", label: "4 Jan 00:00", sub: "run, logical date 3 Jan", tone: "result" },
            ],
            edges: [
              { from: "s", to: "noon", label: "interval open" },
              { from: "noon", to: "r1", label: "interval ends" },
              { from: "r1", to: "r3", label: "one run per day" },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "The most misunderstood fact in Airflow", md: "A DAG with `start_date=datetime(2025, 1, 1)` and `@daily` does **not** run on 1 January. Its first run covers 1 to 2 January and begins at the start of 2 January. For cron schedules the first interval begins at the first schedule point **on or after** `start_date`." },
      ],
    },
    {
      id: "catchup",
      heading: "start_date and catchup",
      kicker: "6",
      layout: "wide",
      covers: ["start_date and catchup"],
      blocks: [
        { type: "compare",
          left: { title: "`start_date=datetime.now()`", tone: "warning", blocks: [{ type: "prose", md: "A moving start: the first interval **never completes**, so no run is ever created." }] },
          right: { title: "`start_date=datetime(2025, 1, 1)`", tone: "result", blocks: [{ type: "prose", md: "A fixed date: the earliest moment the DAG may have runs." }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "lanes",
            title: "Missed intervals: catchup on vs off",
            desc: "Start date 1 January, @daily, clock 4 January 06:00. With catchup=True the scheduler creates a run for every finished interval: logical dates 1, 2 and 3 January. This is automatic backfill. With catchup=False it creates only the latest finished interval, 3 January, and carries on from there. The 4 January interval is still open, so neither has a run for it.",
            provenance: "real",
            direction: "right",
            lanes: [
              { id: "on", label: "catchup=True" },
              { id: "off", label: "catchup=False" },
            ],
            nodes: [
              { id: "a1", label: "run 2025-01-01", lane: "on", tone: "result" },
              { id: "a2", label: "run 2025-01-02", lane: "on", tone: "result" },
              { id: "a3", label: "run 2025-01-03", lane: "on", tone: "result" },
              { id: "b1", label: "1 Jan: skipped", lane: "off" },
              { id: "b2", label: "2 Jan: skipped", lane: "off" },
              { id: "b3", label: "run 2025-01-03", lane: "off", tone: "result" },
            ],
            edges: [
              { from: "a1", to: "a2" },
              { from: "a2", to: "a3" },
              { from: "b1", to: "b2", style: "dotted" },
              { from: "b2", to: "b3", style: "dotted" },
            ],
            caption: "Runs as printed by Example 1 (clock 4 January 06:00).",
          },
        },
        { type: "bullets", style: "arrow", items: [
          "`catchup=True` with a start date a year ago: **hundreds of runs** may start at once.",
          "Airflow 2 defaults to `True`; defaults differ between versions and configuration: **always write `catchup`**.",
          "A DAG that loads \"yesterday's file\" needs catchup only if earlier days were never loaded.",
        ] },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "7",
      covers: ["Why it matters"],
      blocks: [
        { type: "bullets", style: "cross", tone: "warning", items: [
          "Loads of the wrong day.",
          "Double loads after a backfill.",
          "DAGs that look dead.",
        ] },
        { type: "prose", md: "All three come from wrong assumptions about intervals. A schedule model you can run turns these questions into **arithmetic**." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: SRC[0], caption: "An Airflow 2.x DAG with three operators and a templated command (shown, not run).", annotations: [
          { line: 8, note: "Declares `ds`, so it receives the date." },
          { line: 14, note: "`start_date` + `schedule` define the intervals." },
          { line: 16, note: "Runs for every missed interval." },
          { line: 17, note: "One active run at a time: a backfill goes day by day." },
          { line: 20, note: "`{{ ds }}` rendered per run." },
        ] },
        { type: "margin", tone: "advanced", md: "Airflow 3 moves the imports: `DAG` from `airflow.sdk`, standard operators from `airflow.providers.standard`. Check your version's docs." },
        { type: "table", columns: ["Item", "Meaning"], rows: [
          ["`schedule=\"@daily\"`", "One run per day, created after the day's interval ends."],
          ["`schedule=\"30 2 * * *\"`", "Cron string."],
          ["`schedule=timedelta(hours=6)`", "Every six hours."],
          ["`schedule=None`", "Only manual or API triggers."],
          ["`start_date`", "Earliest moment for intervals; use a fixed date."],
          ["`catchup`", "Create runs for missed intervals (`True`) or only the latest (`False`)."],
          ["`{{ ds }}`", "Logical date as `YYYY-MM-DD`."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: data intervals for a daily schedule",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Data intervals for a daily schedule"],
      blocks: [
        { type: "code", lang: "python", code: SRC[1], caption: "Example 1: interval boundaries with plain `datetime` (Airflow uses UTC by default; the model uses naive dates). Clock: 4 January 2025, 06:00.", annotations: [
          { line: 4, note: "The next boundary strictly after `moment`." },
          { line: 11, note: "Days to the next Sunday." },
          { line: 13, note: "+32 days always lands in the next month; then day 1." },
          { line: 18, note: "First boundary on or after `start_date`." },
          { line: 22, note: "Interval still open: stop, no run." },
          { line: 30, note: "`catchup=False`: only the latest finished interval." },
        ] },
        { type: "code", lang: "text", code: SRC[2], caption: "Output shown in the lesson (it matched one CPython run)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: no run until the first interval ends",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: No run until the first interval ends"],
      blocks: [
        { type: "code", lang: "python", code: SRC[3], caption: "Example 2: switched on at 23:00 on its own start date. Lines 1 to 30 repeat Example 1's model.", annotations: [
          { line: 35, note: "Daily: the first interval ends 2 Jan 00:00." },
          { line: 36, note: "Hourly: 23 finished hours by 23:00." },
          { line: 37, note: "Clock exactly at the interval end: one run." },
        ] },
        { type: "code", lang: "text", code: SRC[4], caption: "Output shown in the lesson (it matched one CPython run): the arithmetic behind \"my DAG did not run today\"." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: weekly and monthly schedules",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Weekly and monthly schedules"],
      blocks: [
        { type: "code", lang: "python", code: SRC[5], caption: "Example 3: a start date off a boundary moves the first interval to the next boundary. Lines 1 to 30 repeat the model.", annotations: [
          { line: 33, note: "Logical dates of the finished intervals." },
          { line: 37, note: "Weekly from Wednesday 1 Jan, clock 20 Jan." },
          { line: 38, note: "Monthly from 15 Jan, clock 2 May." },
          { line: 39, note: "Finished weekly intervals by 1 March." },
        ] },
        { type: "code", lang: "text", code: SRC[6], caption: "Output shown in the lesson (it matched one CPython run)." },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "@weekly from Wednesday 1 Jan",
            desc: "1 January 2025 is a Wednesday, so the first weekly interval starts on Sunday 5 January. Intervals starting 5 and 12 January have ended by 20 January. The interval starting 19 January ends on 26 January and is still open on the 20th, so it has no run.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "s", label: "Wed 1 Jan", sub: "start_date", shape: "pill" },
              { id: "w1", label: "Sun 5 Jan", sub: "run (ended 12th)", tone: "result" },
              { id: "w2", label: "Sun 12 Jan", sub: "run (ended 19th)", tone: "result" },
              { id: "w3", label: "Sun 19 Jan", sub: "open on 20th: no run", tone: "warning" },
            ],
            edges: [
              { from: "s", to: "w1", label: "next boundary" },
              { from: "w1", to: "w2", label: "7 days" },
              { from: "w2", to: "w3", label: "7 days" },
            ],
            caption: "Monthly from 15 January works the same way: first interval 1 February; by 2 May, 1 Feb, 1 Mar and 1 Apr have ended.",
          },
        },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: operators and templating across runs",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: Operators and templating across runs"],
      blocks: [
        { type: "code", lang: "python", code: SRC[7], caption: "Example 4: stand-ins for three operators. `BashOperator` returns its rendered command instead of running a shell (no shell in the browser, no Airflow here). Lines 1 to 30 repeat the model.", annotations: [
          { line: 42, note: "Empty: returns nothing." },
          { line: 52, note: "Calls the function with **fixed** `op_kwargs`." },
          { line: 63, note: "Templating: replace `{{ ds }}` with the run's value." },
          { line: 74, note: "The bug: `ds` hard-coded to 2025-01-01." },
          { line: 77, note: "Each run's own context." },
        ] },
        { type: "code", lang: "text", code: SRC[8], caption: "Output shown in the lesson (it matched one CPython run)." },
        {
          type: "dataframe",
          name: "results per run",
          columns: ["start", "extract", "load"],
          index: ["2025-01-01", "2025-01-02"],
          rows: [["None", "echo extracting 2025-01-01", "loading 2025-01-01"], ["None", "echo extracting 2025-01-02", "loading 2025-01-01"]],
          highlight: { cells: [[1, 2]], tone: "warning" },
          caption: "From the printed output: the templated command follows each run's date; the hard-coded `load` reprocesses 1 January on every run. In Airflow, let the context pass `ds` to a function that declares it.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Schedules at work", columns: [{ title: "Setup" }, { title: "Example" }], rows: [
          { label: "Nightly warehouse load", cells: ["`@daily`, `catchup=False`, `{{ ds }}` in its SQL: each run loads exactly its interval's day", "1, 4"] },
          { label: "Six-month backfill", cells: ["`catchup=True` with `max_active_runs=1`; the model counts the runs first", "1, 3"] },
          { label: "\"Why has the new DAG not run today?\"", cells: ["check the data interval: the first run starts after the first interval ends", "2"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Mistake (symptom)", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Expecting a run at the start date (nothing on day one).",
            "`datetime.now()` as `start_date` (never a run).",
            "Catchup on with an old start date (hundreds of runs at once).",
            "Date hard-coded in a task (every run loads the same day).",
          ] }] },
          right: { title: "Fix", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Wait for the first interval to end.",
            "A fixed date.",
            "`catchup=False`, or limit `max_active_runs`.",
            "`{{ ds }}`.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "`@daily`", md: "the run for logical date D starts at D+1 00:00" },
          { term: "`catchup=False`", md: "keeps only the latest interval" },
          { term: "`{{ ds }}`", md: "the logical date as `YYYY-MM-DD`" },
          { term: "Operators", md: "task templates: Bash, Python, Empty, SQL and sensors from providers" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 159 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "By hand", md: "On a later day, without the lesson: logical dates of an `@daily` DAG, `start_date` 10 March 2025, `catchup=True`, clock 14 March 2025 09:00." },
          { title: "Repeat", md: "With `catchup=False`." },
          { title: "Check", md: "Four dates (10, 11, 12, 13 March), then only 13 March.", tone: "result" },
        ] },
        {
          type: "example",
          example: {
            title: "Check your list with a few lines",
            lang: "python",
            code: EX_REV,
            run: "cpython",
            output: { kind: "text", text: "catchup=True  ['2025-03-10', '2025-03-11', '2025-03-12', '2025-03-13']\ncatchup=False ['2025-03-13']" },
            walkthrough: [
              { lines: [3, 3], md: "Start at midnight, which is already a daily boundary." },
              { lines: [6, 8], md: "Keep an interval only if it has **ended** by the clock." },
              { lines: [9, 10], md: "Catchup keeps all; without it, only the latest." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 159 (dependencies and XComs)", md: "In `start >> extract >> load`, think of one value `extract` could hand to `load`." },
      ],
    },
  ],
  takeaways: [
    "An operator is a task template: Bash, Python, Empty, and SQL or sensor operators from providers.",
    "A run covers one data interval and starts after it ends; the logical date is the interval start.",
    "`start_date` is a fixed date; `catchup=True` creates every missed run, `catchup=False` only the latest.",
    "Template with `{{ ds }}` so the same code processes each run's own day.",
    "Write `schedule` and `catchup` explicitly; defaults differ between versions.",
  ],
});
