import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-failure-handling.md (/notes/airflow-failure-handling). Converter D3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-failure-handling",
  sourceHash: "5179e1edc17a",
  title: "Failure handling in Airflow: alert once, clean up, resume",
  summary: "Beyond retries, Airflow handles failure with callbacks, trigger rules for alert and cleanup tasks, task and DAG-run timeouts, AirflowFailException and AirflowSkipException, and clearing a failed task with its downstream to resume the same run.",
  author: "D3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: passed. Code verbatim; annotation lines 7/10/19/20/21/27/31 and 3/6 counted correct; callbacks, trigger rules for cleanup and alerting flow match the source; diagram edges correct.", "Visual: changes-requested. how-it-works state figure (first diagram): node label `on_failure_callback(context)` is one 28-character token (converter rule 9: about 24 characters or fewer); at 390 px it breaks mid-token as 'on_failure_callback(conte / xt)'. Fix: label 'on_failure_callback' with sub '(context)', or 'failure callback'. Also seen in the sheet: `on_failure_callback: alert` (26 chars) wraps at the colon, acceptable.", "Checks: Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 8 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-A AirflowFail/Exception edge label.", "X4: fixed on_failure_callback state-figure node label split into label + sub (context)", "HP1 re-check: state-figure node is 'on_failure_callback' with sub '(context)'; no mid-token split at 390 px. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a plan for what retries cannot fix",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "prose", md: "Retries cover **transient** errors. Everything else needs a plan: **who gets told, what gets cleaned up, and how the run is resumed**." },
        {
          type: "glossary",
          items: [
            { term: "Callbacks", tone: "definition", md: "`on_failure_callback`, `on_retry_callback`, `on_success_callback` (task or DAG level)." },
            { term: "Trigger rules", md: "`one_failed` for **alert** tasks, `all_done` for **cleanup**." },
            { term: "Timeouts", md: "`execution_timeout` (task), `dagrun_timeout` (DAG run)." },
            { term: "Exceptions", tone: "warning", md: "`AirflowFailException`, `AirflowSkipException`." },
            { term: "Manual recovery", tone: "result", md: "**Clear** a task (UI or `airflow tasks clear`) to rerun it and its downstream." },
          ],
        },
        { type: "callout", tone: "warning", title: "Why it matters", md: "**Silent failures are worse than loud ones.** A good DAG fails fast on bad data, alerts the right channel **once**, and can be **resumed from the failing task**." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: what happens when a task fails",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "A failed task: callback, downstream states, and clearing",
            desc: "A running task that reaches failed runs its on_failure_callback(context). Its downstream tasks become upstream_failed unless their trigger rule allows otherwise. Clearing resets the failed task and its downstream so the scheduler runs them again in the same DAG run. A DAG-level on_failure_callback runs when the whole DAG run fails.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "run", label: "running", tone: "definition" },
              { id: "f", label: "failed", tone: "warning" },
              { id: "cb", label: "on_failure_callback", sub: "(context)", shape: "note" },
              { id: "uf", label: "downstream: upstream_failed", tone: "warning" },
              { id: "cl", label: "cleared", sub: "states reset" },
              { id: "sc", label: "scheduled again", sub: "same DAG run", tone: "result" },
            ],
            edges: [
              { from: "run", to: "f" },
              { from: "f", to: "cb", label: "runs", style: "dashed" },
              { from: "f", to: "uf", label: "unless trigger rule allows" },
              { from: "f", to: "cl", label: "after the fix" },
              { from: "cl", to: "sc" },
            ],
            caption: "`context[\"task_instance\"]`, `context[\"exception\"]`, etc. are passed to the callback.",
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What the raised exception means",
            desc: "Inside a task: an ordinary exception fails the attempt, and the task retries while retries remain. AirflowFailException fails the task immediately with no retry. AirflowSkipException marks the task skipped, for when there is legitimately nothing to do.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "raise", label: "task raises", shape: "pill" },
              { id: "kind", label: "which exception?", shape: "diamond" },
              { id: "retry", label: "up_for_retry", sub: "while retries remain" },
              { id: "fail", label: "failed now", sub: "no retry", tone: "warning" },
              { id: "skip", label: "skipped", sub: "nothing to do today", tone: "advanced" },
            ],
            edges: [
              { from: "raise", to: "kind" },
              { from: "kind", to: "retry", label: "ValueError etc." },
              { from: "kind", to: "fail", label: "AirflowFailException" },
              { from: "kind", to: "skip", label: "AirflowSkipException" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: callback, timeouts, cleanup and clear",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from datetime import datetime, timedelta\nfrom airflow import DAG\nfrom airflow.decorators import task\nfrom airflow.operators.bash import BashOperator\nfrom airflow.utils.trigger_rule import TriggerRule\n\ndef notify_failure(context):\n    ti = context[\"task_instance\"]\n    send_slack(                                  # your notifier\n        f\"FAILED {ti.dag_id}.{ti.task_id} run={context['run_id']} \"\n        f\"try={ti.try_number} log={ti.log_url}\"\n    )\n\nwith DAG(\n    \"failure_demo\",\n    start_date=datetime(2024, 1, 1),\n    schedule=\"@daily\",\n    catchup=False,\n    dagrun_timeout=timedelta(hours=2),\n    default_args={\"retries\": 2, \"on_failure_callback\": notify_failure,\n                  \"execution_timeout\": timedelta(minutes=30)},\n):\n    @task\n    def validate(ds=None):\n        rows = count_rows(\"staging_sales\", ds)   # your helper\n        if rows == 0:\n            raise ValueError(f\"no rows for {ds}\")\n\n    load = BashOperator(task_id=\"load\", bash_command=\"python /jobs/load.py {{ ds }}\")\n    cleanup = BashOperator(task_id=\"drop_tmp\", bash_command=\"python /jobs/drop_tmp.py\",\n                           trigger_rule=TriggerRule.ALL_DONE)\n    validate() >> load >> cleanup",
          annotations: [
            { line: 7, note: "Callback gets the run `context`." },
            { line: 10, note: "Message names DAG, task, run id, try number and log URL.", tone: "result" },
            { line: 19, note: "Whole DAG run limit." },
            { line: 20, note: "Callback set for every task via `default_args`." },
            { line: 21, note: "One task attempt limit: hung tasks fail.", tone: "warning" },
            { line: 27, note: "Fail fast on bad data." },
            { line: 31, note: "`ALL_DONE`: cleanup runs whatever happens." },
          ],
        },
        {
          type: "code", lang: "text",
          code: "airflow tasks clear failure_demo -t \"^load$\" -s 2024-03-01 -e 2024-03-01 --downstream --yes",
          caption: "Rerun after fixing the cause: clear `load` and its downstream for 2024-03-01.",
        },
        {
          type: "comparison",
          title: "Two timeouts",
          columns: [{ title: "`execution_timeout`" }, { title: "`dagrun_timeout`" }],
          rows: [
            { label: "Limits", cells: ["**one task attempt**", "the **whole DAG run**"] },
            { label: "In the DAG above", cells: ["30 minutes per attempt", "2 hours per run"] },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: fail fast instead of retrying",
      kicker: "4",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from airflow.exceptions import AirflowFailException\n\n@task(retries=3)\ndef check_schema(columns: list[str]):\n    if \"order_id\" not in columns:\n        raise AirflowFailException(\"schema changed: order_id missing\")",
          annotations: [
            { line: 3, note: "Retries are configured..." },
            { line: 6, note: "...but a changed schema will not fix itself: no retries are used.", tone: "warning" },
          ],
        },
        {
          type: "compare",
          left: { title: "Plain exception", tone: "warning", blocks: [{ type: "prose", md: "3 retries of a **permanent** problem: wasted time, late alert." }] },
          right: { title: "`AirflowFailException`", tone: "result", blocks: [{ type: "prose", md: "Fails **immediately**, alert goes out now." }] },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the callback is not a task",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "validate → load → drop_tmp, with a failure callback on load",
            desc: "validate leads to load, which leads to drop_tmp with trigger rule all_done. When load fails, on_failure_callback sends an alert. The callback is not a task in the graph; it is a function run when the task fails. Cleanup runs whatever happens.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "validate", label: "validate" },
              { id: "load", label: "load", tone: "definition" },
              { id: "cleanup", label: "drop_tmp (all_done)", tone: "result" },
              { id: "callback", label: "on_failure_callback: alert", shape: "note", tone: "warning" },
            ],
            edges: [
              { from: "validate", to: "load" },
              { from: "load", to: "cleanup" },
              { from: "load", to: "callback", label: "failed", style: "dashed", tone: "warning" },
            ],
            notes: [{ target: "callback", md: "A function, not a graph task.", tone: "warning" }],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: disk full at load",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "One alert, one fix, resume from load",
            desc: "A nightly DAG fails at load because of a disk-full error. Slack gets one alert with the log link. After space is freed, the engineer clears load with downstream for that date. validate is not rerun.",
            provenance: "conceptual",
            nodes: [
              { id: "f", label: "load fails", sub: "disk full", tone: "warning" },
              { id: "a", label: "one Slack alert", sub: "with the log link" },
              { id: "fx", label: "space freed" },
              { id: "c", label: "clear load --downstream", sub: "that date only", tone: "definition" },
              { id: "ok", label: "load + downstream rerun", sub: "validate kept", tone: "result" },
            ],
            edges: [
              { from: "f", to: "a" },
              { from: "a", to: "fx" },
              { from: "fx", to: "c" },
              { from: "c", to: "ok" },
            ],
          },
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
            "Alerting on **every retry**: alert fatigue.",
            "**Swallowing exceptions** in Python tasks so the task \"succeeds\".",
            "No `execution_timeout`, so **hung tasks never fail**.",
            "Heavy or failing logic **inside callbacks**.",
            "Rerunning a whole DAG when **clearing one task** suffices.",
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
          title: "Loud, once, actionable",
          columns: [{ title: "Do" }, { title: "Instead of" }],
          rows: [
            { label: "Alert timing", cells: ["alert on **final** failure; log retries", "a page per retry"], verdict: "good" },
            { label: "Alert content", cells: ["DAG, task, run id and log URL", "\"something failed\""], verdict: "good" },
            { label: "Bad input", cells: ["validate early, `AirflowFailException`", "retrying a permanent problem"], verdict: "good" },
            { label: "Callbacks", cells: ["short and exception-safe", "heavy logic that can fail"], verdict: "good" },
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
        "How do you get notified when a task fails?",
        "What is the difference between execution_timeout and dagrun_timeout?",
        "How do you resume a failed DAG run?",
        "When should a task skip instead of fail?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Callback or alert task: which still works if the worker is killed?", md: "**Neither is guaranteed** in every case; callbacks run where the task ran (or by the scheduler for zombies). For critical alerting also monitor externally." },
            { title: "Which trigger rule fits a cleanup task?", md: "`all_done`." },
            { title: "Rerun only the failed part of a run?", md: "Clear the failed task with `--downstream` (or \"Clear\" in the UI)." },
            { title: "Notified when a task fails?", md: "`on_failure_callback` (task or `default_args`), email/Slack notifiers, or a task with `trigger_rule=\"one_failed\"`." },
            { title: "`execution_timeout` vs `dagrun_timeout`?", md: "One task attempt vs the whole DAG run." },
            { title: "Resume a failed DAG run?", md: "Fix the cause, clear the failed task and its downstream; successful upstream tasks are kept." },
            { title: "Skip instead of fail?", md: "When there is legitimately nothing to do (no file today): raise `AirflowSkipException`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Callbacks: failure, retry, success.",
    "`one_failed` alert tasks; `all_done` cleanup.",
    "`execution_timeout` and `dagrun_timeout`.",
    "`AirflowFailException` = no retry.",
    "Clear task + downstream to resume.",
    "Never swallow exceptions.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the flow diagram in section 5 with the same nodes and edges." }],
});
