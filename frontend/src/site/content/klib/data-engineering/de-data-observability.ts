import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): gap note. Pipeline monitoring is covered (etl-pipeline-monitoring, airflow-monitoring, e130, e139); "data observability" as a discipline was not. */
export default defineConceptNote({
  version: 1,
  id: "de-data-observability",
  subject: "data-engineering",
  category: "Data operations",
  title: "Data observability: freshness, volume, schema, distribution and lineage",
  difficulty: "Intermediate",
  summary: "Data observability watches the data itself, not only the jobs: freshness, volume, schema, distribution and lineage signals, checked against service level objectives so broken data is caught before users see it.",
  keywords: ["data observability", "freshness", "volume", "schema drift", "distribution", "lineage", "sla", "slo", "sli", "data downtime", "anomaly detection", "monitoring"],
  tags: ["observability", "monitoring", "data-quality", "operations"],
  estMinutes: 15,
  topics: ["de-monitoring-and-observability", "de-data-quality"],
  prerequisites: ["klib:de-fundamentals", "note:etl-pipeline-monitoring"],
  related: ["klib:de-data-lineage", "klib:de-data-governance", "note:etl-data-validation", "note:airflow-monitoring", "note:cloud-monitoring", "note:dbt-tests"],
  status: "published",
  covers: {
    tags: ["monitoring", "freshness", "data quality", "validation", "alerting"],
    learningTopics: ["etl-pipeline-monitoring", "airflow-monitoring", "etl-data-validation"],
    notes: ["etl-pipeline-monitoring", "airflow-monitoring", "cloud-monitoring", "etl-data-validation"],
  },

  learn: [
    "Why a green pipeline run does not prove the data is correct.",
    "The five common observability signals and what each one detects.",
    "How SLIs, SLOs and SLAs turn signals into commitments and alerts.",
    "How to write freshness, volume, null-rate, schema and distribution checks in SQL and pandas.",
  ],
  definition:
    "**Data observability** is the ability to understand the health of data in a system from the signals it produces. It continuously measures properties of datasets, commonly **freshness**, **volume**, **schema**, **distribution** and **lineage**, compares them with expectations, and alerts owners when data is late, incomplete, malformed or statistically unusual.",
  why:
    "Job monitoring answers *did the task succeed?*. Many data incidents happen while every task succeeds: a source sends half its rows, a column is renamed so a field becomes NULL, a currency switches from euros to cents. The first person to notice is often a stakeholder looking at a wrong dashboard. Observability measures the data on every load so such *data downtime* is detected, scoped through lineage and fixed before it spreads.",
  analogy:
    "Job monitoring checks that the delivery truck arrived. Data observability opens the boxes: is it today's delivery, is anything missing, is it the right product, and does it look like the usual order?",
  howItWorks: [
    {
      heading: "Five signals",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Question it answers" }, { title: "Typical check" }],
          rows: [
            { label: "Freshness", cells: ["Is the data up to date?", "`now - max(loaded_at)` within the agreed lag."] },
            { label: "Volume", cells: ["Did the expected amount of data arrive?", "Row count of the latest load vs a trailing baseline."] },
            { label: "Schema", cells: ["Did columns or types change?", "Compare actual columns and types with the expected contract."] },
            { label: "Distribution", cells: ["Do the values look normal?", "Null rate, distinct count, min/max, median, category shares vs history."] },
            { label: "Lineage", cells: ["What is upstream and downstream of this table?", "Lineage graph to find the root cause and the affected consumers."] },
          ],
          note: "The five-signal grouping is a common industry framing; tools differ in names but measure the same properties.",
        },
      ],
    },
    {
      heading: "From signals to commitments: SLI, SLO, SLA",
      blocks: [
        { type: "glossary", items: [
          { term: "SLI", md: "Service level **indicator**: a measured value, such as hours since the last successful load of `fct_orders`." },
          { term: "SLO", md: "Service level **objective**: an internal target for the SLI, such as *fresh within 24 hours on 99% of days*." },
          { term: "SLA", md: "Service level **agreement**: a commitment to a consumer, often with consequences, usually looser than the SLO." },
        ] },
        { type: "callout", tone: "tip", title: "Alert on what users feel", md: "Alert when an SLO-relevant signal breaks on a table someone uses, and route it to the table's owner. Alerting on every metric of every table causes alert fatigue." },
      ],
    },
    {
      heading: "Static rules and learned baselines",
      blocks: [
        { type: "prose", md: "Rules you write (row count above 0, null rate at most 5%, freshness under 24 hours) catch known failure modes and double as documentation. Baselines learned from history (seasonal row counts, typical distributions) catch unknown ones, at the cost of some false alarms. Most teams combine tests in the pipeline (dbt tests, validation steps) with monitors that run on a schedule after loads." },
      ],
    },
    {
      heading: "The incident loop",
      blocks: [
        { type: "steps", items: [
          { title: "Detect", md: "A monitor fails: volume dropped to 40% of baseline." },
          { title: "Triage", md: "Lineage shows which upstream load changed and which dashboards and models read the table." },
          { title: "Contain", md: "Pause downstream jobs or mark the data as stale for consumers." },
          { title: "Resolve and learn", md: "Fix, backfill, then add or tune a check so the same failure is caught earlier.", tone: "result" },
        ] },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "Monitors attached to a pipeline, feeding SLOs and alerts",
        desc: "A pipeline flows from source to raw to staging to the mart table and a dashboard. Freshness and volume monitors read the raw and mart tables, a schema monitor reads staging, a distribution monitor reads the mart. Results are compared with SLOs; breaches alert the owner, who uses lineage to find the root cause and the affected dashboard.",
        provenance: "conceptual",
        direction: "right",
        groups: [
          { id: "pipe", label: "Pipeline", tone: "definition" },
          { id: "mon", label: "Monitors (run after each load)", tone: "advanced", style: "dashed" },
        ],
        nodes: [
          { id: "src", label: "source", shape: "db", group: "pipe" },
          { id: "raw", label: "raw.orders", shape: "db", group: "pipe" },
          { id: "stg", label: "stg.orders", shape: "db", group: "pipe" },
          { id: "mart", label: "mart.fct_orders", shape: "db", group: "pipe" },
          { id: "dash", label: "revenue dashboard", shape: "doc", group: "pipe", tone: "result" },
          { id: "fresh", label: "freshness", sub: "lag ≤ 24 h", shape: "pill", group: "mon" },
          { id: "vol", label: "volume", sub: "≥ 50% of baseline", shape: "pill", group: "mon" },
          { id: "sch", label: "schema", sub: "columns + types = contract", shape: "pill", group: "mon" },
          { id: "dist", label: "distribution", sub: "null rate, median", shape: "pill", group: "mon" },
          { id: "slo", label: "SLO check", shape: "diamond" },
          { id: "owner", label: "table owner", sub: "alert + lineage", shape: "actor", tone: "warning" },
        ],
        edges: [
          { from: "src", to: "raw" },
          { from: "raw", to: "stg" },
          { from: "stg", to: "mart" },
          { from: "mart", to: "dash" },
          { from: "fresh", to: "raw", kind: "relates", style: "dotted" },
          { from: "vol", to: "mart", kind: "relates", style: "dotted" },
          { from: "sch", to: "stg", kind: "relates", style: "dotted" },
          { from: "dist", to: "mart", kind: "relates", style: "dotted" },
          { from: "fresh", to: "slo" },
          { from: "vol", to: "slo" },
          { from: "sch", to: "slo" },
          { from: "dist", to: "slo" },
          { from: "slo", to: "owner", label: "breach", tone: "warning" },
        ],
        steps: [
          { label: "Data flows through the pipeline", show: ["src", "raw", "stg", "mart", "dash"] },
          { label: "Monitors measure the data after each load", show: ["fresh", "vol", "sch", "dist"] },
          { label: "Results are compared with SLOs; breaches alert the owner", show: ["slo", "owner"] },
        ],
      },
    },
  ],
  interactive: [{ widget: "de-data-quality", caption: "Run null, uniqueness and range checks over a batch and see exactly which rows each check flags." }],
  syntax: {
    lang: "sql",
    template: "SELECT {monitor}, {observed}, {threshold},\n       CASE WHEN {condition} THEN 'pass' ELSE 'fail' END\nFROM {latest_load}",
    parts: [
      { key: "monitor", label: "monitor name", md: "What is checked: freshness, volume, a null rate." },
      { key: "observed", label: "SLI", md: "The measured value for the latest load.", tone: "definition" },
      { key: "threshold", label: "SLO", md: "The target the value must meet.", tone: "result" },
      { key: "condition", label: "rule", md: "Comparison of SLI with SLO; a learned baseline can replace a fixed number." },
      { key: "latest_load", label: "scope", md: "The latest partition or load, compared with a trailing baseline." },
    ],
  },
  examples: [
    {
      title: "Freshness, volume and null-rate monitors in SQL",
      lang: "sql",
      setup: `CREATE TABLE orders (order_id int PRIMARY KEY, customer_id int, amount numeric(8,2), loaded_at timestamp NOT NULL);
-- five normal daily loads of 10 rows, then a short load on 2026-03-09 with missing customer ids
INSERT INTO orders
SELECT g,
       CASE WHEN g > 50 AND g % 2 = 0 THEN NULL ELSE g % 7 + 1 END,
       (g % 9) * 10 + 5,
       timestamp '2026-03-04 06:00' + ((g - 1) / 10) * interval '1 day'
FROM generate_series(1, 54) AS g;`,
      code: `WITH params AS (SELECT timestamp '2026-03-09 20:00' AS as_of),
daily AS (
  SELECT loaded_at::date AS load_date, count(*) AS row_count,
         avg((customer_id IS NULL)::int) AS null_rate
  FROM orders
  GROUP BY loaded_at::date
),
latest AS (SELECT * FROM daily ORDER BY load_date DESC LIMIT 1),
baseline AS (SELECT avg(row_count) AS avg_rows FROM daily WHERE load_date < (SELECT load_date FROM latest))
SELECT 'freshness' AS monitor,
       ((SELECT as_of FROM params) - (SELECT max(loaded_at) FROM orders))::text AS observed,
       '<= 24:00:00' AS threshold,
       CASE WHEN (SELECT as_of FROM params) - (SELECT max(loaded_at) FROM orders) <= interval '24 hours'
            THEN 'pass' ELSE 'fail' END AS status
UNION ALL
SELECT 'volume', l.row_count || ' rows vs avg ' || round(b.avg_rows), '>= 50% of avg',
       CASE WHEN l.row_count >= 0.5 * b.avg_rows THEN 'pass' ELSE 'fail' END
FROM latest l, baseline b
UNION ALL
SELECT 'null rate customer_id', round(100 * null_rate) || '%', '<= 5%',
       CASE WHEN null_rate <= 0.05 THEN 'pass' ELSE 'fail' END
FROM latest;`,
      run: "pglite",
      output: {
        kind: "table",
        columns: ["monitor", "observed", "threshold", "status"],
        rows: [
          ["freshness", "14:00:00", "<= 24:00:00", "pass"],
          ["volume", "4 rows vs avg 10", ">= 50% of avg", "fail"],
          ["null rate customer_id", "50%", "<= 5%", "fail"],
        ],
      },
      walkthrough: [
        { lines: [1, 1], md: "A fixed `as_of` time keeps the check reproducible; in production this is `now()`." },
        { lines: [2, 7], md: "One row per load date with its row count and the share of rows whose `customer_id` is NULL." },
        { lines: [8, 9], md: "`latest` is the newest load (2026-03-09); `baseline` averages the five earlier loads (10 rows each)." },
        { lines: [10, 15], md: "Freshness: the last load was at 06:00, 14 hours before `as_of`, inside the 24-hour objective. A job monitor would also be green." },
        { lines: [16, 19], md: "Volume: 4 rows against an average of 10 is below half the baseline, so it fails, although no task failed." },
        { lines: [20, 22], md: "Distribution: 2 of the 4 new rows have no customer id (50%), far above the 5% objective." },
      ],
    },
    {
      title: "Schema drift and distribution shift between two loads (pandas)",
      lang: "python",
      code: `import pandas as pd

yesterday = pd.DataFrame({"order_id": [1, 2, 3, 4], "amount": [20.0, 25.0, 22.0, 30.0], "channel": ["web", "app", "web", "web"]})
today = pd.DataFrame({"order_id": ["5", "6", "7", "8"], "amount": [2000.0, 2500.0, 2200.0, 3100.0], "region": ["EU", "EU", "US", "EU"]})

# Schema signal: columns added, removed, or changed type
old, new = yesterday.dtypes.astype(str).to_dict(), today.dtypes.astype(str).to_dict()
print("added:", sorted(new.keys() - old.keys()), "| removed:", sorted(old.keys() - new.keys()))
print("type changed:", {c: f"{old[c]} -> {new[c]}" for c in sorted(old.keys() & new.keys()) if old[c] != new[c]})

# Distribution signal: compare summary statistics with the baseline
ratio = today["amount"].median() / yesterday["amount"].median()
print(f"median amount ratio: {ratio:.1f}x", "-> alert" if not 0.5 <= ratio <= 2 else "-> ok")`,
      run: "cpython",
      output: {
        kind: "text",
        text: `added: ['region'] | removed: ['channel']
type changed: {'order_id': 'int64 -> object'}
median amount ratio: 100.0x -> alert`,
      },
      walkthrough: [
        { lines: [3, 4], md: "Today's file has string ids, amounts in cents instead of currency units, and `region` instead of `channel`. Every row would still load." },
        { lines: [6, 9], md: "Comparing column names and dtypes with the previous load finds the added and removed columns and the id that became text (`object`)." },
        { lines: [11, 13], md: "The median amount is 100 times yesterday's: a unit change. A simple ratio band (0.5x to 2x) flags it; real monitors learn the band from history." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Monitoring jobs but not data",
      wrong: { md: "Alerting only on task failures and run duration." },
      right: { md: "Add freshness, volume, schema and distribution checks on the tables people use." },
      why: "Partial loads, renamed fields and unit changes all succeed technically; only checks on the data catch them.",
    },
    {
      title: "Alerting on everything",
      wrong: { md: "Hundreds of monitors on every table, all paging the same channel." },
      right: { md: "Prioritise tables by usage, define SLOs for those, route alerts to each table's owner, and tune noisy checks." },
      why: "Alert fatigue makes people ignore the alert that matters.",
    },
    {
      title: "Fixed thresholds on seasonal data",
      wrong: { md: "`row_count >= 10000` on a table that legitimately drops at weekends." },
      right: { md: "Compare with the same weekday or a trailing baseline, or use a learned band." },
      why: "Seasonality creates false alarms with fixed thresholds and hides real drops on busy days.",
    },
  ],
  whenToUse: [
    "Any table with downstream consumers (dashboards, models, reverse ETL) where wrong data has a cost.",
    "Sources you do not control that may change schema or volume without notice.",
    "After incidents: turn each root cause into a monitor.",
  ],
  whenNotToUse: [
    "Scratch or exploratory tables nobody depends on: monitors there only create noise.",
    "As a replacement for validation in the pipeline: block clearly invalid data at load time, observe the rest.",
  ],
  interview: [
    { q: "What is the difference between monitoring and data observability?", a: "Monitoring usually checks known metrics of systems and jobs (did it run, how long). Data observability measures the data itself (freshness, volume, schema, distribution) and uses lineage to explain and scope problems, including unknown failure modes.", level: "Intermediate" },
    { q: "How would you detect a silent partial load?", a: "Compare the latest load's row count with a baseline (same weekday or trailing average) and alert below a threshold; reconcile counts with the source when possible.", level: "Intermediate" },
    { q: "Explain SLI, SLO and SLA for a data table.", a: "SLI: the measured value (hours since the last load). SLO: the internal target (fresh within 24 hours on 99% of days). SLA: the commitment to consumers, often with consequences and looser than the SLO.", level: "Beginner" },
    { q: "How does lineage help during a data incident?", a: "Upstream lineage points to the source or job that changed (root cause); downstream lineage lists the tables, dashboards and models affected, so you can warn their owners and backfill them in order.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:etl-pipeline-monitoring", label: "Theory note: pipeline monitoring", href: "/notes/etl-pipeline-monitoring" },
    { entryId: "note:etl-data-validation", label: "Theory note: data validation", href: "/notes/etl-data-validation" },
    { entryId: "day:e130", label: "Daily e130: pipeline monitoring", href: "/daily/engineer/day/130" },
    { entryId: "day:e134", label: "Daily e134: schema checks and data contracts", href: "/daily/engineer/day/134" },
    { entryId: "day:e139", label: "Daily e139: quality reports and alerts", href: "/daily/engineer/day/139" },
    { entryId: "note:dbt-tests", label: "Theory note: dbt tests", href: "/notes/dbt-tests" },
  ],
  practice: [
    { kind: "python-exercise", ref: "pandas-null-report", href: "/practice/python/pandas-null-report", label: "Null report by column" },
    { kind: "python-exercise", ref: "validate-schema-dict", href: "/practice/python/validate-schema-dict", label: "Validate records against a schema spec" },
    { kind: "python-exercise", ref: "structured-run-logging", href: "/practice/python/structured-run-logging", label: "Structured JSON logging for pipeline runs" },
    { kind: "daily", ref: "e130", href: "/daily/engineer/day/130", label: "Day 130: Pipeline monitoring" },
    { kind: "project", ref: "data-validation-pipeline", href: "/projects-lab/data-validation-pipeline", label: "Project: data validation pipeline" },
    { kind: "lab", ref: "data-quality", href: "/data-quality", label: "Data quality tool" },
  ],
  revision: [
    "Observability = measuring the data, not just the jobs.",
    "Five signals: freshness, volume, schema, distribution, lineage.",
    "SLI measured → SLO target → SLA promise.",
    "Combine pipeline tests (block bad data) with post-load monitors (detect drift).",
    "Route alerts to owners; tune to avoid fatigue; turn incidents into checks.",
  ],
  keyTerms: [
    { term: "Data downtime", md: "Periods when data is missing, late, wrong or otherwise unusable." },
    { term: "Schema drift", md: "Unannounced change in a dataset's columns or types." },
    { term: "Baseline", md: "Expected value range learned from history, used instead of a fixed threshold." },
  ],
  references: [
    "Google, Site Reliability Engineering (O'Reilly, 2016): chapter Service Level Objectives",
    "OpenLineage specification (lineage metadata used by observability tools)",
    "dbt documentation: Data tests and source freshness",
  ],
});
