import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-architecture.md (/notes/airflow-architecture). Converter D3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-architecture",
  sourceHash: "954a65d45f3c",
  title: "Airflow architecture: who does what between a DAG file and a running task",
  summary: "Airflow is an orchestrator split into cooperating services: the scheduler parses DAG files and queues ready task instances, the executor hands them to workers, the metadata database records every state, and the webserver reads that database to show it.",
  author: "D3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. Side-by-side read; code verbatim; every covers heading taught, Quick revision carried as takeaways; 4 cpython examples re-run and match; annotation/walkthrough line refs counted; links /notes/airflow-sensors, /notes/airflow-backfilling exist. Optional: syntax line-4 annotation (:129) could say `parallelism` is per scheduler in 2.x; the state-diagram caption (:109) says step 4, but scheduled/queued are in step 3 of the printed note (.md:40).", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 8 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-A airflow-sch/eduler (Compose figure); E-C group label postgres:16 partly under the DB icon."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: an orchestrator, not a processing engine",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Apache Airflow", md: "A platform for **authoring, scheduling and monitoring workflows written as Python code**. A workflow is a **DAG** (directed acyclic graph) of **tasks**. Airflow does **not move data itself**: it decides *when* each step runs, *in what order*, and *what happens when a step fails*." },
        {
          type: "glossary",
          items: [
            { term: "Scheduler", tone: "definition", md: "Parses DAG files, creates **DAG runs**, and queues task instances whose dependencies are met." },
            { term: "Executor", md: "The **strategy** the scheduler uses to run queued tasks: `LocalExecutor`, `CeleryExecutor`, `KubernetesExecutor`." },
            { term: "Workers", md: "Processes or pods that **actually execute task code**." },
            { term: "Metadata database", tone: "result", md: "PostgreSQL or MySQL holding DAG runs, task instance states, XComs, Connections and Variables." },
            { term: "Webserver", md: "The UI for inspecting runs and logs, and triggering or clearing tasks." },
            { term: "DAG folder", md: "The Python files that define DAGs, read by the scheduler (and by workers when running tasks)." },
          ],
        },
        {
          type: "comparison",
          title: "Why it matters: symptoms you can explain once you know the parts",
          columns: [{ title: "Likely cause" }, { title: "Component involved" }],
          rows: [
            { label: "DAG does not appear", cells: ["parse error, or the scheduler does not see the folder", "DAG folder + scheduler"], verdict: "bad" },
            { label: "Tasks stuck in `queued`", cells: ["no free worker or pool slot", "executor + workers"], verdict: "bad" },
            { label: "Slow scheduling", cells: ["heavy top-level code in DAG files", "scheduler (DAG processor)"], verdict: "bad" },
          ],
          note: "The interview version: *what happens between writing a DAG file and a task running?*",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: from DAG file to task state",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Five steps from a DAG file to a recorded task state",
            desc: "1 The DAG processor parses every file in the DAG folder repeatedly and serialises DAGs into the metadata DB. 2 For each due DAG the scheduler creates a DAG run for a data interval. 3 Task instances whose upstream tasks are done, per their trigger_rule, move to scheduled then queued. 4 The executor hands queued tasks to workers, which run them and write state back. 5 The webserver reads the same DB to show state and logs.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "parse", label: "1 Parse DAG folder", sub: "serialise DAGs into the DB", shape: "doc" },
              { id: "run", label: "2 Create DAG run", sub: "one per due data interval", tone: "definition" },
              { id: "queue", label: "3 scheduled → queued", sub: "upstream done per trigger_rule" },
              { id: "work", label: "4 Executor → worker", sub: "runs task, writes state", tone: "result" },
              { id: "ui", label: "5 Webserver", sub: "reads state and logs" },
              { id: "db", label: "Metadata DB", sub: "single source of truth", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "parse", to: "run" },
              { from: "run", to: "queue" },
              { from: "queue", to: "work" },
              { from: "parse", to: "db", label: "serialised DAGs", style: "dashed" },
              { from: "work", to: "db", label: "running / success / failed", style: "dashed" },
              { from: "ui", to: "db", label: "reads", style: "dashed" },
            ],
            steps: [
              { label: "The DAG processor parses files continuously", show: ["parse", "db"] },
              { label: "A due schedule becomes a DAG run", show: ["run"] },
              { label: "Ready task instances are scheduled, then queued", show: ["queue"] },
              { label: "Workers execute and report state", show: ["work"] },
              { label: "The UI reads the same database", show: ["ui"] },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "Task instance states written to the metadata DB",
            desc: "A task instance moves to scheduled, then queued, then running on a worker. The worker writes the outcome: success, failed, or up_for_retry when retries remain, which later goes back to scheduled.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "sc", label: "scheduled" },
              { id: "q", label: "queued", sub: "waiting for a slot" },
              { id: "r", label: "running", tone: "definition" },
              { id: "ok", label: "success", tone: "result" },
              { id: "f", label: "failed", tone: "warning" },
              { id: "u", label: "up_for_retry", tone: "warning" },
            ],
            edges: [
              { from: "sc", to: "q", label: "scheduler" },
              { from: "q", to: "r", label: "executor → worker" },
              { from: "r", to: "ok" },
              { from: "r", to: "f" },
              { from: "r", to: "u", label: "retries left" },
              { from: "u", to: "sc", style: "dashed" },
            ],
            caption: "The states named in the printed note's step 4. *Stuck in queued* = this arrow never fires.",
          },
        },
        { type: "margin", tone: "advanced", md: "**Airflow 2.x**: standalone DAG processor optional. **Airflow 3**: the DAG processor is a separate required component, and workers talk to an **API server** instead of the metadata DB directly." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and configuration: settings and start-up commands",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        { type: "callout", tone: "definition", title: "Config naming rule", md: "Every key in `airflow.cfg` can be set as an environment variable `AIRFLOW__<SECTION>__<KEY>` (double underscores)." },
        {
          type: "code", lang: "text",
          code: "export AIRFLOW__CORE__EXECUTOR=LocalExecutor\nexport AIRFLOW__DATABASE__SQL_ALCHEMY_CONN=postgresql+psycopg2://airflow:airflow@db:5432/airflow\nexport AIRFLOW__CORE__DAGS_FOLDER=/opt/airflow/dags\nexport AIRFLOW__CORE__PARALLELISM=32\nexport AIRFLOW__CORE__LOAD_EXAMPLES=False",
          annotations: [
            { line: 1, note: "Section `core`, key `executor`: which executor the scheduler uses." },
            { line: 2, note: "Metadata DB connection string (SQLAlchemy URI): PostgreSQL here." },
            { line: 3, note: "Where the scheduler looks for DAG files." },
            { line: 4, note: "Max task instances running at once across the installation." },
            { line: 5, note: "Hide the bundled example DAGs." },
          ],
        },
        {
          type: "code", lang: "text",
          code: "airflow db migrate          # create/upgrade the metadata schema (2.7+; older: airflow db init)\nairflow scheduler           # in one terminal\nairflow webserver --port 8080\nairflow standalone          # dev only: all-in-one with SQLite",
          caption: "Starting the components locally.",
          annotations: [
            { line: 1, note: "Create/upgrade the metadata schema first.", tone: "definition" },
            { line: 2, note: "Scheduler and webserver are separate long-running processes." },
            { line: 4, note: "All-in-one with SQLite: development only.", tone: "warning" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: the services as Docker Compose",
      kicker: "4",
      layout: "two-col",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "services:\n  postgres:\n    image: postgres:16\n  airflow-scheduler:\n    image: apache/airflow:2.9.3\n    command: scheduler\n  airflow-webserver:\n    image: apache/airflow:2.9.3\n    command: webserver\n    ports: [\"8080:8080\"]",
          caption: "A minimal Docker Compose sketch of the services.",
          annotations: [
            { line: 2, note: "Metadata database container.", tone: "result" },
            { line: 6, note: "Same image, different `command`: one process per component." },
            { line: 10, note: "Only the webserver exposes a port (the UI)." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "The Compose sketch: three containers, one image",
            desc: "Two containers run the apache/airflow:2.9.3 image with different commands: scheduler and webserver. The webserver publishes port 8080. Both use the postgres:16 container as the metadata database.",
            provenance: "conceptual",
            groups: [
              { id: "img", label: "apache/airflow:2.9.3", tone: "definition" },
              { id: "store", label: "postgres:16", style: "dashed" },
            ],
            nodes: [
              { id: "sch", label: "airflow-scheduler", sub: "command: scheduler", group: "img", shape: "service" },
              { id: "web", label: "airflow-webserver", sub: "command: webserver", group: "img", shape: "service" },
              { id: "pg", label: "postgres", sub: "metadata DB", group: "store", shape: "db", tone: "result" },
              { id: "user", label: "browser", sub: "port 8080", shape: "actor" },
            ],
            edges: [
              { from: "sch", to: "pg", label: "writes runs, states" },
              { from: "web", to: "pg", label: "reads" },
              { from: "user", to: "web", label: "8080:8080" },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: everything meets at the metadata database",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Scheduler, executor, workers, metadata DB and webserver",
            desc: "DAG files feed the scheduler. The scheduler writes to the metadata DB and sends tasks to the executor queue. The executor hands tasks to workers (with Celery via a broker such as Redis). Workers write state to the metadata DB. The webserver UI reads the metadata DB. The scheduler and the webserver never talk to each other directly.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "ctl", label: "control: decides what runs", tone: "definition" },
              { id: "exe", label: "execution: runs task code" },
              { id: "state", label: "state", tone: "result", style: "dashed" },
            ],
            nodes: [
              { id: "dags", label: "DAG files", shape: "doc" },
              { id: "scheduler", label: "Scheduler", group: "ctl", shape: "service" },
              { id: "executor", label: "Executor / queue", sub: "Celery: broker e.g. Redis", group: "exe", shape: "queue" },
              { id: "workers", label: "Workers", group: "exe", shape: "service" },
              { id: "metadb", label: "Metadata DB", group: "state", shape: "db", tone: "result" },
              { id: "webserver", label: "Webserver UI", shape: "actor" },
            ],
            edges: [
              { from: "dags", to: "scheduler" },
              { from: "scheduler", to: "metadb" },
              { from: "scheduler", to: "executor" },
              { from: "executor", to: "workers" },
              { from: "workers", to: "metadb" },
              { from: "webserver", to: "metadb" },
            ],
            notes: [{ target: "webserver", md: "No direct line to the scheduler: both go through the DB.", tone: "warning" }],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: tasks stuck in queued",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "`CeleryExecutor`, **three workers**. Tasks sit in `queued` for minutes. The UI shows every worker slot (`worker_concurrency`) busy with **long sensors in `poke` mode**." },
        {
          type: "compare",
          left: {
            title: "poke: the slot is held",
            tone: "warning",
            blocks: [
              { type: "bullets", style: "cross", items: ["Sensor occupies a worker slot **between checks** too.", "All slots busy waiting → new tasks stay `queued`."] },
            ],
          },
          right: {
            title: "mode=\"reschedule\": the slot is freed",
            tone: "result",
            blocks: [
              { type: "bullets", style: "check", items: ["Sensor releases the slot between checks.", "Queued tasks get slots → **the queue drains**."] },
            ],
          },
          verdict: "The fix the team applied: switch the sensors to `mode=\"reschedule\"`. See [Sensors](/notes/airflow-sensors).",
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
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "Moving large data **through workers or XCom**, as if Airflow were a processing engine." }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "Airflow **triggers** Spark, a warehouse or containers; data stays there." }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "SQLite or `SequentialExecutor` **in production**.",
            "Heavy work (DB queries, API calls) at DAG-file **top level**: it runs on every parse.",
            "Workers with **different code or packages** than the scheduler sees.",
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
          title: "Keep the control plane light",
          columns: [{ title: "Do" }, { title: "Why" }],
          rows: [
            { label: "DAG files", cells: ["keep them cheap to import", "the scheduler parses them continuously"], verdict: "good" },
            { label: "Concurrency", cells: ["size `parallelism`, pools, `max_active_tasks`", "match downstream system limits"], verdict: "good" },
            { label: "Heavy compute", cells: ["push to Spark, a warehouse or containers", "Airflow only triggers it"], verdict: "good" },
            { label: "Metadata DB", cells: ["managed PostgreSQL; prune with `airflow db clean`", "all state lives there"], verdict: "good" },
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
        "What are the main components of Airflow?",
        "What does the executor do?",
        "Why is the metadata database critical?",
        "Why do tasks get stuck in queued?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Which component turns a schedule into DAG runs?", md: "The **scheduler**." },
            { title: "Why is SQLite only fine for local testing?", md: "It allows **no concurrent writers**, so only the `SequentialExecutor` works with it; production needs PostgreSQL or MySQL." },
            { title: "A DAG file has a syntax error. Where do you see it?", md: "An **import error** banner in the webserver, or `airflow dags list-import-errors`." },
            { title: "Main components of Airflow?", md: "Scheduler, executor, workers, metadata DB, webserver, plus the DAG folder. Scheduler decides; workers run; DB records; webserver displays." },
            { title: "What does the executor do?", md: "Defines **how** queued task instances run: subprocesses (`LocalExecutor`), a Celery worker pool (`CeleryExecutor`), or one pod per task (`KubernetesExecutor`)." },
            { title: "Why is the metadata database critical?", md: "All state lives there: DAG runs, task states, XComs, Connections, Variables. If it is down, **scheduling stops and the UI breaks**." },
            { title: "Why do tasks get stuck in queued?", md: "No free capacity: worker slots, pool slots, `parallelism` or `max_active_tasks` exhausted, or workers not running." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Airflow orchestrates; it does not process big data itself.",
    "Scheduler parses DAGs, creates runs, queues tasks.",
    "Executor + workers run tasks.",
    "Metadata DB stores all state; webserver reads it.",
    "Use PostgreSQL/MySQL in production, not SQLite.",
    "Keep DAG top-level code light.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 5 with the same nodes and edges." }],
});
