import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-variables.md (/notes/airflow-variables). Converter D3b. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-variables",
  sourceHash: "ba567ec455b2",
  title: "Airflow Variables: runtime config, read at the right time",
  summary: "A Variable is a global key/value (string or JSON) resolved from a secrets backend, then AIRFLOW_VAR_<KEY> env vars, then the metadata DB; read it in templates or inside tasks at run time, never with a top-level Variable.get that runs on every DAG parse.",
  author: "D3b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. Converter flag (source correction) is incomplete. The source says the file is parsed 'every few seconds per file' (airflow-variables.md:27). The sheet replaces it with 'the scheduler re-parses every DAG file continuously' (why callout :54, interview :231). That is itself imprecise: the DAG processor loops continuously, but each file is re-parsed at most every min_file_process_interval (default 30 s). It also differs from the printed note without saying so; the only margin (:170) covers the 'thousands per minute' figure, and the 30 s default sits only in the model's outputNote (:123). Fix: in :54 and :231 say 'each DAG file is re-parsed periodically (by default at most every 30 s, min_file_process_interval)', and add a margin in the why section: 'The printed note says every few seconds per file; the default is every 30 s.'", "Everything else checked: lookup order (secrets backend, AIRFLOW_VAR_ env var, metadata DB), KeyError without default_var, Jinja var.value/var.json, 200 x 3 x 2 = 1200 arithmetic and the 'thousands' margin; cpython example re-run and matches; code verbatim.", "Visual: changes-requested. Lookup-order flow, first node: label `Variable.get(\"raw_bucket\")` is a 26-character unbreakable token (rule 9); at 390 px the closing ')' drops onto its own line. Fix: 'Variable.get(...)' with the key in the sub, or 'get(\"raw_bucket\")'.", "Checks: Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 7 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): none.", "X4: fixed why callout + interview reworded to periodic re-parse (30 s default), margin added in why section, Variable.get node label shortened (lookup-order flow)", "HP1 re-check: why callout and interview say each file is re-parsed periodically (at most every 30 s by default, min_file_process_interval); margin notes the printed 'every few seconds'; lookup node 'Variable.get(...)' with key in sub fits at 390 px. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: config that changes without a deploy",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Variable", md: "A **global key/value pair**: a string, or JSON read with `deserialize_json=True`. It holds settings that change **without code deploys**: a bucket name, a feature flag, a list of regions." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How a Variable (or a Connection) is resolved",
            desc: "Variable.get(key) checks the secrets backend first, then an environment variable AIRFLOW_VAR_<KEY>, and only then the metadata DB. Connections use the same order with AIRFLOW_CONN_<CONN_ID>. The first source that has the key wins; if none has it and no default is given, a KeyError is raised.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "get", label: "Variable.get(...)", sub: "key: raw_bucket", shape: "pill" },
              { id: "sb", label: "1. secrets backend", sub: "if configured", tone: "advanced" },
              { id: "env", label: "2. env var", sub: "AIRFLOW_VAR_RAW_BUCKET", tone: "definition" },
              { id: "db", label: "3. metadata DB", sub: "a DB query", shape: "db" },
              { id: "ke", label: "KeyError", sub: "unless default_var=", tone: "warning" },
            ],
            edges: [
              { from: "get", to: "sb" },
              { from: "sb", to: "env", label: "not found" },
              { from: "env", to: "db", label: "not found" },
              { from: "db", to: "ke", label: "not found" },
            ],
            caption: "First hit wins. **Connections** resolve in the same order (`AIRFLOW_CONN_<CONN_ID>`). Only step 3 costs a database query.",
          },
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: where the call sits decides its cost",
      kicker: "2",
      covers: ["Why it matters", "How it works"],
      blocks: [
        { type: "callout", tone: "warning", title: "A common performance bug", md: "A **top-level** `Variable.get()` runs **every time the scheduler parses the file**, and each DAG file is re-parsed periodically (by default at most every 30 s, `min_file_process_interval`). Each parse is another lookup." },
        { type: "margin", tone: "advanced", md: "The printed note says every few seconds per file; the default is every 30 s." },
        {
          type: "comparison",
          title: "Same call, three places",
          columns: [{ title: "When it runs" }, { title: "Where" }, { title: "How often" }],
          rows: [
            { label: "Top level of the DAG file", cells: ["**parse time**", "scheduler (DAG processor)", "**repeatedly**, every parse"], verdict: "bad" },
            { label: "Inside a task", cells: ["run time", "worker", "once per task run"], verdict: "good" },
            { label: "Jinja template", cells: ["run time (rendering)", "worker", "once per task run"], verdict: "good" },
          ],
          note: "`Variable.get(\"key\")` does a lookup **when it executes**. Templates: `{{ var.value.key }}`, `{{ var.json.key.field }}`.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: CLI, env var, and bad vs good reads",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "airflow variables set raw_bucket s3://lake-raw\nairflow variables set etl_config '{\"regions\": [\"eu\", \"us\"], \"batch_size\": 5000}'\nairflow variables get raw_bucket\nairflow variables import variables.json\nexport AIRFLOW_VAR_RAW_BUCKET=s3://lake-raw",
          caption: "Manage Variables from the CLI, or define one as an environment variable.",
          annotations: [
            { line: 1, note: "Plain string value." },
            { line: 2, note: "A JSON value: one Variable holding a whole config.", tone: "result" },
            { line: 4, note: "Bulk load from a version-controlled file." },
            { line: 5, note: "Env var form: found **before** the DB, so no DB query.", tone: "definition" },
          ],
        },
        {
          type: "code", lang: "python",
          code: "from datetime import datetime\nfrom airflow import DAG\nfrom airflow.decorators import task\nfrom airflow.models import Variable\nfrom airflow.operators.bash import BashOperator\n\n# BAD: runs on every DAG file parse\n# bucket = Variable.get(\"raw_bucket\")\n\nwith DAG(\"vars_demo\", start_date=datetime(2024, 1, 1), schedule=\"@daily\", catchup=False):\n    # GOOD: template, rendered at run time\n    copy = BashOperator(\n        task_id=\"copy\",\n        bash_command=\"aws s3 cp /tmp/out.csv {{ var.value.raw_bucket }}/{{ ds }}/\",\n    )\n\n    # GOOD: read inside the task\n    @task\n    def plan():\n        cfg = Variable.get(\"etl_config\", deserialize_json=True)\n        return cfg[\"regions\"]\n\n    copy >> plan()",
          annotations: [
            { line: 8, note: "BAD (commented out): this would run on **every DAG file parse**.", tone: "warning" },
            { line: 14, note: "GOOD: the template is rendered **at run time** on the worker.", tone: "result" },
            { line: 20, note: "GOOD: read **inside the task**; JSON comes back as a dict.", tone: "result" },
            { line: 21, note: "Use one field of the config." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: one JSON Variable, and the lookup order run",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "batch_size = \"{{ var.json.etl_config.batch_size }}\"",
          caption: "One JSON Variable instead of many small ones: read a field in a template.",
        },
        {
          type: "example",
          example: {
            title: "A model of the lookup order, counting DB queries",
            lang: "python",
            code: "import os\n\nsecrets_backend = {}                        # nothing configured here\nos.environ[\"AIRFLOW_VAR_RAW_BUCKET\"] = \"s3://lake-raw\"\nmetadata_db = {\"etl_config\": '{\"regions\": [\"eu\", \"us\"], \"batch_size\": 5000}'}\ndb_queries = 0\n\ndef variable_get(key):\n    global db_queries\n    if key in secrets_backend:                       # 1. secrets backend\n        return secrets_backend[key]\n    env = os.environ.get(\"AIRFLOW_VAR_\" + key.upper())\n    if env is not None:                              # 2. AIRFLOW_VAR_<KEY>\n        return env\n    db_queries += 1                                  # 3. metadata DB\n    return metadata_db[key]\n\nprint(variable_get(\"raw_bucket\"), \"| DB queries:\", db_queries)\nprint(variable_get(\"etl_config\"), \"| DB queries:\", db_queries)\n\nfiles, calls_per_file, parses_per_minute = 200, 3, 2   # one parse every 30 s\nprint(\"top-level reads per minute:\", files * calls_per_file * parses_per_minute)",
            run: "cpython",
            output: { kind: "text", text: "s3://lake-raw | DB queries: 0\n{\"regions\": [\"eu\", \"us\"], \"batch_size\": 5000} | DB queries: 1\ntop-level reads per minute: 1200" },
            walkthrough: [
              { lines: [3, 6], md: "Three stores: an empty secrets backend, one env var, one DB row. Plain dicts stand in for Airflow." },
              { lines: [8, 16], md: "The resolution order from the printed note: backend, then `AIRFLOW_VAR_<KEY>`, then the DB (counted)." },
              { lines: [18, 19], md: "`raw_bucket` comes from the env var (**0** queries); `etl_config` needs the DB (**1**)." },
              { lines: [21, 22], md: "The practical example: 200 files x 3 top-level calls, assuming one parse per file every 30 s." },
            ],
            outputNote: "A model of Airflow's lookup, not Airflow itself. The 30-second parse rate is an assumption (Airflow's default `min_file_process_interval`); more DAG processors or a lower interval mean more queries.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: parse time vs run time",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Two paths to the metadata DB, very different costs",
            desc: "The scheduler parses the DAG file; a top-level Variable.get hits the metadata DB on every parse. The worker runs the task; a Variable.get inside the task hits the DB once per run.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "scheduler", label: "Scheduler parses DAG file", shape: "service", tone: "warning" },
              { id: "worker", label: "Worker runs task", shape: "service", tone: "result" },
              { id: "metadb", label: "Metadata DB", shape: "db" },
            ],
            edges: [
              { from: "scheduler", to: "metadb", label: "top-level get: DB hit every parse", tone: "warning" },
              { from: "worker", to: "metadb", label: "get in task: one hit per run", tone: "result" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn. The **same call** costs very different amounts depending on where it sits.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: 200 files, 3 calls each",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Symptom", md: "200 DAG files each call `Variable.get` **three times at top level**.", tone: "warning" },
            { title: "Effect", md: "The metadata DB sees **thousands of queries per minute** and DAG parsing slows.", tone: "warning" },
            { title: "Fix", md: "Move the reads into **templates**.", tone: "result" },
          ],
        },
        { type: "margin", tone: "advanced", md: "The example above computes 1200 reads per minute for one parse per file every 30 s. Faster parsing or several DAG processors push it into the thousands the note describes." },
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
          left: { title: "Raises KeyError if missing", tone: "warning", blocks: [{ type: "code", lang: "python", code: "Variable.get(\"k\")" }] },
          right: { title: "Safe default", tone: "result", blocks: [{ type: "code", lang: "python", code: "Variable.get(\"k\", default_var=None)" }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "`Variable.get` at **module top level**.",
            "Using Variables to **pass data between tasks**.",
            "**Many tiny Variables** instead of one JSON config.",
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
            "Read in **templates** or **inside tasks**.",
            "Env vars or a secrets backend for **read-heavy** values (no DB hit).",
            "Group related settings in **JSON**.",
            "**Version-control** Variable definitions (`airflow variables import`).",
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
        "Why should you not call Variable.get at the top level of a DAG file?",
        "Variables vs Connections?",
        "Variables vs XCom?",
        "How do you read a Variable without a DB query?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How do you read a JSON field in a template?", md: "`{{ var.json.etl_config.batch_size }}`." },
            { title: "Why not store passwords in Variables?", md: "Use **Connections or a secrets backend**; Variables are for config, though names containing \"password\"/\"secret\" are masked." },
            { title: "XCom or Variable for a row count produced by today's run?", md: "**XCom**: it is per-run data." },
            { title: "Why no `Variable.get` at the top level?", md: "Each DAG file is re-parsed periodically (by default at most every 30 s, `min_file_process_interval`), so each parse queries the backend, slowing parsing and loading the metadata DB." },
            { title: "How do you read a Variable without a DB query?", md: "Define it as `AIRFLOW_VAR_<KEY>` or in a **secrets backend**; those are checked before the DB." },
          ],
        },
        {
          type: "comparison",
          title: "Variables vs Connections vs XCom",
          columns: [{ title: "Variable" }, { title: "Connection" }, { title: "XCom" }],
          rows: [
            { label: "Holds", cells: ["general **configuration**", "**credentials** for external systems, structured fields", "**runtime values** between tasks"] },
            { label: "Scope", cells: ["global, long-lived", "global", "per DAG run (and task)"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Variable = global config key/value.",
    "Lookup: secrets backend, `AIRFLOW_VAR_` env, DB.",
    "Never `Variable.get` at top level.",
    "Templates: `{{ var.value.x }}`, `{{ var.json.x.y }}`.",
    "Not for secrets, not for task data.",
    "One JSON Variable beats many.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 5 with the same three nodes and two labelled edges." }],
});
