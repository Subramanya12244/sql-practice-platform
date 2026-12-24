import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e159.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "from datetime import datetime\nfrom airflow.decorators import dag, task\n\n\n@dag(dag_id=\"orders_flow\", start_date=datetime(2025, 1, 1), schedule=\"@daily\", catchup=False)\ndef orders_flow():\n    @task\n    def extract():\n        return [{\"order_id\": 1, \"amount_cents\": 1200}, {\"order_id\": 2, \"amount_cents\": 800}]\n\n    @task\n    def transform(rows):\n        return sum(r[\"amount_cents\"] for r in rows)\n\n    @task\n    def load(total):\n        print(f\"total {total}\")\n\n    load(transform(extract()))\n\n\norders_flow()",
  /* 1 */ "from datetime import datetime\nfrom airflow import DAG\nfrom airflow.operators.empty import EmptyOperator\nfrom airflow.operators.python import BranchPythonOperator\nfrom airflow.utils.task_group import TaskGroup\n\n\ndef choose(ds, **context):\n    return \"full_load\" if datetime.strptime(ds, \"%Y-%m-%d\").day == 1 else \"incremental_load\"\n\n\nwith DAG(dag_id=\"orders_branch\", start_date=datetime(2025, 1, 1), schedule=\"@daily\", catchup=False) as dag:\n    extract = EmptyOperator(task_id=\"extract\")\n    with TaskGroup(group_id=\"clean\") as clean:\n        strip = EmptyOperator(task_id=\"strip\")\n        dedupe = EmptyOperator(task_id=\"dedupe\")\n        strip >> dedupe\n    pick = BranchPythonOperator(task_id=\"pick\", python_callable=choose)\n    full_load = EmptyOperator(task_id=\"full_load\")\n    incremental_load = EmptyOperator(task_id=\"incremental_load\")\n    report = EmptyOperator(task_id=\"report\", trigger_rule=\"none_failed_min_one_success\")\n    extract >> clean >> pick >> [full_load, incremental_load] >> report",
  /* 2 */ "class TI:\n    def __init__(self, store, task_id):\n        self.store = store\n        self.task_id = task_id\n\n    def xcom_push(self, key, value):\n        self.store[(self.task_id, key)] = value\n\n    def xcom_pull(self, task_ids, key=\"return_value\"):\n        return self.store.get((task_ids, key))\n\n\nclass Dag:\n    def __init__(self, dag_id):\n        self.dag_id = dag_id\n        self.tasks = {}\n        self.upstream = {}\n\n    def add_task(self, task_id, func=None, rule=\"all_success\", branch=False):\n        if task_id in self.tasks:\n            raise ValueError(f\"duplicate task_id {task_id}\")\n        self.tasks[task_id] = {\"func\": func, \"rule\": rule, \"branch\": branch}\n        self.upstream[task_id] = set()\n\n    def link(self, ups, downs):\n        ups = [ups] if isinstance(ups, str) else ups\n        downs = [downs] if isinstance(downs, str) else downs\n        for down in downs:\n            self.upstream[down].update(ups)\n\n    def levels(self):\n        remaining = {t: set(u) for t, u in self.upstream.items()}\n        result = []\n        while remaining:\n            ready = sorted(t for t, u in remaining.items() if not u)\n            if not ready:\n                raise ValueError(\"cycle detected\")\n            result.append(ready)\n            for t in ready:\n                del remaining[t]\n            for u in remaining.values():\n                u.difference_update(ready)\n        return result\n\n\ndef decide(rule, up_states):\n    bad = [s for s in up_states if s in (\"failed\", \"upstream_failed\")]\n    if rule == \"all_done\":\n        return \"run\"\n    if bad:\n        return \"upstream_failed\"\n    if rule == \"all_success\":\n        return \"skipped\" if \"skipped\" in up_states else \"run\"\n    if rule == \"none_failed_min_one_success\":\n        return \"skipped\" if up_states and all(s == \"skipped\" for s in up_states) else \"run\"\n    raise ValueError(f\"unknown rule {rule!r}\")\n\n\ndef run_dag(dag):\n    states, store, forced_skip = {}, {}, set()\n    for level in dag.levels():\n        for task_id in level:\n            task = dag.tasks[task_id]\n            up_states = [states[u] for u in dag.upstream[task_id]]\n            verdict = \"skipped\" if task_id in forced_skip else decide(task[\"rule\"], up_states)\n            if verdict != \"run\":\n                states[task_id] = verdict\n                continue\n            try:\n                result = task[\"func\"](TI(store, task_id)) if task[\"func\"] else None\n            except Exception:\n                states[task_id] = \"failed\"\n                continue\n            states[task_id] = \"success\"\n            if result is not None:\n                store[(task_id, \"return_value\")] = result\n            if task[\"branch\"]:\n                chosen = {result} if isinstance(result, str) else set(result)\n                for t, ups in dag.upstream.items():\n                    if task_id in ups and t not in chosen:\n                        forced_skip.add(t)\n    return states, store\n\n\ndag = Dag(\"orders\")\nfor task_id in [\"extract\", \"clean\", \"enrich\", \"load\"]:\n    dag.add_task(task_id)\ndag.link(\"extract\", [\"clean\", \"enrich\"])\ndag.link([\"clean\", \"enrich\"], \"load\")\nprint(dag.levels())\nstates, store = run_dag(dag)\nprint(states)",
  /* 3 */ "[['extract'], ['clean', 'enrich'], ['load']]\n{'extract': 'success', 'clean': 'success', 'enrich': 'success', 'load': 'success'}",
  /* 4 */ "class TI:\n    def __init__(self, store, task_id):\n        self.store = store\n        self.task_id = task_id\n\n    def xcom_push(self, key, value):\n        self.store[(self.task_id, key)] = value\n\n    def xcom_pull(self, task_ids, key=\"return_value\"):\n        return self.store.get((task_ids, key))\n\n\nclass Dag:\n    def __init__(self, dag_id):\n        self.dag_id = dag_id\n        self.tasks = {}\n        self.upstream = {}\n\n    def add_task(self, task_id, func=None, rule=\"all_success\", branch=False):\n        if task_id in self.tasks:\n            raise ValueError(f\"duplicate task_id {task_id}\")\n        self.tasks[task_id] = {\"func\": func, \"rule\": rule, \"branch\": branch}\n        self.upstream[task_id] = set()\n\n    def link(self, ups, downs):\n        ups = [ups] if isinstance(ups, str) else ups\n        downs = [downs] if isinstance(downs, str) else downs\n        for down in downs:\n            self.upstream[down].update(ups)\n\n    def levels(self):\n        remaining = {t: set(u) for t, u in self.upstream.items()}\n        result = []\n        while remaining:\n            ready = sorted(t for t, u in remaining.items() if not u)\n            if not ready:\n                raise ValueError(\"cycle detected\")\n            result.append(ready)\n            for t in ready:\n                del remaining[t]\n            for u in remaining.values():\n                u.difference_update(ready)\n        return result\n\n\ndef decide(rule, up_states):\n    bad = [s for s in up_states if s in (\"failed\", \"upstream_failed\")]\n    if rule == \"all_done\":\n        return \"run\"\n    if bad:\n        return \"upstream_failed\"\n    if rule == \"all_success\":\n        return \"skipped\" if \"skipped\" in up_states else \"run\"\n    if rule == \"none_failed_min_one_success\":\n        return \"skipped\" if up_states and all(s == \"skipped\" for s in up_states) else \"run\"\n    raise ValueError(f\"unknown rule {rule!r}\")\n\n\ndef run_dag(dag):\n    states, store, forced_skip = {}, {}, set()\n    for level in dag.levels():\n        for task_id in level:\n            task = dag.tasks[task_id]\n            up_states = [states[u] for u in dag.upstream[task_id]]\n            verdict = \"skipped\" if task_id in forced_skip else decide(task[\"rule\"], up_states)\n            if verdict != \"run\":\n                states[task_id] = verdict\n                continue\n            try:\n                result = task[\"func\"](TI(store, task_id)) if task[\"func\"] else None\n            except Exception:\n                states[task_id] = \"failed\"\n                continue\n            states[task_id] = \"success\"\n            if result is not None:\n                store[(task_id, \"return_value\")] = result\n            if task[\"branch\"]:\n                chosen = {result} if isinstance(result, str) else set(result)\n                for t, ups in dag.upstream.items():\n                    if task_id in ups and t not in chosen:\n                        forced_skip.add(t)\n    return states, store\n\n\ndef extract(ti):\n    return [{\"order_id\": 1, \"amount_cents\": 1200}, {\"order_id\": 2, \"amount_cents\": 800}]\n\n\ndef transform(ti):\n    rows = ti.xcom_pull(task_ids=\"extract\")\n    ti.xcom_push(\"row_count\", len(rows))\n    return sum(r[\"amount_cents\"] for r in rows)\n\n\ndef load(ti):\n    total = ti.xcom_pull(task_ids=\"transform\")\n    count = ti.xcom_pull(task_ids=\"transform\", key=\"row_count\")\n    print(f\"loaded {count} rows, total {total}\")\n\n\ndag = Dag(\"orders\")\nfor name, func in [(\"extract\", extract), (\"transform\", transform), (\"load\", load)]:\n    dag.add_task(name, func)\ndag.link(\"extract\", \"transform\")\ndag.link(\"transform\", \"load\")\nstates, store = run_dag(dag)\nprint(states)\nfor key in sorted(store):\n    print(key, store[key])",
  /* 5 */ "loaded 2 rows, total 2000\n{'extract': 'success', 'transform': 'success', 'load': 'success'}\n('extract', 'return_value') [{'order_id': 1, 'amount_cents': 1200}, {'order_id': 2, 'amount_cents': 800}]\n('transform', 'return_value') 2000\n('transform', 'row_count') 2",
  /* 6 */ "class TI:\n    def __init__(self, store, task_id):\n        self.store = store\n        self.task_id = task_id\n\n    def xcom_push(self, key, value):\n        self.store[(self.task_id, key)] = value\n\n    def xcom_pull(self, task_ids, key=\"return_value\"):\n        return self.store.get((task_ids, key))\n\n\nclass Dag:\n    def __init__(self, dag_id):\n        self.dag_id = dag_id\n        self.tasks = {}\n        self.upstream = {}\n\n    def add_task(self, task_id, func=None, rule=\"all_success\", branch=False):\n        if task_id in self.tasks:\n            raise ValueError(f\"duplicate task_id {task_id}\")\n        self.tasks[task_id] = {\"func\": func, \"rule\": rule, \"branch\": branch}\n        self.upstream[task_id] = set()\n\n    def link(self, ups, downs):\n        ups = [ups] if isinstance(ups, str) else ups\n        downs = [downs] if isinstance(downs, str) else downs\n        for down in downs:\n            self.upstream[down].update(ups)\n\n    def levels(self):\n        remaining = {t: set(u) for t, u in self.upstream.items()}\n        result = []\n        while remaining:\n            ready = sorted(t for t, u in remaining.items() if not u)\n            if not ready:\n                raise ValueError(\"cycle detected\")\n            result.append(ready)\n            for t in ready:\n                del remaining[t]\n            for u in remaining.values():\n                u.difference_update(ready)\n        return result\n\n\ndef decide(rule, up_states):\n    bad = [s for s in up_states if s in (\"failed\", \"upstream_failed\")]\n    if rule == \"all_done\":\n        return \"run\"\n    if bad:\n        return \"upstream_failed\"\n    if rule == \"all_success\":\n        return \"skipped\" if \"skipped\" in up_states else \"run\"\n    if rule == \"none_failed_min_one_success\":\n        return \"skipped\" if up_states and all(s == \"skipped\" for s in up_states) else \"run\"\n    raise ValueError(f\"unknown rule {rule!r}\")\n\n\ndef run_dag(dag):\n    states, store, forced_skip = {}, {}, set()\n    for level in dag.levels():\n        for task_id in level:\n            task = dag.tasks[task_id]\n            up_states = [states[u] for u in dag.upstream[task_id]]\n            verdict = \"skipped\" if task_id in forced_skip else decide(task[\"rule\"], up_states)\n            if verdict != \"run\":\n                states[task_id] = verdict\n                continue\n            try:\n                result = task[\"func\"](TI(store, task_id)) if task[\"func\"] else None\n            except Exception:\n                states[task_id] = \"failed\"\n                continue\n            states[task_id] = \"success\"\n            if result is not None:\n                store[(task_id, \"return_value\")] = result\n            if task[\"branch\"]:\n                chosen = {result} if isinstance(result, str) else set(result)\n                for t, ups in dag.upstream.items():\n                    if task_id in ups and t not in chosen:\n                        forced_skip.add(t)\n    return states, store\n\n\ndef group(group_id, names):\n    return [f\"{group_id}.{name}\" for name in names]\n\n\ndag = Dag(\"orders\")\ndag.add_task(\"extract\")\nstrip, dedupe = group(\"clean\", [\"strip\", \"dedupe\"])\ndag.add_task(strip)\ndag.add_task(dedupe)\ndag.add_task(\"load\")\ndag.link(\"extract\", strip)\ndag.link(strip, dedupe)\ndag.link(dedupe, \"load\")\nprint(dag.levels())\nstates, store = run_dag(dag)\nprint(sorted(states.items()))",
  /* 7 */ "[['extract'], ['clean.strip'], ['clean.dedupe'], ['load']]\n[('clean.dedupe', 'success'), ('clean.strip', 'success'), ('extract', 'success'), ('load', 'success')]",
  /* 8 */ "class TI:\n    def __init__(self, store, task_id):\n        self.store = store\n        self.task_id = task_id\n\n    def xcom_push(self, key, value):\n        self.store[(self.task_id, key)] = value\n\n    def xcom_pull(self, task_ids, key=\"return_value\"):\n        return self.store.get((task_ids, key))\n\n\nclass Dag:\n    def __init__(self, dag_id):\n        self.dag_id = dag_id\n        self.tasks = {}\n        self.upstream = {}\n\n    def add_task(self, task_id, func=None, rule=\"all_success\", branch=False):\n        if task_id in self.tasks:\n            raise ValueError(f\"duplicate task_id {task_id}\")\n        self.tasks[task_id] = {\"func\": func, \"rule\": rule, \"branch\": branch}\n        self.upstream[task_id] = set()\n\n    def link(self, ups, downs):\n        ups = [ups] if isinstance(ups, str) else ups\n        downs = [downs] if isinstance(downs, str) else downs\n        for down in downs:\n            self.upstream[down].update(ups)\n\n    def levels(self):\n        remaining = {t: set(u) for t, u in self.upstream.items()}\n        result = []\n        while remaining:\n            ready = sorted(t for t, u in remaining.items() if not u)\n            if not ready:\n                raise ValueError(\"cycle detected\")\n            result.append(ready)\n            for t in ready:\n                del remaining[t]\n            for u in remaining.values():\n                u.difference_update(ready)\n        return result\n\n\ndef decide(rule, up_states):\n    bad = [s for s in up_states if s in (\"failed\", \"upstream_failed\")]\n    if rule == \"all_done\":\n        return \"run\"\n    if bad:\n        return \"upstream_failed\"\n    if rule == \"all_success\":\n        return \"skipped\" if \"skipped\" in up_states else \"run\"\n    if rule == \"none_failed_min_one_success\":\n        return \"skipped\" if up_states and all(s == \"skipped\" for s in up_states) else \"run\"\n    raise ValueError(f\"unknown rule {rule!r}\")\n\n\ndef run_dag(dag):\n    states, store, forced_skip = {}, {}, set()\n    for level in dag.levels():\n        for task_id in level:\n            task = dag.tasks[task_id]\n            up_states = [states[u] for u in dag.upstream[task_id]]\n            verdict = \"skipped\" if task_id in forced_skip else decide(task[\"rule\"], up_states)\n            if verdict != \"run\":\n                states[task_id] = verdict\n                continue\n            try:\n                result = task[\"func\"](TI(store, task_id)) if task[\"func\"] else None\n            except Exception:\n                states[task_id] = \"failed\"\n                continue\n            states[task_id] = \"success\"\n            if result is not None:\n                store[(task_id, \"return_value\")] = result\n            if task[\"branch\"]:\n                chosen = {result} if isinstance(result, str) else set(result)\n                for t, ups in dag.upstream.items():\n                    if task_id in ups and t not in chosen:\n                        forced_skip.add(t)\n    return states, store\n\n\ndag = Dag(\"orders_branch\")\ndag.add_task(\"pick\", lambda ti: \"full_load\", branch=True)\ndag.add_task(\"full_load\", lambda ti: \"full\")\ndag.add_task(\"incremental_load\", lambda ti: \"incremental\")\ndag.add_task(\"report_default\")\ndag.add_task(\"report_join\", rule=\"none_failed_min_one_success\")\ndag.link(\"pick\", [\"full_load\", \"incremental_load\"])\ndag.link([\"full_load\", \"incremental_load\"], [\"report_default\", \"report_join\"])\nstates, store = run_dag(dag)\nfor task_id in sorted(states):\n    print(task_id, states[task_id])",
  /* 9 */ "full_load success\nincremental_load skipped\npick success\nreport_default skipped\nreport_join success",
];

