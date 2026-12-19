import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-shuffling.md (/notes/spark-shuffling). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-shuffling",
  sourceHash: "5bc90897d58c",
  title: "Spark shuffles: the exchange between stages",
  summary: "What a shuffle is (an Exchange node caused by a wide dependency), which operations trigger one, how the map side writes local shuffle files and the reduce side fetches them, why it is Spark's most expensive step, and how to shuffle less.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD5", notes: ["Content: passed. Read in full against spark-shuffling.md: Exchange partitionings, triggers, costs, sort-based shuffle (only manager since 2.0), stage barrier, refetch and map-task rerun, external shuffle service/decommissioning, UI metrics, practical case, exercises and interview answers match source and Spark 3.5/4.x. Code verbatim; plan in comments labelled as the note's own, not produced here; annotation lines 3-15 correct; plan-read diagram puts partial_sum before and final sum after the Exchange, correctly. pandas shuffle re-run: 0 {'b': 2} / 1 {'a': 5, 'c': 14}, matching caption and the reducer diagram edges.","Visual: passed (text evidence only). DOM scan clean (5 SVGs); static clean; PDF 8 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: same key, same partition",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Shuffle", md: "The **data exchange between two stages** caused by a **wide dependency**: Spark redistributes rows so that rows with the **same key** end up in the **same partition**. In physical plans it is an `Exchange` node: `hashpartitioning`, `rangepartitioning`, `RoundRobinPartitioning` or `SinglePartition`." },
        {
          type: "mindmap",
          center: "What triggers a shuffle",
          branches: [
            { label: "aggregations", tone: "warning", children: ["groupBy"] },
            { label: "joins", tone: "warning", children: ["non-broadcast", "not co-partitioned"] },
            { label: "deduplication", children: ["distinct", "dropDuplicates"] },
            { label: "ordering", children: ["orderBy"] },
            { label: "repartition", tone: "definition" },
            { label: "windows", children: ["with partitionBy"] },
            { label: "set operations", tone: "advanced", children: ["intersect", "except"] },
          ],
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: the most expensive step",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        { type: "callout", tone: "warning", title: "Three costs at once", md: "A shuffle **writes to disk**, **sends data over the network** and **splits the job into stages**." },
        {
          type: "bullets", style: "cross",
          items: [
            "Shuffle write and read time is often **most of a job's runtime**.",
            "Large shuffles **spill to disk** and can fail with **fetch failures** if executors are lost.",
            "**Skew** in the shuffle key creates stragglers.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: map side, barrier, reduce side",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Sort-based shuffle, step by step",
            desc: "1. Map side (shuffle write): each upstream task computes a target partition for every row, for example hash(key) mod N, sorts or buffers rows by target, and writes local shuffle files plus an index. This sort-based shuffle is the only shuffle manager since Spark 2.0. 2. Stage boundary: the next stage starts only when the map stage finishes. 3. Reduce side (shuffle read): each downstream task fetches its partition's blocks from every map output over the network. 4. The files stay on disk, so a failed reduce task can refetch without rerunning the map stage; if the executor holding them is lost, Spark reruns the needed map tasks.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "map", label: "1 map side: write", sub: "hash(key) mod N", tone: "definition" },
              { id: "files", label: "local shuffle files", sub: "data + index", shape: "db" },
              { id: "barrier", label: "2 stage boundary", sub: "map stage finishes", tone: "warning" },
              { id: "read", label: "3 reduce side: read", sub: "fetch over network", tone: "result" },
            ],
            edges: [
              { from: "map", to: "files" },
              { from: "files", to: "barrier" },
              { from: "barrier", to: "read" },
              { from: "read", to: "files", label: "4 refetch on failure", style: "dashed" },
            ],
            caption: "If the executor holding the files is **lost**, Spark **reruns the needed map tasks**; an **external shuffle service** or **decommissioning** can keep the files available.",
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Spark UI metrics", md: "**Shuffle Write**, **Shuffle Read**, **Spill (Memory)**, **Spill (Disk)**." },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: find the Exchange, tune the partitions",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from pyspark.sql import functions as F\n\nq = orders.groupBy(\"customer_id\").agg(F.sum(\"amount\"))\nq.explain()\n# == Physical Plan ==\n# AdaptiveSparkPlan\n# +- HashAggregate(keys=[customer_id], functions=[sum(amount)])\n#    +- Exchange hashpartitioning(customer_id, 200)\n#       +- HashAggregate(keys=[customer_id], functions=[partial_sum(amount)])\n#          +- FileScan parquet ...\n\nspark.conf.set(\"spark.sql.shuffle.partitions\", \"800\")\nspark.conf.set(\"spark.sql.adaptive.enabled\", \"true\")\nspark.conf.set(\"spark.sql.adaptive.coalescePartitions.enabled\", \"true\")\nspark.conf.set(\"spark.sql.adaptive.advisoryPartitionSizeInBytes\", \"128m\")\nspark.conf.set(\"spark.shuffle.compress\", \"true\")          # default true",
          caption: "The printed syntax block; the plan in the comments is the note's own, not produced here (no PySpark in this environment).",
          annotations: [
            { line: 3, note: "`groupBy` on a key: a shuffle." },
            { line: 7, note: "Final sum, **after** the exchange.", tone: "result" },
            { line: 8, note: "The **shuffle**: 200 hash partitions by `customer_id`.", tone: "warning" },
            { line: 9, note: "Partial sums **before** the exchange: less data moves.", tone: "definition" },
            { line: 12, note: "More, smaller shuffle partitions." },
            { line: 15, note: "AQE coalesces toward **128 MB** here." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Read the plan bottom-up",
            desc: "The plan in the syntax block, read from the bottom: FileScan parquet feeds a partial HashAggregate (partial_sum per customer_id on each map task), then the Exchange hashpartitioning(customer_id, 200) shuffles the partial sums, then the final HashAggregate sums them per key.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "scan", label: "FileScan parquet", shape: "db" },
              { id: "partial", label: "HashAggregate", sub: "partial_sum(amount)", tone: "definition" },
              { id: "ex", label: "Exchange", sub: "hash(customer_id), 200", tone: "warning" },
              { id: "final", label: "HashAggregate", sub: "sum(amount)", tone: "result" },
            ],
            edges: [
              { from: "scan", to: "partial", label: "stage 1" },
              { from: "partial", to: "ex" },
              { from: "ex", to: "final", label: "stage 2" },
            ],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: a shuffle simulated in pandas",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import pandas as pd\n\nmap_outputs = [\n    pd.DataFrame({\"key\": [\"a\", \"b\", \"c\"], \"v\": [1, 2, 3]}),\n    pd.DataFrame({\"key\": [\"a\", \"c\", \"c\"], \"v\": [4, 5, 6]}),\n]\nN = 2\nreducers = {r: [] for r in range(N)}\nfor task in map_outputs:                                 # shuffle write\n    task = task.assign(target=task[\"key\"].map(lambda k: ord(k) % N))\n    for r, block in task.groupby(\"target\"):\n        reducers[r].append(block)\n\nfor r, blocks in reducers.items():                       # shuffle read\n    data = pd.concat(blocks)\n    print(r, data.groupby(\"key\")[\"v\"].sum().to_dict())",
          caption: "As printed: map tasks bucket rows by a hash of the key, then each reducer reads its bucket from every mapper. Run here, it prints `0 {'b': 2}` and `1 {'a': 5, 'c': 14}`.",
          annotations: [
            { line: 3, note: "Two map tasks' outputs." },
            { line: 10, note: "Target reducer = `ord(key) % 2`: `b` to 0, `a` and `c` to 1.", tone: "definition" },
            { line: 12, note: "Shuffle write: one block per target." },
            { line: 15, note: "Shuffle read: gather the blocks from **every** mapper.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Which rows reach which reducer",
            desc: "Map task 1 holds a=1, b=2, c=3; map task 2 holds a=4, c=5, c=6. ord(key) mod 2 sends b to reducer 0 and a and c to reducer 1. Reducer 0 receives only b=2 from map task 1 (map task 2 has no b). Reducer 1 receives a=1, c=3 from map task 1 and a=4, c=5, c=6 from map task 2, and sums them to a=5, c=14. Values from running the printed code here.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "m1", label: "map task 1", sub: "a=1, b=2, c=3" },
              { id: "m2", label: "map task 2", sub: "a=4, c=5, c=6" },
              { id: "r0", label: "reducer 0", sub: "{'b': 2}", tone: "result" },
              { id: "r1", label: "reducer 1", sub: "{'a': 5, 'c': 14}", tone: "result" },
            ],
            edges: [
              { from: "m1", to: "r0", label: "b=2" },
              { from: "m1", to: "r1", label: "a=1, c=3" },
              { from: "m2", to: "r1", label: "a=4, c=5, c=6" },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: every reducer reads every mapper",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "All-to-all fetch between stages",
            desc: "Map task 1 and map task 2 each write shuffle files on their executor's disk. Reduce task 1 and reduce task 2 each read from both sets of files.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "m1", label: "map task 1" },
              { id: "m2", label: "map task 2" },
              { id: "f1", label: "shuffle files 1", sub: "executor disk", shape: "db" },
              { id: "f2", label: "shuffle files 2", sub: "executor disk", shape: "db" },
              { id: "r1", label: "reduce task 1", tone: "result" },
              { id: "r2", label: "reduce task 2", tone: "result" },
            ],
            edges: [
              { from: "m1", to: "f1" },
              { from: "m2", to: "f2" },
              { from: "f1", to: "r1" },
              { from: "f1", to: "r2" },
              { from: "f2", to: "r1" },
              { from: "f2", to: "r2" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: three shuffles to one",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: { title: "Before: 3 shuffles", tone: "warning", blocks: [{ type: "bullets", style: "number", items: ["`distinct()`", "join", "`groupBy` on the same key"] }] },
          right: { title: "After: 2 exchanges removed", tone: "result", blocks: [{ type: "bullets", style: "number", items: ["**Aggregate first** (also deduplicates)", "**Broadcast** the small lookup table"] }] },
          verdict: "Shuffle write fell from **900 GB to 120 GB**. Figures as printed in the note's scenario; not re-run here.",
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
                "Unneeded `repartition` before a write that **already shuffles**.",
                "Shuffling **wide rows**: select only needed columns before the exchange.",
                "**Too few** shuffle partitions for big data: spills and OOM.",
                "Ignoring skew: **one huge reduce partition**.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Filter and project **before** shuffles.",
                "Broadcast joins for small tables.",
                "Aggregate before joining when possible.",
                "Shuffle partitions of **100-200 MB**; let AQE coalesce.",
                "**Reuse partitioning**: consecutive operations on the same key can share one exchange.",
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
      covers: ["Exercises", "Interview questions", "What is a shuffle?", "Why is shuffling expensive?", "Which operations cause a shuffle?", "How does AQE help with shuffles?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Which physical node shows a shuffle?", md: "`Exchange`. (`BroadcastExchange` is a broadcast, not a shuffle of the large side.)" },
            { title: "Why does a shuffle create a stage boundary?", md: "Reduce tasks need outputs from **all** map tasks, so the map stage must finish (or its outputs must exist) first." },
            { title: "Large \"Spill (Disk)\": what do you try?", md: "**More shuffle partitions** so each task handles less, **more executor memory**, or **less data** before the shuffle (filter, fewer columns)." },
            { title: "What is a shuffle?", md: "Redistributing data across partitions by key between two stages: map tasks write partitioned files to local disk; reduce tasks fetch their parts over the network." },
            { title: "Why is shuffling expensive?", md: "**Serialisation, disk writes, network transfer, a stage barrier**, and sensitivity to skew.", tone: "warning" },
            { title: "Which operations cause a shuffle?", md: "`groupBy`, non-broadcast `join`, `distinct`, `orderBy`, `repartition`, windows with `partitionBy`, set operations like `intersect`." },
            { title: "How does AQE help?", md: "After the map stage it uses **real statistics** to coalesce small partitions, split skewed join partitions and switch to broadcast joins.", tone: "advanced" },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Shuffle = `Exchange` = stage boundary.",
    "Map side writes local files; reduce side fetches over network.",
    "Default 200 shuffle partitions; tune or use AQE.",
    "Reduce data before shuffling.",
    "Broadcast joins avoid shuffling the large side.",
    "Watch Shuffle Read/Write and Spill in the UI.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
