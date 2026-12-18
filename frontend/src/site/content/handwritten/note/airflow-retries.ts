import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-retries.md (/notes/airflow-retries). Converter D3b. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-retries",
  sourceHash: "c987916cff62",
  title: "Airflow retries: recover from transient failures, safely",
  summary: "Task retries (retries, retry_delay, exponential backoff capped by max_retry_delay) move a failed attempt to up_for_retry and run it again, so transient errors heal themselves, as long as the task is idempotent and permanent errors fail fast.",
  author: "D3b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. Converter flag: the retry timeline is provenance 'conceptual' (:158) and captioned as the simplified doubling run; tries 1-4 with waits 2/4/8 min for retries=3 are right and the 30-min cap is not reached. The margin (:173) correctly says real backoff adds jitter ('not exactly 2, 4, 8'). cpython example re-run and matches. Optional: walkthrough [6,6] (:148) 'the cap cuts it to 30' sits on the print line; the cap is applied on line 5.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 8 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-A on_failure_call/back sub."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: most failures are transient",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Retries", md: "Task-level parameters that make Airflow **run a failed attempt again** after a wait. Most pipeline failures are transient (a **network blip**, a **locked table**, an **API rate limit**); retries recover from them **without waking anyone**." },
        {
          type: "glossary",
          items: [
            { term: "retries", md: "How many **extra** attempts after the first failure." },
            { term: "retry_delay", md: "Wait between attempts, a `timedelta`. Default **5 minutes**." },
            { term: "retry_exponential_backoff", md: "`True`: the delay grows **roughly exponentially** per try." },
            { term: "max_retry_delay", md: "The **cap** for the backoff.", tone: "advanced" },
            { term: "on_retry_callback", md: "Function called when an attempt fails **but will be retried**." },
          ],
        },
        {
          type: "comparison",
          title: "Why it matters: the two ways to get it wrong",
          columns: [{ title: "No retries" }, { title: "Retries, non-idempotent task" }, { title: "Retries, idempotent task" }],
          rows: [
            { label: "A hiccup becomes", cells: ["an **incident**", "**duplicated data**", "a quiet second attempt"] },
          ],
          note: "Idempotency first, retries second.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: from exception to the next try",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "The task raises an exception." },
            { title: "Tries left?", md: "If `try_number <= retries`, the state becomes `up_for_retry`." },
            { title: "Wait, then run again", md: "After the delay it is scheduled again with `try_number + 1`." },
            { title: "Out of retries", md: "It becomes `failed` and `on_failure_callback` runs.", tone: "warning" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Which exception decides whether a retry happens",
            desc: "An ordinary exception fails the attempt; the task goes to up_for_retry while tries remain, otherwise failed. AirflowFailException fails the task immediately without retrying. AirflowSkipException marks the task skipped.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "raise", label: "task raises", shape: "pill" },
              { id: "kind", label: "which exception?", shape: "diamond" },
              { id: "left", label: "tries left?", shape: "diamond" },
              { id: "retry", label: "up_for_retry", tone: "warning" },
              { id: "failed", label: "failed", sub: "on_failure_callback", tone: "warning" },
              { id: "failnow", label: "failed immediately", sub: "no retry", tone: "warning" },
              { id: "skip", label: "skipped", tone: "advanced" },
            ],
            edges: [
              { from: "raise", to: "kind" },
              { from: "kind", to: "left", label: "ordinary exception" },
              { from: "left", to: "retry", label: "yes" },
              { from: "left", to: "failed", label: "no" },
              { from: "kind", to: "failnow", label: "AirflowFailException" },
              { from: "kind", to: "skip", label: "AirflowSkipException" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: defaults for every task, overrides per task",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from datetime import datetime, timedelta\nfrom airflow import DAG\nfrom airflow.decorators import task\nfrom airflow.exceptions import AirflowFailException\n\ndefault_args = {\n    \"retries\": 3,\n    \"retry_delay\": timedelta(minutes=2),\n    \"retry_exponential_backoff\": True,\n    \"max_retry_delay\": timedelta(minutes=30),\n}\n\nwith DAG(\"retry_demo\", start_date=datetime(2024, 1, 1), schedule=\"@daily\",\n         catchup=False, default_args=default_args):\n\n    @task(retries=5)            # task-level value overrides default_args\n    def call_api():\n        resp = fetch()           # your HTTP call\n        if resp.status_code == 401:\n            raise AirflowFailException(\"bad credentials: retrying will not help\")\n        resp.raise_for_status()\n\n    call_api()",
          caption: "The four retry settings in `default_args`, one task overriding them, and a permanent error that fails fast.",
          annotations: [
            { line: 7, note: "Up to 3 extra attempts for every task." },
            { line: 8, note: "Base wait between attempts." },
            { line: 9, note: "Grow the wait per try.", tone: "definition" },
            { line: 10, note: "Never wait longer than 30 minutes." },
            { line: 16, note: "Task-level `retries=5` **overrides** `default_args`.", tone: "result" },
            { line: 20, note: "401 = bad credentials: retrying will not help, so **fail now**.", tone: "warning" },
            { line: 21, note: "Other HTTP errors raise normally and **are retried**." },
          ],
        },
        { type: "code", lang: "text", code: "export AIRFLOW__CORE__DEFAULT_TASK_RETRIES=2", caption: "Global default in config (Airflow's `AIRFLOW__<SECTION>__<KEY>` env var form)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where a task's retries value comes from",
            desc: "The config default AIRFLOW__CORE__DEFAULT_TASK_RETRIES applies when nothing else is set. default_args in the DAG override it for every task. A value passed to the task itself, like @task(retries=5), overrides default_args.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cfg", label: "config default", sub: "DEFAULT_TASK_RETRIES=2", shape: "doc" },
              { id: "da", label: "default_args", sub: "\"retries\": 3" },
              { id: "task", label: "task argument", sub: "@task(retries=5)", tone: "result" },
            ],
            edges: [
              { from: "cfg", to: "da", label: "overridden by" },
              { from: "da", to: "task", label: "overridden by" },
            ],
            caption: "The most specific setting wins: `call_api` gets **5** retries.",
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: how backoff grows",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Delay doubles per retry, capped at 30 minutes (simplified)",
            lang: "python",
            code: "from datetime import timedelta\n\nbase, cap = timedelta(minutes=2), timedelta(minutes=30)\nfor attempt in range(1, 6):\n    delay = min(base * 2 ** (attempt - 1), cap)\n    print(f\"retry {attempt}: wait {delay}\")",
            run: "cpython",
            output: { kind: "text", text: "retry 1: wait 0:02:00\nretry 2: wait 0:04:00\nretry 3: wait 0:08:00\nretry 4: wait 0:16:00\nretry 5: wait 0:30:00" },
            walkthrough: [
              { lines: [3, 3], md: "Base delay 2 minutes, cap 30 minutes: the same values as the syntax example." },
              { lines: [4, 5], md: "Retry *n* waits `base * 2**(n-1)`, but never more than the cap." },
              { lines: [6, 6], md: "Retry 5 would be 32 minutes, so the cap cuts it to 30." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "retries=3 with backoff: four attempts on one timeline",
            desc: "Attempt 1 fails and the task waits 2 minutes. Attempt 2 fails and it waits 4 minutes. Attempt 3 fails and it waits 8 minutes. Attempt 4 is the last: success, or failed with on_failure_callback.",
            provenance: "conceptual",
            nodes: [
              { id: "a1", label: "try 1 fails", sub: "→ up_for_retry", tone: "warning" },
              { id: "a2", label: "try 2 fails", sub: "→ up_for_retry", tone: "warning" },
              { id: "a3", label: "try 3 fails", sub: "→ up_for_retry", tone: "warning" },
              { id: "a4", label: "try 4: last attempt", sub: "success or failed", tone: "result" },
            ],
            edges: [
              { from: "a1", to: "a2", label: "wait 2 min" },
              { from: "a2", to: "a3", label: "wait 4 min" },
              { from: "a3", to: "a4", label: "wait 8 min" },
            ],
            caption: "Waits from the simplified doubling run above. `retries=3` = **4 attempts** at most.",
          },
        },
        { type: "margin", tone: "advanced", md: "Airflow's real formula also adds **jitter**, so many tasks do not retry at the same instant. Real waits are therefore not exactly 2, 4, 8 minutes." },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the retry loop in task states",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "state",
            title: "running ⇄ up_for_retry, until success or failed",
            desc: "A running attempt that raises with tries left goes to up_for_retry, and after retry_delay it runs again. An exception with no tries left makes it failed. A run that finishes without error is success.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "run", label: "running", tone: "definition" },
              { id: "retry", label: "up_for_retry", tone: "warning" },
              { id: "failed", label: "failed", tone: "warning" },
              { id: "success", label: "success", tone: "result" },
            ],
            edges: [
              { from: "run", to: "retry", label: "exception, tries left" },
              { from: "retry", to: "run", label: "after retry_delay", style: "dashed" },
              { from: "run", to: "failed", label: "exception, no tries left" },
              { from: "run", to: "success", label: "ok" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: retry the 503s, fail fast on 401",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A REST extract: transient vs permanent errors",
            desc: "A REST extract fails a few times a week with HTTP 503. With retries=4 and exponential backoff capped at 20 minutes almost all of them clear. A 401 raises AirflowFailException and fails at once.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "x", label: "REST extract", shape: "pill" },
              { id: "code", label: "HTTP status?", shape: "diamond" },
              { id: "r", label: "retry with backoff", sub: "retries=4, cap 20 min", tone: "result" },
              { id: "f", label: "AirflowFailException", sub: "fail fast", tone: "warning" },
            ],
            edges: [
              { from: "x", to: "code" },
              { from: "code", to: "r", label: "503 (transient)" },
              { from: "code", to: "f", label: "401 (permanent)" },
            ],
            caption: "The 503s clear almost all of the time; bad credentials never wait through four retries.",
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
          type: "compare",
          left: { title: "Wrong: retried append", tone: "warning", blocks: [{ type: "prose", md: "Attempt 1 inserts half the rows, then fails. Attempt 2 inserts **all** rows again: duplicates." }] },
          right: { title: "Right: idempotent load", tone: "result", blocks: [{ type: "prose", md: "Delete-then-insert or `MERGE` for the run's interval. Any number of attempts gives the **same result**." }] },
          verdict: "A failed attempt may have partly written data; the retry must not duplicate it.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Huge retry counts** that hide real failures for hours.",
            "**Retrying permanent errors** (bad credentials, schema mismatch).",
            "**No `execution_timeout`**, so a hung attempt never fails and never retries.",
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
            "Sane retries in `default_args`; **override per task**.",
            "**Exponential backoff** for rate-limited APIs.",
            "Combine with `execution_timeout`.",
            "Alert via `on_retry_callback` if retries **spike**.",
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
        "How do retries work in Airflow?",
        "What is retry_exponential_backoff?",
        "Why are idempotent tasks essential with retries?",
        "Task retries vs clearing a task?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "`retries=3`: how many attempts at most?", md: "**Four**: the first try plus three retries." },
            { title: "How do you fail without retrying?", md: "Raise `AirflowFailException`." },
            { title: "What must be true before enabling retries on a load task?", md: "It must be **idempotent**, e.g. delete-then-insert or `MERGE` for its interval." },
            { title: "How do retries work in Airflow?", md: "A failed attempt goes to `up_for_retry` while tries remain, waits `retry_delay` (optionally exponential), then reruns. Afterwards it is `failed`." },
            { title: "What is `retry_exponential_backoff`?", md: "It increases the delay between attempts exponentially (with jitter), up to `max_retry_delay`." },
            { title: "Why are idempotent tasks essential with retries?", md: "A failed attempt may have partly written data; the retry must not duplicate it." },
          ],
        },
        {
          type: "comparison",
          title: "Task retries vs clearing a task",
          columns: [{ title: "Retries" }, { title: "Clearing" }],
          rows: [
            { label: "Who", cells: ["**automatic**", "**manual** reset"] },
            { label: "Scope", cells: ["within one run", "reruns the task (optionally downstream) from scratch"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`retries`, `retry_delay`, `retry_exponential_backoff`, `max_retry_delay`.",
    "`retries=3` means up to 4 attempts.",
    "State `up_for_retry` between attempts.",
    "`AirflowFailException` skips retries.",
    "Idempotency first, retries second.",
    "Pair with `execution_timeout`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the state diagram in section 5 with the same states and transitions." }],
});