const EX_REV = "def simulate(count):\n    states, xcom = {}, {}\n    xcom[(\"extract\", \"row_count\")] = count\n    states[\"extract\"] = \"success\"\n    chosen = \"small\" if xcom[(\"extract\", \"row_count\")] < 100 else \"large\"\n    states[\"pick\"] = \"success\"\n    for path in (\"small\", \"large\"):\n        states[path] = \"success\" if path == chosen else \"skipped\"\n    ups = [states[\"small\"], states[\"large\"]]\n    nothing_failed = not any(s in (\"failed\", \"upstream_failed\") for s in ups)\n    states[\"join\"] = \"success\" if nothing_failed and \"success\" in ups else \"skipped\"\n    return states\n\n\nfor count in (50, 500):\n    print(count, simulate(count))";

/** Handwritten counterpart of content/daily/days/e159.md (Daily engineer path, day 159). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e159",
  sourceHash: "1ed602be7fae",
  title: "Day 159: Task dependencies, XComs, groups and branching",
  summary: "How Airflow tasks relate: dependencies with >>, << and lists for fan-out and fan-in, small values passed through XComs stored in the metadata database (never data frames), task groups that prefix ids without adding behaviour, and branching that marks the other path skipped, with the trigger rule a join needs; verified with a pure-Python model.",
  author: "TE08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTE08", notes: [
    "Content: passed (HTE08, 2026-12-23). sourceHash matches (gate); read side by side with daily/days/e159.md in full; all 10 source fences verbatim (script); 4 python run blocks re-run with .venv-daily -I (all match); revision solution re-run (match); 'Examples 2 to 4 repeat lines 1 to 84' verified (84-line common prefix); Example 4 re-run with full_load raising: report_default and report_join both upstream_failed, as the comparison states; annotations and walkthrough lines checked line by line.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (4 drawn); PDF JSON 22 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; DOM JSON qa/tn/daily-engineer-08-visual-{desktop,mobile}.json at 1280 and 390 px, light and dark: 200, overflow 0, switcher 1, 6 SVGs none empty/clipped/overlapping, no heading skips, no contrast flags, 0 console errors. Diagram specs read for edge direction and labels. Limitation: no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Declare dependencies with `>>`, `<<` and lists (**fan-out**, **fan-in**) and read the resulting graph.",
          "Pass small values with **XComs** (`xcom_push`, `xcom_pull`, return values, TaskFlow); say what must **not** go in one.",
          "Group tasks with a **task group**: ids change, behaviour does not.",
          "**Branch**, explain the `skipped` state, and choose a **trigger rule** for the join.",
        ] },
      ],
    },
    {
      id: "dependencies",
      heading: "Dependencies",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Dependencies"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "extract >> [clean, enrich] >> load",
            desc: "A list on one side fans out or fans in. clean and enrich both start after extract and run in parallel; load waits for both. By default a task starts when all its upstream tasks have success.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ex", label: "extract" },
              { id: "cl", label: "clean", tone: "definition" },
              { id: "en", label: "enrich", tone: "definition" },
              { id: "ld", label: "load", sub: "waits for both", tone: "result" },
            ],
            edges: [
              { from: "ex", to: "cl", label: "fan-out" },
              { from: "ex", to: "en", label: "fan-out" },
              { from: "cl", to: "ld", label: "fan-in" },
              { from: "en", to: "ld", label: "fan-in" },
            ],
          },
        },
        { type: "comparison", title: "Writing the edges", columns: [{ title: "Means" }], rows: [
          { label: "`a >> b`", cells: ["`b` runs after `a`"], verdict: "good" },
          { label: "`a << b`", cells: ["the same relation written the other way round: `a` after `b`"], verdict: "good" },
          { label: "`a >> [b, c]`, `[b, c] >> d`", cells: ["fan-out; fan-in"], verdict: "good" },
          { label: "`[a, b] >> [c, d]`", cells: ["**error**: every pair, or not? Ambiguous. Use `cross_downstream`"], verdict: "bad" },
        ] },
        { type: "callout", tone: "warning", title: "Order only", md: "Dependencies do **not** move data. A task cannot see the previous task's output unless you pass it explicitly: the job of **XComs**." },
      ],
    },
    {
      id: "xcoms",
      heading: "XComs",
      kicker: "3",
      layout: "wide",
      covers: ["XComs"],
      blocks: [
        { type: "callout", tone: "definition", title: "XCom (cross-communication)", md: "A task **pushes** a small value under a key; another task **pulls** it. Stored in the **metadata database** with task id, run and key: it survives a worker restart and shows in the web interface." },
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "A return value through an XCom",
            desc: "extract returns a value; Airflow stores it in the metadata database under the key return_value with extract's task id and the run. transform calls ti.xcom_pull(task_ids=\"extract\") and receives the value.",
            provenance: "conceptual",
            lanes: [
              { id: "ex", label: "task extract" },
              { id: "db", label: "metadata database" },
              { id: "tr", label: "task transform" },
            ],
            nodes: [
              { id: "ex", label: "extract", lane: "ex" },
              { id: "db", label: "XCom table", sub: "task, run, key", lane: "db", shape: "db" },
              { id: "tr", label: "transform", lane: "tr" },
            ],
            edges: [
              { id: "m1", from: "ex", to: "db", label: "return → return_value", kind: "message" },
              { id: "m2", from: "tr", to: "db", label: "xcom_pull(\"extract\")", kind: "message" },
              { id: "m3", from: "db", to: "tr", label: "the value", kind: "return", tone: "result" },
            ],
          },
        },
        { type: "compare",
          left: { title: "Belongs in an XCom", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["a row count", "a file path", "a date", "a short list of ids"] }] },
          right: { title: "Does not", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["data frames", "files", "a million rows: loads the database every component depends on, and can fail (size limits)"] }] },
          verdict: "Pattern: write the data to a file, table or object store **inside the task**; pass its **location** through the XCom.",
        },
        { type: "bullets", style: "arrow", items: [
          "**TaskFlow API**: functions decorated with `@task` are tasks; `load(transform(extract()))` creates the dependencies **and** passes the values through XComs.",
          "An XCom belongs to **one DAG run**: a task never reads another day's value by accident.",
        ] },
      ],
    },
    {
      id: "task-groups",
      heading: "Task groups",
      kicker: "4",
      layout: "wide",
      covers: ["Task groups"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "A group prefixes ids, nothing more",
            desc: "Tasks created inside TaskGroup(group_id=\"clean\") get the prefix clean., so strip and dedupe become clean.strip and clean.dedupe. The graph view can collapse the group. Dependencies can be set on the group as a whole: extract >> clean >> load. The group has no schedule or retries of its own.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "g", label: "TaskGroup clean", tone: "definition", style: "dashed" },
            ],
            nodes: [
              { id: "ex", label: "extract" },
              { id: "st", label: "clean.strip", group: "g" },
              { id: "de", label: "clean.dedupe", group: "g" },
              { id: "ld", label: "load" },
            ],
            edges: [
              { from: "ex", to: "st" },
              { from: "st", to: "de" },
              { from: "de", to: "ld" },
            ],
            caption: "Unique ids even when two groups both have a task called `validate`.",
          },
        },
        { type: "callout", tone: "warning", title: "Misconception", md: "A group is **not** a sub-pipeline with its own schedule or retries. It changes how the graph is drawn and the task ids; it adds no behaviour." },
      ],
    },
    {
      id: "branching",
      heading: "Branching",
      kicker: "5",
      layout: "wide",
      covers: ["Branching"],
      blocks: [
        { type: "prose", md: "Only one path should run: a **full load** on the first of the month, an **incremental load** on other days. A branching task returns the `task_id` (or list of ids) to follow; the other **direct** downstream tasks become **`skipped`**: deliberately not run, neither success nor failure." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A branch and its join",
            desc: "pick returns full_load, so full_load runs and incremental_load is skipped. With the default all_success rule a skipped upstream makes the join skipped too, whichever way the branch went. With none_failed_min_one_success the join runs, because nothing failed and one branch succeeded.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "pk", label: "pick", sub: "returns \"full_load\"", shape: "diamond", tone: "definition" },
              { id: "fl", label: "full_load", sub: "success", tone: "result" },
              { id: "il", label: "incremental_load", sub: "skipped", tone: "highlight" },
              { id: "rd", label: "report (all_success)", sub: "skipped", tone: "warning" },
              { id: "rj", label: "report (join rule)", sub: "runs", tone: "result" },
            ],
            edges: [
              { from: "pk", to: "fl", label: "chosen" },
              { from: "pk", to: "il", label: "not chosen", style: "dashed" },
              { from: "fl", to: "rd" },
              { from: "il", to: "rd", style: "dashed" },
              { from: "fl", to: "rj" },
              { from: "il", to: "rj", style: "dashed" },
            ],
          },
        },
        { type: "comparison", title: "Trigger rules: when a task starts", rowHeader: "Rule", columns: [{ title: "Starts when" }, { title: "Join after a branch" }], rows: [
          { label: "`all_success` (default)", cells: ["all upstream tasks succeeded", "skipped every time"], verdict: "bad" },
          { label: "`all_done`", cells: ["all upstream tasks finished, in any state", "runs, even after a failure"], verdict: "neutral" },
          { label: "`none_failed_min_one_success`", cells: ["nothing failed and at least one upstream succeeded", "exactly what a join needs"], verdict: "good" },
        ], note: "The names exist in Airflow 2 and are stable; check your version's docs for the full list." },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "6",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "Real DAGs fan out over sources, pass counts and paths forward, use groups to stay readable and branches to choose paths." },
        { type: "bullets", style: "cross", tone: "warning", items: [
          "A metadata database full of XCom data.",
          "A join that never runs.",
          "A `skipped` task misread as a failure.",
        ] },
        { type: "margin", md: "Knowing **what is stored** and **what is skipped** prevents all three." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "7",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: SRC[0], caption: "An Airflow 2.x TaskFlow DAG (shown, not run).", annotations: [
          { line: 5, note: "`@dag`: the function becomes a DAG." },
          { line: 7, note: "`@task`: functions become tasks." },
          { line: 9, note: "The returned list is stored as an XCom." },
          { line: 19, note: "Creates `extract >> transform >> load` and passes the values." },
        ] },
        { type: "code", lang: "python", code: SRC[1], caption: "A branch with a group and a join (shown, not run). Airflow 3 moves some imports (e.g. to `airflow.sdk`).", annotations: [
          { line: 9, note: "Returns the id of the path to take." },
          { line: 14, note: "Ids become `clean.strip`, `clean.dedupe`." },
          { line: 21, note: "The join's trigger rule." },
          { line: 22, note: "One list, on one side only." },
        ] },
        { type: "table", columns: ["Item", "Meaning"], rows: [
          ["`a >> b`, `a << b`", "`b` after `a`; `a` after `b`."],
          ["`a >> [b, c]`, `[b, c] >> d`", "Fan-out; fan-in."],
          ["`ti.xcom_push(key, value)`, `ti.xcom_pull(task_ids=...)`", "Store and read a small value."],
          ["return value", "Pushed under key `return_value`."],
          ["`TaskGroup(group_id=...)`", "Prefixes the ids of its tasks with `group_id.`."],
          ["branch return value", "The task id(s) to follow; the others become `skipped`."],
          ["`trigger_rule`", "When a task starts: `all_success` (default), `all_done`, `none_failed_min_one_success`, and others."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: dependencies and fan-in",
      kicker: "8",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Dependencies and fan-in"],
      blocks: [
        { type: "callout", tone: "definition", title: "One model for all four examples", md: "A `Dag` with `link(ups, downs)`, tasks that receive a `ti` with `xcom_push` / `xcom_pull`, branching and trigger rules. Verified here; **it is not Airflow**. Examples 2 to 4 repeat lines 1 to 84 unchanged." },
        { type: "code", lang: "python", code: SRC[2], caption: "Example 1: `extract >> [clean, enrich] >> load` is two calls of `link`.", annotations: [
          { line: 7, note: "An XCom is addressed by (task id, key)." },
          { line: 9, note: "Default key: `return_value`." },
          { line: 28, note: "Every down task gains every up task: fan-out and fan-in." },
          { line: 48, note: "`all_done`: run whatever happened." },
          { line: 50, note: "A failure upstream: `upstream_failed`." },
          { line: 53, note: "Default rule: a skipped upstream skips this task." },
          { line: 55, note: "Join rule: skipped only if every upstream skipped." },
          { line: 65, note: "Not chosen by a branch: forced to `skipped`." },
          { line: 76, note: "A return value is pushed as `return_value`." },
          { line: 81, note: "Direct downstream tasks not chosen." },
          { line: 88, note: "Fan-out." },
          { line: 89, note: "Fan-in." },
        ] },
        { type: "code", lang: "text", code: SRC[3], caption: "Output shown in the lesson (it matched one CPython run). `clean` and `enrich` share a level, so they may run at the same time; dependencies fixed only the order." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: passing values through XComs",
      kicker: "9",
      layout: "two-col",
      covers: ["Example 2: Passing values through XComs"],
      blocks: [
        { type: "code", lang: "python", code: SRC[4], caption: "Example 2: `extract` returns rows; `transform` pulls them, pushes a count under its own key and returns the total; `load` pulls both.", annotations: [
          { line: 86, note: "Stored as `return_value` of `extract`." },
          { line: 90, note: "Pull by task id (default key)." },
          { line: 91, note: "An explicit key." },
          { line: 97, note: "Pull by task id **and** key." },
          { line: 108, note: "What the metadata database would hold for this run." },
        ] },
        { type: "code", lang: "text", code: SRC[5], caption: "Output shown in the lesson (it matched one CPython run). The first line is printed by `load` while the DAG runs." },
        { type: "table", columns: ["task id", "key", "value"], rows: [
          ["extract", "return_value", "[{'order_id': 1, 'amount_cents': 1200}, {'order_id': 2, 'amount_cents': 800}]"],
          ["transform", "return_value", "2000"],
          ["transform", "row_count", "2"],
        ], caption: "The three stored XComs, from the printed output. Pulling from a task that never pushed returns `None`: a common source of confusing downstream errors." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: task groups change ids, not behaviour",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Task groups change ids, not behaviour"],
      blocks: [
        { type: "code", lang: "python", code: SRC[6], caption: "Example 3: the model builds a group by prefixing ids.", annotations: [
          { line: 86, note: "`group_id.name` for each task." },
          { line: 91, note: "`clean.strip`, `clean.dedupe`." },
          { line: 96, note: "Same edges as without a group." },
        ] },
        { type: "code", lang: "text", code: SRC[7], caption: "Output shown in the lesson (it matched one CPython run): one after the other, exactly as if there were no group." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: branching, skipped and trigger rules",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 4: Branching, skipped and trigger rules"],
      blocks: [
        { type: "code", lang: "python", code: SRC[8], caption: "Example 4: the same join built twice, with the default rule and with the join rule.", annotations: [
          { line: 86, note: "The branch always picks `full_load`." },
          { line: 89, note: "Default rule `all_success`." },
          { line: 90, note: "The join rule." },
          { line: 92, note: "Both paths feed both reports." },
        ] },
        { type: "code", lang: "text", code: SRC[9], caption: "Output shown in the lesson (it matched one CPython run)." },
        { type: "comparison", title: "If `full_load` had failed instead", columns: [{ title: "As printed" }, { title: "full_load failed" }], rows: [
          { label: "`report_default`", cells: ["skipped", "upstream_failed"] },
          { label: "`report_join`", cells: ["success", "upstream_failed"] },
        ], note: "The lesson states this; it matched one CPython run of Example 4 with `full_load` raising an error. A failure upstream beats both rules." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Today's tools at work", columns: [{ title: "What happens" }, { title: "Example" }], rows: [
          { label: "Five sources", cells: ["five extracts fan out, fan in to one load; each row count goes to a reconciliation task by XCom", "1, 2"] },
          { label: "Thirty tasks", cells: ["grouped into `ingest`, `clean`, `publish` so the graph view stays readable", "3"] },
          { label: "Monthly refresh", cells: ["branch: full on the first, incremental otherwise; a join rule so the report always runs", "4"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "13",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Mistake (symptom)", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "A data frame in an XCom (slow, bloated metadata database or a serialisation error).",
            "`[a, b] >> [c, d]` (error when the DAG is parsed).",
            "Default rule on the join after a branch (report always skipped).",
            "`skipped` read as a failure (debugging a task never meant to run).",
          ] }] },
          right: { title: "Fix", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "Write the data to storage; pass the path.",
            "`cross_downstream` or an intermediate task.",
            "`none_failed_min_one_success`.",
            "Look at the branch decision.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "XCom calls", md: "`ti.xcom_push(key, value)`, `ti.xcom_pull(task_ids, key=\"return_value\")`" },
          { term: "Group ids", md: "`group_id.task_id`" },
          { term: "States", md: "`success`, `failed`, `upstream_failed`, `skipped`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 160 preview",
      kicker: "14",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Model", md: "On a later day, without the lesson: a DAG whose branch returns `\"small\"` when an XCom row count is below 100, else `\"large\"`, then a join." },
          { title: "Run", md: "With counts 50 and 500." },
          { title: "Check", md: "50: `large` skipped, the join runs. 500: `small` skipped.", tone: "result" },
        ] },
        {
          type: "example",
          example: {
            title: "A compact solution (try it yourself first)",
            lang: "python",
            code: EX_REV,
            run: "cpython",
            output: { kind: "text", text: "50 {'extract': 'success', 'pick': 'success', 'small': 'success', 'large': 'skipped', 'join': 'success'}\n500 {'extract': 'success', 'pick': 'success', 'small': 'skipped', 'large': 'success', 'join': 'success'}" },
            walkthrough: [
              { lines: [3, 3], md: "`extract` pushes the count under its own task id and key." },
              { lines: [5, 5], md: "The branch reads the XCom and chooses a path." },
              { lines: [7, 8], md: "The path not chosen is `skipped`." },
              { lines: [9, 11], md: "Join rule: nothing failed and one upstream succeeded." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 160 (retries, backfills, idempotent DAGs)", md: "What goes wrong if `load` inserts the same rows twice? Note how a **key** or a **delete-then-insert** would prevent it." },
      ],
    },
  ],
  takeaways: [
    "`>>` sets order; a list fans out or in, and a list cannot be on both sides.",
    "XComs carry small values (counts, paths, ids) by task id and key; return values use `return_value`.",
    "Large data goes to files or tables; pass the location through the XCom.",
    "Task groups prefix task ids and organise the graph; they add no behaviour.",
    "A branch returns the id to follow, the rest are `skipped`; the join needs `none_failed_min_one_success`.",
  ],
});
