import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e130.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "RULES = [\n    {\"name\": \"volume_drop\", \"metric\": \"read_vs_median\", \"op\": \"<\", \"threshold\": 0.5, \"severity\": \"critical\"},\n    {\"name\": \"slow_run\", \"metric\": \"duration_vs_median\", \"op\": \">\", \"threshold\": 3.0, \"severity\": \"warning\"},\n]\nfired = [r for r in RULES if OPS[r[\"op\"]](metrics[r[\"metric\"]], r[\"threshold\"])]",
  /* 1 */ "SELECT pipeline, finished_at, status\nFROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY pipeline ORDER BY finished_at DESC) AS rn FROM etl_runs) t\nWHERE rn = 1;",
  /* 2 */ "import sqlite3\nRUNS = [\n    {\"run_id\": 1, \"day\": \"2025-03-01\", \"started\": 1000, \"finished\": 1060, \"read\": 100, \"loaded\": 98, \"quarantined\": 2, \"status\": \"ok\"},\n    {\"run_id\": 2, \"day\": \"2025-03-02\", \"started\": 1000, \"finished\": 1065, \"read\": 104, \"loaded\": 102, \"quarantined\": 2, \"status\": \"ok\"},\n    {\"run_id\": 3, \"day\": \"2025-03-03\", \"started\": 1000, \"finished\": 1058, \"read\": 98, \"loaded\": 97, \"quarantined\": 1, \"status\": \"ok\"},\n    {\"run_id\": 4, \"day\": \"2025-03-04\", \"started\": 1000, \"finished\": 1070, \"read\": 103, \"loaded\": 99, \"quarantined\": 4, \"status\": \"ok\"},\n    {\"run_id\": 5, \"day\": \"2025-03-05\", \"started\": 1000, \"finished\": 1300, \"read\": 41, \"loaded\": 40, \"quarantined\": 1, \"status\": \"ok\"},\n]\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE etl_runs (run_id INTEGER PRIMARY KEY, day TEXT, started INTEGER, finished INTEGER, read INTEGER, loaded INTEGER, quarantined INTEGER, status TEXT)\")\nconn.executemany(\"INSERT INTO etl_runs VALUES (:run_id, :day, :started, :finished, :read, :loaded, :quarantined, :status)\", RUNS)\nsql = \"\"\"SELECT run_id, day, finished - started AS seconds, read, ROUND(100.0 * quarantined / read, 1) AS quarantine_pct, status\n         FROM etl_runs ORDER BY run_id\"\"\"\nfor row in conn.execute(sql):\n    print(row)",
  /* 3 */ "(1, '2025-03-01', 60, 100, 2.0, 'ok')\n(2, '2025-03-02', 65, 104, 1.9, 'ok')\n(3, '2025-03-03', 58, 98, 1.0, 'ok')\n(4, '2025-03-04', 70, 103, 3.9, 'ok')\n(5, '2025-03-05', 300, 41, 2.4, 'ok')",
  /* 4 */ "from datetime import datetime\n\ndef freshness(newest, now, max_hours):\n    age = (now - newest).total_seconds() / 3600\n    return round(age, 1), \"OK\" if age <= max_hours else \"STALE\"\n\nnow = datetime(2025, 3, 5, 12, 0)\nprint(freshness(datetime(2025, 3, 5, 3, 30), now, 26))\nprint(freshness(datetime(2025, 3, 3, 23, 0), now, 26))",
  /* 5 */ "(8.5, 'OK')\n(37.0, 'STALE')",
  /* 6 */ "import operator\n\nOPS = {\"<\": operator.lt, \">\": operator.gt, \">=\": operator.ge}\nRULES = [\n    {\"name\": \"quarantine_rate\", \"metric\": \"quarantine_rate\", \"op\": \">\", \"threshold\": 0.05, \"severity\": \"critical\"},\n    {\"name\": \"no_rows\", \"metric\": \"read\", \"op\": \"<\", \"threshold\": 1, \"severity\": \"critical\"},\n    {\"name\": \"slow_run\", \"metric\": \"seconds\", \"op\": \">\", \"threshold\": 120, \"severity\": \"warning\"},\n]\n\ndef evaluate(pipeline, metrics):\n    return [f\"[{r['severity']}] {pipeline}: {r['name']} {metrics[r['metric']]} {r['op']} {r['threshold']}\"\n            for r in RULES if OPS[r[\"op\"]](metrics[r[\"metric\"]], r[\"threshold\"])]\n\nprint(evaluate(\"orders\", {\"read\": 103, \"quarantine_rate\": 0.039, \"seconds\": 70}))\nprint(evaluate(\"orders\", {\"read\": 41, \"quarantine_rate\": 0.24, \"seconds\": 300}))",
  /* 7 */ "[]\n['[critical] orders: quarantine_rate 0.24 > 0.05', '[warning] orders: slow_run 300 > 120']",
  /* 8 */ "from statistics import median\nRUNS = [\n    {\"run_id\": 1, \"day\": \"2025-03-01\", \"started\": 1000, \"finished\": 1060, \"read\": 100, \"loaded\": 98, \"quarantined\": 2, \"status\": \"ok\"},\n    {\"run_id\": 2, \"day\": \"2025-03-02\", \"started\": 1000, \"finished\": 1065, \"read\": 104, \"loaded\": 102, \"quarantined\": 2, \"status\": \"ok\"},\n    {\"run_id\": 3, \"day\": \"2025-03-03\", \"started\": 1000, \"finished\": 1058, \"read\": 98, \"loaded\": 97, \"quarantined\": 1, \"status\": \"ok\"},\n    {\"run_id\": 4, \"day\": \"2025-03-04\", \"started\": 1000, \"finished\": 1070, \"read\": 103, \"loaded\": 99, \"quarantined\": 4, \"status\": \"ok\"},\n    {\"run_id\": 5, \"day\": \"2025-03-05\", \"started\": 1000, \"finished\": 1300, \"read\": 41, \"loaded\": 40, \"quarantined\": 1, \"status\": \"ok\"},\n]\n\nhistory, last = RUNS[:-1], RUNS[-1]\nread_ratio = last[\"read\"] / median(r[\"read\"] for r in history)\nduration_ratio = (last[\"finished\"] - last[\"started\"]) / median(r[\"finished\"] - r[\"started\"] for r in history)\nprint(f\"read vs median: {read_ratio:.2f}\", \"ALERT\" if read_ratio < 0.5 else \"ok\")\nprint(f\"duration vs median: {duration_ratio:.2f}\", \"ALERT\" if duration_ratio > 3.0 else \"ok\")\nprint(\"fixed threshold of 50 rows would say:\", \"ok\" if last[\"read\"] >= 50 else \"alert\")",
  /* 9 */ "read vs median: 0.40 ALERT\nduration vs median: 4.80 ALERT\nfixed threshold of 50 rows would say: alert",
  /* 10 */ "CREATE TABLE etl_runs (pipeline text, run_id int, finished_at timestamp, status text);\nINSERT INTO etl_runs VALUES ('orders', 1, '2025-03-03 03:00', 'ok'), ('orders', 2, '2025-03-04 03:00', 'failed'), ('orders', 3, '2025-03-05 03:00', 'ok'),\n  ('customers', 1, '2025-03-03 02:00', 'ok'), ('customers', 2, '2025-03-04 02:00', 'failed'), ('customers', 3, '2025-03-04 14:00', 'failed');\nSELECT pipeline, latest::text AS latest_run, last_status,\n       ROUND(EXTRACT(EPOCH FROM (TIMESTAMP '2025-03-05 12:00' - latest)) / 3600) AS hours_old, failures_in_last_3\nFROM (\n  SELECT pipeline,\n         MAX(finished_at) AS latest,\n         MAX(status) FILTER (WHERE rn = 1) AS last_status,\n         COUNT(*) FILTER (WHERE status = 'failed') AS failures_in_last_3\n  FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY pipeline ORDER BY finished_at DESC) AS rn FROM etl_runs) r\n  WHERE rn <= 3\n  GROUP BY pipeline\n) s\nORDER BY pipeline;",
  /* 11 */ "pipeline | latest_run | last_status | hours_old | failures_in_last_3\ncustomers | 2025-03-04 14:00:00 | failed | 22 | 2\norders | 2025-03-05 03:00:00 | ok | 9 | 1",
];

