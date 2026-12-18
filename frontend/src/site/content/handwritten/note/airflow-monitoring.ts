import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-monitoring.md (/notes/airflow-monitoring). Converter D3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-monitoring",
  sourceHash: "e5ab36379fd4",
  title: "Monitoring Airflow: pipelines and the platform",
  summary: "Monitoring Airflow means watching pipelines (failures, lateness, freshness) through the UI, logs, callbacks and 2.x SLAs, and watching the platform (scheduler heartbeat, parse time, queues, pools) through StatsD/OpenTelemetry metrics and the /health endpoint.",
  author: "D3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. cpython output re-run and real; SLA timeline (interval end + 7h) follows source :142 and is conceptual; /health, heartbeats, StatsD/OTel, callbacks match. Optional: the architecture edge webserver -> probe (:209) copies the source Mermaid; the request goes probe -> webserver (the sequence diagram at :72 shows it correctly).", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 8 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-A sequence actor headers (Schedule/r, Metadat/a DB, Webserv/er)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: two things to watch",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "warning", title: "Why", md: "An orchestrator that **fails quietly** is dangerous. A run that succeeds **three hours late** can be as bad as a failure." },
        {
          type: "comparison",
          title: "Pipelines vs platform",
          columns: [{ title: "Pipelines" }, { title: "Platform" }],
          rows: [
            { label: "Question", cells: ["did today's data arrive **on time**?", "is the **scheduler alive**?"] },
            { label: "Signals", cells: ["task failures, lateness, freshness", "heartbeat, parse time, queues, pools"] },
            { label: "Alert from", cells: ["callbacks and SLAs", "metrics and health checks"] },
          ],
          note: "Platform metrics catch **scheduler stalls** before every DAG goes late.",
        },
        {
          type: "glossary",
          items: [
            { term: "UI", md: "Grid, Graph, Gantt and task duration views, plus task logs." },
            { term: "Callbacks / notifiers", md: "Failure, retry and success hooks." },
            { term: "SLAs (2.x)", tone: "warning", md: "`sla=timedelta(...)` on tasks; misses are recorded and `sla_miss_callback` runs. **Removed in Airflow 3.**" },
            { term: "Metrics", tone: "definition", md: "StatsD or OpenTelemetry: scheduler heartbeat, task durations, pool usage, DAG parse time." },
            { term: "Health endpoint", tone: "result", md: "`/health` on the webserver: metadata DB and scheduler heartbeat status." },
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: logs, heartbeats, SLA checks, metrics",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "How a stale scheduler heartbeat becomes an alert",
            desc: "The scheduler emits heartbeats recorded in the metadata DB. An uptime probe calls /health on the webserver, which checks metadata DB reachability and the latest scheduler heartbeat. A fresh heartbeat reports healthy; a stale one marks the scheduler unhealthy, and the probe alerts.",
            provenance: "conceptual",
            lanes: [
              { id: "sch", label: "Scheduler" },
              { id: "db", label: "Metadata DB" },
              { id: "web", label: "Webserver /health" },
              { id: "probe", label: "Uptime probe" },
            ],
            nodes: [
              { id: "sch", label: "Scheduler", lane: "sch", shape: "service" },
              { id: "db", label: "Metadata DB", lane: "db", shape: "db" },
              { id: "web", label: "Webserver /health", lane: "web", shape: "service" },
              { id: "probe", label: "Uptime probe", lane: "probe", shape: "actor" },
            ],
            edges: [
              { id: "h1", from: "sch", to: "db", label: "heartbeat (repeats)", kind: "message" },
              { id: "h2", from: "probe", to: "web", label: "GET /health", kind: "message" },
              { id: "h3", from: "web", to: "db", label: "DB reachable? latest heartbeat?", kind: "message" },
              { id: "h4", from: "db", to: "web", label: "heartbeat timestamp", kind: "return" },
              { id: "h5", from: "web", to: "probe", label: "healthy, or unhealthy if stale", kind: "return", tone: "warning" },
            ],
          },
        },
        {
          type: "steps",
          items: [
            { title: "Logs", md: "Workers write logs **per task try**: local, or remote to S3/GCS/Elasticsearch." },
            { title: "Heartbeats", md: "The scheduler emits heartbeats; `/health` marks it unhealthy if stale." },
            { title: "SLA checks", md: "Compare task completion with **logical-date-based** deadlines." },
            { title: "Metrics", md: "StatsD/OTel, on to Prometheus, Datadog or similar." },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: metrics, remote logs, health checks, SLA",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "export AIRFLOW__METRICS__STATSD_ON=True\nexport AIRFLOW__METRICS__STATSD_HOST=statsd.internal\nexport AIRFLOW__METRICS__STATSD_PORT=8125\nexport AIRFLOW__LOGGING__REMOTE_LOGGING=True\nexport AIRFLOW__LOGGING__REMOTE_BASE_LOG_FOLDER=s3://airflow-logs\nexport AIRFLOW__LOGGING__REMOTE_LOG_CONN_ID=aws_default\n\ncurl -s http://airflow-web:8080/health\nairflow jobs check --job-type SchedulerJob --local\nairflow dags list-import-errors",
          annotations: [
            { line: 1, note: "Emit StatsD metrics to `statsd.internal:8125`.", tone: "definition" },
            { line: 4, note: "Remote logs: survive ephemeral workers." },
            { line: 6, note: "A Connection supplies the S3 credentials." },
            { line: 8, note: "Health endpoint: DB + scheduler heartbeat.", tone: "result" },
            { line: 9, note: "Is a scheduler job alive on this host?" },
            { line: 10, note: "DAG files that failed to parse." },
          ],
        },
        {
          type: "code", lang: "python",
          code: "from datetime import datetime, timedelta\nfrom airflow import DAG\nfrom airflow.operators.bash import BashOperator\n\ndef sla_missed(dag, task_list, blocking_task_list, slas, blocking_tis):\n    send_slack(f\"SLA missed in {dag.dag_id}: {task_list}\")   # your notifier\n\nwith DAG(\"daily_sales\", start_date=datetime(2024, 1, 1), schedule=\"@daily\",\n         catchup=False, sla_miss_callback=sla_missed):\n    BashOperator(task_id=\"publish\", bash_command=\"python /jobs/publish.py {{ ds }}\",\n                 sla=timedelta(hours=7))",
          caption: "SLA and callbacks (Airflow 2.x only).",
          annotations: [
            { line: 5, note: "The SLA-miss callback signature." },
            { line: 9, note: "DAG-level `sla_miss_callback`." },
            { line: 11, note: "`publish` should finish within 7 hours.", tone: "warning" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "SLA on publish: deadline counted from the end of the interval",
            desc: "For the run with logical date 2024-01-01 the data interval ends 2024-01-02 00:00. With sla=timedelta(hours=7) the deadline is 2024-01-02 07:00. If publish has not finished by then, an SLA miss is recorded and sla_miss_callback runs; the task is not stopped.",
            provenance: "conceptual",
            nodes: [
              { id: "s", label: "2024-01-01 00:00", sub: "interval starts (logical date)" },
              { id: "e", label: "2024-01-02 00:00", sub: "interval ends", tone: "definition" },
              { id: "d", label: "2024-01-02 07:00", sub: "deadline: sla=7h", tone: "warning" },
              { id: "m", label: "SLA miss recorded", sub: "sla_miss_callback; task keeps running", tone: "warning" },
            ],
            edges: [
              { from: "s", to: "e", label: "data interval" },
              { from: "e", to: "d", label: "+ sla" },
              { from: "d", to: "m", label: "publish not done" },
            ],
            caption: "Dates illustrate the rule from the interview answer below; SLAs are best-effort.",
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: flag runs that are unusually slow",
      kicker: "4",
      layout: "two-col",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Duration above mean + 3 standard deviations",
            lang: "python",
            code: "from statistics import mean, pstdev\n\ndurations = {\"2024-03-01\": 610, \"2024-03-02\": 590, \"2024-03-03\": 640, \"2024-03-04\": 1820}\nhistory = list(durations.values())[:-1]\nlimit = mean(history) + 3 * pstdev(history)\nfor ds, secs in durations.items():\n    flag = \"SLOW\" if secs > limit else \"ok\"\n    print(ds, secs, flag)",
            run: "cpython",
            output: { kind: "text", text: "2024-03-01 610 ok\n2024-03-02 590 ok\n2024-03-03 640 ok\n2024-03-04 1820 SLOW" },
            walkthrough: [
              { lines: [3, 3], md: "Run duration in seconds per logical date." },
              { lines: [4, 5], md: "Baseline from the earlier runs only: `mean + 3 * pstdev`." },
              { lines: [6, 8], md: "Anything above the limit is flagged." },
            ],
          },
        },
        {
          type: "dataframe",
          name: "durations",
          columns: ["ds", "secs", "flag"],
          index: [0, 1, 2, 3],
          rows: [["2024-03-01", 610, "ok"], ["2024-03-02", 590, "ok"], ["2024-03-03", 640, "ok"], ["2024-03-04", 1820, "SLOW"]],
          highlight: { rows: [3], tone: "warning" },
          caption: "The executed output as a table: 2024-03-04 took about three times the usual 600 s.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: where each alert comes from",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Metrics, logs, health probes and callbacks",
            desc: "The scheduler and workers send metrics to StatsD or OTel, which feeds dashboards and alerts. Workers write remote logs. An uptime probe checks the webserver /health endpoint. Failure callbacks post to Slack or PagerDuty. Pipeline alerts come from callbacks and SLAs; platform alerts come from metrics and health checks.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "plat", label: "platform alerts", tone: "definition" },
              { id: "pipe", label: "pipeline alerts", tone: "warning" },
            ],
            nodes: [
              { id: "scheduler", label: "Scheduler", shape: "service" },
              { id: "workers", label: "Workers", shape: "service" },
              { id: "statsd", label: "StatsD / OTel", group: "plat", shape: "queue" },
              { id: "dashboards", label: "Dashboards and alerts", group: "plat", tone: "result" },
              { id: "logs", label: "Remote logs", shape: "db" },
              { id: "webserver", label: "Webserver /health", group: "plat", shape: "service" },
              { id: "probe", label: "Uptime probe", group: "plat", shape: "actor" },
              { id: "callbacks", label: "Failure callbacks", group: "pipe", shape: "note" },
              { id: "chat", label: "Slack / PagerDuty", group: "pipe", tone: "warning" },
            ],
            edges: [
              { from: "scheduler", to: "statsd" },
              { from: "workers", to: "statsd" },
              { from: "workers", to: "logs" },
              { from: "statsd", to: "dashboards" },
              { from: "webserver", to: "probe" },
              { from: "callbacks", to: "chat" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: the scheduler died quietly",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "What they had: failure callbacks",
            tone: "warning",
            blocks: [{ type: "bullets", style: "cross", items: ["scheduler pod **out of memory** overnight", "no task ran → **no task failed** → no callback fired"] }],
          },
          right: {
            title: "What they added",
            tone: "result",
            blocks: [{ type: "bullets", style: "check", items: ["probe on `/health` alerting on a **stale heartbeat**: pages within minutes", "metric alert on `dag_processing.total_parse_time`"] }],
          },
          verdict: "Callbacks watch pipelines; only platform signals see a dead scheduler.",
        },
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
            "Only monitoring task **failures**, not **lateness or freshness**.",
            "**Local logs on ephemeral workers**.",
            "Alerting on **every retry**.",
            "Ignoring DAG **import errors and parse times**.",
            "Relying on SLAs for **strict deadlines** (they are best-effort).",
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
            "Alert on **scheduler heartbeat, queued-task backlog and pool saturation**.",
            "Track **task duration trends**: growth often precedes failures.",
            "Check **data freshness in the target tables**, not only task states.",
            "Clean old metadata with `airflow db clean`.",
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
        "How do you monitor Airflow in production?",
        "What does the /health endpoint check?",
        "What is an SLA miss in Airflow 2?",
        "Which metrics matter most?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why can't failure callbacks detect a dead scheduler?", md: "No tasks run, so nothing fails; you need **heartbeat/health** monitoring." },
            { title: "Where should logs go in a multi-worker setup?", md: "Remote storage (S3, GCS, Elasticsearch) so the UI can read them after pods die." },
            { title: "What replaces SLAs in Airflow 3?", md: "SLAs were removed; use timeouts, callbacks and external freshness checks (Airflow 3.1 adds **deadline alerts**)." },
            { title: "Monitor Airflow in production?", md: "Callbacks for failures, SLAs or freshness checks for lateness, StatsD/OTel metrics for the platform, `/health` probes, remote logging." },
            { title: "What does `/health` check?", md: "Metadata database reachability and the latest scheduler (and triggerer) heartbeat." },
            { title: "SLA miss in Airflow 2?", md: "A task not finished within `sla` after the end of its data interval: recorded, triggers `sla_miss_callback`, **does not stop the task**." },
            { title: "Which metrics matter most?", md: "Scheduler heartbeat, DAG parse time, queued/running task counts, pool open slots, task duration and failures." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Monitor pipelines and the platform.",
    "UI views, task logs, callbacks.",
    "SLAs in 2.x only; best-effort.",
    "StatsD/OTel metrics to dashboards.",
    "`/health` for scheduler and DB.",
    "Remote logs for distributed workers.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 5 with the same nodes and edges." }],
});
