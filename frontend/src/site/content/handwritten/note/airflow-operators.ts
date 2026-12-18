import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-operators.md (/notes/airflow-operators). Converter D3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-operators",
  sourceHash: "e4be7b54f287",
  title: "Airflow operators: reusable templates for tasks",
  summary: "An operator is a class whose execute(context) does the work; instantiating it in a DAG creates a task, its template_fields are rendered with Jinja on the worker just before execute(), and its return value usually lands in XCom.",
  author: "D3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. Annotation lines correct in both code blocks; link /notes/airflow-sensors exists; template_fields, execute, XCom return value match. Optional: lanes diagram (:50) labels parse time '(scheduler)'; workers also re-parse the DAG file (and run constructors) before each task, which is why constructors must stay cheap.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 9 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-A execute(context/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: class = operator, instance = task",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Operator", md: "A **class** whose `execute(context)` method does the work: a reusable template for a kind of task. **Instantiating** an operator in a DAG creates a **task**." },
        {
          type: "glossary",
          items: [
            { term: "Action operators", tone: "definition", md: "`BashOperator`, `PythonOperator`, `SQLExecuteQueryOperator`, `KubernetesPodOperator`." },
            { term: "Transfer operators", md: "Move data between systems, e.g. `S3ToRedshiftOperator`." },
            { term: "Sensors", tone: "warning", md: "Wait for a condition. See [Sensors](/notes/airflow-sensors)." },
            { term: "EmptyOperator", md: "Does nothing: grouping and join points (replaced `DummyOperator`)." },
            { term: "Provider packages", tone: "advanced", md: "`apache-airflow-providers-postgres`, `-amazon`, `-google`... add operators and hooks for external systems." },
          ],
        },
        { type: "margin", tone: "result", md: "**Why it matters**: the right operator keeps DAGs short and puts connection handling, retries and templating in **tested code** instead of ad-hoc scripts." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: parse time vs run time",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "lanes",
            title: "When each part of an operator is evaluated",
            desc: "At parse time, in the scheduler's DAG processor, the constructor arguments are evaluated. At run time, on a worker, fields listed in template_fields are rendered with Jinja, then execute() runs, and its return value is pushed to XCom as return_value for most operators.",
            provenance: "conceptual",
            direction: "right",
            lanes: [
              { id: "parse", label: "parse time (scheduler)" },
              { id: "run", label: "run time (worker)" },
            ],
            nodes: [
              { id: "ctor", label: "constructor args evaluated", sub: "keep it cheap", lane: "parse", tone: "warning" },
              { id: "tpl", label: "render template_fields", sub: "{{ ds }}, {{ params.x }}", lane: "run", tone: "definition" },
              { id: "exe", label: "execute(context)", lane: "run" },
              { id: "x", label: "XCom return_value", sub: "for most operators", lane: "run", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "ctor", to: "tpl", label: "task scheduled" },
              { from: "tpl", to: "exe" },
              { from: "exe", to: "x", label: "return value" },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["bash_command (as written)"], rows: [["python /opt/jobs/extract.py --date {{ ds }}"]], caption: "parse time: a plain string" }],
          op: "Jinja render, run with ds = 2024-01-01",
          opLang: "text",
          output: { type: "table", columns: ["bash_command (rendered)"], rows: [["python /opt/jobs/extract.py --date 2024-01-01"]], tone: "result", caption: "run time, just before execute()" },
          caption: "`bash_command` is in `BashOperator.template_fields`. The logical date is an illustrative example; `{{ ds }}` renders as `YYYY-MM-DD`.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: four operator types in one DAG",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from datetime import datetime\nfrom airflow import DAG\nfrom airflow.operators.bash import BashOperator\nfrom airflow.operators.python import PythonOperator\nfrom airflow.operators.empty import EmptyOperator\nfrom airflow.providers.common.sql.operators.sql import SQLExecuteQueryOperator\n\ndef _transform(**context):\n    print(\"interval\", context[\"data_interval_start\"], context[\"data_interval_end\"])\n\nwith DAG(\"ops_demo\", start_date=datetime(2024, 1, 1), schedule=\"@daily\", catchup=False):\n    start = EmptyOperator(task_id=\"start\")\n    extract = BashOperator(\n        task_id=\"extract\",\n        bash_command=\"python /opt/jobs/extract.py --date {{ ds }}\",\n    )\n    transform = PythonOperator(task_id=\"transform\", python_callable=_transform)\n    load = SQLExecuteQueryOperator(\n        task_id=\"load\",\n        conn_id=\"warehouse\",\n        sql=\"CALL load_sales('{{ ds }}')\",\n    )\n    end = EmptyOperator(task_id=\"end\")\n    start >> extract >> transform >> load >> end",
          annotations: [
            { line: 8, note: "`**context`: the run's context dict." },
            { line: 9, note: "Reads the data interval at run time." },
            { line: 12, note: "No-op entry point." },
            { line: 15, note: "Templated: `{{ ds }}` renders per run.", tone: "definition" },
            { line: 20, note: "A Connection, not a password.", tone: "result" },
            { line: 21, note: "`sql` is templated too." },
            { line: 24, note: "Instances wired into the graph." },
          ],
        },
        {
          type: "comparison",
          title: "Which operator does what here",
          columns: [{ title: "Operator" }, { title: "Work" }],
          rows: [
            { label: "start / end", cells: ["`EmptyOperator`", "nothing: entry and exit markers"] },
            { label: "extract", cells: ["`BashOperator`", "runs a shell command"] },
            { label: "transform", cells: ["`PythonOperator`", "calls `_transform`"] },
            { label: "load", cells: ["`SQLExecuteQueryOperator`", "runs SQL on `warehouse`"] },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: a custom operator for a repeated pattern",
      kicker: "4",
      layout: "two-col",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from airflow.models.baseoperator import BaseOperator\nfrom airflow.providers.postgres.hooks.postgres import PostgresHook\n\nclass RowCountCheckOperator(BaseOperator):\n    template_fields = (\"table\",)\n\n    def __init__(self, table: str, conn_id: str, min_rows: int = 1, **kwargs):\n        super().__init__(**kwargs)\n        self.table, self.conn_id, self.min_rows = table, conn_id, min_rows\n\n    def execute(self, context):\n        count = PostgresHook(postgres_conn_id=self.conn_id).get_first(\n            f\"SELECT COUNT(*) FROM {self.table}\"\n        )[0]\n        if count < self.min_rows:\n            raise ValueError(f\"{self.table} has only {count} rows\")\n        return count",
          annotations: [
            { line: 4, note: "Subclass `BaseOperator`." },
            { line: 5, note: "`table` can use Jinja.", tone: "definition" },
            { line: 8, note: "Pass `task_id`, retries... to the base class." },
            { line: 11, note: "The work: runs on the worker." },
            { line: 12, note: "Hook reads credentials from the Connection." },
            { line: 16, note: "Raise to fail the task.", tone: "warning" },
            { line: 17, note: "Returned count → XCom.", tone: "result" },
          ],
        },
        {
          type: "flow", direction: "down",
          nodes: [
            { id: "q", label: "SELECT COUNT(*) FROM table", sub: "via PostgresHook(conn_id)" },
            { id: "c", label: "count < min_rows?", shape: "diamond" },
            { id: "f", label: "raise ValueError", sub: "task fails", tone: "warning" },
            { id: "r", label: "return count", sub: "→ XCom return_value", tone: "result" },
          ],
          edges: [
            { from: "q", to: "c" },
            { from: "c", to: "f", label: "yes" },
            { from: "c", to: "r", label: "no" },
          ],
          caption: "`RowCountCheckOperator.execute()` as a decision.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: EmptyOperators frame the graph",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "ops_demo: start → extract → transform → load → end",
            desc: "start (EmptyOperator) leads to extract (BashOperator), transform (PythonOperator), load (SQL operator) and end (EmptyOperator). EmptyOperators mark clear entry and exit points, which makes fan-in and fan-out easier to wire.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "start", label: "start", sub: "EmptyOperator", shape: "pill" },
              { id: "extract", label: "extract", sub: "BashOperator" },
              { id: "transform", label: "transform", sub: "PythonOperator" },
              { id: "load", label: "load", sub: "SQL operator", tone: "definition" },
              { id: "done", label: "end", sub: "EmptyOperator", shape: "pill", tone: "result" },
            ],
            edges: [
              { from: "start", to: "extract" },
              { from: "extract", to: "transform" },
              { from: "transform", to: "load" },
              { from: "load", to: "done" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: replace hand-rolled connections",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: { title: "Before", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["`psycopg2.connect()` inside `PythonOperator`s", "**hard-coded passwords**", "no templating"] }] },
          right: { title: "After", tone: "result", blocks: [{ type: "code", lang: "python", code: "SQLExecuteQueryOperator(conn_id=\"warehouse\")" }, { type: "bullets", style: "check", items: ["credentials in an Airflow **Connection**", "**templating for free**"] }] },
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
          left: { title: "Deprecated", tone: "warning", blocks: [{ type: "code", lang: "python", code: "from airflow.operators.bash_operator import BashOperator" }, { type: "prose", md: "Also `DummyOperator`." }] },
          right: { title: "Current", tone: "result", blocks: [{ type: "code", lang: "python", code: "from airflow.operators.bash import BashOperator" }, { type: "prose", md: "And `EmptyOperator`." }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Calling an operator's logic **at parse time** (e.g. running a query in the constructor).",
            "Expecting Jinja in a **non-templated** argument.",
            "Running **heavy pandas jobs on the worker** instead of in a warehouse or container.",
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
            "Prefer **provider operators and hooks** over hand-written clients.",
            "**Pin provider versions** alongside Airflow constraints.",
            "`KubernetesPodOperator` or similar to **isolate heavy or conflicting dependencies**.",
            "Keep operator **constructors cheap**.",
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
        "What is the difference between an operator and a task?",
        "What is a hook?",
        "What is EmptyOperator for?",
        "When are templates rendered?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "No-op join point?", md: "`EmptyOperator`." },
            { title: "Is `bash_command` templated?", md: "Yes: it is in `BashOperator.template_fields`, so `{{ ds }}` renders at run time." },
            { title: "Operator or `@task`?", md: "`@task` for custom Python logic; an existing operator when one fits the external system." },
            { title: "Operator vs task?", md: "Operator = class (template); task = an instance of it inside a DAG with a `task_id`." },
            { title: "What is a hook?", md: "A low-level client for an external system that reads credentials from a Connection. Operators usually use hooks internally." },
            { title: "What is EmptyOperator for?", md: "Start/end markers, joining branches, placeholders." },
            { title: "When are templates rendered?", md: "At task run time on the worker, just before `execute()`, only for fields in `template_fields`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Operator = class; task = its instance.",
    "Core: BashOperator, PythonOperator, EmptyOperator.",
    "Providers add system-specific operators and hooks.",
    "Jinja renders `template_fields` at run time.",
    "Return value of `execute()` goes to XCom.",
    "Keep heavy compute outside the worker.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the flow diagram in section 5 with the same nodes and edges." }],
});
