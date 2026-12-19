import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-lazy-evaluation.md (/notes/spark-lazy-evaluation). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-lazy-evaluation",
  sourceHash: "ff30a37a7197",
  title: "Spark lazy evaluation: record now, optimise the whole plan, run at the action",
  summary: "Why Spark transformations return instantly, the Catalyst phases a plan goes through (parsed, analysed, optimised, physical, codegen), how pushdown and pruning follow from seeing the whole plan, how AQE re-plans at runtime, and when errors appear.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD5", notes: ["Content: passed. Read in full against spark-lazy-evaluation.md: 5 Catalyst phases, pushdown/pruning, AQE default on since 3.2, analysis vs runtime errors, practical 300-column case, exercises and interview answers match. Correct addition: margin that Spark Connect defers analysis (valid for 3.4+/4.x). Code verbatim; generator block re-run (after building plan: [] / 5 reads / three DE rows) matches caption and the timeline; walkthrough line numbers 5/8/9/11 correct. Optimised-plan compare is labelled conceptual, no plan text presented as real.","Visual: passed (text evidence only). DOM scan clean; static clean; PDF 7 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: nothing runs until you ask for a result",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Lazy evaluation", md: "Transformations are **recorded in a plan** and executed only when an **action** requires a result. `df.filter(...)` returns instantly even on a petabyte table: **nothing has run**." },
        {
          type: "steps",
          items: [
            { title: "1 Parsed (unresolved) logical plan" },
            { title: "2 Analysed logical plan", md: "Names and types **resolved against the catalog**." },
            { title: "3 Optimised logical plan", md: "Rule-based rewrites: **predicate pushdown**, **constant folding**, **column pruning**.", tone: "result" },
            { title: "4 Physical plan", md: "Join strategies and operators chosen (cost-based if statistics are enabled)." },
            { title: "5 Code generation", md: "Tungsten's **whole-stage codegen** compiles operators into Java bytecode.", tone: "advanced" },
          ],
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: the optimiser sees everything",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Filters written **late** can be pushed down to the **file scan**.",
            "**Unused columns** are never read from Parquet.",
          ],
        },
        { type: "callout", tone: "warning", title: "The cost", md: "Errors in logic may only appear **when an action runs**, far from the line that caused them." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: one plan, rewritten as a whole",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        { type: "prose", md: "Each transformation **adds a node**; the DataFrame is just **a plan plus a session**. At the action, Catalyst rewrites the plan as a whole." },
        {
          type: "compare",
          left: {
            title: "As written",
            tone: "warning",
            blocks: [{
              type: "flow", direction: "down",
              nodes: [
                { id: "s", label: "scan orders", sub: "all columns", shape: "db" },
                { id: "p", label: "add total", sub: "qty * price" },
                { id: "f", label: "filter DE" },
                { id: "o", label: "select 2 cols" },
              ],
              edges: [{ from: "s", to: "p" }, { from: "p", to: "f" }, { from: "f", to: "o" }],
            }],
          },
          right: {
            title: "Optimised",
            tone: "result",
            blocks: [{
              type: "flow", direction: "down",
              nodes: [
                { id: "s2", label: "scan orders", sub: "pushed filter, few cols", shape: "db", tone: "result" },
                { id: "f2", label: "filter DE", sub: "below the projection" },
                { id: "p2", label: "total, select 2 cols" },
              ],
              edges: [{ from: "s2", to: "f2" }, { from: "f2", to: "p2" }],
            }],
          },
          verdict: "For the syntax example below: the `country = 'DE'` filter moves **below the projection** and shows as `PushedFilters` in the Parquet scan; `ReadSchema` lists **only the needed columns**. Conceptual: the plan text itself was not produced here.",
        },
        {
          type: "glossary",
          items: [
            { term: "AQE", md: "**Adaptive Query Execution**, on by default since Spark 3.2: after each shuffle stage the plan is **re-optimised with real statistics**: coalesce shuffle partitions, switch to broadcast joins, split skewed partitions.", tone: "advanced" },
            { term: "Analysis errors", md: "Unknown column: raised at **transformation time**.", tone: "warning" },
            { term: "Runtime errors", md: "Bad cast in ANSI mode, bad file contents: raised **at the action**.", tone: "warning" },
          ],
        },
        { type: "margin", tone: "advanced", md: "This describes classic PySpark. With **Spark Connect** clients, analysis is deferred until the plan reaches the server, so an unknown column may only surface at the action or a schema access." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: build, explain, run",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from pyspark.sql import functions as F\n\ndf = spark.read.parquet(\"/data/orders\")          # metadata only\nq = (df.withColumn(\"total\", F.col(\"qty\") * F.col(\"price\"))\n       .filter(F.col(\"country\") == \"DE\")\n       .select(\"order_id\", \"total\"))\n\nq.explain(mode=\"extended\")   # parsed, analysed, optimised, physical\nq.explain(mode=\"formatted\")  # readable physical plan\nq.count()                    # now it runs",
          caption: "The printed syntax block. Not run here (no PySpark in this environment), so no plan output is shown.",
          annotations: [
            { line: 3, note: "Reads **metadata only**: schema and file list." },
            { line: 4, note: "Three transformations: each returns at once." },
            { line: 8, note: "Prints all four plans; runs **no job**.", tone: "definition" },
            { line: 10, note: "The **action**: now data is read.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: a lazy Python generator",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "Plain Python generators are lazy in the same way: **nothing runs until values are consumed**." },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Building the plan reads nothing",
            desc: "Line 8 builds a generator expression: the plan. Line 9 prints the log, still empty. Line 11, list(plan), is the action: the generator reads all 5 rows and keeps the 3 DE rows. Line 12 prints 5 reads. Values from running the printed code here.",
            provenance: "real",
            nodes: [
              { id: "build", label: "line 8: build plan", sub: "log = []", tone: "definition" },
              { id: "peek", label: "line 9: print log", sub: "after building plan: []" },
              { id: "act", label: "line 11: list(plan)", sub: "the action", tone: "advanced" },
              { id: "done", label: "line 12: 5 reads", sub: "3 DE rows kept", tone: "result" },
            ],
            edges: [
              { from: "build", to: "peek", label: "nothing ran" },
              { from: "peek", to: "act" },
              { from: "act", to: "done", label: "rows read now" },
            ],
          },
        },
        {
          type: "code", lang: "python",
          code: "log = []\n\ndef read_rows():\n    for i in range(5):\n        log.append(f\"read {i}\")\n        yield {\"id\": i, \"country\": \"DE\" if i % 2 == 0 else \"FR\"}\n\nplan = (r for r in read_rows() if r[\"country\"] == \"DE\")   # \"transformation\"\nprint(\"after building plan:\", log)                         # empty: nothing ran\n\nresult = list(plan)                                        # \"action\"\nprint(\"after action:\", len(log), \"reads\")\nprint(result)",
          caption: "The printed example. Run here with Python, it prints `after building plan: []`, `after action: 5 reads` and `[{'id': 0, 'country': 'DE'}, {'id': 2, 'country': 'DE'}, {'id': 4, 'country': 'DE'}]`.",
          annotations: [
            { line: 5, note: "Logs every row actually read." },
            { line: 8, note: "\"Transformation\": builds the generator, reads nothing.", tone: "definition" },
            { line: 9, note: "The log is still empty." },
            { line: 11, note: "\"Action\": consuming the generator reads all 5 rows.", tone: "result" },
          ],
        },
        { type: "callout", tone: "warning", title: "Where the analogy stops", md: "A generator **cannot reorder steps**; Catalyst **can** (it moves filters down and prunes columns)." },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: from transformations to a running job",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The plan's journey through Catalyst",
            desc: "Transformations produce a parsed plan, then an analysed plan, then an optimised logical plan, then a physical plan, then whole-stage generated code. The job runs at the action, and AQE re-plans after shuffles.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "code", label: "transformations", shape: "doc" },
              { id: "parsed", label: "parsed plan" },
              { id: "analysed", label: "analysed plan" },
              { id: "optimised", label: "optimised logical plan", tone: "definition" },
              { id: "physical", label: "physical plan" },
              { id: "codegen", label: "whole-stage codegen", tone: "advanced" },
              { id: "run", label: "run at action", sub: "AQE re-plans", tone: "result" },
            ],
            edges: [
              { from: "code", to: "parsed" },
              { from: "parsed", to: "analysed" },
              { from: "analysed", to: "optimised" },
              { from: "optimised", to: "physical" },
              { from: "physical", to: "codegen" },
              { from: "codegen", to: "run" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges. AQE re-plans **after shuffles**.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: select(\"*\") and an early cache",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: { title: "Lazy: 4 of 300 columns read", tone: "result", blocks: [{ type: "prose", md: "`df.select(\"*\")` on a **300-column** Parquet table, later using **4 columns**: column pruning made the scan read **just those 4**." }] },
          right: { title: "Early cache: all 300 stored", tone: "warning", blocks: [{ type: "prose", md: "The same code with `df.cache()` and `count()` first: the cache stored **all 300 columns** and used **20 times more memory**." }] },
          verdict: "Caching too early blocks pruning. Figures as printed in the note's scenario; not re-run here.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and best practices",
      kicker: "8",
      covers: ["Common mistakes", "Performance and best practices"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Mistakes",
            tone: "warning",
            blocks: [{
              type: "bullets", style: "cross",
              items: [
                "**Timing a transformation line** and thinking it is fast.",
                "**Caching too early**: blocks pruning and pushdown on later steps for the cached data.",
                "Thinking lazy means **never recomputes**: each action **replays** the plan.",
                "**Python UDFs in filters**: they block pushdown.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Read plans with `explain(\"formatted\")`.",
                "Keep AQE on: `spark.sql.adaptive.enabled=true`.",
                "Collect statistics (`ANALYZE TABLE ... COMPUTE STATISTICS`) for the cost-based optimiser.",
                "Built-ins over UDFs, so Catalyst can optimise.",
              ],
            }],
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "9",
      covers: ["Exercises", "Interview questions", "What is lazy evaluation and why does Spark use it?", "What are the phases of Catalyst?", "What is Tungsten?", "What is Adaptive Query Execution?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Column-name typo: error at `select` or at `count()`?", md: "At **`select`**: the analyser resolves names when the DataFrame is created, so an `AnalysisException` is raised immediately (classic PySpark)." },
            { title: "Filter after `withColumn`: is the new column computed for filtered-out rows?", md: "**Usually not.** Catalyst pushes the filter below the projection when it does not depend on the new column." },
            { title: "What does AQE add to lazy planning?", md: "Runtime re-optimisation after shuffle stages, using **actual sizes** to coalesce partitions, switch join strategies and split skewed partitions." },
            { title: "Lazy evaluation: what and why?", md: "Transformations are recorded and run only at an action, so Catalyst can optimise the **whole plan**: push filters to the source, prune columns." },
            { title: "Phases of Catalyst?", md: "Analysis, logical optimisation, physical planning (optional cost-based optimisation), code generation." },
            { title: "What is Tungsten?", md: "Spark's execution-engine work: **off-heap binary row format**, cache-aware algorithms, **whole-stage codegen** that fuses operators into one compiled function.", tone: "advanced" },
            { title: "What is Adaptive Query Execution?", md: "Runtime re-planning from shuffle statistics: coalesce small shuffle partitions, sort-merge to broadcast when a side is small, split skewed partitions." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Transformations build a plan; actions run it.",
    "Catalyst: analyse, optimise, physical plan, codegen.",
    "Predicate pushdown and column pruning come from seeing the whole plan.",
    "AQE re-optimises at runtime after shuffles.",
    "Each action replays the plan unless cached.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
