import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e161.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "from datetime import datetime, timedelta\nfrom airflow.decorators import dag\nfrom airflow.sensors.filesystem import FileSensor  # in Airflow 3 the standard provider holds it\n\n@dag(schedule=\"@daily\", start_date=datetime(2025, 1, 1), catchup=False)\ndef wait_then_load():\n    wait = FileSensor(\n        task_id=\"wait_for_orders\",\n        filepath=\"/data/in/orders_{{ ds }}.csv\",\n        poke_interval=60,\n        timeout=3 * 60 * 60,\n        mode=\"reschedule\",\n        soft_fail=False,\n    )\n\nwait_then_load()",
  /* 1 */ "def notify_failure(context):\n    ti = context[\"task_instance\"]\n    message = f\"{ti.dag_id}.{ti.task_id} failed on try {ti.try_number} for {context['ds']}: {context['exception']}\"\n    send_to_channel(message)\n\ndefault_args = {\"on_failure_callback\": notify_failure, \"retries\": 2}",
  /* 2 */ "FileSensor(task_id=\"wait\", filepath=\"...\", poke_interval=60, timeout=3600, mode=\"reschedule\", soft_fail=False)\ntask = PythonOperator(task_id=\"load\", python_callable=load, on_failure_callback=notify_failure)",
  /* 3 */ "def sensor(appears_at, poke_interval, timeout):\n    t, pokes = 0, 0\n    while True:\n        pokes += 1\n        if t >= appears_at:\n            return {\"state\": \"success\", \"pokes\": pokes, \"at\": t}\n        if t + poke_interval > timeout:\n            return {\"state\": \"failed\", \"pokes\": pokes, \"at\": t}\n        t += poke_interval\n\nprint(sensor(appears_at=250, poke_interval=60, timeout=3600))\nprint(sensor(appears_at=0, poke_interval=60, timeout=3600))\nprint(sensor(appears_at=5000, poke_interval=60, timeout=600))",
  /* 4 */ "{'state': 'success', 'pokes': 6, 'at': 300}\n{'state': 'success', 'pokes': 1, 'at': 0}\n{'state': 'failed', 'pokes': 11, 'at': 600}",
  /* 5 */ "def slot_seconds(appears_at, poke_interval, mode, poke_cost=2):\n    t, pokes = 0, 0\n    while t < appears_at:\n        pokes += 1\n        t += poke_interval\n    pokes += 1\n    return t if mode == \"poke\" else pokes * poke_cost\n\nfor mode in [\"poke\", \"reschedule\"]:\n    print(mode, slot_seconds(7200, 60, mode))\nprint(slot_seconds(30, 60, \"poke\"), slot_seconds(30, 60, \"reschedule\"))",
  /* 6 */ "poke 7200\nreschedule 242\n60 4",
  /* 7 */ "def sensor_state(found, soft_fail):\n    if found:\n        return \"success\"\n    return \"skipped\" if soft_fail else \"failed\"\n\ndef downstream_state(sensor):\n    return \"success\" if sensor == \"success\" else (\"skipped\" if sensor == \"skipped\" else \"upstream_failed\")\n\nfor found, soft in [(True, False), (False, False), (False, True)]:\n    s = sensor_state(found, soft)\n    print(found, soft, s, downstream_state(s))",
  /* 8 */ "True False success success\nFalse False failed upstream_failed\nFalse True skipped skipped",
  /* 9 */ "class TaskInstance:\n    def __init__(self, dag_id, task_id, try_number):\n        self.dag_id, self.task_id, self.try_number = dag_id, task_id, try_number\n\ndef notify_failure(context):\n    ti = context[\"task_instance\"]\n    return f\"ALERT {ti.dag_id}.{ti.task_id} failed on try {ti.try_number} for {context['ds']}: {context['exception']}\"\n\ndef run_task(dag_id, task_id, fn, ds, on_failure_callback, retries=2):\n    for attempt in range(1, retries + 2):\n        try:\n            return {\"state\": \"success\", \"value\": fn(attempt)}\n        except Exception as exc:\n            if attempt == retries + 1:\n                ctx = {\"task_instance\": TaskInstance(dag_id, task_id, attempt), \"ds\": ds, \"exception\": exc}\n                return {\"state\": \"failed\", \"alert\": on_failure_callback(ctx)}\n\ndef always_fails(attempt):\n    raise ValueError(\"column amount missing\")\n\nprint(run_task(\"orders_daily\", \"transform\", always_fails, \"2025-03-04\", notify_failure))\nprint(run_task(\"orders_daily\", \"transform\", lambda a: a, \"2025-03-04\", notify_failure))",
  /* 10 */ "{'state': 'failed', 'alert': 'ALERT orders_daily.transform failed on try 3 for 2025-03-04: column amount missing'}\n{'state': 'success', 'value': 1}",
  /* 11 */ "import io\nimport logging\n\ndef run_attempt(attempt, rows):\n    buf = io.StringIO()\n    log = logging.getLogger(f\"attempt{attempt}\")\n    log.handlers.clear()   # drop handlers left by an earlier run\n    log.handlers.clear()\n    log.propagate = False\n    handler = logging.StreamHandler(buf)\n    handler.setFormatter(logging.Formatter(\"%(levelname)s %(message)s\"))\n    log.addHandler(handler)\n    log.setLevel(logging.INFO)\n    log.info(\"reading %d rows for 2025-03-04\", rows)\n    if attempt < 3:\n        log.warning(\"source slow\")\n        log.error(\"timeout after 30s\")\n    else:\n        log.info(\"loaded %d rows\", rows)\n    return buf.getvalue().splitlines()\n\nlogs = {a: run_attempt(a, 120) for a in (1, 2, 3)}\nfor a, lines in logs.items():\n    errors = [l for l in lines if l.startswith(\"ERROR\")]\n    print(a, len(lines), errors[0] if errors else \"no errors\")\nprint(logs[3][-1])",
  /* 12 */ "1 3 ERROR timeout after 30s\n2 3 ERROR timeout after 30s\n3 2 no errors\nINFO loaded 120 rows",
  /* 13 */ "events = [\n    (\"2025-03-04\", \"extract\", \"retry\"), (\"2025-03-04\", \"extract\", \"retry\"), (\"2025-03-04\", \"extract\", \"success\"),\n    (\"2025-03-04\", \"load\", \"retry\"), (\"2025-03-04\", \"load\", \"failed\"),\n    (\"2025-03-05\", \"extract\", \"retry\"), (\"2025-03-05\", \"extract\", \"success\"),\n    (\"2025-03-05\", \"load\", \"failed\"), (\"2025-03-05\", \"load\", \"failed\"),\n]\n\nnoisy = [e for e in events if e[2] in (\"retry\", \"failed\")]\nseen, quiet = set(), []\nfor day, task, state in events:\n    if state == \"failed\" and (day, task) not in seen:\n        seen.add((day, task))\n        quiet.append((day, task))\nprint(len(noisy), len(quiet))\nprint(quiet)",
  /* 14 */ "7 2\n[('2025-03-04', 'load'), ('2025-03-05', 'load')]",
];

