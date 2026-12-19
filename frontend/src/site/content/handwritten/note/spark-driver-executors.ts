import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-driver-executors.md (/notes/spark-driver-executors). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-driver-executors",
  sourceHash: "31a6e176d375",
  title: "Spark driver and executors: what runs where, and in which memory",
  summary: "The driver plans, schedules and collects; executors run tasks, cache partitions and write shuffle files. How executor memory is divided (reserved, unified, user, overhead), how many tasks run at once, how to size executors, and the out-of-memory errors each side causes.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX5", notes: ["HX5 re-check: passed. Diff vs pre-fix copy shows only the uni group label and the review block changed. Label is now \"unified (heap): 9.42 GB\", exactly HTD5 text; unified memory is on-heap in the 16 GB JVM heap, so correct. Gate 18 passed; lead static/PDF/visual desktop+mobile JSON clean.","lead: fixed unified group label per HTD5 [minor].", "Content: changes-requested, 1 [minor]. Read in full against spark-driver-executors.md. Driver/executor roles, unified memory (300 MB reserved, fraction 0.6, storageFraction 0.5, eviction direction), memoryOverhead default max(384 MB, 10%), parallelism, 16-core node layout, exercises and interview answers match source and Spark 3.5/4.x. Code verbatim; annotation lines correct; memory-split block re-run (9.42 / 4.71 / 6.28 / 1.60 GB as captioned and drawn).","[minor] how-it-works / diagram 'Executor memory for a 16 GB heap', group uni (spark-driver-executors.ts:73) | label \"unified: 9.42 GB\" drawn as a separate box from the group \"JVM heap: 16 GB\", which then holds only reserved + user memory, so unified memory reads as outside the heap | label \"unified (heap): 9.42 GB\"","Visual: passed (text evidence only). DOM scan clean; static clean; PDF 6 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Limitation: group nesting and layout of the memory diagram not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: brain and muscle",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "warning", title: "Why this matters first", md: "Most Spark **out-of-memory** errors come from not knowing **what runs where**. Driver and executors each have their **own memory** and their **own failure modes**." },
        {
          type: "compare",
          left: {
            title: "Driver: the brain",
            tone: "definition",
            blocks: [{ type: "bullets", items: ["Runs the application's **main program** (your script).", "Creates the `SparkSession`, **builds plans**, **schedules tasks**.", "**Receives results** of actions such as `collect()`."] }],
          },
          right: {
            title: "Executor: the muscle",
            tone: "result",
            blocks: [{ type: "bullets", items: ["A **JVM process** on a worker node.", "Runs tasks in parallel, **one per core** (`spark.executor.cores`).", "Stores **cached partitions**, writes **shuffle files**."] }],
          },
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: whose memory does it use?",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "comparison",
          title: "Which side pays",
          rowHeader: "Work",
          columns: [{ title: "Uses memory of" }],
          rows: [
            { label: "`collect()`, `toPandas()`, building a broadcast", cells: ["**Driver**"] },
            { label: "Joins, aggregations, caching", cells: ["**Executors**"] },
          ],
          note: "Cluster **cost** depends on executor count, cores and memory.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: inside one executor's memory",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Executor memory for a 16 GB heap",
            desc: "spark.executor.memory is the JVM heap. 300 MB is reserved. Of the rest, spark.memory.fraction (0.6) is unified memory shared by execution (shuffles, joins, sorts, aggregations) and storage (cache, broadcast); spark.memory.storageFraction (0.5) of it is protected for storage. Execution can evict cached blocks above that line; storage cannot evict execution memory. The remaining 40% is user memory. Outside the heap, memoryOverhead (max of 384 MB and 10% of executor memory) covers off-heap use, including PySpark's Python workers. GB values come from the note's Python calculation, run here.",
            provenance: "real",
            direction: "right",
            groups: [
              { id: "heap", label: "JVM heap: 16 GB", tone: "definition" },
              { id: "uni", label: "unified (heap): 9.42 GB", tone: "result" },
              { id: "off", label: "outside the heap", tone: "advanced", style: "dashed" },
            ],
            nodes: [
              { id: "res", label: "reserved", sub: "300 MB", group: "heap" },
              { id: "exec", label: "execution", sub: "shuffle, join, sort, agg", group: "uni" },
              { id: "stor", label: "protected storage", sub: "4.71 GB: cache", group: "uni" },
              { id: "user", label: "user memory", sub: "40%: 6.28 GB", group: "heap" },
              { id: "ovh", label: "memoryOverhead", sub: "1.60 GB, Python workers", group: "off", tone: "warning" },
            ],
            edges: [
              { from: "exec", to: "stor", label: "evicts cache above line", style: "dashed", tone: "warning" },
            ],
            caption: "Execution may evict cached blocks only **above** the protected line; storage can **never** evict execution memory.",
          },
        },
        {
          type: "callout", tone: "definition", title: "Parallelism",
          md: "Concurrent tasks = **executors x `spark.executor.cores`** (each task uses `spark.task.cpus`, default 1).",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: sizing the driver and executors",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from pyspark.sql import SparkSession\n\nspark = (\n    SparkSession.builder\n    .appName(\"sizing\")\n    .config(\"spark.driver.memory\", \"4g\")          # only effective before the JVM starts (spark-submit)\n    .config(\"spark.executor.memory\", \"16g\")\n    .config(\"spark.executor.cores\", \"4\")\n    .config(\"spark.executor.instances\", \"10\")\n    .config(\"spark.executor.memoryOverhead\", \"2g\")\n    .config(\"spark.driver.maxResultSize\", \"2g\")\n    .getOrCreate()\n)",
          caption: "The printed configuration. Not run here (no PySpark in this environment).",
          annotations: [
            { line: 6, note: "Set at launch (`spark-submit`); no effect in a running session.", tone: "warning" },
            { line: 7, note: "Executor **JVM heap**." },
            { line: 8, note: "Tasks at once **per executor**." },
            { line: 9, note: "10 executors x 4 cores = **40** concurrent tasks.", tone: "result" },
            { line: 10, note: "Off-heap room, e.g. for **Python workers**." },
            { line: 11, note: "Cap on results returned to the driver." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: driver work, executor work, the memory split",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from pyspark.sql import functions as F\n\ndf = spark.read.parquet(\"/data/events\")\n\n# Executors: filter and aggregate in parallel\ndaily = df.groupBy(F.to_date(\"ts\").alias(\"day\")).count()\n\n# Driver: receives the result rows (fine, small)\nrows = daily.orderBy(\"day\").collect()\n\n# Dangerous: pulls every event to the driver\n# all_events = df.toPandas()",
          caption: "Driver-side versus executor-side work, as printed. Not run here.",
          annotations: [
            { line: 6, note: "Runs on **executors**, in parallel." },
            { line: 9, note: "One row per day comes back to the **driver**: small, fine.", tone: "result" },
            { line: 12, note: "Every event to one machine: **driver OOM** risk.", tone: "warning" },
          ],
        },
        {
          type: "code", lang: "python",
          code: "heap_mb = 16 * 1024\nreserved = 300\nusable = heap_mb - reserved\nunified = usable * 0.6\nstorage_protected = unified * 0.5\nuser = usable - unified\noverhead = max(384, heap_mb * 0.10)\n\nfor name, mb in [(\"unified\", unified), (\"storage protected\", storage_protected),\n                 (\"user\", user), (\"overhead (off-heap)\", overhead)]:\n    print(f\"{name:20s} {mb / 1024:5.2f} GB\")",
          caption: "The memory split for a 16 GB executor, as printed. Run here with Python, it prints `unified 9.42 GB`, `storage protected 4.71 GB`, `user 6.28 GB`, `overhead (off-heap) 1.60 GB` (the values in the diagram above).",
          annotations: [
            { line: 3, note: "Heap minus the 300 MB reserve." },
            { line: 4, note: "`spark.memory.fraction` = 0.6.", tone: "definition" },
            { line: 5, note: "`spark.memory.storageFraction` = 0.5 of unified." },
            { line: 7, note: "Default overhead: max(384 MB, 10%).", tone: "advanced" },
          ],
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: one driver, many executors",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Driver, executors, memory and shuffle files",
            desc: "The driver plans, schedules and collects results. It sends work to executor 1 and executor 2, each with 4 cores running 4 tasks at once. Each executor has its own unified memory for execution and storage, and both write shuffle files to local disk.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "driver", label: "driver", sub: "plan, schedule, collect", tone: "definition" },
              { id: "e1", label: "executor 1", sub: "4 cores: 4 tasks at once" },
              { id: "e2", label: "executor 2", sub: "4 cores: 4 tasks at once" },
              { id: "mem1", label: "unified memory 1", sub: "execution + storage" },
              { id: "mem2", label: "unified memory 2", sub: "execution + storage" },
              { id: "shuffle", label: "shuffle files", sub: "local disk", shape: "db", tone: "warning" },
            ],
            edges: [
              { from: "driver", to: "e1" },
              { from: "driver", to: "e2" },
              { from: "e1", to: "mem1" },
              { from: "e2", to: "mem2" },
              { from: "e1", to: "shuffle" },
              { from: "e2", to: "shuffle" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: laying out a 16-core, 64 GB node",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Leave room for the OS", md: "Keep **1 core** and some memory for the OS and node manager." },
            { title: "3 executors x 5 cores per node", md: "About **18 GB heap + 2 GB overhead** each." },
            { title: "10 nodes", md: "30 executors x 5 cores = **150 concurrent tasks**." },
            { title: "1,500 shuffle partitions", md: "1,500 / 150 = about **10 waves** per stage.", tone: "result" },
          ],
        },
        { type: "margin", md: "Layout as printed in the note; the arithmetic is shown on each step." },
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
                "`toPandas()` or `collect()` on big DataFrames: **driver OOM**.",
                "**One huge executor per node** (e.g. 64 cores): long GC pauses, poor HDFS throughput.",
                "Forgetting **memory overhead** for PySpark.",
                "Setting `spark.driver.memory` inside a **running** session: no effect.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "**4-5 cores per executor** is a common starting point.",
                "Leave resources for the OS and cluster daemons.",
                "Keep driver results small; **write** large outputs to storage.",
                "**Dynamic allocation** for variable workloads.",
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
      covers: ["Exercises", "Interview questions", "What runs on the driver and what runs on executors?", "How is executor memory divided?", "What happens if an executor dies?", "Why might the driver run out of memory?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "20 executors x 4 cores: tasks at once?", md: "**80.**" },
            { title: "Error: serialized results bigger than `spark.driver.maxResultSize`. Cause?", md: "An action such as `collect()` returned **too much data to the driver**. Write the result to storage or aggregate further.", tone: "warning" },
            { title: "PySpark UDF job killed by YARN, JVM heap fine: what to raise?", md: "`spark.executor.memoryOverhead`: Python workers use memory **outside the JVM heap**." },
            { title: "What runs where?", md: "Driver: program, plan, scheduling, action results. Executors: tasks on partitions, cached data, shuffle files." },
            { title: "How is executor memory divided?", md: "300 MB reserved; **60%** of the rest unified (execution + storage, half protected for storage); **40%** user memory; overhead outside the heap." },
            { title: "What happens if an executor dies?", md: "The driver **reschedules its tasks** elsewhere. Lost cached partitions and shuffle outputs are recomputed from lineage, which may **rerun earlier stages**." },
            { title: "Why might the driver run out of memory?", md: "Collecting large results, building **large broadcast tables**, or tracking a **huge number of tasks and partitions**." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Driver: plans, schedules, collects. Executors: run tasks, cache, shuffle files.",
    "Concurrent tasks = executors x cores per executor.",
    "Unified memory = 60% of (heap - 300 MB), shared by execution and storage.",
    "PySpark needs memory overhead for Python workers.",
    "Avoid `collect()` / `toPandas()` on large data.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
