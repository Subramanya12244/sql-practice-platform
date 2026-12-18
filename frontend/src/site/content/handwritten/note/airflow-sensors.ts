import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-sensors.md (/notes/airflow-sensors). Converter D3b. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-sensors",
  sourceHash: "fcc2ab4efdf2",
  title: "Airflow sensors: waiting without starving the workers",
  summary: "A sensor is an operator that keeps checking a condition with poke() until it is true; poke_interval, timeout and mode decide how often it checks, how long it may wait and whether it holds a worker slot (poke), frees it between checks (reschedule) or hands waiting to the triggerer (deferrable).",
  author: "D3b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. (1) interview 'What happens when a sensor times out?' (:346): 'a retry does not reset the timeout' is true only in mode='reschedule'. In poke mode (the default) BaseSensorOperator.execute restarts the clock with time.monotonic() on every try (airflow/sensors/base.py:278-281, Airflow 2.10.5), so each retry gets a fresh timeout window; reschedule mode measures from the first try's TaskReschedule start_date (:260-275). The 'AirflowSensorTimeout is not retried' part and the margin (:349) are correct. Fix: 'In reschedule mode a retry does not reset the timeout; in poke mode each try starts a new timeout window.' (2) syntax code annotation (:152) points at line 24 (`wait_local = FileSensor(...`) but the '60 s checks, 10 min timeout' values are on line 25; point it at 25.", "Everything else checked: converter flag (source correction) is right and labelled; the poke sequence self-message (p4) is correct (sleep happens inside the worker slot); every edge in the 4 diagrams has the right direction; 7-day default, soft_fail, reschedule vs poke match the source; code verbatim; cpython examples re-run and match.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 10 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-A poke_inter/val, up_for_resched/ule, soft_fail=Tru/e; E-C edge labels 'after poke_interval' and 'timeout' partly under nodes in the state figure.", "X4: fixed interview timeout answer scoped to reschedule vs poke mode, syntax annotation moved from line 24 to 25", "HP1 re-check: interview answer scopes the timeout (reschedule mode keeps it across retries, poke mode starts a new window per try); annotation moved to line 25 (poke_interval=60, timeout=600). Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: wait for something outside Airflow",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Sensor", md: "An **operator** that repeatedly checks a condition (`poke()`) and **succeeds when it returns `True`**. Pipelines wait on things outside Airflow: a file landing in S3, an upstream table refreshed, another DAG finishing." },
        {
          type: "mindmap",
          center: "Common sensors",
          branches: [
            { label: "Files", children: ["FileSensor", "S3KeySensor"] },
            { label: "Other DAGs", children: ["ExternalTaskSensor"] },
            { label: "Data and services", children: ["SqlSensor", "HttpSensor"] },
            { label: "Time", children: ["DateTimeSensor"] },
            { label: "Your own check", tone: "definition", children: ["@task.sensor"] },
          ],
        },
        { type: "callout", tone: "warning", title: "Why it matters", md: "A badly configured sensor can **occupy a worker slot for hours**, starving every other task. Sensors are a classic source of **\"everything is queued\"** incidents." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: the knobs, and poke vs reschedule",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "poke_interval", md: "Seconds **between checks**." },
            { term: "timeout", md: "Total seconds before the sensor **fails**. Default **7 days**.", tone: "warning" },
            { term: "mode=\"poke\"", md: "Default. **Holds a worker slot** and sleeps between checks. Fine for short waits." },
            { term: "mode=\"reschedule\"", md: "**Releases the slot** between checks; the task shows `up_for_reschedule`. Use for long waits.", tone: "result" },
            { term: "deferrable=True", md: "Where supported: hands waiting to the **triggerer** process (asyncio), using **no worker slot** at all.", tone: "advanced" },
            { term: "soft_fail=True", md: "On timeout, mark the sensor **`skipped`** instead of `failed`." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "mode=\"poke\": one attempt holds the slot the whole wait",
            desc: "The scheduler starts the sensor attempt, which takes a worker slot. The sensor pokes S3 for the _SUCCESS key; it is not there. The sensor sleeps poke_interval while still holding the slot, then pokes again. When the key exists, poke returns True and the sensor succeeds, only then freeing the slot.",
            provenance: "conceptual",
            lanes: [
              { id: "sch", label: "scheduler" },
              { id: "slot", label: "worker slot (sensor)" },
              { id: "s3", label: "S3" },
            ],
            nodes: [
              { id: "sch", label: "scheduler", lane: "sch", shape: "service" },
              { id: "slot", label: "worker slot (sensor)", sub: "running", lane: "slot", shape: "actor" },
              { id: "s3", label: "S3", sub: "sales/{{ ds }}/_SUCCESS", lane: "s3", shape: "db" },
            ],
            edges: [
              { id: "p1", from: "sch", to: "slot", label: "start attempt: slot taken", kind: "message" },
              { id: "p2", from: "slot", to: "s3", label: "poke(): key there?", kind: "message" },
              { id: "p3", from: "s3", to: "slot", label: "False", kind: "return", tone: "warning" },
              { id: "p4", from: "slot", to: "slot", label: "sleep poke_interval, slot still held", kind: "message", tone: "warning" },
              { id: "p5", from: "slot", to: "s3", label: "poke() again", kind: "message" },
              { id: "p6", from: "s3", to: "slot", label: "True", kind: "return", tone: "result" },
              { id: "p7", from: "slot", to: "sch", label: "success: slot freed", kind: "return", tone: "result" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "mode=\"reschedule\": the slot is free between checks",
            desc: "The scheduler starts a short attempt, which takes a slot and pokes S3. The key is not there, so the attempt ends, the slot is released and the task becomes up_for_reschedule. After poke_interval the scheduler starts a new short attempt, which pokes again; the key exists, so the sensor succeeds.",
            provenance: "conceptual",
            lanes: [
              { id: "sch", label: "scheduler" },
              { id: "slot", label: "worker slot (sensor)" },
              { id: "s3", label: "S3" },
            ],
            nodes: [
              { id: "sch", label: "scheduler", lane: "sch", shape: "service" },
              { id: "slot", label: "worker slot (sensor)", sub: "only during a check", lane: "slot", shape: "actor" },
              { id: "s3", label: "S3", sub: "sales/{{ ds }}/_SUCCESS", lane: "s3", shape: "db" },
            ],
            edges: [
              { id: "r1", from: "sch", to: "slot", label: "start short attempt", kind: "message" },
              { id: "r2", from: "slot", to: "s3", label: "poke(): key there?", kind: "message" },
              { id: "r3", from: "s3", to: "slot", label: "False", kind: "return", tone: "warning" },
              { id: "r4", from: "slot", to: "sch", label: "up_for_reschedule: slot released", kind: "return", tone: "result" },
              { id: "r5", from: "sch", to: "slot", label: "after poke_interval: new attempt", kind: "message" },
              { id: "r6", from: "slot", to: "s3", label: "poke() again", kind: "message" },
              { id: "r7", from: "s3", to: "slot", label: "True", kind: "return", tone: "result" },
              { id: "r8", from: "slot", to: "sch", label: "success", kind: "return", tone: "result" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Deferrable: waiting moves off the workers entirely",
            desc: "A deferrable sensor starts on a worker, then defers: it hands the wait to the triggerer process, which runs many async waits in one asyncio loop and uses no worker slot. When the event fires, the triggerer tells the scheduler, which resumes the task on a worker.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "w", label: "workers (slots)", tone: "warning" },
              { id: "t", label: "triggerer process", tone: "advanced", style: "dashed" },
            ],
            nodes: [
              { id: "start", label: "sensor starts", group: "w" },
              { id: "loop", label: "asyncio loop", sub: "many waits, no slot", group: "t", tone: "advanced" },
              { id: "sch", label: "scheduler", shape: "service" },
              { id: "resume", label: "task resumes", group: "w", tone: "result" },
            ],
            edges: [
              { from: "start", to: "loop", label: "defer: hand over the wait" },
              { from: "loop", to: "sch", label: "event fired" },
              { from: "sch", to: "resume", label: "schedule again" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: three sensors in one DAG",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from datetime import datetime, timedelta\nfrom airflow import DAG\nfrom airflow.sensors.filesystem import FileSensor\nfrom airflow.sensors.external_task import ExternalTaskSensor\nfrom airflow.providers.amazon.aws.sensors.s3 import S3KeySensor\n\nwith DAG(\"sensor_demo\", start_date=datetime(2024, 1, 1), schedule=\"@daily\", catchup=False):\n    wait_file = S3KeySensor(\n        task_id=\"wait_for_export\",\n        bucket_name=\"raw-exports\",\n        bucket_key=\"sales/{{ ds }}/_SUCCESS\",\n        aws_conn_id=\"aws_default\",\n        mode=\"reschedule\",\n        poke_interval=300,\n        timeout=6 * 60 * 60,\n    )\n    wait_upstream = ExternalTaskSensor(\n        task_id=\"wait_for_customers_dag\",\n        external_dag_id=\"load_customers\",\n        external_task_id=\"load\",\n        mode=\"reschedule\",\n        timeout=3600,\n    )\n    wait_local = FileSensor(task_id=\"wait_local\", filepath=\"/data/in/{{ ds }}.csv\",\n                            fs_conn_id=\"fs_default\", poke_interval=60, timeout=600)",
          annotations: [
            { line: 11, note: "Templated key: wait for **this run's** `_SUCCESS` marker." },
            { line: 13, note: "Long wait: free the slot between checks.", tone: "result" },
            { line: 14, note: "Check every 5 minutes." },
            { line: 15, note: "Give up after 6 hours, not the 7-day default.", tone: "warning" },
            { line: 19, note: "Wait for task `load` of DAG `load_customers` (same logical date)." },
            { line: 25, note: "Poke mode (default), short wait: 60 s checks, 10 min timeout." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: a TaskFlow sensor, and what reschedule saves",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from airflow.decorators import task\nfrom airflow.sensors.base import PokeReturnValue\n\n@task.sensor(poke_interval=120, timeout=3600, mode=\"reschedule\")\ndef partition_ready(ds=None) -> PokeReturnValue:\n    ready = check_partition_exists(\"sales\", ds)   # your own function\n    return PokeReturnValue(is_done=ready, xcom_value=ds)",
          caption: "TaskFlow sensor: the decorated function is the `poke()`.",
          annotations: [
            { line: 4, note: "Same knobs as any sensor." },
            { line: 6, note: "Your own check (a placeholder helper in the printed note)." },
            { line: 7, note: "`is_done=True` ends the wait; `xcom_value` is pushed for downstream tasks.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Worker-slot time for one 4-hour wait (simple model)",
            lang: "python",
            code: "wait_s = 4 * 60 * 60     # the condition becomes true after 4 hours\npoke_interval = 300      # seconds between checks\ncheck_s = 2              # assumed cost of one check (S3 HEAD request)\n\nchecks = wait_s // poke_interval\npoke_slot_s = wait_s                    # poke: holds the slot the whole time\nreschedule_slot_s = checks * check_s    # reschedule: holds it only per check\n\nprint(\"checks:\", checks)\nprint(\"poke mode slot-seconds:\", poke_slot_s)\nprint(\"reschedule mode slot-seconds:\", reschedule_slot_s)\n\nslots, sensors = 32, 50\nprint(\"poke sensors left free slots:\", max(0, slots - sensors))",
            run: "cpython",
            output: { kind: "text", text: "checks: 48\npoke mode slot-seconds: 14400\nreschedule mode slot-seconds: 96\npoke sensors left free slots: 0" },
            walkthrough: [
              { lines: [1, 3], md: "A 4-hour wait, 5-minute checks, and an **assumed** 2 s per check." },
              { lines: [5, 7], md: "Poke holds the slot for the whole wait; reschedule only while checking." },
              { lines: [13, 14], md: "50 poke sensors on 32 slots leave **no slot** for real work (the practical example below)." },
            ],
            outputNote: "Arithmetic on stated assumptions, not a measurement of Airflow. Rescheduling also has scheduler overhead this model ignores.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the sensor loop and its exits",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "S3KeySensor: check, wait, check, until true or timeout",
            desc: "The S3KeySensor checks the condition. If it is false, it waits poke_interval (in reschedule mode releasing the slot) and checks again. If it is true, the load task runs. On timeout it ends failed, or skipped with soft_fail.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "sensor", label: "S3KeySensor", shape: "pill" },
              { id: "wait", label: "wait poke_interval", sub: "reschedule: slot released" },
              { id: "load", label: "load task", tone: "result" },
              { id: "failed", label: "failed or skipped", tone: "warning" },
            ],
            edges: [
              { from: "sensor", to: "wait", label: "condition false" },
              { from: "wait", to: "sensor", style: "dashed" },
              { from: "sensor", to: "load", label: "condition true" },
              { from: "sensor", to: "failed", label: "timeout" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn. In **reschedule** mode the wait frees the worker; in **poke** mode the worker sleeps.",
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "Sensor task states in reschedule mode",
            desc: "A sensor attempt runs; when the condition is false it becomes up_for_reschedule and later runs again. When the condition is true it is success. On timeout it is failed, or skipped when soft_fail is True.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "run", label: "running", sub: "one poke", tone: "definition" },
              { id: "ufr", label: "up_for_reschedule", sub: "no slot held", tone: "advanced" },
              { id: "ok", label: "success", tone: "result" },
              { id: "f", label: "failed", tone: "warning" },
              { id: "sk", label: "skipped", sub: "soft_fail=True" },
            ],
            edges: [
              { from: "run", to: "ufr", label: "condition false" },
              { from: "ufr", to: "run", label: "after poke_interval", style: "dashed" },
              { from: "run", to: "ok", label: "condition true" },
              { from: "run", to: "f", label: "timeout" },
              { from: "run", to: "sk", label: "timeout + soft_fail" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: 50 sensors, 32 slots",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Poke mode: deadlock",
            tone: "warning",
            blocks: [
              {
                type: "flow", direction: "down",
                nodes: [
                  { id: "s", label: "50 poke sensors", sub: "wait up to 4 h", tone: "warning" },
                  { id: "w", label: "32 slots, all sleeping", tone: "warning" },
                  { id: "l", label: "loads cannot start", sub: "until timeouts", tone: "warning" },
                ],
                edges: [{ from: "s", to: "w" }, { from: "w", to: "l" }],
              },
            ],
          },
          right: {
            title: "Reschedule or deferrable: fixed",
            tone: "result",
            blocks: [
              {
                type: "flow", direction: "down",
                nodes: [
                  { id: "s", label: "50 sensors", sub: "mode=\"reschedule\"" },
                  { id: "w", label: "slots free between checks", tone: "result" },
                  { id: "l", label: "loads run", tone: "result" },
                ],
                edges: [{ from: "s", to: "w" }, { from: "w", to: "l" }],
              },
            ],
          },
          verdict: "Fifty daily DAGs each starting with a 4-hour poke sensor fill all 32 slots. `mode=\"reschedule\"` (or deferrable) fixes it.",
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
            "Long waits in **`poke`** mode.",
            "Leaving the **default 7-day timeout**.",
            "`ExternalTaskSensor` with **mismatched schedules**, so it waits forever.",
            "Very short `poke_interval` that **hammers** S3 or a database.",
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
            "`mode=\"reschedule\"` or **deferrable** for anything longer than a few minutes.",
            "Always set `timeout` to a **business-meaningful** value.",
            "Between your own DAGs, consider **data-aware scheduling** (Datasets, called Assets in Airflow 3) instead of sensors.",
            "Put sensors in a **dedicated pool**.",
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
        "What is the difference between poke and reschedule mode?",
        "What are deferrable operators?",
        "How do you make a DAG wait for another DAG?",
        "What happens when a sensor times out?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "When is poke mode acceptable?", md: "When the expected wait is **shorter than a minute or so**, where rescheduling overhead would dominate." },
            { title: "What does `soft_fail=True` change?", md: "A timeout marks the sensor `skipped`, so downstream tasks are **skipped** instead of `upstream_failed`." },
            { title: "What must match for `ExternalTaskSensor` to find the other run?", md: "The **logical date**; use `execution_delta` or `execution_date_fn` when schedules differ." },
            { title: "Poke vs reschedule mode?", md: "Poke keeps the worker slot and sleeps between checks. Reschedule ends the attempt, frees the slot and is rescheduled after `poke_interval`." },
            { title: "What are deferrable operators?", md: "Operators that suspend themselves and hand waiting to the **triggerer** process (asyncio), using no worker slot until the event fires." },
            { title: "How do you make a DAG wait for another DAG?", md: "`ExternalTaskSensor` with aligned logical dates, or better, **Dataset-based scheduling**: the producer updates a Dataset and the consumer is scheduled on it." },
            { title: "What happens when a sensor times out?", md: "It **fails** (or is **skipped** with `soft_fail=True`). The timeout itself is **not retried**: Airflow raises `AirflowSensorTimeout`, which skips retries. Retries apply to other errors while poking, and in reschedule mode a retry does not reset the timeout; in poke mode each try starts a new timeout window." },
          ],
        },
        { type: "margin", tone: "warning", md: "The printed note says retries apply after a timeout. Airflow's documented behaviour is narrower: `AirflowSensorTimeout` is not retried; other poke errors are." },
      ],
    },
  ],
  takeaways: [
    "Sensors wait for external conditions.",
    "`poke_interval`, `timeout`, `mode`.",
    "Reschedule or deferrable for long waits.",
    "Always set a realistic timeout.",
    "`soft_fail` skips instead of failing.",
    "Datasets can replace cross-DAG sensors.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the flow diagram in section 5 with the same four nodes and edges." }],
});