const EX_REV = "def wait_for(appears_at, interval, limit):\n    clock, pokes = 0, 0\n    while True:\n        pokes += 1\n        if clock >= appears_at:\n            return \"success\", pokes\n        if clock + interval > limit:\n            return \"failed\", pokes\n        clock += interval\n\n\ndef build_alert(context):\n    return f\"{context['dag_id']}.{context['task_id']} failed for {context['ds']}: {context['exception']}\"\n\n\ndef one_alert_per_day(events):\n    seen = []\n    for day, task, state in events:\n        if state == \"failed\" and (day, task) not in seen:\n            seen.append((day, task))\n    return seen\n\n\nevents = [\n    (\"2025-03-04\", \"extract\", \"retry\"), (\"2025-03-04\", \"extract\", \"retry\"), (\"2025-03-04\", \"extract\", \"success\"),\n    (\"2025-03-04\", \"load\", \"retry\"), (\"2025-03-04\", \"load\", \"failed\"),\n    (\"2025-03-05\", \"extract\", \"retry\"), (\"2025-03-05\", \"extract\", \"success\"),\n    (\"2025-03-05\", \"load\", \"failed\"), (\"2025-03-05\", \"load\", \"failed\"),\n]\nprint(wait_for(250, 60, 3600))\nprint(build_alert({\"dag_id\": \"orders_daily\", \"task_id\": \"load\", \"ds\": \"2025-03-05\", \"exception\": \"disk full\"}))\nprint(len(one_alert_per_day(events)))";

