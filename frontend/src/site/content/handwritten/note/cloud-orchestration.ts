import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/cloud/cloud-orchestration.md (/notes/cloud-orchestration). Converter TD2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:cloud-orchestration",
  sourceHash: "84b88860f8bf",
  title: "Data orchestration services: run the steps, don't do the work",
  summary: "Managed Airflow (MWAA, Cloud Composer, ADF Workflow Orchestration Manager) and native options (Step Functions, Glue workflows, Data Factory pipelines, Google Cloud Workflows): how each runs pipelines, how DAGs are deployed, retries in a state machine, an Airflow DAG with a sensor, and how to choose per team.",
  author: "TD2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX1", notes: ["lead: fixed HTD2 [minor] grid note: added the hedge on Azure Workflow Orchestration Manager with the reviewer's exact text. Please re-check.", "[minor] definition / comparison 'Orchestration services per cloud', grid note (cloud-orchestration.ts:52) | \"The printed note's definition table, as a grid.\" | \"The printed note's definition table, as a grid. Azure's managed-Airflow offering has been renamed and its future announced more than once: check the current Azure docs before choosing Workflow Orchestration Manager.\" Reason: the converter could not verify the service's status (source issue 4), and the reviewer believes Microsoft has announced its retirement. A learner should not take the printed name as current without a hedge.", "Content otherwise passed. Added fact checked: in ASL, MaxAttempts counts retries, so MaxAttempts 2 means at most 3 runs; the CPython output (60 s, then 120 s) was verified by the gate. DAG, ASL and Workflows code is verbatim, and the annotation lines are right. Pipeline diagram edges match the Mermaid source.", "Visual: passed. No PDF or DOM findings.", "Checks: printed .md read side by side in full; code verbatim; every annotation and walkthrough line counted; every diagram edge checked against the source flow; gate handwrittenNotes -t note:cloud-orchestration passed; static check 0 broken/longLines/crowded; PDF check 0 missing headings/code lines, no blank pages; lead DOM JSON 390/1280 light/dark bad [] (no overflow, clipping, contrast, heading or console issues).", "HX1 re-check: diff vs pre-fix = line 12 and grid note l.52 only. Hedge on Azure Workflow Orchestration Manager (renamed, future announced more than once, check current Azure docs) present and accurate. PDF fix JSON clean. Gate passed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: order, schedule, retry, alert",
      kicker: "1",
      covers: ["Introduction", "Why it matters"],
      blocks: [
        { type: "prose", md: "Pipelines are **many steps with dependencies, schedules and retries**. Orchestrators **run those steps in order** and **tell you when something breaks**. Every cloud offers **managed Airflow plus a native option**." },
        {
          type: "comparison",
          title: "The choice shapes how you write pipelines",
          rowHeader: "Style",
          columns: [{ title: "Written as" }],
          rows: [
            { label: "Airflow", cells: ["**Python DAGs**"] },
            { label: "Data Factory", cells: ["**Visual pipelines** (JSON underneath)"] },
            { label: "Step Functions / Workflows", cells: ["**JSON or YAML state machines**"] },
          ],
          note: "It also decides **how pipelines are tested** and **how portable** they are between clouds.",
        },
      ],
    },
    {
      id: "definition",
      heading: "Definition: managed Airflow plus a native service",
      kicker: "2",
      layout: "wide",
      covers: ["Definition"],
      blocks: [
        {
          type: "comparison",
          title: "Orchestration services per cloud",
          rowHeader: "Need",
          columns: [{ title: "AWS" }, { title: "Azure" }, { title: "Google Cloud" }],
          rows: [
            { label: "Managed Airflow", cells: ["MWAA", "Workflow Orchestration Manager in ADF (managed Airflow), or Airflow on AKS", "Cloud Composer"] },
            { label: "Native pipeline service", cells: ["Glue workflows, Step Functions", "Azure Data Factory / Fabric Data Factory pipelines", "Workflows, Cloud Scheduler"] },
            { label: "Event triggers", cells: ["EventBridge", "Event Grid, ADF storage event triggers", "Eventarc, Pub/Sub"] },
          ],
          note: "The printed note's definition table, as a grid. Azure's managed-Airflow offering has been renamed and its future announced more than once: check the current Azure docs before choosing Workflow Orchestration Manager.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: three models, one rule",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "Managed Airflow", md: "The provider runs the **scheduler, web server, metadata database and workers**. You **upload DAG files to a bucket** (S3 for MWAA, GCS for Composer); the scheduler parses them." },
            { term: "ADF", md: "Pipelines are **JSON definitions of activities** with **dependency conditions** (succeeded, failed, completed), triggered by **schedule, tumbling window or storage events**." },
            { term: "Step Functions / Workflows", md: "**State machines** in JSON or YAML; good for **short service-to-service flows** with branching and retries." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How a DAG reaches managed Airflow",
            desc: "A DAG file is copied into the environment's bucket (S3 for MWAA, GCS for Composer). The scheduler syncs and parses it from there, then hands tasks to the workers.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "dag", label: "orders_daily.py", shape: "doc" },
              { id: "bucket", label: "DAG bucket", sub: "S3 or GCS", shape: "db" },
              { id: "sched", label: "scheduler", sub: "syncs and parses", tone: "definition" },
              { id: "workers", label: "workers", sub: "run tasks" },
            ],
            edges: [
              { from: "dag", to: "bucket", label: "upload" },
              { from: "bucket", to: "sched", label: "sync" },
              { from: "sched", to: "workers", label: "queue tasks" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Orchestrate, do not compute",
            desc: "The orchestrator's small, shared workers trigger heavy work on compute engines (Spark, warehouse SQL, a container job) and monitor its status. The data never passes through the orchestrator's workers.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "orch", label: "orchestrator", tone: "definition" },
              { id: "eng", label: "compute engines", tone: "result" },
            ],
            nodes: [
              { id: "task", label: "task on a worker", sub: "small and shared", group: "orch" },
              { id: "spark", label: "Spark job", group: "eng" },
              { id: "wh", label: "warehouse SQL", group: "eng", shape: "db" },
              { id: "ctr", label: "container job", group: "eng" },
            ],
            edges: [
              { from: "task", to: "spark", label: "trigger, monitor" },
              { from: "task", to: "wh", label: "trigger, monitor" },
              { from: "task", to: "ctr", label: "trigger, monitor" },
            ],
            caption: "The orchestrator **triggers and monitors** heavy work; it does not run it on its own workers.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: deploy a DAG, retry a state, call BigQuery",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "aws s3 cp dags/orders_daily.py s3://acme-mwaa-dags/dags/\ngcloud composer environments storage dags import \\\n  --environment=acme-composer --location=europe-west1 --source=dags/orders_daily.py",
          caption: "Deploy a DAG to MWAA and to Composer, as printed. Not run here (needs cloud environments).",
          annotations: [
            { line: 1, note: "MWAA: **copy the file** into the environment's S3 DAG folder." },
            { line: 2, note: "Composer: import into the environment's **GCS** DAG folder." },
          ],
        },
        {
          type: "code", lang: "text",
          code: "{\n  \"StartAt\": \"RunGlue\",\n  \"States\": {\n    \"RunGlue\": {\n      \"Type\": \"Task\",\n      \"Resource\": \"arn:aws:states:::glue:startJobRun.sync\",\n      \"Parameters\": {\"JobName\": \"orders-to-silver\"},\n      \"Retry\": [{\"ErrorEquals\": [\"States.ALL\"], \"IntervalSeconds\": 60,\n                 \"MaxAttempts\": 2, \"BackoffRate\": 2.0}],\n      \"End\": true\n    }\n  }\n}",
          caption: "A Step Functions state with retry (Amazon States Language), as printed.",
          annotations: [
            { line: 2, note: "The machine starts at state `RunGlue`." },
            { line: 6, note: "`.sync`: **wait for the Glue job to finish**, not just start it.", tone: "definition" },
            { line: 8, note: "Retry **any error**, first after **60 s**..." },
            { line: 9, note: "...at most **2 retries**, doubling the wait each time." },
            { line: 10, note: "The only state: the machine ends here.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "What the Retry block does after each failure",
            lang: "python",
            code: "interval, max_attempts, backoff = 60, 2, 2.0   # from the printed Retry block\n\nwait = interval\nfor attempt in range(1, max_attempts + 1):\n    print(f\"attempt {attempt} failed -> retry after {wait:.0f} s\")\n    wait *= backoff\nprint(f\"attempt {max_attempts + 1} failed -> retries used up, the state fails\")",
            run: "cpython",
            output: { kind: "text", text: "attempt 1 failed -> retry after 60 s\nattempt 2 failed -> retry after 120 s\nattempt 3 failed -> retries used up, the state fails" },
            walkthrough: [
              { lines: [1, 1], md: "`IntervalSeconds`, `MaxAttempts` and `BackoffRate` from the printed state." },
              { lines: [3, 6], md: "Each retry waits the interval, then the interval **times the backoff rate**." },
              { lines: [7, 7], md: "`MaxAttempts` counts **retries**, so the job runs **at most 3 times** in total." },
            ],
            outputNote: "Simulates the worst case, where every attempt fails, with CPython. It models the printed settings only; Step Functions' optional jitter and maximum delay are not used there.",
          },
        },
        {
          type: "code", lang: "text",
          code: "main:\n  steps:\n    - load:\n        call: googleapis.bigquery.v2.jobs.insert\n        args:\n          projectId: acme-data-prod\n          body:\n            configuration:\n              query:\n                query: CALL marts.build_daily_sales()\n                useLegacySql: false\n        result: job\n    - done:\n        return: ${job.jobReference.jobId}",
          caption: "A Google Cloud Workflows definition, as printed.",
          annotations: [
            { line: 4, note: "Calls the **BigQuery jobs API** directly: no worker code." },
            { line: 10, note: "The SQL work runs **in BigQuery** (a stored procedure).", tone: "definition" },
            { line: 12, note: "Saves the API response as `job`." },
            { line: 14, note: "Returns the BigQuery **job id**.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: an Airflow DAG with a sensor",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from datetime import datetime\nfrom airflow import DAG\nfrom airflow.providers.amazon.aws.operators.glue import GlueJobOperator\nfrom airflow.providers.amazon.aws.sensors.s3 import S3KeySensor\n\nwith DAG(\"orders_daily\", start_date=datetime(2024, 1, 1),\n         schedule=\"@daily\", catchup=False,\n         default_args={\"retries\": 2}) as dag:\n    wait = S3KeySensor(task_id=\"wait_for_file\",\n                       bucket_key=\"s3://acme-raw/orders/dt={{ ds }}/_SUCCESS\",\n                       mode=\"reschedule\", timeout=6 * 3600)\n    transform = GlueJobOperator(task_id=\"to_silver\", job_name=\"orders-to-silver\",\n                                script_args={\"--run_date\": \"{{ ds }}\"})\n    wait >> transform",
          caption: "An Airflow DAG that runs on MWAA or Composer, triggering cloud services through provider operators, as printed. Not run here.",
          annotations: [
            { line: 7, note: "Daily; `catchup=False`: no automatic runs for past dates." },
            { line: 8, note: "Every task **retries twice**." },
            { line: 10, note: "Waits for the run date's `_SUCCESS` marker (`{{ ds }}`).", tone: "definition" },
            { line: 11, note: "`reschedule`: **frees the worker slot** between checks; gives up after **6 hours**.", tone: "result" },
            { line: 12, note: "The heavy work runs **in Glue**, not on the Airflow worker." },
            { line: 14, note: "Sensor first, then the Glue job." },
          ],
        },
        {
          type: "flow",
          direction: "right",
          nodes: [
            { id: "w", label: "wait_for_file", sub: "S3KeySensor" },
            { id: "t", label: "to_silver", sub: "GlueJobOperator", tone: "result" },
          ],
          edges: [{ from: "w", to: "t", label: "wait >> transform" }],
          caption: "The DAG's two tasks. On Composer the equivalents are `GCSObjectExistenceSensor` and `DataprocSubmitJobOperator` or `BigQueryInsertJobOperator`.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: a pipeline the orchestrator drives",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Trigger, wait, ingest, transform, test, publish",
            desc: "A schedule or event trigger starts the orchestrator (MWAA, Composer or ADF). The orchestrator waits for source data, then runs an ingest job, then Spark or warehouse SQL, then data quality checks, then publishes gold tables. The orchestrator also sends alerts on failure.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "sched", label: "trigger", sub: "schedule or event", shape: "pill" },
              { id: "orch", label: "orchestrator", sub: "MWAA / Composer / ADF", tone: "definition" },
              { id: "sensor", label: "wait for source data" },
              { id: "ingest", label: "ingest job" },
              { id: "transform", label: "Spark or warehouse SQL" },
              { id: "tests", label: "data quality checks" },
              { id: "publish", label: "publish gold tables", tone: "result" },
              { id: "alerts", label: "alerts on failure", tone: "warning" },
            ],
            edges: [
              { from: "sched", to: "orch" },
              { from: "orch", to: "sensor" },
              { from: "sensor", to: "ingest" },
              { from: "ingest", to: "transform" },
              { from: "transform", to: "tests" },
              { from: "tests", to: "publish" },
              { from: "orch", to: "alerts" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: choosing for three teams",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "comparison",
          title: "One choice per team",
          rowHeader: "Team",
          columns: [{ title: "Situation" }, { title: "Choice", tone: "result" }],
          rows: [
            { label: "A", cells: ["Already writes Airflow DAGs; runs on Google Cloud", "**Cloud Composer**"] },
            { label: "B", cells: ["Mostly copies SaaS and SQL Server data on Azure; few engineers", "**Data Factory pipelines**"] },
            { label: "C", cells: ["A 4-step flow (Lambda, Glue, notification) with branching", "**Step Functions**; Airflow would be overkill"] },
          ],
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
          type: "bullets", style: "cross",
          items: [
            "**Heavy processing on Airflow workers.**",
            "**Top-level code in DAG files** that calls APIs or databases on every parse.",
            "**No retries or timeouts**, or retries on **non-idempotent** tasks.",
            "**Several orchestrators for one pipeline** without clear ownership.",
            "**Hard-coding environment names** instead of using connections and variables.",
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
            "DAGs and ADF pipelines **in Git with CI deployment**.",
            "Every task **idempotent** and **parameterised by the run date**.",
            "**Deferrable operators** or **reschedule-mode sensors**.",
            "Size managed Airflow by **number of DAGs and concurrent tasks**; it **bills while running, even when idle**.",
            "Send failures to **alerts**, not only to the UI.",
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
        "MWAA vs Step Functions?",
        "What is an ADF integration runtime?",
        "Should the orchestrator transform data?",
        "How does Cloud Composer relate to Airflow?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why mode=\"reschedule\" on a long sensor?", md: "It **frees the worker slot** between checks, so a sensor waiting hours does not block other tasks." },
            { title: "Where do DAG files live in MWAA and Composer?", md: "In a **storage bucket**: S3 for MWAA, GCS for Composer. The scheduler syncs them from there." },
            { title: "A task loads a 5 GB CSV with pandas on the Airflow worker. What is wrong?", md: "The orchestrator is doing **heavy compute**. Workers are **small and shared**; push the work to Spark, a container job or the warehouse.", tone: "warning" },
            { title: "Should the orchestrator transform data?", md: "**No.** It triggers and monitors compute engines and records state. Heavy work on its workers makes scheduling **slow and fragile**." },
            { title: "What is an ADF integration runtime?", md: "The **compute that runs ADF copy and data flow activities**: Azure-hosted, **self-hosted** (on your machines, for private networks) or **Azure-SSIS** for legacy SSIS packages." },
            { title: "How does Cloud Composer relate to Airflow?", md: "It is **managed Airflow** on Google Cloud. You write standard Airflow DAGs; Google manages the scheduler, database, web server and workers **on GKE**." },
          ],
        },
        {
          type: "comparison",
          title: "MWAA vs Step Functions",
          columns: [{ title: "MWAA" }, { title: "Step Functions" }],
          rows: [
            { label: "What it is", cells: ["Airflow: **Python DAGs**", "A **serverless state machine**"] },
            { label: "Strengths", cells: ["Rich scheduling, **backfills**, large operator ecosystem", "Short **event-driven** flows with **branching**"] },
            { label: "Billing", cells: ["An **always-on** environment", "Per **transition or duration**"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Managed Airflow: MWAA, Composer, ADF Workflow Orchestration Manager.",
    "Native: Step Functions, ADF pipelines, Google Cloud Workflows.",
    "DAGs deployed via a bucket.",
    "Orchestrate, do not compute.",
    "Idempotent, parameterised, retried tasks.",
    "Reschedule or deferrable sensors.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 4, reason: "Mermaid flowchart source; redrawn natively as the pipeline diagram in section 6 with the same nodes and edges." }],
});
