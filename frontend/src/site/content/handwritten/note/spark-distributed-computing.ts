import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-distributed-computing.md (/notes/spark-distributed-computing). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-distributed-computing",
  sourceHash: "1445632ba7fa",
  title: "Distributed computing with Spark: split, compute, combine",
  summary: "How Spark runs one computation on many machines: data split into partitions, one task per partition, local per-row work, shuffles only for key-based work, fault tolerance from lineage, and why stragglers and skew set the speed of a stage.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD5", notes: ["Content: passed. Read in full against spark-distributed-computing.md: partitions/tasks/shuffle, 5 steps, two costs, 128 MB maxPartitionBytes, 2 TB click-log scenario, exercises and interview answers all match. Printed code verbatim; pandas block re-run (prints [np.int64(325), ...] and 5050 True, as captioned). The added cpython example (partition arithmetic, run in the gate: 80, 16384, 160, 103 waves) is correct and its outputNote states it is arithmetic only. PySpark block labelled not run, no partition count invented.","Visual: passed (text evidence only). DOM scan clean at 390/1280 light/dark; static clean; PDF 7 pages, all headings and code lines found, 0 out-of-page/overlap/blank. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: many machines, one slice each",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Distributed computing", md: "One logical computation runs on **many machines (nodes)** that cooperate over a network. Each processes a **slice** of the data, then the results are combined." },
        {
          type: "glossary",
          items: [
            { term: "Partition", md: "A chunk of the dataset. Spark splits data into partitions.", tone: "definition" },
            { term: "Task", md: "The same code, run on **one partition**; tasks run **in parallel**.", tone: "definition" },
            { term: "Shuffle", md: "Moving data **between machines**, only when a computation needs rows from **other partitions**.", tone: "warning" },
          ],
        },
        { type: "margin", md: "Use it when a dataset no longer fits in **one machine's memory**, or a job takes **hours on one CPU**." },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: scale out, parallelism, recovery",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "Scale out, not up", md: "Ten commodity nodes cost less than one huge server." },
            { term: "Parallelism", md: "1 TB as about **8,000 partitions of 128 MB** can be processed by **hundreds of cores at once**.", tone: "result" },
            { term: "Fault tolerance", md: "If a node dies, Spark recomputes **only the lost partitions** from lineage.", tone: "definition" },
          ],
        },
        { type: "callout", tone: "tip", title: "Interview opener", md: "Data engineering interviews almost always start here: **\"why Spark and not pandas?\"**" },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: five steps, two costs",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From files to a combined result",
            desc: "1. Partition the data: file sources are split into chunks of up to 128 MB by default (spark.sql.files.maxPartitionBytes). 2. Send code to data: the driver ships the function to executors, which read their partitions locally where possible. 3. Compute locally: filtering and projecting need no communication. 4. Exchange when needed: grouping, joining or sorting by a key needs all rows with the same key together, so data is shuffled across the network. 5. Combine: results are written to storage or collected to the driver.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "part", label: "1 partition the data", sub: "up to 128 MB each", tone: "definition" },
              { id: "ship", label: "2 send code to data", sub: "data locality" },
              { id: "local", label: "3 compute locally", sub: "filter, project", tone: "result" },
              { id: "key", label: "by key?", shape: "diamond" },
              { id: "shuffle", label: "4 exchange (shuffle)", sub: "network + disk", tone: "warning" },
              { id: "comb", label: "5 combine", sub: "write or collect" },
            ],
            edges: [
              { from: "part", to: "ship" },
              { from: "ship", to: "local" },
              { from: "local", to: "key" },
              { from: "key", to: "shuffle", label: "group, join, sort" },
              { from: "key", to: "comb", label: "no" },
              { from: "shuffle", to: "comb" },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Cost 1: shuffles", tone: "warning", blocks: [{ type: "prose", md: "**Network and disk I/O** while data moves between machines." }] },
          right: { title: "Cost 2: stragglers", tone: "warning", blocks: [{ type: "prose", md: "**One slow task delays the whole stage.**" }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: start a session and see the split",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from pyspark.sql import SparkSession\n\nspark = (\n    SparkSession.builder\n    .appName(\"distributed-demo\")\n    .master(\"local[4]\")          # 4 local threads; on a cluster use YARN/Kubernetes\n    .getOrCreate()\n)\n\ndf = spark.range(0, 10_000_000)  # one column \"id\"\nprint(df.rdd.getNumPartitions()) # how the data is split\nprint(df.selectExpr(\"sum(id)\").first()[0])",
          caption: "The printed syntax block. It needs PySpark, which this environment does not have, so it is not run here and no partition count is shown.",
          annotations: [
            { line: 6, note: "`local[4]`: 4 threads on one machine stand in for a cluster." },
            { line: 10, note: "10 million rows, one column `id`." },
            { line: 11, note: "How many partitions, so how many tasks per stage.", tone: "definition" },
            { line: 12, note: "A sum: partial sums per partition, then combined." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: split, partial results, combine",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import pandas as pd\n\ndf = pd.DataFrame({\"amount\": range(1, 101)})\npartitions = [df.iloc[i:i + 25] for i in range(0, len(df), 25)]   # 4 \"partitions\"\n\npartials = [p[\"amount\"].sum() for p in partitions]   # map side: one task per partition\ntotal = sum(partials)                                 # reduce side: combine partials\n\nprint(partials)\nprint(total, total == df[\"amount\"].sum())",
          caption: "Plain pandas, as printed: what Spark does for `sum`, with chunks on different machines. Run here with Python and pandas; output below.",
          annotations: [
            { line: 4, note: "Four slices of 25 rows: the \"partitions\"." },
            { line: 6, note: "Map side: one partial sum per partition (a task each).", tone: "definition" },
            { line: 7, note: "Reduce side: combine the four partials.", tone: "result" },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["partition", "rows", "partial sum"], rows: [[1, "1-25", 325], [2, "26-50", 950], [3, "51-75", 1575], [4, "76-100", 2200]], caption: "map side" }],
          op: "sum(partials)",
          opLang: "python",
          output: { type: "table", columns: ["total", "matches df sum"], rows: [[5050, true]], tone: "result" },
          caption: "Values from the run. With NumPy 2 the first print shows `[np.int64(325), np.int64(950), np.int64(1575), np.int64(2200)]`; the second prints `5050 True`.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: driver plans, executors run",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One task per partition, in parallel",
            desc: "Input files are split into partitions. The driver plans tasks, one per partition. Executor 1 runs tasks for partitions 1-3, executor 2 for partitions 4-6, executor 3 for partitions 7-9. Their outputs form the combined result.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "data", label: "input files", sub: "split into partitions", shape: "doc" },
              { id: "driver", label: "driver", sub: "plans tasks", shape: "service", tone: "definition" },
              { id: "e1", label: "executor 1", sub: "partitions 1-3" },
              { id: "e2", label: "executor 2", sub: "partitions 4-6" },
              { id: "e3", label: "executor 3", sub: "partitions 7-9" },
              { id: "out", label: "combined result", tone: "result" },
            ],
            edges: [
              { from: "data", to: "driver" },
              { from: "driver", to: "e1" },
              { from: "driver", to: "e2" },
              { from: "driver", to: "e3" },
              { from: "e1", to: "out" },
              { from: "e2", to: "out" },
              { from: "e3", to: "out" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: 2 TB of click logs a day",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "pandas on a laptop", md: "Fails with **out-of-memory**.", tone: "warning" },
            { title: "20 nodes x 8 cores = 160 cores", md: "Files read as about **16,000 partitions of 128 MB**." },
            { title: "Filter bot traffic", md: "Per partition, **no network traffic**." },
            { title: "Count clicks per page", md: "Needs a **shuffle by `page_id`**." },
            { title: "Minutes, not hours", md: "**160 tasks run at a time.**", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Partition counts behind the numbers",
            lang: "python",
            code: "MB = 1024 ** 2\nGB, TB = 1024 * MB, 1024 ** 2 * MB\nsplit = 128 * MB                      # spark.sql.files.maxPartitionBytes default\nprint(\"10 GB ->\", 10 * GB // split, \"partitions\")\nprint(\"2 TB  ->\", 2 * TB // split, \"partitions\")\ncores = 20 * 8                        # 20 nodes x 8 cores\nprint(\"tasks at once:\", cores)\nprint(\"waves for 2 TB:\", -(-(2 * TB // split) // cores))",
            run: "cpython",
            output: { kind: "text", text: "10 GB -> 80 partitions\n2 TB  -> 16384 partitions\ntasks at once: 160\nwaves for 2 TB: 103" },
            walkthrough: [
              { lines: [1, 3], md: "Binary units and the default 128 MB split size." },
              { lines: [4, 5], md: "Data size divided by split size: about 80 for exercise 1, about 16,000 for the click logs." },
              { lines: [6, 7], md: "One task per core: 160 at once." },
              { lines: [8, 8], md: "Ceiling division: how many rounds of 160 tasks cover every partition." },
            ],
            outputNote: "Arithmetic only. Real counts depend on file sizes and compression, and small files can each become a partition. \"Waves\" assumes equal task times, which skew breaks.",
          },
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
                "Spark for **small data** that fits in pandas: startup and scheduling overhead dominate.",
                "Assuming **more nodes always help**: shuffles and skew limit scaling.",
                "`collect()` on large results: everything comes back to **one machine**.",
                "Ignoring **data locality**: remote reads add network cost.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Partitions of roughly **100-200 MB**, at least **2-3 tasks per core**.",
                "Minimise shuffles: **filter and project early** so less data moves.",
                "Columnar formats (Parquet, ORC): read only needed columns.",
                "Watch for **skew**: one huge key means one huge task.",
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
      covers: ["Exercises", "Interview questions", "Why use Spark instead of pandas?", "What is a partition?", "How does Spark handle a failed node?", "What is data locality?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "10 GB Parquet, default settings: how many partitions?", md: "About **80** (10 GB / 128 MB), depending on file sizes and compression; small files can each become a partition." },
            { title: "`filter`, `groupBy().count()`, `withColumn`: which needs other partitions?", md: "Only **`groupBy().count()`**: rows with the same key must come together, which needs a shuffle." },
            { title: "999 of 1,000 tasks finish in 10 s. Why can the job still be slow?", md: "A stage ends when its **last** task ends. One **straggler**, often a skewed partition, sets the stage time.", tone: "warning" },
            { title: "Why Spark instead of pandas?", md: "pandas: one machine, data in memory. Spark: partitions processed **in parallel across a cluster**, with fault tolerance. For data that fits in memory, pandas is often faster." },
            { title: "What is a partition?", md: "A chunk one task processes. The number of partitions sets the **maximum parallelism** of a stage." },
            { title: "How does Spark handle a failed node?", md: "It tracks **lineage**; lost partitions are recomputed from the source or from shuffle files that still exist." },
            { title: "What is data locality?", md: "Running a task on the node that **already holds its data**: local disk or memory instead of the network." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Distributed computing: one job, many machines, data split into partitions.",
    "One task per partition; tasks in a stage run in parallel.",
    "Per-row work is local; key-based work needs a shuffle.",
    "Default file partition size is 128 MB.",
    "Lineage gives fault tolerance by recomputation.",
    "Stragglers and skew set the speed of a stage.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
