import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-dependencies.md (/notes/airflow-dependencies). Converter D3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-dependencies",
  sourceHash: "b4d72546d7e5",
  title: "Airflow dependencies, branching and trigger rules",
  summary: "Dependencies (a >> b, lists, chain, cross_downstream, TaskFlow data passing) decide which task runs before which, and each task's trigger_rule decides how its upstream outcomes combine, which is how joins after branches, cleanup and alert tasks are built.",
  author: "D3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. (1) how-it-works comparison title (:73) 'The nine trigger rules' presents the list as complete. Airflow 2.x has more: airflow/utils/trigger_rule.py (2.10.5) also defines one_done, all_skipped and all_done_setup_success (plus deprecated dummy/none_failed_or_skipped). The source only lists nine (.md:35) without claiming completeness. Fix: 'Nine common trigger rules' and one line naming the others. (2) same table, none_skipped row (:83): 'require every upstream to have run' is wrong. none_skipped fires when all upstreams are done and none is skipped, including upstream_failed tasks that never ran (trigger_rule_dep.py:533-534: fails only if not upstream_done or skipped > 0). Correct: 'no upstream skipped (success, failed or upstream_failed all allowed)'.", "Everything else checked: >>/<< and chain/cross_downstream semantics, branching join with none_failed_min_one_success, code verbatim, cpython example output, line refs.", "Visual: changes-requested. Failure-alert flow (notify_failure node): sub `trigger_rule=\"one_failed\"` is a 25-character unbreakable token (rule 9); at 390 px it breaks as 'trigger_rule=\"on / e_failed\"'. Fix: sub 'one_failed' (the node is already the trigger-rule example).", "Checks: Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 8 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-A custom/ers in the waves lanes.", "X4: fixed title \"Nine common trigger rules\" + note naming other rules, none_skipped row corrected, notify_failure sub shortened to one_failed", "HP1 re-check: title 'Nine common trigger rules' plus a note naming one_done, all_skipped, all_done_setup_success; none_skipped row correct (success, failed or upstream_failed allowed); notify_failure sub 'one_failed' fits at 390 px. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: order plus a rule for combining outcomes",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Dependency and trigger rule", md: "`a >> b` makes `a` **upstream** of `b`. A task's **`trigger_rule`** decides when it may run based on its upstream states. Default: **`all_success`**." },
        { type: "prose", md: "Dependencies turn a **bag of tasks into a pipeline**; trigger rules say *how* upstream outcomes are combined." },
        {
          type: "compare",
          left: { title: "Wrong dependencies", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["**data races**: loading before extraction finishes", "**stuck runs**"] }] },
          right: { title: "Trigger rules give you", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["**cleanup** tasks", "**alerting** tasks", "\"run whichever branch was chosen\""] }] },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: ways to draw arrows",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "Dependency syntax",
          columns: [{ title: "Write" }, { title: "Means" }],
          rows: [
            { label: "Bitshift", cells: ["`a >> b` = `b << a` = `a.set_downstream(b)`", "a runs before b"] },
            { label: "Lists", cells: ["`a >> [b, c] >> d`", "fan out to b and c, fan in to d"] },
            { label: "`chain`", cells: ["`chain(a, b, c)`", "long linear chains"] },
            { label: "`cross_downstream`", cells: ["`cross_downstream([a, b], [c, d])`", "**all pairs**: a→c, a→d, b→c, b→d"] },
            { label: "TaskFlow", cells: ["`load(extract())`", "passing output **creates** the dependency"] },
            { label: "Branching", cells: ["`@task.branch` returns task_id(s)", "the others are **skipped**"] },
          ],
        },
        {
          type: "compare",
          left: {
            title: "a >> [b, c] >> d",
            tone: "definition",
            blocks: [{
              type: "flow", direction: "right",
              nodes: [{ id: "a", label: "a", shape: "pill" }, { id: "b", label: "b" }, { id: "c", label: "c" }, { id: "d", label: "d", tone: "result" }],
              edges: [{ from: "a", to: "b", label: "fan-out" }, { from: "a", to: "c" }, { from: "b", to: "d", label: "fan-in" }, { from: "c", to: "d" }],
            }],
          },
          right: {
            title: "cross_downstream([a, b], [c, d])",
            tone: "advanced",
            blocks: [{
              type: "flow", direction: "right",
              nodes: [{ id: "a", label: "a" }, { id: "b", label: "b" }, { id: "c", label: "c" }, { id: "d", label: "d" }],
              edges: [{ from: "a", to: "c" }, { from: "a", to: "d" }, { from: "b", to: "c" }, { from: "b", to: "d" }],
            }],
          },
          verdict: "Lists fan out/in around **one** task; `cross_downstream` links **every pair** of two lists.",
        },
        {
          type: "comparison",
          title: "Nine common trigger rules: a task runs when its direct upstream tasks...",
          columns: [{ title: "Condition" }, { title: "Typical use" }],
          rows: [
            { label: "all_success", cells: ["**all succeeded** (default)", "normal pipeline step"], verdict: "good" },
            { label: "all_failed", cells: ["all failed (or upstream_failed)", "fallback path"], verdict: "neutral" },
            { label: "all_done", cells: ["all **finished, in any state**", "cleanup"], verdict: "neutral" },
            { label: "one_success", cells: ["at least one succeeded", "first-arrival wins"], verdict: "neutral" },
            { label: "one_failed", cells: ["at least one failed", "alerting"], verdict: "neutral" },
            { label: "none_failed", cells: ["none failed; **skipped allowed**", "tolerate skipped branches"], verdict: "neutral" },
            { label: "none_failed_min_one_success", cells: ["none failed and at least one succeeded", "**join after a branch**"], verdict: "good" },
            { label: "none_skipped", cells: ["no upstream skipped (success, failed or upstream_failed all allowed)", "run unless something was skipped"], verdict: "neutral" },
            { label: "always", cells: ["no condition: runs regardless", "run no matter what"], verdict: "neutral" },
          ],
          note: "The printed note lists the nine names; the conditions for `all_failed`, `one_success` and `none_skipped` follow their names and the Airflow docs. Airflow 2.x defines a few more: `one_done`, `all_skipped` and `all_done_setup_success` (plus deprecated aliases).",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: one DAG with fan-out, fan-in, a branch and two rules",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from datetime import datetime\nfrom airflow import DAG\nfrom airflow.decorators import task\nfrom airflow.models.baseoperator import chain\nfrom airflow.operators.empty import EmptyOperator\nfrom airflow.utils.trigger_rule import TriggerRule\n\nwith DAG(\"deps_demo\", start_date=datetime(2024, 1, 1), schedule=\"@daily\", catchup=False):\n    start = EmptyOperator(task_id=\"start\")\n    orders = EmptyOperator(task_id=\"extract_orders\")\n    customers = EmptyOperator(task_id=\"extract_customers\")\n    join = EmptyOperator(task_id=\"join\")\n\n    @task.branch\n    def choose(ds=None):\n        return \"full_refresh\" if ds.endswith(\"-01\") else \"incremental\"\n\n    full = EmptyOperator(task_id=\"full_refresh\")\n    incr = EmptyOperator(task_id=\"incremental\")\n    publish = EmptyOperator(task_id=\"publish\",\n                            trigger_rule=TriggerRule.NONE_FAILED_MIN_ONE_SUCCESS)\n    cleanup = EmptyOperator(task_id=\"cleanup\", trigger_rule=TriggerRule.ALL_DONE)\n\n    start >> [orders, customers] >> join >> choose() >> [full, incr] >> publish >> cleanup",
          annotations: [
            { line: 14, note: "`@task.branch`: the return value picks the path.", tone: "definition" },
            { line: 16, note: "First of the month → `full_refresh`, else `incremental`." },
            { line: 21, note: "The join after a branch needs `NONE_FAILED_MIN_ONE_SUCCESS`.", tone: "result" },
            { line: 22, note: "`ALL_DONE`: cleanup runs whatever happened." },
            { line: 24, note: "The whole graph in one line: fan-out, fan-in, branch, join, cleanup." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: chain pairs lists, waves show parallelism",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "chain(start, [orders, customers], [clean_orders, clean_customers], join)\n# orders >> clean_orders, customers >> clean_customers",
          caption: "`chain` with mixed lists pairs lists **element-wise**; the lists must be **equal length**.",
          annotations: [{ line: 2, note: "Element-wise pairing, not all pairs.", tone: "warning" }],
        },
        {
          type: "flow", direction: "right",
          nodes: [
            { id: "s", label: "start", shape: "pill" },
            { id: "o", label: "orders" },
            { id: "c", label: "customers" },
            { id: "co", label: "clean_orders" },
            { id: "cc", label: "clean_customers" },
            { id: "j", label: "join", tone: "result" },
          ],
          edges: [
            { from: "s", to: "o" }, { from: "s", to: "c" },
            { from: "o", to: "co", label: "pair 1" }, { from: "c", to: "cc", label: "pair 2" },
            { from: "co", to: "j" }, { from: "cc", to: "j" },
          ],
          caption: "What that `chain` call draws: `orders` never links to `clean_customers`.",
        },
        {
          type: "example",
          example: {
            title: "Which tasks can run in parallel? Group the graph into waves",
            lang: "python",
            code: "from graphlib import TopologicalSorter\n\ndeps = {\"orders\": {\"start\"}, \"customers\": {\"start\"}, \"join\": {\"orders\", \"customers\"}, \"publish\": {\"join\"}}\nts = TopologicalSorter(deps)\nts.prepare()\nwave = 1\nwhile ts.is_active():\n    ready = sorted(ts.get_ready())\n    print(f\"wave {wave}: {ready}\")\n    ts.done(*ready)\n    wave += 1",
            run: "cpython",
            output: { kind: "text", text: "wave 1: ['start']\nwave 2: ['customers', 'orders']\nwave 3: ['join']\nwave 4: ['publish']" },
            walkthrough: [
              { lines: [3, 3], md: "Each task maps to the set of tasks it waits for." },
              { lines: [5, 5], md: "`prepare()` checks the graph (and detects cycles)." },
              { lines: [7, 11], md: "`get_ready()` = every task whose upstreams are done: one wave; `done()` unlocks the next." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "lanes",
            title: "The four waves from the run above",
            desc: "Wave 1: start. Wave 2: customers and orders, in parallel. Wave 3: join. Wave 4: publish.",
            provenance: "real",
            direction: "right",
            lanes: [
              { id: "w1", label: "wave 1" },
              { id: "w2", label: "wave 2 (parallel)" },
              { id: "w3", label: "wave 3" },
              { id: "w4", label: "wave 4" },
            ],
            nodes: [
              { id: "start", label: "start", lane: "w1" },
              { id: "customers", label: "customers", lane: "w2" },
              { id: "orders", label: "orders", lane: "w2" },
              { id: "join", label: "join", lane: "w3" },
              { id: "publish", label: "publish", lane: "w4", tone: "result" },
            ],
            edges: [
              { from: "start", to: "customers" },
              { from: "start", to: "orders" },
              { from: "customers", to: "join" },
              { from: "orders", to: "join" },
              { from: "join", to: "publish" },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: a branch skips one path",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "deps_demo: fan-out, fan-in, branch, join",
            desc: "start fans out to extract_orders and extract_customers, which fan in to join. join leads to choose, a branch, which leads to full_refresh and incremental; both lead to publish. After the branch one path is skipped, so publish needs none_failed_min_one_success; with the default all_success it would be skipped too.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "start", label: "start", shape: "pill" },
              { id: "orders", label: "extract_orders" },
              { id: "customers", label: "extract_customers" },
              { id: "join", label: "join" },
              { id: "choose", label: "choose (branch)", shape: "diamond", tone: "definition" },
              { id: "full", label: "full_refresh" },
              { id: "incr", label: "incremental" },
              { id: "publish", label: "publish", sub: "none_failed_min_one_success", tone: "result" },
            ],
            edges: [
              { from: "start", to: "orders" },
              { from: "start", to: "customers" },
              { from: "orders", to: "join" },
              { from: "customers", to: "join" },
              { from: "join", to: "choose" },
              { from: "choose", to: "full" },
              { from: "choose", to: "incr" },
              { from: "full", to: "publish" },
              { from: "incr", to: "publish" },
            ],
          },
        },
        {
          type: "compare",
          left: {
            title: "publish with all_success",
            tone: "warning",
            blocks: [{ type: "bullets", style: "cross", items: ["`incremental` is **skipped** by the branch", "skipped ≠ success → `publish` **skipped too** (skip propagates)"] }],
          },
          right: {
            title: "publish with none_failed_min_one_success",
            tone: "result",
            blocks: [{ type: "bullets", style: "check", items: ["skipped upstream allowed", "`full_refresh` succeeded → `publish` **runs**"] }],
          },
          verdict: "A run on a `-01` date, following the printed note's rule.",
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: alert and cleanup tasks",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "flow", direction: "right",
          nodes: [
            { id: "load", label: "load tasks" },
            { id: "nf", label: "notify_failure", sub: "one_failed", tone: "warning", shape: "pill" },
            { id: "ct", label: "cleanup_tmp", sub: "all_done", tone: "result", shape: "pill" },
          ],
          edges: [
            { from: "load", to: "nf", label: "a load failed", dashed: true },
            { from: "load", to: "ct", label: "all finished" },
          ],
          caption: "Alerts fire only on failure; temp tables are dropped **whether the run succeeds or not**.",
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "[a, b] >> [c, d]" }, { type: "prose", md: "List-to-list is not supported: **TypeError**." }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "cross_downstream([a, b], [c, d])" }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Forgetting the **trigger rule on a join** after a branch.",
            "Using `all_done` for a task that **should not run after failures**.",
            "**Hidden dependencies** through shared tables with no arrow in the DAG.",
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
            "**Fan out** independent extracts for parallelism; cap with **pools**.",
            "Prefer **TaskFlow data passing** so dependencies cannot drift from data flow.",
            "**TaskGroups** keep wide graphs readable.",
            "**Datasets** for cross-DAG dependencies.",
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
        "What is the default trigger rule?",
        "How do you run a task regardless of upstream outcome?",
        "How does branching work?",
        "What is the difference between none_failed and all_success?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why is the join after a branch skipped by default?", md: "One upstream is `skipped`, and `all_success` treats skipped as not success; **skip propagates**." },
            { title: "Fan-out from `a` to `b` and `c`, then fan-in to `d`?", md: "`a >> [b, c] >> d`." },
            { title: "Can you write `[a, b] >> [c, d]`?", md: "No: use `cross_downstream([a, b], [c, d])`." },
            { title: "Default trigger rule?", md: "`all_success`: every direct upstream task succeeded." },
            { title: "Run regardless of upstream outcome?", md: "`trigger_rule=\"all_done\"` (after all upstream finish in any state) or `\"always\"`." },
            { title: "How does branching work?", md: "`@task.branch` (or `BranchPythonOperator`) returns task_id(s) to follow; other direct downstream tasks are skipped." },
            { title: "`none_failed` vs `all_success`?", md: "`none_failed` allows skipped upstreams; `all_success` does not." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`a >> b`: a runs before b.",
    "Lists for fan-out/fan-in; `chain`, `cross_downstream` for patterns.",
    "Default rule `all_success`; skip propagates.",
    "After branch join: `none_failed_min_one_success`.",
    "Cleanup: `all_done`; alerting: `one_failed`.",
    "TaskFlow wiring = data flow.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the flow diagram in section 5 with the same nodes and edges." }],
});