const LESSON_OUT = "Output shown in the lesson (re-run here: same output).";

/** Handwritten counterpart of content/daily/days/e130.md (Daily engineer path, day 130). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e130",
  sourceHash: "28bfd5fb5248",
  title: "Day 130: Pipeline monitoring",
  summary: "Monitor a pipeline with numbers over time: one metrics row per run, freshness measured from the data with an injected clock, alert rules written as data with severities and actionable messages, and relative checks against the median of recent runs that catch drops a fixed threshold misses.",
  author: "TE05",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTE05", notes: [
    "Content: passed (HTE05, 2026-12-24). Read side by side with daily/days/e130.md in full; all 12 source fences verbatim (script: SRC vs md fences); every ##/### heading in covers and taught; every source python block re-run with ./.venv-daily/bin/python -I and every source sql block on PGlite: all match the printed output; the added example(s) re-run: output matches; every code annotation and walkthrough checked against the line it names (no overlap, no blank-line ends, last statement covered); diagrams checked for edge direction, labels and tones.",
    "Example 4/added PGlite example: median 101.5 and 62.5, ratios 0.40 and 4.80 (re-run). Example 5 transform omits latest_run and says so.",
    "Visual: passed (HTE05, text evidence only, no screenshots). Static JSON qa/tn/daily-engineer-05-static.json: 0 broken, 0 long label lines, 0 crowded; PDF JSON qa/tn/daily-engineer-05-pdf.json: no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read for edge direction, labels and tones; no long code token as a compare side title; comparison column titles stack as cards at 390 px (sheet.css:202). DOM JSON qa/tn/daily-engineer-05-visual-{desktop,mobile}.json (lead scan, 1280 and 390 px, light and dark, 16 pages each): status 200, overflow 0, switcher 1, one h1, no heading skips, no SVG empty, clipped or overlapping, no contrast flags, 0 console errors.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Record **run metrics** (rows read, loaded, quarantined, duration, status) in a table for every run.",
          "Compute **freshness** (how old the newest data is) and compare it with a threshold.",
          "Express **alert rules as data** and evaluate them against a run, with severity and a clear message.",
          "Compare a run with its **recent history** to catch volume drops and slowdowns a fixed threshold misses.",
        ] },
      ],
    },
    {
      id: "why-monitor",
      heading: "Why monitor",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Why monitor"],
      blocks: [
        { type: "callout", tone: "warning", title: "Finished without an error, still wrong", md: "Half the usual rows; a load five times slower; the last successful run three days ago because the scheduler stopped. Nobody sees these in a log unless they look." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Monitoring has three parts",
            desc: "Metrics are numbers recorded on every run. Checks compare those numbers with expectations. Alerts are messages sent to a person when a check fails. Day 129's events and counts become numbers over time.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "m", label: "metrics", sub: "numbers on every run", shape: "db" },
              { id: "c", label: "checks", sub: "vs expectations", shape: "diamond", tone: "definition" },
              { id: "a", label: "alerts", sub: "message to a person", tone: "warning" },
            ],
            edges: [
              { from: "m", to: "c" },
              { from: "c", to: "a", label: "check fails" },
            ],
          },
        },
      ],
    },
    {
      id: "run-metrics",
      heading: "Run metrics",
      kicker: "3",
      layout: "two-col",
      covers: ["Run metrics"],
      blocks: [
        { type: "er", tables: [
          { name: "etl_runs", columns: [
            { name: "run_id", type: "INTEGER", pk: true },
            { name: "day", type: "TEXT" },
            { name: "started", type: "INTEGER" },
            { name: "finished", type: "INTEGER" },
            { name: "read", type: "INTEGER" },
            { name: "loaded", type: "INTEGER" },
            { name: "quarantined", type: "INTEGER" },
            { name: "status", type: "TEXT" },
          ], note: "one row per run (Example 1)" },
        ], relations: [], caption: "Times as UTC; the examples use a fake clock of whole seconds so the output is reproducible." },
        { type: "glossary", items: [
          { term: "duration", md: "`finished - started`" },
          { term: "quarantine rate", md: "`quarantined / read`" },
          { term: "throughput", md: "rows loaded per second" },
        ] },
        { type: "margin", md: "A table, not only log text: query trends with SQL, chart them as on Day 118." },
      ],
    },
    {
      id: "freshness",
      heading: "Freshness",
      kicker: "4",
      layout: "wide",
      covers: ["Freshness"],
      blocks: [
        { type: "callout", tone: "definition", title: "Freshness", md: "`now - newest loaded timestamp`: the maximum `updated_at` in `orders_clean`, or the finish time of the last successful run. A **threshold** (\"orders are never more than 26 hours old\") turns it into a check." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Stale with no failing run",
            desc: "The scheduler never starts the job. No run means no error, so an error-count check stays silent while the data ages. A freshness check measured from the data finds it: the newest loaded timestamp is older than the threshold, so the status is STALE.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "s", label: "scheduler stopped", tone: "warning" },
              { id: "n", label: "no run, no error", sub: "error check silent" },
              { id: "age", label: "data ages", sub: "two days old" },
              { id: "f", label: "freshness check", sub: "STALE", tone: "warning", shape: "diamond" },
            ],
            edges: [
              { from: "s", to: "n" },
              { from: "n", to: "age" },
              { from: "age", to: "f", label: "measured from data" },
            ],
          },
        },
        { type: "margin", md: "`now` is an **argument** (Day 129's injected clock), so the check is tested with a fixed time." },
      ],
    },
    {
      id: "alert-rules",
      heading: "Alert rules as data",
      kicker: "5",
      layout: "wide",
      covers: ["Alert rules as data"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One evaluator, every rule",
            desc: "Each alert rule is a dictionary: metric, comparison, threshold, severity. One evaluate function applies every rule to a run's metrics record and returns the messages of the rules that fired. Critical problems that need action now page a person; warnings go to a daily summary.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rules", label: "RULES", sub: "metric, op, threshold", shape: "doc" },
              { id: "m", label: "metrics record", sub: "one run", shape: "doc" },
              { id: "ev", label: "evaluate()", tone: "definition" },
              { id: "crit", label: "critical", sub: "page now", tone: "warning" },
              { id: "warn", label: "warning", sub: "daily summary" },
            ],
            edges: [
              { from: "rules", to: "ev" },
              { from: "m", to: "ev" },
              { from: "ev", to: "crit", label: "fired" },
              { from: "ev", to: "warn", label: "fired" },
            ],
          },
        },
        { type: "compare",
          left: { title: "Actionable message", tone: "result", blocks: [{ type: "prose", md: "Names the pipeline, metric, value, threshold and what to check." }] },
          right: { title: "Alert fatigue", tone: "warning", blocks: [{ type: "prose", md: "Rules that fire constantly get muted; then the one that matters is missed." }] },
          verdict: "Fewer alerts with honest thresholds beat many that cry wolf.",
        },
      ],
    },
    {
      id: "history",
      heading: "Comparing with history",
      kicker: "6",
      layout: "wide",
      covers: ["Comparing with history"],
      blocks: [
        { type: "comparison", title: "Fixed vs relative threshold", columns: [{ title: "Fixed (\"< 50 rows\")" }, { title: "Relative (vs median of last N)" }], rows: [
          { label: "Normal level changes", cells: ["threshold becomes wrong", "baseline moves with it"] },
          { label: "60 rows on a 1,000-row day", cells: ["looks fine", "6% of median: suspicious"] },
          { label: "Duration", cells: ["one cut-off for all", "3× the median: warning, even if it succeeded"] },
        ] },
        { type: "bullets", style: "arrow", items: [
          "**Median**, not mean: one bad run does not move it much.",
          "**Seasonality**: fewer orders on Sundays? Compare Sundays with Sundays.",
          "Thresholds are honest only after you have looked at the history.",
        ] },
      ],
    },
    {
      id: "cannot-do",
      heading: "What monitoring cannot do",
      kicker: "7",
      covers: ["What monitoring cannot do", "Why it matters in data work"],
      blocks: [
        { type: "comparison", title: "Two different questions", columns: [{ title: "Answers" }], rows: [
          { label: "Monitoring", cells: ["did it run, how much did it move, how long did it take, how fresh is the data"] },
          { label: "Quality checks (Days 132 to 135)", cells: ["are the values right"] },
        ] },
        { type: "callout", tone: "warning", title: "Misconception", md: "A green dashboard means the pipeline **behaved normally**, not that the data is correct." },
        { type: "margin", md: "The first sign of a broken source is a number slightly off. A metrics table finds it the same morning, not a week later in a report." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: SRC[0], caption: "Rules as data; `OPS` and `metrics` as in Example 3.", annotations: [
          { line: 2, note: "Under half the median: critical." },
          { line: 3, note: "Over 3× the median: warning." },
          { line: 5, note: "The rules that fire." },
        ] },
        { type: "code", lang: "sql", code: SRC[1], caption: "Latest run per pipeline (syntax shown in the lesson).", annotations: [
          { line: 2, note: "Newest first within each pipeline." },
          { line: 3, note: "Keep only the newest." },
        ] },
        { type: "table", columns: ["Item", "What it does or returns"], rows: [
          ["`duration = finished - started`", "How long a run took."],
          ["`quarantine_rate = quarantined / read`", "Share of rows set aside."],
          ["freshness", "`now - newest loaded timestamp`, vs a threshold."],
          ["alert rule", "Metric, comparison, threshold, severity as a dictionary."],
          ["`statistics.median(values)`", "Middle value; robust against one extreme run."],
          ["relative check", "Run value / median of recent runs."],
          ["severity", "`warning` for a summary, `critical` for a page."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: metrics per run",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Metrics per run"],
      blocks: [
        { type: "code", lang: "python", code: SRC[2], caption: "Example 1: five runs, derived metrics in SQL.", annotations: [
          { line: 7, note: "Run 5: 41 rows, 300 seconds." },
          { line: 12, note: "Named placeholders from the dicts." },
          { line: 13, note: "Duration and quarantine % derived." },
        ] },
        { type: "code", lang: "text", code: SRC[3], caption: LESSON_OUT },
        { type: "dataframe", name: "derived", columns: ["run_id", "day", "seconds", "read", "quarantine_pct", "status"], rows: [[1, "2025-03-01", 60, 100, 2.0, "ok"], [2, "2025-03-02", 65, 104, 1.9, "ok"], [3, "2025-03-03", 58, 98, 1.0, "ok"], [4, "2025-03-04", 70, 103, 3.9, "ok"], [5, "2025-03-05", 300, 41, 2.4, "ok"]], highlight: { rows: [4], tone: "warning" }, caption: "The printed rows: run 5 read far fewer rows and took five times longer, and its status is still `ok`." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: freshness with an injected clock",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: Freshness with an injected clock"],
      blocks: [
        { type: "code", lang: "python", code: SRC[4], caption: "Example 2: `now` passed in.", annotations: [
          { line: 4, note: "Age in hours." },
          { line: 7, note: "Fixed `now`: reproducible." },
          { line: 8, note: "8.5 h old: OK." },
          { line: 9, note: "37 h old: STALE (> 26)." },
        ] },
        { type: "code", lang: "text", code: SRC[5], caption: LESSON_OUT },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: alert rules as data",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Alert rules as data"],
      blocks: [
        { type: "code", lang: "python", code: SRC[6], caption: "Example 3: run 4, then a bad run.", annotations: [
          { line: 3, note: "Operator symbol → function." },
          { line: 11, note: "Pipeline, rule, value, op, threshold." },
          { line: 12, note: "Only the rules that hold." },
          { line: 14, note: "Run 4: nothing fires." },
          { line: 15, note: "Bad run: two rules fire." },
        ] },
        { type: "code", lang: "text", code: SRC[7], caption: LESSON_OUT },
        { type: "comparison", title: "Bad run against the three rules", columns: [{ title: "Value" }, { title: "Rule" }, { title: "Fires?" }], rows: [
          { label: "quarantine_rate", cells: ["0.24", "> 0.05 (critical)", "yes"], verdict: "bad" },
          { label: "no_rows", cells: ["41", "< 1 (critical)", "no"], verdict: "good" },
          { label: "slow_run", cells: ["300", "> 120 (warning)", "yes"], verdict: "bad" },
        ], note: "Matches the printed list of two messages." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: compare a run with its history",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: Compare a run with its history"],
      blocks: [
        { type: "code", lang: "python", code: SRC[8], caption: "Example 4: last run vs the median of the four before it.", annotations: [
          { line: 10, note: "History = runs 1 to 4." },
          { line: 11, note: "41 / median(100, 104, 98, 103)." },
          { line: 12, note: "300 / median(60, 65, 58, 70)." },
          { line: 15, note: "The fixed rule, for comparison." },
        ] },
        { type: "code", lang: "text", code: SRC[9], caption: LESSON_OUT },
        { type: "array", name: "read, runs 1..5", values: [100, 104, 98, 103, 41], highlight: { cells: [[4]], tone: "warning" }, caption: "Median of runs 1 to 4 is 101.5; 41 / 101.5 = **0.40**, below 0.5. Durations: median 62.5 s, 300 / 62.5 = **4.80**, above 3.0." },
        {
          type: "example",
          example: {
            title: "Throughput and relative checks in SQL",
            lang: "sql",
            setup: "CREATE TABLE etl_runs (run_id int, started int, finished int, read int, loaded int);\nINSERT INTO etl_runs VALUES (1, 1000, 1060, 100, 98), (2, 1000, 1065, 104, 102), (3, 1000, 1058, 98, 97), (4, 1000, 1070, 103, 99), (5, 1000, 1300, 41, 40);",
            code: "WITH hist AS (\n  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY read) AS med_read,\n         percentile_cont(0.5) WITHIN GROUP (ORDER BY finished - started) AS med_secs\n  FROM etl_runs WHERE run_id < 5\n)\nSELECT r.run_id,\n       ROUND(r.loaded::numeric / (r.finished - r.started), 2) AS rows_per_sec,\n       ROUND((r.read / h.med_read)::numeric, 2) AS read_vs_median,\n       ROUND(((r.finished - r.started) / h.med_secs)::numeric, 2) AS duration_vs_median\nFROM etl_runs r CROSS JOIN hist h\nORDER BY r.run_id;",
            run: "pglite",
            output: { kind: "table", columns: ["run_id", "rows_per_sec", "read_vs_median", "duration_vs_median"], rows: [["1", "1.63", "0.99", "0.96"], ["2", "1.57", "1.02", "1.04"], ["3", "1.67", "0.97", "0.93"], ["4", "1.41", "1.01", "1.12"], ["5", "0.13", "0.40", "4.80"]] },
            walkthrough: [
              { lines: [1, 5], md: "Baseline: the median (`percentile_cont(0.5)`) of runs 1 to 4, for rows read and seconds." },
              { lines: [6, 7], md: "Throughput: rows loaded per second, the metric Example 1 does not print." },
              { lines: [8, 11], md: "Each run divided by the baseline, one row per run: run 5 gives the same 0.40 and 4.80 as Example 4." },
            ],
          },
        },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: monitoring queries in PostgreSQL syntax (PGlite)",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: Monitoring queries on PostgreSQL syntax (PGlite)"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[10], caption: "Example 5: latest run, age and recent failures per pipeline.", annotations: [
          { line: 5, note: "Hours since the latest run, against a fixed `now`." },
          { line: 9, note: "Status of the newest run (`rn = 1`)." },
          { line: 10, note: "Failures among the last three." },
          { line: 12, note: "Only the last three runs." },
        ] },
        { type: "code", lang: "text", code: SRC[11], caption: LESSON_OUT },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["pipeline", "run", "finished_at", "status"], rows: [["orders", 1, "03-03 03:00", "ok"], ["orders", 2, "03-04 03:00", "failed"], ["orders", 3, "03-05 03:00", "ok"], ["customers", 1, "03-03 02:00", "ok"], ["customers", 2, "03-04 02:00", "failed"], ["customers", 3, "03-04 14:00", "failed"]] }],
          op: "rank per pipeline, last 3, aggregate",
          opLang: "sql",
          output: { type: "table", columns: ["pipeline", "last_status", "hours_old", "failures_in_last_3"], rows: [["customers", "failed", 22, 2], ["orders", "ok", 9, 1]], highlightRows: [0], tone: "warning" },
          caption: "Input from the inserts (dates shortened), output as printed (`latest_run` column left out): `customers` failed twice in a row and is 22 hours old.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Monitoring at work", columns: [{ title: "How" }], rows: [
          { label: "Morning check", cells: ["Freshness and last-run metrics (Examples 1, 2, 5): the on-call engineer's first read."] },
          { label: "Volume drops", cells: ["A relative check (Example 4) catches the partner who sent half a file."] },
          { label: "Paging policy", cells: ["Severities (Example 3): page for failed or empty runs, summarise slow ones."] },
          { label: "Capacity planning", cells: ["Durations over weeks show when a nightly job will outgrow its window."] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "15",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Alerting only on failed runs.",
            "A fixed row-count threshold.",
            "Mean of the history.",
            "Rules that fire daily until muted.",
            "Reading the clock inside the check.",
            "Green run = correct data.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Add freshness and volume checks.",
            "Ratio to the recent median.",
            "Median.",
            "Tune from history; low severity to a summary.",
            "Pass `now` in.",
            "Add quality checks.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "etl_runs", md: "run id, window, start, finish, read, loaded, quarantined, status" },
          { term: "Derived", md: "duration, quarantine rate, freshness = now minus newest loaded timestamp" },
          { term: "Rule", md: "metric, op, threshold, severity; evaluate returns messages" },
          { term: "Relative check", md: "value / median of last N runs" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 131 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "`etl_runs` with seven runs of your own: one sharp volume drop, one slow run." },
          { title: "Write", md: "`evaluate` over rule dictionaries, `freshness(newest, now, max_hours)`, a relative check against the median of previous runs." },
          { title: "Check", md: "The drop and the slow run fire the right rules with readable messages; a normal run fires none; freshness says STALE while that run's status is still `ok`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 131 (incremental ETL project)", md: "Write down, in order, the steps one run performs, from reading the watermark to recording the run metrics." },
      ],
    },
  ],
  takeaways: [
    "One metrics row per run: counts, duration, status; derive quarantine rate and throughput.",
    "Freshness = `now - newest loaded timestamp`, measured from the data: a job that never ran raises no error.",
    "Alert rules as data, with a severity and an actionable message.",
    "Compare with the median of recent runs, not only fixed thresholds.",
    "Fewer, honest alerts beat noisy ones; monitoring shows behaviour, not correctness.",
  ],
});
