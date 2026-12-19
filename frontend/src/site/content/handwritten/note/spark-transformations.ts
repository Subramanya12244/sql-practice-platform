import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-transformations.md (/notes/spark-transformations). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-transformations",
  sourceHash: "705e8879c684",
  title: "Spark transformations: narrow, wide and pipelined",
  summary: "Transformations turn one DataFrame into another lazily. Narrow ones (select, filter, withColumn, union, coalesce) are pipelined inside one task; wide ones (groupBy, distinct, orderBy, join, repartition) shuffle data and start a new stage. Count the Exchange nodes to see the cost.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD5", notes: ["Content: passed. Read in full against spark-transformations.md: definition, narrow and wide lists, pipelining, 4-step plan-to-stages flow, broadcast caveat, syntax chain, practical 9-to-5-stages case, exercises and interview answers present. Source issue handled: narrow defined as 'one input partition' vs coalesce; the note states the precise rule (each input partition feeds at most one output) and draws coalesce as many-to-one, correct. Code verbatim; annotation lines checked (explain note correctly separates unique_users' plan). cpython example re-run by HTD5 (2024-01-02 60.0 / 2024-01-01 20.0 / unique users: 3) and gate-checked; transform values match. withColumns (3.3+) margin correct; stage-1 partial aggregate caption matches exercise 2.","Visual: passed (text evidence only). DOM scan clean (6 SVGs); static clean; PDF 10 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: cheap steps and steps that move data",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Transformation", md: "Returns a **new DataFrame or RDD** from an existing one and is **evaluated lazily**: it describes work, it does not run anything. The key skill is telling **narrow** (cheap) from **wide** (moves data across the cluster)." },
        {
          type: "compare",
          left: {
            title: "Narrow: no shuffle",
            tone: "result",
            blocks: [{ type: "bullets", style: "check", items: ["`select`, `filter` / `where`", "`withColumn`, `drop`", "`map`, `flatMap`", "`union`, `sample`", "`coalesce` (fewer partitions)"] }],
          },
          right: {
            title: "Wide: shuffle",
            tone: "warning",
            blocks: [{ type: "bullets", style: "cross", items: ["`groupBy().agg()`", "`distinct`, `dropDuplicates`", "`orderBy` / `sort`", "`join` (unless broadcast or co-partitioned)", "`repartition`", "windows with `partitionBy`"] }],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "coalesce: narrow, not one-to-one",
            desc: "coalesce(2) on four parent partitions: parent partitions 1 and 2 are merged into child partition 1, parent partitions 3 and 4 into child partition 2. A child reads several parents, but every parent goes to exactly one child, so no shuffle is needed and the dependency is narrow.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "par", label: "before: 4 partitions" },
              { id: "chi", label: "after coalesce(2)", tone: "result" },
            ],
            nodes: [
              { id: "p1", label: "partition 1", group: "par" },
              { id: "p2", label: "partition 2", group: "par" },
              { id: "p3", label: "partition 3", group: "par" },
              { id: "p4", label: "partition 4", group: "par" },
              { id: "c1", label: "partition 1", group: "chi" },
              { id: "c2", label: "partition 2", group: "chi" },
            ],
            edges: [
              { from: "p1", to: "c1" },
              { from: "p2", to: "c1" },
              { from: "p3", to: "c2" },
              { from: "p4", to: "c2" },
            ],
            caption: "The note defines narrow as \"each output partition depends on **one** input partition\", yet lists `coalesce`, whose outputs read several inputs. The precise rule: each **input** partition feeds **at most one** output partition. Wide means an input partition is split across many outputs.",
          },
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: wide steps set the cost",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "bullets", style: "dot",
          items: [
            "Each wide transformation adds a **shuffle** and a **stage boundary**.",
            "Consecutive narrow transformations are **pipelined**: one task applies them all to a partition in one pass.",
            "Reducing wide transformations is **the main way** to speed up jobs.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: plan nodes, then exchanges, then stages",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From transformations to stages",
            desc: "1. Each transformation adds a node to the logical plan. 2. When an action runs, Catalyst optimises the whole plan, for example merging filters and pushing them to the source. 3. The physical plan inserts Exchange operators where wide transformations need data redistributed. 4. Stages are cut at each Exchange.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "plan", label: "1 logical plan", sub: "one node per step", tone: "definition" },
              { id: "opt", label: "2 Catalyst", sub: "at the action", tone: "advanced" },
              { id: "phys", label: "3 physical plan", sub: "adds Exchange nodes", tone: "warning" },
              { id: "stages", label: "4 stages", sub: "cut at each Exchange", tone: "result" },
            ],
            edges: [
              { from: "plan", to: "opt" },
              { from: "opt", to: "phys" },
              { from: "phys", to: "stages" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Broadcast join: copy the small side",
            desc: "A broadcast join is wide in logic but avoids shuffling the large side: the small table is copied to every executor, and each executor joins its own partitions of the large table locally.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "e1", label: "executor 1" },
              { id: "e2", label: "executor 2" },
            ],
            nodes: [
              { id: "small", label: "small table", tone: "definition" },
              { id: "c1", label: "copy of small", group: "e1" },
              { id: "b1", label: "large partitions", sub: "stay in place", group: "e1", shape: "db" },
              { id: "c2", label: "copy of small", group: "e2" },
              { id: "b2", label: "large partitions", sub: "stay in place", group: "e2", shape: "db" },
            ],
            edges: [
              { from: "small", to: "c1", label: "broadcast" },
              { from: "small", to: "c2", label: "broadcast" },
              { from: "c1", to: "b1", label: "local join" },
              { from: "c2", to: "b2", label: "local join" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: label every step narrow or wide",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from pyspark.sql import functions as F\n\nclean = (\n    raw.select(\"user_id\", \"event\", \"ts\", \"amount\")      # narrow\n       .filter(F.col(\"event\") == \"purchase\")            # narrow\n       .withColumn(\"day\", F.to_date(\"ts\"))              # narrow\n)\n\ndaily = clean.groupBy(\"day\").agg(F.sum(\"amount\").alias(\"revenue\"))   # wide\nunique_users = clean.select(\"user_id\").distinct()                     # wide\nranked = daily.orderBy(F.desc(\"revenue\"))                             # wide (range shuffle)\n\nranked.explain()   # look for \"Exchange\" nodes",
          caption: "The printed syntax block. Not run here (no PySpark in this environment), so no plan is shown.",
          annotations: [
            { line: 4, note: "Narrow: keep four columns.", tone: "result" },
            { line: 6, note: "Three narrow steps, **one pass** per partition.", tone: "result" },
            { line: 9, note: "Wide: **hash** shuffle by `day`.", tone: "warning" },
            { line: 10, note: "Wide: `distinct` shuffles by `user_id`.", tone: "warning" },
            { line: 11, note: "Wide: **range** shuffle for the global sort.", tone: "warning" },
            { line: 13, note: "`ranked`'s plan holds the `groupBy` and `orderBy` exchanges; `distinct` belongs to `unique_users`, a separate plan." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The chain, step by step",
            desc: "raw goes through select, filter and withColumn, all narrow, to give clean. clean feeds two wide branches: groupBy(day).agg to give daily, then orderBy to give ranked; and select(user_id).distinct to give unique_users.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "raw", label: "raw", shape: "db" },
              { id: "clean", label: "clean", sub: "3 narrow steps", tone: "result" },
              { id: "daily", label: "daily", sub: "groupBy(day).agg", tone: "warning" },
              { id: "ranked", label: "ranked", sub: "orderBy(desc)", tone: "warning" },
              { id: "uu", label: "unique_users", sub: "distinct", tone: "warning" },
            ],
            edges: [
              { from: "raw", to: "clean", label: "narrow x3" },
              { from: "clean", to: "daily", label: "wide" },
              { from: "daily", to: "ranked", label: "wide" },
              { from: "clean", to: "uu", label: "wide" },
            ],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: the same chain in pandas",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "The printed pandas chain, run",
            lang: "python",
            code: "import pandas as pd\n\nraw = pd.DataFrame({\n    \"user_id\": [1, 2, 1, 3, 2],\n    \"event\": [\"purchase\", \"view\", \"purchase\", \"purchase\", \"purchase\"],\n    \"ts\": pd.to_datetime([\"2024-01-01 10:00\", \"2024-01-01 11:00\", \"2024-01-02 09:00\",\n                          \"2024-01-02 12:00\", \"2024-01-02 13:00\"]),\n    \"amount\": [20.0, 0.0, 35.0, 10.0, 15.0],\n})\nclean = raw[raw[\"event\"] == \"purchase\"].assign(day=lambda d: d[\"ts\"].dt.date)\ndaily = clean.groupby(\"day\", as_index=False)[\"amount\"].sum().rename(columns={\"amount\": \"revenue\"})\nprint(daily.sort_values(\"revenue\", ascending=False).to_string(index=False))\nprint(\"unique users:\", clean[\"user_id\"].nunique())",
            run: "cpython",
            output: { kind: "text", text: "       day  revenue\n2024-01-02     60.0\n2024-01-01     20.0\nunique users: 3" },
            walkthrough: [
              { lines: [3, 9], md: "Five events; user 2's 11:00 event is a **view**." },
              { lines: [10, 10], md: "`filter` + `withColumn` in Spark terms: the narrow steps. Four purchases remain." },
              { lines: [11, 11], md: "`groupBy(\"day\").agg(sum)`: the first wide step. 35 + 10 + 15 = 60 on 2 January." },
              { lines: [12, 12], md: "`orderBy(desc)`: the second wide step." },
              { lines: [13, 13], md: "`distinct` on `user_id`: users 1, 3 and 2." },
            ],
            outputNote: "A pandas analogue printed in the note, run here with CPython. pandas has no partitions, so it shows each step's result, not the shuffles.",
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["day", "user_id", "amount"], rows: [["2024-01-01", 1, 20.0], ["2024-01-02", 1, 35.0], ["2024-01-02", 3, 10.0], ["2024-01-02", 2, 15.0]] }],
          op: "groupBy(\"day\").agg(sum(\"amount\"))  # wide",
          opLang: "python",
          output: { type: "table", columns: ["day", "revenue"], rows: [["2024-01-02", 60.0], ["2024-01-01", 20.0]], tone: "result" },
          caption: "`clean` (after the narrow steps) into `daily`, sorted by revenue. Values from running the example above.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: narrow steps share a stage",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three stages, two exchanges",
            desc: "Stage 1 runs read, select, filter and withColumn pipelined in one pass. An Exchange hashes rows by day. Stage 2 aggregates revenue. A second Exchange range-partitions rows for orderBy. Stage 3 sorts and outputs.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "s1", label: "Stage 1", sub: "read to withColumn", tone: "result" },
              { id: "x1", label: "Exchange", sub: "hash by day", tone: "warning" },
              { id: "s2", label: "Stage 2", sub: "aggregate revenue", tone: "result" },
              { id: "x2", label: "Exchange", sub: "range for orderBy", tone: "warning" },
              { id: "s3", label: "Stage 3", sub: "sort and output", tone: "result" },
            ],
            edges: [
              { from: "s1", to: "x1" },
              { from: "x1", to: "s2" },
              { from: "s2", to: "x2" },
              { from: "x2", to: "s3" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges. Stage 1 is read, select, filter, withColumn; as exercise 2 says, it also computes the **partial** aggregate before the first exchange.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: nine stages down to five",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: { title: "Before: 9 stages", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["`orderBy` after every step \"to make debugging easier\": **three extra full sorts**", "Filter **after** the join"] }] },
          right: { title: "After: 5 stages", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Only the **final** sort kept", "Filter **before** the join"] }] },
          verdict: "Stages fell from **9 to 5** and runtime by **more than half**. Figures as printed in the note's scenario; not re-run here.",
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
                "Unnecessary `orderBy`, `distinct` or `repartition` calls.",
                "Filtering **after** a join instead of before.",
                "Assuming `coalesce` shuffles: it does not, unless `shuffle=True` on RDDs.",
                "Using `withColumn` **in a loop** over many columns.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Filter and project **as early as possible**.",
                "Combine aggregations into **one `agg`** call.",
                "Use `explain()` and **count `Exchange` nodes**.",
                "Prefer `coalesce` to reduce partitions when no rebalancing is needed.",
              ],
            }],
          },
        },
        { type: "margin", tone: "advanced", md: "Instead of a `withColumn` loop, build the columns once in a single `select` (or `withColumns`, Spark 3.3+): each `withColumn` adds another plan node." },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "9",
      covers: ["Exercises", "Interview questions", "What is the difference between narrow and wide transformations?", "Give examples of each.", "What is pipelining?", "Why are transformations lazy?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Classify five transformations", md: "Narrow: `withColumn`, `union`, `coalesce(10)`. Wide: `dropDuplicates`, `repartition(50)`." },
            { title: "Stages for read, filter, groupBy, agg, write?", md: "**Two**: one before the shuffle (read, filter, partial aggregate) and one after (final aggregate, write)." },
            { title: "Is a join always a shuffle?", md: "**No.** A broadcast hash join ships the small table to executors and does not shuffle the large side. Joins on already co-partitioned or bucketed data can also skip the exchange." },
            { title: "Narrow versus wide?", md: "Narrow: no data moves between partitions (the note says each output partition comes from a single input; strictly, each input feeds at most one output, which also covers `coalesce`). Wide: data from many partitions is needed, so Spark **shuffles and starts a new stage**.", tone: "result" },
            { title: "Examples of each?", md: "Narrow: `select`, `filter`, `withColumn`, `union`, `coalesce`. Wide: `groupBy`, `join`, `distinct`, `orderBy`, `repartition`." },
            { title: "What is pipelining?", md: "Running consecutive narrow transformations **together in one task** over each partition, without materialising intermediate results." },
            { title: "Why are transformations lazy?", md: "So Spark can see the **whole plan** and optimise it before running anything: combine steps, push filters down and prune columns.", tone: "advanced" },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Transformations are lazy and return new DataFrames.",
    "Narrow: no shuffle, pipelined. Wide: shuffle, new stage.",
    "`Exchange` in `explain()` = shuffle.",
    "`coalesce` narrow; `repartition` wide.",
    "Filter early, sort once, at the end.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
