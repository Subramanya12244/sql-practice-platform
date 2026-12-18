import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-xcom.md (/notes/airflow-xcom). Converter D3b. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-xcom",
  sourceHash: "623c8926b66c",
  title: "Airflow XCom: passing small values between tasks",
  summary: "An XCom is a small key/value record in the metadata DB scoped to a DAG run, task and map index; return values are pushed as return_value, xcom_pull reads them, TaskFlow arguments pull them and create the dependency, and anything large belongs in storage with only its path passed.",
  author: "D3b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. Misleading arrow (converter rule 9): the 'Anatomy of one XCom record' diagram (:42) draws a single edge key -> value labelled 'identifies', so the figure says the key alone identifies the value. The desc (:27) and the rest of the sheet correctly say the identity is dag_id + run_id + task_id + map_index + key; pulling by key alone is a common learner mistake. Fix: draw the edge from the identity group (or every scope node) to value, or relabel it 'row holds' with a note that all five fields form the identity.", "Everything else checked: return_value key, multiple_outputs pushing each dict key, size limits and metadata-DB bloat, the pull sequence direction; cpython examples (58 bytes, scoping model) re-run and match; code verbatim. Optional: real run_ids include the time (scheduled__2024-01-01T00:00:00+00:00); the example is labelled a model.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 9 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): none.", "X4: fixed anatomy edge relabelled \"row holds\" + margin saying all five fields form the identity", "HP1 re-check: anatomy edge relabelled 'row holds' and a margin states that all five fields form the identity and key alone does not. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a mailbox in the metadata DB",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "XCom (cross-communication)", md: "A **key/value record** stored in the **metadata DB**, scoped to a **DAG run, task and map index**. Tasks run in separate processes, often on separate machines; XCom is Airflow's built-in way to hand a **small value** from one task to another. A task's return value uses the default key **`return_value`**." },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Anatomy of one XCom record",
            desc: "An XCom row is identified by dag_id, run_id, task_id, map_index and key, and holds a JSON-serialisable value. For a return value the key is return_value.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "scope", label: "identity (scope)", tone: "definition" },
              { id: "payload", label: "payload", tone: "result" },
            ],
            nodes: [
              { id: "dag", label: "dag_id", sub: "xcom_classic", group: "scope" },
              { id: "run", label: "run_id", sub: "one DAG run", group: "scope" },
              { id: "task", label: "task_id", sub: "extract", group: "scope" },
              { id: "mi", label: "map_index", sub: "-1 if not mapped", group: "scope" },
              { id: "key", label: "key", sub: "return_value / row_count", group: "scope" },
              { id: "val", label: "value", sub: "small, JSON-serialisable", group: "payload", shape: "doc" },
            ],
            edges: [{ from: "key", to: "val", label: "row holds" }],
          },
        },
        { type: "margin", tone: "warning", md: "All five identity fields together (`dag_id`, `run_id`, `task_id`, `map_index`, `key`) identify the value. The key alone does not: pulling by key only is a common mistake." },
        {
          type: "compare",
          left: { title: "Used well", tone: "result", blocks: [{ type: "prose", md: "Replaces fragile tricks like **shared local files**." }] },
          right: { title: "Misused", tone: "warning", blocks: [{ type: "prose", md: "**Bloats the metadata DB** and slows the scheduler." }] },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: push, pull, and TaskFlow",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "automatic push", md: "A value returned from `PythonOperator` or `@task` is pushed (`do_xcom_push=True` by default)." },
            { term: "ti.xcom_push(key=..., value=...)", md: "Pushes explicitly under your own key." },
            { term: "ti.xcom_pull(task_ids=..., key=...)", md: "Reads it." },
            { term: "TaskFlow", md: "Passing `extract()` into `load(...)` is an **implicit pull plus a dependency**.", tone: "result" },
            { term: "Serialisation", md: "Values must be JSON-serialisable (or supported by the serialiser). Large objects belong in storage; a **custom XCom backend** can store them in S3/GCS transparently.", tone: "warning" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "TaskFlow: one argument, two effects",
            desc: "The return value of extract() is pushed as an XCom. Passing it into load(...) makes Airflow pull it at run time and also adds the dependency extract before load.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "e", label: "extract()", sub: "returns a value", shape: "pill" },
              { id: "x", label: "XCom return_value", shape: "db", tone: "definition" },
              { id: "l", label: "load(path, rows)", tone: "result" },
              { id: "dep", label: "dependency extract >> load", shape: "note", tone: "advanced" },
            ],
            edges: [
              { from: "e", to: "x", label: "pushed" },
              { from: "x", to: "l", label: "pulled at run time" },
              { from: "e", to: "dep", label: "also creates", style: "dashed" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: classic push and pull",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from datetime import datetime\nfrom airflow import DAG\nfrom airflow.operators.python import PythonOperator\nfrom airflow.operators.bash import BashOperator\n\ndef _extract(ti):\n    ti.xcom_push(key=\"row_count\", value=1250)\n    return \"s3://lake/raw/orders/2024-01-01.parquet\"   # pushed as return_value\n\ndef _load(ti):\n    path = ti.xcom_pull(task_ids=\"extract\")\n    count = ti.xcom_pull(task_ids=\"extract\", key=\"row_count\")\n    print(f\"loading {count} rows from {path}\")\n\nwith DAG(\"xcom_classic\", start_date=datetime(2024, 1, 1), schedule=\"@daily\", catchup=False):\n    extract = PythonOperator(task_id=\"extract\", python_callable=_extract)\n    load = PythonOperator(task_id=\"load\", python_callable=_load)\n    echo = BashOperator(task_id=\"echo\",\n                        bash_command=\"echo {{ ti.xcom_pull(task_ids='extract') }}\")\n    extract >> [load, echo]",
          annotations: [
            { line: 7, note: "Explicit push under key `row_count`." },
            { line: 8, note: "Return value: pushed automatically as `return_value`.", tone: "definition" },
            { line: 11, note: "No key: pulls `return_value` (the path)." },
            { line: 12, note: "Pull the explicit key." },
            { line: 19, note: "XComs are available in templates too." },
            { line: 20, note: "Both readers are **downstream** of `extract`, so the value exists when they pull.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: TaskFlow with multiple outputs, and a size check",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import pendulum\nfrom airflow.decorators import dag, task\n\n@dag(schedule=\"@daily\", start_date=pendulum.datetime(2024, 1, 1, tz=\"UTC\"), catchup=False)\ndef xcom_taskflow():\n    @task(multiple_outputs=True)\n    def extract(ds=None) -> dict:\n        return {\"path\": f\"s3://lake/raw/{ds}.parquet\", \"rows\": 1250}\n\n    @task\n    def load(path: str, rows: int):\n        print(f\"{rows} rows from {path}\")\n\n    out = extract()\n    load(out[\"path\"], out[\"rows\"])\n\nxcom_taskflow()",
          annotations: [
            { line: 6, note: "`multiple_outputs=True`: each dict key is also pushed as its **own XCom**." },
            { line: 8, note: "Return only a path and a count, not the data.", tone: "result" },
            { line: 15, note: "`out[\"path\"]` and `out[\"rows\"]` are pulled at run time; the dependency is created here." },
            { line: 17, note: "Call the `@dag` function to register the DAG." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Check that a payload is XCom-friendly (JSON and small)",
            lang: "python",
            code: "import json\n\npayload = {\"path\": \"s3://lake/raw/2024-01-01.parquet\", \"rows\": 1250}\nencoded = json.dumps(payload)\nprint(len(encoded.encode()), \"bytes\")\nassert len(encoded) < 48_000, \"too big: store it externally and pass a path\"",
            run: "cpython",
            output: { kind: "text", text: "58 bytes" },
            walkthrough: [
              { lines: [3, 4], md: "Serialising fails loudly for values JSON cannot hold (connections, open files)." },
              { lines: [5, 5], md: "This payload is only a few dozen bytes." },
              { lines: [6, 6], md: "The printed note's guard: past the limit, store the data externally and pass a path." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "A model of XCom scoping: same task, another run, nothing there",
            lang: "python",
            code: "xcom_table = {}   # (dag_id, run_id, task_id, map_index, key) -> value\n\ndef xcom_push(run_id, task_id, key, value, dag_id=\"xcom_classic\", map_index=-1):\n    xcom_table[(dag_id, run_id, task_id, map_index, key)] = value\n\ndef xcom_pull(run_id, task_ids, key=\"return_value\", dag_id=\"xcom_classic\", map_index=-1):\n    return xcom_table.get((dag_id, run_id, task_ids, map_index, key))\n\nrun1, run2 = \"scheduled__2024-01-01\", \"scheduled__2024-01-02\"\nxcom_push(run1, \"extract\", \"row_count\", 1250)\nxcom_push(run1, \"extract\", \"return_value\", \"s3://lake/raw/orders/2024-01-01.parquet\")\n\nprint(xcom_pull(run1, \"extract\"))\nprint(xcom_pull(run1, \"extract\", key=\"row_count\"))\nprint(xcom_pull(run2, \"extract\"))   # another DAG run: nothing pushed there",
            run: "cpython",
            output: { kind: "text", text: "s3://lake/raw/orders/2024-01-01.parquet\n1250\nNone" },
            walkthrough: [
              { lines: [1, 1], md: "A dict stands in for the xcom table, keyed like the real record." },
              { lines: [3, 7], md: "Push and pull, with `return_value` as the default key." },
              { lines: [10, 11], md: "The classic example's two pushes, in run 2024-01-01." },
              { lines: [13, 15], md: "Same run: both values come back. Next run: `None`, XComs are **per run**." },
            ],
            outputNote: "A plain-Python model of the scoping rule, not Airflow's XCom API.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the value travels through the database",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "XCom push and pull via the metadata DB",
            desc: "The extract task pushes its return value into the xcom table of the metadata DB. Later the load task, which is downstream, pulls it from the same table. The two workers never talk to each other directly.",
            provenance: "conceptual",
            lanes: [
              { id: "extract", label: "extract task" },
              { id: "metadb", label: "Metadata DB (xcom table)" },
              { id: "load", label: "load task" },
            ],
            nodes: [
              { id: "extract", label: "extract task", sub: "worker 1", lane: "extract", shape: "actor" },
              { id: "metadb", label: "Metadata DB (xcom table)", lane: "metadb", shape: "db" },
              { id: "load", label: "load task", sub: "worker 2", lane: "load", shape: "actor" },
            ],
            edges: [
              { id: "m1", from: "extract", to: "metadb", label: "push return_value", kind: "message" },
              { id: "m2", from: "load", to: "metadb", label: "pull(task_ids=\"extract\")", kind: "message" },
              { id: "m3", from: "metadb", to: "load", label: "the value", kind: "return", tone: "result" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn as a sequence. The value travels **through the database**, not directly between workers.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: the 200 MB DataFrame",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Returned the DataFrame",
            tone: "warning",
            blocks: [{
              type: "flow", direction: "down",
              nodes: [
                { id: "t", label: "task returns 200 MB DataFrame", tone: "warning" },
                { id: "db", label: "metadata DB grows fast", shape: "db", tone: "warning" },
                { id: "ui", label: "UI slows down", tone: "warning" },
              ],
              edges: [{ from: "t", to: "db" }, { from: "db", to: "ui" }],
            }],
          },
          right: {
            title: "Returned a URI",
            tone: "result",
            blocks: [{
              type: "flow", direction: "down",
              nodes: [
                { id: "t", label: "task writes Parquet", sub: "to object storage" },
                { id: "x", label: "XCom = the URI only", shape: "db", tone: "result" },
                { id: "n", label: "next task reads the file", tone: "result" },
              ],
              edges: [{ from: "t", to: "x" }, { from: "x", to: "n" }],
            }],
          },
          verdict: "Pass references, not datasets.",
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
            "Passing **large data** through XCom.",
            "Pulling from a task that is **not upstream** (the value may not exist yet).",
            "**Non-serialisable** return values (DB connections, open files).",
            "Expecting XComs to **persist across DAG runs**: they are per run.",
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
            "Keep XComs to **IDs, paths, counts and small dicts**.",
            "A custom **object-storage XCom backend** if large values are unavoidable.",
            "Prefer **TaskFlow** so dependencies and data flow stay in sync.",
            "Clean old XComs with `airflow db clean`.",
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
        "What is XCom and where is it stored?",
        "How does TaskFlow use XCom?",
        "Why not use XCom for big data?",
        "XCom vs Variable?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What key does a return value use?", md: "`return_value`." },
            { title: "How do you stop a BashOperator pushing its last output line?", md: "`do_xcom_push=False`." },
            { title: "What do you pass instead of a big DataFrame?", md: "A **path or table name** where the data was written." },
            { title: "What is XCom and where is it stored?", md: "A small key/value message between tasks of a DAG run, stored in the **metadata database** (or a custom backend)." },
            { title: "How does TaskFlow use XCom?", md: "A `@task` return value is pushed; passing it to another `@task` pulls it at run time **and creates the dependency**." },
            { title: "Why not use XCom for big data?", md: "It lives in the metadata DB, which is not built for large blobs; it slows the scheduler and UI." },
          ],
        },
        {
          type: "comparison",
          title: "XCom vs Variable",
          columns: [{ title: "XCom" }, { title: "Variable" }],
          rows: [
            { label: "Scope", cells: ["per **DAG run and task**", "**global**"] },
            { label: "For", cells: ["runtime data", "configuration"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "XCom = small task-to-task values in the metadata DB.",
    "Return value pushed as `return_value`.",
    "`ti.xcom_push` / `ti.xcom_pull`.",
    "TaskFlow passes XComs via arguments.",
    "Pass references, not datasets.",
    "Scoped to one DAG run.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the sequence diagram in section 5 (extract pushes, metadata DB, load pulls)." }],
});