/** Handwritten counterpart of content/daily/days/e161.md (Daily engineer path, day 161). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e161",
  sourceHash: "7a3ea57a02ce",
  title: "Day 161: Sensors, monitoring and alerting",
  summary: "How an Airflow pipeline waits and reports: sensors that poke for a condition with poke_interval, timeout and soft_fail, poke versus reschedule mode and the worker slots each holds, failure callbacks that build an alert from the task context, logs kept per attempt, and alert rules that fire once per real problem; each behaviour checked with a pure-Python model.",
  author: "TE08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTE08", notes: [
    "Content: passed (HTE08, 2026-12-23). sourceHash matches (gate); read side by side with daily/days/e161.md in full; all 15 source fences verbatim (script); 6 python run blocks re-run with .venv-daily -I (all match); revision solution re-run (match); Example 6's nine events (7 noisy, 2 quiet) and the 2-hour slot-seconds (7200 vs 242) re-derived; the source's duplicate log.handlers.clear() is kept verbatim and labelled (line 8); annotations and walkthrough lines checked line by line.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (5 drawn); PDF JSON 16 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; DOM JSON qa/tn/daily-engineer-08-visual-{desktop,mobile}.json at 1280 and 390 px, light and dark: 200, overflow 0, switcher 1, 7 SVGs none empty/clipped/overlapping, no heading skips, no contrast flags, 0 console errors. Diagram specs read for edge direction and labels. Limitation: no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Explain what a **sensor** does; choose `poke` or `reschedule` mode, `poke_interval`, `timeout` and `soft_fail`.",
          "Write success and failure **callbacks** that build a useful alert from the task context.",
          "Read task **logs by attempt** and find the failing line.",
          "Design **alerts** that reach a person about real problems, once, without alert fatigue.",
          "Check each behaviour with a pure-Python model of sensors, callbacks, logs and alert rules.",
        ] },
      ],
    },
    {
      id: "waiting",
      heading: "Waiting is part of a pipeline",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Waiting is part of a pipeline"],
      blocks: [
        { type: "compare",
          left: { title: "Start at 02:00 and hope", tone: "warning", blocks: [{ type: "prose", md: "The partner file is not there yet: the task fails, and a retry a few minutes later is a **clumsy way of waiting**." }] },
          right: { title: "A sensor first", tone: "result", blocks: [{ type: "prose", md: "A task whose only job is to **wait for a condition** and succeed when it holds. Downstream tasks depend on it, so they start only when the condition is true." }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How a sensor pokes",
            desc: "The sensor checks the condition. If it holds, the sensor succeeds and downstream tasks start. If not, and the timeout has not passed, it waits poke_interval seconds and checks again. Once timeout seconds pass without success it fails, or is skipped when soft_fail is True.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "p", label: "poke: condition true?", shape: "diamond", tone: "definition" },
              { id: "ok", label: "success", sub: "downstream starts", tone: "result" },
              { id: "to", label: "timeout passed?", shape: "diamond" },
              { id: "w", label: "wait poke_interval" },
              { id: "f", label: "failed", sub: "skipped if soft_fail", tone: "warning" },
            ],
            edges: [
              { from: "p", to: "ok", label: "yes" },
              { from: "p", to: "to", label: "no" },
              { from: "to", to: "w", label: "no" },
              { from: "w", to: "p", label: "poke again" },
              { from: "to", to: "f", label: "yes" },
            ],
          },
        },
        { type: "comparison", title: "Sensors that ship with Airflow or providers", columns: [{ title: "Waits for" }], rows: [
          { label: "`FileSensor`", cells: ["a file"] },
          { label: "`ExternalTaskSensor`", cells: ["the state of a task in another DAG"] },
          { label: "`TimeDeltaSensor`", cells: ["a time"] },
          { label: "provider sensors", cells: ["cloud storage objects, database rows, API conditions"] },
        ], note: "Which package a sensor comes from depends on the Airflow version: check the import path for yours." },
      ],
    },
    {
      id: "modes",
      heading: "Poke and reschedule mode",
      kicker: "3",
      layout: "wide",
      covers: ["Poke and reschedule mode"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "lanes",
            title: "Who holds the worker slot while waiting",
            desc: "In poke mode, the default, the sensor keeps its worker slot for its whole life and sleeps between pokes: a six-hour wait holds a slot for six hours. In reschedule mode it releases the slot between pokes and is scheduled again after poke_interval, so it holds a slot only while it checks.",
            provenance: "conceptual",
            direction: "right",
            lanes: [
              { id: "poke", label: "mode=\"poke\" (default)" },
              { id: "res", label: "mode=\"reschedule\"" },
            ],
            nodes: [
              { id: "a1", label: "check", lane: "poke" },
              { id: "a2", label: "sleep in the slot", lane: "poke", tone: "warning" },
              { id: "a3", label: "check", lane: "poke" },
              { id: "b1", label: "check", lane: "res" },
              { id: "b2", label: "slot released", lane: "res", tone: "result" },
              { id: "b3", label: "check", sub: "rescheduled", lane: "res" },
            ],
            edges: [
              { from: "a1", to: "a2" },
              { from: "a2", to: "a3" },
              { from: "b1", to: "b2" },
              { from: "b2", to: "b3" },
            ],
          },
        },
        { type: "comparison", title: "Which mode", columns: [{ title: "Use for" }, { title: "Cost" }], rows: [
          { label: "poke", cells: ["waits of seconds or a few minutes", "a slot for the whole wait; a few long ones can use up every slot"] },
          { label: "reschedule", cells: ["long waits", "a slot only while checking"], verdict: "good" },
          { label: "deferrable", cells: ["long waits, where supported", "waiting handed to a lightweight trigger process: the worker is free (depends on sensor and version)"], verdict: "good" },
        ] },
        { type: "comparison", title: "If the file never comes", columns: [{ title: "Sensor ends" }, { title: "Right when" }], rows: [
          { label: "`timeout`", cells: ["failed: alerts and retries", "the data is mandatory"] },
          { label: "`soft_fail=True`", cells: ["skipped: downstream skipped quietly", "the data is optional"] },
        ] },
        { type: "callout", tone: "warning", title: "Set the timeout deliberately", md: "A default much longer than the business deadline means the first alert arrives **long after the deadline has passed**." },
        { type: "code", lang: "python", code: SRC[0], caption: "A file sensor in reschedule mode (Airflow 2.x, shown, not run).", annotations: [
          { line: 3, note: "Airflow 3: the standard provider holds it." },
          { line: 9, note: "Templated: one file per logical date." },
          { line: 10, note: "Check every minute." },
          { line: 11, note: "Give up after three hours." },
          { line: 12, note: "Free the slot between checks." },
          { line: 13, note: "On timeout: failed, not skipped." },
        ] },
      ],
    },
    {
      id: "callbacks",
      heading: "Callbacks",
      kicker: "4",
      layout: "wide",
      covers: ["Callbacks"],
      blocks: [
        { type: "callout", tone: "definition", title: "Callback", md: "A function Airflow calls when something happens to a task or a DAG run. One argument: the **context**, a dictionary with the task instance, the logical date (`ds`), the DAG and, on failure, the `exception`." },
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "From a failed attempt to an alert",
            desc: "After the last failed attempt Airflow calls on_failure_callback in the worker with the context dictionary. The callback builds a message from the DAG, task, try number, logical date and exception, and sends it to a chat channel, email or paging service. The sending is wrapped in a try block, because the callback must not itself fail.",
            provenance: "conceptual",
            lanes: [
              { id: "af", label: "Airflow (worker)" },
              { id: "cb", label: "notify_failure" },
              { id: "ch", label: "channel / pager" },
            ],
            nodes: [
              { id: "af", label: "Airflow", lane: "af", shape: "service" },
              { id: "cb", label: "notify_failure", lane: "cb" },
              { id: "ch", label: "team channel", lane: "ch", shape: "actor" },
            ],
            edges: [
              { id: "m1", from: "af", to: "cb", label: "context dictionary", kind: "message" },
              { id: "m2", from: "cb", to: "ch", label: "send message (in try)", kind: "message", tone: "warning" },
            ],
          },
        },
        { type: "code", lang: "python", code: SRC[1], caption: "A failure callback set in `default_args` (shown, not run; `send_to_channel` stands for your messaging call).", annotations: [
          { line: 3, note: "DAG, task, try, date, error: what a person needs to start." },
          { line: 6, note: "Also `on_success_callback`, `on_retry_callback`, and DAG-level callbacks." },
        ] },
        { type: "bullets", style: "arrow", items: [
          "Runs in the worker: keep it short; it **must not fail** itself (wrap the sending in a try block).",
          "Built-in email: `email_on_failure`, `email`; needs mail settings in the Airflow configuration.",
        ] },
      ],
    },
    {
      id: "logs",
      heading: "Logs",
      kicker: "5",
      covers: ["Logs"],
      blocks: [
        { type: "bullets", style: "dot", items: [
          "One log **per attempt**: try 2's log is separate from try 1's.",
          "Everything written with `logging` or `print` goes in; the UI shows it in the **Logs** tab.",
          "Production ships logs to remote storage, because workers are temporary.",
        ] },
        { type: "comparison", title: "Log levels", columns: [{ title: "For" }], rows: [
          { label: "`INFO`", cells: ["progress"] },
          { label: "`WARNING`", cells: ["something odd"] },
          { label: "`ERROR`", cells: ["a failure"] },
        ] },
        { type: "compare",
          left: { title: "Log what you need at 03:00", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["logical date", "rows read and written", "file or query used", "reason for a decision"] }] },
          right: { title: "Never", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["secrets"] }] },
          verdict: "A failed task: read the **last attempt's** log **from the bottom**, look for the first `ERROR`.",
        },
      ],
    },
    {
      id: "monitoring",
      heading: "Monitoring and alerting",
      kicker: "6",
      layout: "wide",
      covers: ["Monitoring and alerting"],
      blocks: [
        { type: "comparison", title: "Two different jobs", columns: [{ title: "Question" }, { title: "Tools" }], rows: [
          { label: "Monitoring", cells: ["is the pipeline healthy? which runs succeeded, how long tasks take, is data fresh", "UI run history, durations, schedule; metrics to e.g. StatsD for dashboards"] },
          { label: "Alerting", cells: ["must a person act now?", "messages built by callbacks, deadlines, freshness checks"] },
        ] },
        { type: "steps", items: [
          { title: "Alert on outcomes that need action", md: "Failed after its last retry, a deadline missed, data older than its allowed age." },
          { title: "Not on every retry", md: "That trains people to ignore the channel.", tone: "warning" },
          { title: "Include context", md: "DAG, task, logical date, attempt, a link to the log." },
          { title: "Once, then recovery", md: "Send each problem once; send a recovery message when it clears." },
          { title: "Check freshness", md: "A pipeline that silently stops raises no failure alert: compare the age of the newest data with a limit.", tone: "result" },
        ] },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "7",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "Pipelines fail at night and are fixed by people who were not watching. **Sensors** decide what happens when inputs are late; **callbacks and logs** decide how quickly a failure is understood; **alert design** decides whether anybody still reads the alerts after a month." },
        { type: "callout", tone: "warning", title: "Misconception: more alerts, more safety", md: "An alert that fires every night is ignored **on the night it matters**." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: SRC[2], caption: "A sensor and a task with a failure callback (shown, not run)." },
        { type: "table", columns: ["Setting or object", "Meaning"], rows: [
          ["`poke_interval`", "Seconds between checks."],
          ["`timeout`", "Seconds after which the sensor gives up and fails."],
          ["`mode`", "`poke` keeps the worker slot; `reschedule` frees it between checks."],
          ["`soft_fail`", "On timeout, mark the sensor skipped instead of failed."],
          ["`on_failure_callback`, `on_success_callback`, `on_retry_callback`", "Functions called with the context dictionary."],
          ["`context[\"task_instance\"]`, `context[\"ds\"]`, `context[\"exception\"]`", "Task, logical date and error available in a callback."],
          ["`email_on_failure`, `email`", "Built-in email notification (needs mail configuration)."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: a sensor with a fake clock",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A sensor with a fake clock"],
      blocks: [
        { type: "code", lang: "python", code: SRC[3], caption: "Example 1: the file appears at a given second; the sensor checks every `poke_interval` until `timeout`.", annotations: [
          { line: 5, note: "The file is there: success." },
          { line: 7, note: "The next poke would pass the timeout: fail." },
          { line: 9, note: "The fake clock advances; no real waiting." },
        ] },
        { type: "code", lang: "text", code: SRC[4], caption: "Output shown in the lesson (it matched one CPython run)." },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "File appears at second 250",
            desc: "Pokes at 0, 60, 120, 180 and 240 find nothing. The file appears at 250. The sixth poke, at 300, succeeds.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "p1", label: "0 s", sub: "poke 1: no" },
              { id: "p5", label: "240 s", sub: "poke 5: no" },
              { id: "f", label: "250 s", sub: "file appears", shape: "note", tone: "definition" },
              { id: "p6", label: "300 s", sub: "poke 6: success", tone: "result" },
            ],
            edges: [
              { from: "p1", to: "p5", label: "60, 120, 180" },
              { from: "p5", to: "f" },
              { from: "f", to: "p6" },
            ],
            caption: "A file already there succeeds on poke 1; a file at second 5000 with timeout 600 is never found: 11 pokes, the last at 600, then failed.",
          },
        },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: poke or reschedule, and the cost in worker slots",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: Poke or reschedule, and the cost in worker slots"],
      blocks: [
        { type: "code", lang: "python", code: SRC[5], caption: "Example 2: slot-seconds while waiting for a file that appears after two hours; each poke costs 2 seconds of real work.", annotations: [
          { line: 6, note: "The final, successful poke." },
          { line: 7, note: "Poke: the whole wait. Reschedule: only the checks." },
          { line: 11, note: "A 30-second wait." },
        ] },
        { type: "code", lang: "text", code: SRC[6], caption: "Output shown in the lesson (it matched one CPython run)." },
        { type: "comparison", title: "Slot-seconds (from the printed output)", columns: [{ title: "poke" }, { title: "reschedule" }], rows: [
          { label: "2-hour wait", cells: ["7200", "242 (121 pokes × 2 s)"], verdict: "good" },
          { label: "30-second wait", cells: ["60", "4"], verdict: "neutral" },
        ], note: "Short waits differ little, so poke is fine there. The model ignores scheduler overhead: the point is the order of magnitude." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: a timeout, soft_fail and what happens downstream",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: A timeout, `soft_fail` and what happens downstream"],
      blocks: [
        { type: "code", lang: "python", code: SRC[7], caption: "Example 3: the sensor's result with and without `soft_fail`, and the next task's state.", annotations: [
          { line: 4, note: "Not found: skipped with `soft_fail`, else failed." },
          { line: 7, note: "Skipped spreads as skipped; failed as `upstream_failed`." },
        ] },
        { type: "code", lang: "text", code: SRC[8], caption: "Output shown in the lesson (it matched one CPython run)." },
        { type: "table", columns: ["file found", "soft_fail", "sensor", "load", "alert?"], rows: [
          ["yes", "off", "success", "success", "no"],
          ["no", "off", "failed", "upstream_failed", "yes"],
          ["no", "on", "skipped", "skipped", "no: nothing loaded, nobody told"],
        ], highlightRows: [2], caption: "Right for optional data, **dangerous for mandatory data**." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: a failure callback builds the message",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: A failure callback builds the message"],
      blocks: [
        { type: "code", lang: "python", code: SRC[9], caption: "Example 4: a failing task, a callback and the alert it builds.", annotations: [
          { line: 7, note: "Everything a person needs to start." },
          { line: 10, note: "retries=2: up to 3 attempts." },
          { line: 14, note: "Only after the **last** failed attempt." },
          { line: 15, note: "The context dictionary." },
        ] },
        { type: "code", lang: "text", code: SRC[10], caption: "Output shown in the lesson (it matched one CPython run). The callback ran once, on try 3; the successful run called none." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: logs per attempt",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: Logs per attempt"],
      blocks: [
        { type: "code", lang: "python", code: SRC[11], caption: "Example 5: each attempt logs into its own buffer; find the first error line.", annotations: [
          { line: 6, note: "One logger per attempt." },
          { line: 8, note: "A repeat of line 7 in the lesson; harmless." },
          { line: 11, note: "`LEVEL message`, like a task log line." },
          { line: 17, note: "Attempts 1 and 2 fail." },
          { line: 24, note: "Error lines of each attempt." },
        ] },
        { type: "code", lang: "text", code: SRC[12], caption: "Output shown in the lesson (it matched one CPython run)." },
        { type: "comparison", title: "Three attempts, three logs", columns: [{ title: "Lines" }, { title: "First ERROR" }], rows: [
          { label: "attempt 1", cells: ["3", "`ERROR timeout after 30s`"], verdict: "bad" },
          { label: "attempt 2", cells: ["3", "`ERROR timeout after 30s`"], verdict: "bad" },
          { label: "attempt 3", cells: ["2", "none; last line `INFO loaded 120 rows`"], verdict: "good" },
        ], note: "The successful third attempt does not hide what happened in the first two." },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: alert rules and alert fatigue",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 6: Alert rules and alert fatigue"],
      blocks: [
        { type: "code", lang: "python", code: SRC[13], caption: "Example 6: two policies on the same nine events.", annotations: [
          { line: 8, note: "Noisy: every retry and failure." },
          { line: 11, note: "Quiet: final failures only, once per task per day." },
        ] },
        { type: "code", lang: "text", code: SRC[14], caption: "Output shown in the lesson (it matched one CPython run)." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["day", "task", "state"], rows: [
            ["2025-03-04", "extract", "retry"], ["2025-03-04", "extract", "retry"], ["2025-03-04", "extract", "success"],
            ["2025-03-04", "load", "retry"], ["2025-03-04", "load", "failed"],
            ["2025-03-05", "extract", "retry"], ["2025-03-05", "extract", "success"],
            ["2025-03-05", "load", "failed"], ["2025-03-05", "load", "failed"],
          ], highlightRows: [4, 7] }],
          op: "final failure, once per task per day",
          opLang: "text",
          output: { type: "table", columns: ["day", "task"], rows: [["2025-03-04", "load"], ["2025-03-05", "load"]], tone: "result" },
          caption: "7 noisy messages become 2 alerts, both needing action. The retries of `extract` that succeeded needed no human.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Today's tools at work", columns: [{ title: "What happens" }, { title: "Example" }], rows: [
          { label: "Partner file", cells: ["reschedule-mode sensor, three-hour timeout, alert if the drop never arrives", "1 to 3"] },
          { label: "Cross-DAG dependency", cells: ["`ExternalTaskSensor`: the reporting DAG waits for the load DAG's run of the same logical date: no reports on partial data", "(none)"] },
          { label: "On-call alerting", cells: ["the failure callback posts DAG, task, date and exception to the team channel", "4"] },
          { label: "Post-incident analysis", cells: ["per-attempt logs show transient vs persistent, and the first error", "5"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "16",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Mistake", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Poke-mode sensor for a multi-hour wait: worker slots exhausted.",
            "A very long default timeout: the alert arrives after the deadline.",
            "`soft_fail` on mandatory data: a missing file silently skips the load.",
            "Alerting on every retry: people mute the channel.",
            "A callback that raises an error itself: the original failure is hidden.",
          ] }] },
          right: { title: "Fix", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Reschedule mode or a deferrable sensor.",
            "A timeout set from the business deadline.",
            "`soft_fail` only for optional data.",
            "Alert on final outcomes, once, with context.",
            "Keep callbacks short; wrap the sending in a try block.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Sensor", md: "condition, `poke_interval`, `timeout`, `mode`, `soft_fail`" },
          { term: "Callbacks", md: "`on_failure`, `on_success`, `on_retry`, with the context" },
          { term: "Logs", md: "per attempt; first `ERROR` in the last attempt" },
          { term: "Alerts", md: "actionable, once, with context; freshness checks" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 162 preview",
      kicker: "17",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Write", md: "On a later day, without the lesson: a sensor model with a fake clock (state and pokes), a failure callback that builds an alert from a context dict, and a reducer to one alert per failed task per day." },
          { title: "Check", md: "File at second 250, interval 60: 6 pokes. Example 6's nine events: 2 alerts.", tone: "result" },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "python",
            code: EX_REV,
            run: "cpython",
            output: { kind: "text", text: "('success', 6)\norders_daily.load failed for 2025-03-05: disk full\n2" },
            walkthrough: [
              { lines: [1, 9], md: "The sensor: poke, check, advance the fake clock." },
              { lines: [12, 13], md: "The alert text from the context dictionary." },
              { lines: [16, 21], md: "Final failures, each (day, task) once." },
              { lines: [30, 32], md: "6 pokes, one message, 2 alerts." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 162 (Airflow pipeline project)", md: "Write down the three tasks of a small ETL pipeline (extract, transform, load) and what each one reads and writes." },
      ],
    },
  ],
  takeaways: [
    "A sensor waits for a condition: `poke_interval` how often, `timeout` how long; `soft_fail` skips instead of failing.",
    "Use reschedule mode (or a deferrable sensor) for long waits to free worker slots.",
    "Callbacks receive a context dictionary: build the message from DAG, task, attempt, date and error.",
    "Logs are kept per attempt; log the facts you will need, never secrets.",
    "Alert on outcomes that need action, once, with context; also check freshness.",
  ],
});
