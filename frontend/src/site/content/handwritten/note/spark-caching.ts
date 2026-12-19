import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-caching.md (/notes/spark-caching). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-caching",
  sourceHash: "e31d60117d7a",
  title: "Spark caching and persistence: compute once, reuse many times",
  summary: "Why every Spark action replays its plan, how cache() and persist() keep partitions on executors, the storage levels, eviction and unpersist, and when to checkpoint instead to cut lineage.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX5", notes: ["HX5 re-check: passed. Diff vs pre-fix copy shows only the OFF_HEAP row and the review block changed. Row now matches HTD5 text exactly: cells [\"Off-heap memory (needs `spark.memory.offHeap.enabled`)\", \"Spilled to disk\"]. Correct: StorageLevel.OFF_HEAP = (useDisk=true, useMemory=true, useOffHeap=true, deserialized=false), so spill is right, and the requirement now sits in the 'Where the data lives' column, not 'Partitions that do not fit'. Gate (handwrittenNotes -t 3 notes) 18 passed; lead static/PDF/visual desktop+mobile JSON clean.","lead: fixed OFF_HEAP row cells per HTD5 [minor].", "Content: changes-requested, 1 [minor]. Read in full against spark-caching.md. Definitions, storage levels, laziness, LRU eviction, InMemoryTableScan, checkpoint vs localCheckpoint, defaults (DataFrame MEMORY_AND_DISK, PySpark 3.5 MEMORY_AND_DISK_DESER, RDD MEMORY_ONLY) match the source and Spark 3.5/4.x. Both code blocks verbatim; syntax annotation lines 4-25 correct; pandas block re-run with .venv-daily (prints 2, 1, {1: 30, 2: 20, 3: 40} 90 as captioned). Spark block captioned not run; 50 GB / 70 to 18 min figures labelled as printed scenario.","[minor] definition / comparison 'Storage levels', OFF_HEAP row (spark-caching.ts:56) | cells [\"Off-heap memory\", \"Needs `spark.memory.offHeap.enabled`\"]: the requirement sits in the 'Partitions that do not fit' column, and OFF_HEAP is StorageLevel(useDisk=true, useMemory=true, useOffHeap=true), so it does spill | cells [\"Off-heap memory (needs `spark.memory.offHeap.enabled`)\", \"Spilled to disk\"]","Visual: passed (text evidence only). DOM scan 390/1280 light/dark: overflow 0, 3 SVGs non-empty, no clipping/overlap/contrast/console errors. Static: 0 broken, 0 long labels, 0 crowded. PDF (HTD5 run): 9 pages, 0 missing headings, 0 missing code lines, 0 out-of-page, 0 overlaps, 0 blank. Edge directions checked against the flow. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: actions replay the plan",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Without a cache", md: "Each **action** replays the plan **from the source**. If one expensive DataFrame feeds several actions, Spark reads and cleans it again for every one." },
        {
          type: "compare",
          left: { title: "No cache: 2 actions, 2 reads", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Action 1 reads and cleans the source.", "Action 2 reads and cleans it **again**."] }] },
          right: { title: "Cached: 2 actions, 1 read", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["First action computes and **stores** the partitions on executors.", "Later actions **skip the recomputation**."] }] },
          verdict: "Iterative algorithms and multi-output jobs can run many times faster. But **over-caching** steals execution memory and causes spills or evictions.",
        },
      ],
    },
    {
      id: "definition",
      heading: "Definition: persist, cache, unpersist, checkpoint",
      kicker: "2",
      covers: ["Definition"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "persist(level)", md: "**Marks** a DataFrame to be stored when it is first computed, at the storage level you choose.", tone: "definition" },
            { term: "cache()", md: "`persist()` with the **default** level. DataFrames: `MEMORY_AND_DISK` (in Spark 3.5 the Python default is shown as `MEMORY_AND_DISK_DESER`). RDDs: `MEMORY_ONLY`.", tone: "definition" },
            { term: "Columnar format", md: "DataFrame caches are stored in an **in-memory columnar**, compressed format." },
            { term: "unpersist()", md: "Removes the cached data." },
            { term: "checkpoint()", md: "Writes the data to **reliable storage** and **cuts lineage**. `localCheckpoint()` uses executor storage: faster, **not fault tolerant**.", tone: "advanced" },
          ],
        },
        {
          type: "comparison",
          title: "Storage levels",
          rowHeader: "Level",
          columns: [{ title: "Where the data lives" }, { title: "Partitions that do not fit", tone: "warning" }],
          rows: [
            { label: "`MEMORY_ONLY`", cells: ["Memory", "Recomputed when needed"] },
            { label: "`MEMORY_AND_DISK`", cells: ["Memory first", "Spilled to disk"] },
            { label: "`DISK_ONLY`", cells: ["Disk only", "Not applicable"] },
            { label: "`_2` variants", cells: ["Replicated on **two executors**", "As the base level"] },
            { label: "`OFF_HEAP`", cells: ["Off-heap memory (needs `spark.memory.offHeap.enabled`)", "Spilled to disk"] },
          ],
          note: "Example of a `_2` variant: `MEMORY_AND_DISK_2`.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: the life of a cached DataFrame",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From persist() to reuse, eviction and rebuild",
            desc: "persist() only marks the plan. The first action computes the partitions and stores them in executor storage memory (the block manager). Later plans that contain the same analysed plan read the cached data, shown as InMemoryTableScan in explain(). Under memory pressure blocks are evicted least recently used first: MEMORY_AND_DISK blocks go to disk, MEMORY_ONLY blocks are recomputed when needed. Lost partitions are rebuilt from lineage unless a replicated copy exists.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "mark", label: "persist()", sub: "lazy: marks the plan", tone: "definition" },
              { id: "first", label: "first action", sub: "computes partitions" },
              { id: "store", label: "block manager", sub: "executor storage memory", shape: "db" },
              { id: "reuse", label: "later plans reuse it", sub: "InMemoryTableScan", tone: "result" },
              { id: "evict", label: "memory pressure?", sub: "LRU eviction", shape: "diamond", tone: "warning" },
              { id: "disk", label: "MEMORY_AND_DISK", sub: "block goes to disk" },
              { id: "recomp", label: "MEMORY_ONLY", sub: "recomputed if needed" },
            ],
            edges: [
              { from: "mark", to: "first" },
              { from: "first", to: "store", label: "stores blocks" },
              { from: "store", to: "reuse" },
              { from: "store", to: "evict" },
              { from: "evict", to: "disk" },
              { from: "evict", to: "recomp" },
            ],
            caption: "A **lost** cached partition is rebuilt from **lineage**, unless a replicated `_2` copy exists.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: cache, materialise, reuse, release",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from pyspark import StorageLevel\nfrom pyspark.sql import functions as F\n\nclean = (spark.read.parquet(\"/data/events\")\n              .filter(F.col(\"event\") == \"purchase\")\n              .select(\"user_id\", \"amount\", \"ts\"))\n\nclean.cache()            # MEMORY_AND_DISK for DataFrames\nclean.count()            # materialise\n\nby_user = clean.groupBy(\"user_id\").sum(\"amount\")\nby_day = clean.groupBy(F.to_date(\"ts\")).sum(\"amount\")\nby_user.write.parquet(\"/out/by_user\")\nby_day.write.parquet(\"/out/by_day\")\n\nclean.unpersist()\n\nbig = clean.persist(StorageLevel.DISK_ONLY)\nprint(big.storageLevel)\n\nspark.sparkContext.setCheckpointDir(\"/tmp/checkpoints\")\nstable = clean.checkpoint()      # eager by default; lineage truncated\n\nspark.sql(\"CACHE TABLE hot_users AS SELECT * FROM users WHERE active\")\nspark.catalog.clearCache()",
          caption: "The printed syntax block. It needs a Spark session, so it is not run here (no PySpark in this environment).",
          annotations: [
            { line: 4, note: "Filter and select **before** caching: store only what is reused." },
            { line: 8, note: "Lazy: only **marks** the plan.", tone: "definition" },
            { line: 9, note: "`count()` touches every partition, so the cache is **fully** materialised." },
            { line: 11, note: "Both aggregations start from `clean`, so their plans match the cached one.", tone: "result" },
            { line: 16, note: "Release storage memory when done." },
            { line: 18, note: "Choose a level explicitly with `persist()`." },
            { line: 22, note: "Writes to the checkpoint dir and **cuts lineage**.", tone: "advanced" },
            { line: 24, note: "SQL form of caching a table." },
            { line: 25, note: "Drops **every** cached table and DataFrame." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: count the expensive step",
      kicker: "5",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "The printed note **simulates** caching with a call counter in pandas: without a cache the expensive step runs **once per action**." },
        {
          type: "code", lang: "python",
          code: "import pandas as pd\n\ncalls = {\"n\": 0}\n\ndef expensive_clean():\n    calls[\"n\"] += 1\n    df = pd.DataFrame({\"user_id\": [1, 2, 1, 3], \"amount\": [10, 20, 30, 40]})\n    return df[df[\"amount\"] > 10]\n\n# no cache: two \"actions\", two computations\na = expensive_clean().groupby(\"user_id\")[\"amount\"].sum()\nb = expensive_clean()[\"amount\"].sum()\nprint(\"without cache:\", calls[\"n\"])\n\ncalls[\"n\"] = 0\ncached = expensive_clean()            # computed once\na = cached.groupby(\"user_id\")[\"amount\"].sum()\nb = cached[\"amount\"].sum()\nprint(\"with cache:\", calls[\"n\"])\nprint(a.to_dict(), b)",
          caption: "A pandas analogue, as printed. Run here with Python and pandas, it prints `without cache: 2`, `with cache: 1` and `{1: 30, 2: 20, 3: 40} 90`.",
          annotations: [
            { line: 6, note: "Counts how often the expensive step runs." },
            { line: 11, note: "Each \"action\" calls the step **again**: 2 calls.", tone: "warning" },
            { line: 16, note: "Compute once and keep the result: the cache." },
            { line: 17, note: "Both \"actions\" reuse it: 1 call.", tone: "result" },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["user_id", "amount"], rows: [[1, 10], [2, 20], [1, 30], [3, 40]], caption: "raw rows" }],
          op: "amount > 10, then group by user_id and sum",
          opLang: "text",
          output: { type: "table", columns: ["user_id", "amount"], rows: [[1, 30], [2, 20], [3, 40]], caption: "a = {1: 30, 2: 20, 3: 40}; b = 90", tone: "result" },
          caption: "The values the example prints (executed with pandas). Row `(1, 10)` is filtered out.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: one cached input, many actions",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Cached partitions feed every action",
            desc: "The source is read and cleaned once into cached partitions in executor storage memory. Action 1 (by user) and action 2 (by day) both read from the cache. With MEMORY_AND_DISK, partitions that overflow memory go to disk.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "read and clean", sub: "source", shape: "doc" },
              { id: "cache", label: "cached partitions", sub: "executor storage memory", shape: "db", tone: "definition" },
              { id: "a1", label: "action 1", sub: "by user", tone: "result" },
              { id: "a2", label: "action 2", sub: "by day", tone: "result" },
              { id: "spill", label: "overflow to disk", sub: "MEMORY_AND_DISK", tone: "warning" },
            ],
            edges: [
              { from: "src", to: "cache" },
              { from: "cache", to: "a1" },
              { from: "cache", to: "a2" },
              { from: "cache", to: "spill" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: 8 feature sets from one table",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Before", md: "A cleaned **50 GB** table feeds **8 feature sets**. Spark reads and cleans the source **8 times**.", tone: "warning" },
            { title: "Cache it", md: "`MEMORY_AND_DISK` plus **one `count()`** to materialise." },
            { title: "After", md: "Runtime **70 to 18 minutes**.", tone: "result" },
            { title: "Clean up", md: "`unpersist()` after the last write frees memory for the final heavy join." },
          ],
        },
        { type: "margin", md: "Figures as printed in the note's scenario; not re-run here." },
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
                "Caching a DataFrame **used only once**.",
                "Caching **before** filtering and selecting: stores unneeded data.",
                "Forgetting `unpersist()`: memory stays busy.",
                "Building later steps from something other than the cached DataFrame: the cache is **matched by plan**, so derive them from the cached one.",
                "Expecting `take(1)` to materialise the cache: it computes **only some partitions**.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Cache only data reused by **two or more actions**, and only **after reducing** it.",
                "`MEMORY_AND_DISK` for large data, to avoid recomputation storms.",
                "Materialise with `count()`; check the **Storage** tab in the Spark UI.",
                "Unpersist when done; **checkpoint** long lineages.",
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
      covers: ["Exercises", "Interview questions", "What is the difference between cache and persist?", "What storage levels exist?", "When does caching hurt?", "Cache vs checkpoint?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Is `df.cache()` executed immediately?", md: "**No.** It is lazy; the data is stored when the first action computes it." },
            { title: "Default level of `cache()`?", md: "DataFrames: `MEMORY_AND_DISK` (shown as `MEMORY_AND_DISK_DESER` in PySpark 3.5). RDDs: `MEMORY_ONLY`." },
            { title: "When checkpoint instead of cache?", md: "When lineage is **very long** (iterative jobs) and you want to truncate it, or the data must survive executor loss without recomputing from the original source." },
            { title: "Cache vs persist?", md: "`cache()` is `persist()` with the default level; `persist()` lets you choose `MEMORY_ONLY`, `MEMORY_AND_DISK`, `DISK_ONLY` or a replicated `_2` level." },
            { title: "Which storage levels exist?", md: "`MEMORY_ONLY`, `MEMORY_AND_DISK`, `DISK_ONLY`, `OFF_HEAP` and their `_2` variants; Scala and Java also have serialised `_SER` variants." },
            { title: "When does caching hurt?", md: "Data used **only once**, data **huge relative to memory**, or a cache that **crowds out execution memory** and causes spills and evictions.", tone: "warning" },
          ],
        },
        {
          type: "comparison",
          title: "Cache vs checkpoint",
          columns: [{ title: "cache / persist" }, { title: "checkpoint", tone: "advanced" }],
          rows: [
            { label: "Lineage", cells: ["Kept", "**Truncated**"] },
            { label: "Stored in", cells: ["Executor storage (memory, disk)", "Reliable storage (checkpoint dir)"] },
            { label: "Can disappear?", cells: ["Yes: evicted or lost, then recomputed", "No: survives executor loss"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`cache()` = `persist()` with the default level.",
    "DataFrame default: `MEMORY_AND_DISK`; RDD default: `MEMORY_ONLY`.",
    "Lazy: materialised by the first action.",
    "Cache only reused, reduced data; `unpersist()` after.",
    "Checkpoint cuts lineage.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
