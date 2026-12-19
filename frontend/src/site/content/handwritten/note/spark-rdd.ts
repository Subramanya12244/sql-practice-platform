import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-rdd.md (/notes/spark-rdd). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-rdd",
  sourceHash: "853d707b3a83",
  title: "Spark RDDs: partitions, lineage, narrow and wide dependencies",
  summary: "The Resilient Distributed Dataset behind DataFrames: what each RDD knows, how lineage gives fault tolerance, narrow versus wide dependencies and stages, why reduceByKey beats groupByKey, and when to drop from DataFrames to RDDs.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD5", notes: ["Content: passed. Read in full against spark-rdd.md: definition and the four things an RDD knows, resilience by lineage, narrow vs wide (with the op lists), map-side combine, opaque functions, word count, reduceByKey vs groupByKey, API conversion, mapPartitions practical case, exercises and interview answers match. 4 of 5 printed code blocks verbatim (Mermaid redrawn same nodes/edges); annotation lines checked. pandas word count re-run: {'a': 2, 'b': 3, 'c': 2} as captioned; PySpark blocks labelled not run, the x=4/y=2 sums are correct arithmetic.","Visual: passed (text evidence only). DOM scan 390/1280 light/dark clean (5 SVGs); static clean; PDF 6 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Narrow (1:1) and wide (all-to-all) edge sets match the concepts. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: the original abstraction",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "RDD", md: "A **Resilient Distributed Dataset** is an **immutable, partitioned** collection of objects that can be processed **in parallel**. DataFrames are built on top of it. You rarely write RDD code today, but **lineage, partitions and narrow vs wide dependencies** come from this model and appear in every interview." },
        {
          type: "mindmap",
          center: "What each RDD knows",
          branches: [
            { label: "its partitions", tone: "definition" },
            { label: "its lineage", tone: "result", children: ["parent dependencies"] },
            { label: "compute function", children: ["computes each partition"] },
            { label: "optional", tone: "advanced", children: ["partitioner (key-value)", "preferred locations"] },
          ],
        },
        { type: "margin", tone: "result", md: "**Resilient**: lost partitions are rebuilt by **replaying lineage**." },
      ],
    },
    {
      id: "why",
      heading: "Why it matters",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "Explains **fault tolerance without data replication**.",
            "Needed for **unstructured data** or fine-grained control (custom partitioners, `mapPartitions`).",
            "Interviewers ask **\"RDD vs DataFrame\"** constantly.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: narrow vs wide dependencies",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Narrow: one parent feeds one child",
            desc: "In a narrow dependency each parent partition feeds at most one child partition: parent 1 to child 1, parent 2 to child 2. No shuffle; the steps are pipelined in one stage. Examples: map, filter, flatMap, mapPartitions, union.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "par", label: "parent RDD" },
              { id: "chi", label: "child RDD", tone: "result" },
            ],
            nodes: [
              { id: "p1", label: "partition 1", group: "par" },
              { id: "p2", label: "partition 2", group: "par" },
              { id: "c1", label: "partition 1", group: "chi" },
              { id: "c2", label: "partition 2", group: "chi" },
            ],
            edges: [
              { from: "p1", to: "c1", label: "map, filter" },
              { from: "p2", to: "c2", label: "map, filter" },
            ],
            caption: "`map`, `filter`, `flatMap`, `mapPartitions`, `union`: **no shuffle**, pipelined in **one stage**.",
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Wide: a child needs many parents",
            desc: "In a wide dependency a child partition needs data from many parent partitions: both parent partitions feed both child partitions. This requires a shuffle and starts a new stage. Examples: groupByKey, reduceByKey, join without co-partitioning, distinct, repartition.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "par", label: "parent RDD" },
              { id: "chi", label: "child RDD (new stage)", tone: "warning" },
            ],
            nodes: [
              { id: "p1", label: "partition 1", group: "par" },
              { id: "p2", label: "partition 2", group: "par" },
              { id: "c1", label: "partition 1", group: "chi" },
              { id: "c2", label: "partition 2", group: "chi" },
            ],
            edges: [
              { from: "p1", to: "c1", tone: "warning" },
              { from: "p1", to: "c2", tone: "warning" },
              { from: "p2", to: "c1", tone: "warning" },
              { from: "p2", to: "c2", tone: "warning" },
            ],
            caption: "`groupByKey`, `reduceByKey`, `join` without co-partitioning, `distinct`, `repartition`: **shuffle**, **new stage**.",
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Map-side combine", md: "`reduceByKey` combines values per key **on each partition before the shuffle**; `groupByKey` ships **every value**, so it moves much more data.", tone: "result" },
            { term: "Opaque functions", md: "RDD code uses Python functions **Catalyst cannot see or optimise**, and data is serialised between the JVM and Python.", tone: "warning" },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: word count with RDDs",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "sc = spark.sparkContext\n\nrdd = sc.parallelize([\"a b\", \"b c\", \"c a b\"], numSlices=2)\ncounts = (\n    rdd.flatMap(lambda line: line.split())   # narrow\n       .map(lambda w: (w, 1))                 # narrow\n       .reduceByKey(lambda a, b: a + b)       # wide: shuffle\n)\nprint(counts.collect())          # [('b', 3), ('c', 2), ('a', 2)] in some order\nprint(counts.getNumPartitions())\nprint(counts.toDebugString().decode())  # lineage",
          caption: "The printed syntax block. Not run here (no PySpark); the result in the line 9 comment is the note's own, and the pandas example below reproduces the same counts.",
          annotations: [
            { line: 3, note: "3 lines of text in **2 partitions**." },
            { line: 5, note: "Narrow: lines to words." },
            { line: 6, note: "Narrow: each word to `(word, 1)`." },
            { line: 7, note: "**Wide**: shuffle by word, new stage.", tone: "warning" },
            { line: 9, note: "Order after a shuffle is **not stable**." },
            { line: 11, note: "Prints the **lineage**.", tone: "definition" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: the result, reduce vs group, converting",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import pandas as pd\n\nlines = pd.Series([\"a b\", \"b c\", \"c a b\"])\nwords = lines.str.split().explode()             # flatMap\ncounts = words.value_counts().sort_index()      # map + reduceByKey\nprint(counts.to_dict())",
          caption: "The word count reproduced in pandas, as printed. Run here, it prints `{'a': 2, 'b': 3, 'c': 2}`.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["line"], rows: [["a b"], ["b c"], ["c a b"]] }],
          op: "split + explode (flatMap), then count per word (reduceByKey)",
          opLang: "text",
          output: { type: "table", columns: ["word", "count"], rows: [["a", 2], ["b", 3], ["c", 2]], tone: "result" },
          caption: "Executed with pandas.",
        },
        {
          type: "code", lang: "python",
          code: "pairs = sc.parallelize([(\"x\", 1), (\"y\", 2), (\"x\", 3)])\npairs.reduceByKey(lambda a, b: a + b).collect()            # combines before shuffle\npairs.groupByKey().mapValues(sum).collect()                 # shuffles every value",
          caption: "`reduceByKey` versus `groupByKey`, as printed. Not run here; both give the same sums, `x` = 4 and `y` = 2.",
          annotations: [
            { line: 2, note: "Partial sum per key per partition, then shuffle.", tone: "result" },
            { line: 3, note: "Every value crosses the network first.", tone: "warning" },
          ],
        },
        {
          type: "compare",
          left: { title: "reduceByKey", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Combines **locally** first.", "Shuffles **one partial per key per partition**."] }] },
          right: { title: "groupByKey", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Shuffles **every value**.", "Can build **huge per-key lists** in memory."] }] },
        },
        {
          type: "code", lang: "python",
          code: "df = counts.toDF([\"word\", \"n\"])   # RDD → DataFrame\nrdd_rows = df.rdd                 # DataFrame → RDD of Row objects",
          caption: "Converting between the APIs, as printed (here `counts` is the RDD from the syntax block).",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: two stages for one word count",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Narrow steps share a stage; reduceByKey adds one",
            desc: "parallelize creates 2 partitions. flatMap and map are narrow and run in the same stage. The shuffle by word starts stage 2, which produces the reduceByKey result.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "parallelize", sub: "2 partitions", shape: "doc" },
              { id: "fm", label: "flatMap and map", sub: "narrow: stage 1", tone: "result" },
              { id: "sh", label: "shuffle by word", tone: "warning" },
              { id: "red", label: "reduceByKey result", sub: "stage 2", tone: "definition" },
            ],
            edges: [
              { from: "src", to: "fm" },
              { from: "fm", to: "sh" },
              { from: "sh", to: "red" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: messy log lines",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Read with `sc.textFile`", md: "The lines do not fit a schema." },
            { title: "`mapPartitions`", md: "Open **one regex or parser per partition**, not per line." },
            { title: "Keep valid records" },
            { title: "`toDF`, then the DataFrame API", md: "Joins and aggregations get Catalyst again.", tone: "result" },
          ],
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
                "RDDs for **structured** data: no Catalyst or Tungsten.",
                "`groupByKey` for aggregations.",
                "**Long lineages** in iterative jobs without checkpointing: slow recovery, deep stacks.",
                "Expecting `collect()` order after a shuffle to be **stable**.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Prefer DataFrames; drop to RDDs **only when needed**.",
                "`mapPartitions` for per-partition setup (connections, parsers).",
                "`reduceByKey`, `aggregateByKey` or `combineByKey`, not `groupByKey`.",
                "`checkpoint()` to truncate very long lineages.",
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
      covers: ["Exercises", "Interview questions", "What does \"resilient\" mean in RDD?", "What is the difference between narrow and wide dependencies?", "RDD vs DataFrame?", "Why is groupByKey discouraged?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Is `union` narrow or wide?", md: "**Narrow**: output partitions are the parent partitions side by side; no data moves." },
            { title: "Why `reduceByKey` over `groupByKey(...).mapValues(sum)`?", md: "Map-side combine: only **one partial value per key per partition** is shuffled." },
            { title: "How is a lost, never-cached partition rebuilt?", md: "By **replaying lineage**: recompute the parent partitions it depends on and apply the same functions." },
            { title: "What does \"resilient\" mean?", md: "Lost partitions can be recomputed from **lineage**, the recorded transformations from the source data." },
            { title: "Narrow vs wide dependencies?", md: "Narrow: each parent partition used by at most one child, no shuffle. Wide: a child depends on many parents: shuffle and a **new stage**." },
            { title: "Why is `groupByKey` discouraged?", md: "It shuffles every value and can build huge per-key lists; `reduceByKey` combines locally first.", tone: "warning" },
          ],
        },
        {
          type: "comparison",
          title: "RDD vs DataFrame",
          columns: [{ title: "RDD" }, { title: "DataFrame", tone: "result" }],
          rows: [
            { label: "Holds", cells: ["Arbitrary objects", "Rows with a **schema**"] },
            { label: "Functions", cells: ["Opaque to Spark", "Optimised by **Catalyst**"] },
            { label: "Storage", cells: ["Objects", "Tungsten compact binary"] },
            { label: "Speed", cells: ["Slower, especially from Python", "Usually **much faster**"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "RDD: immutable, partitioned, lineage-based fault tolerance.",
    "Narrow: `map`, `filter`, `flatMap`, `union`. Wide: `groupByKey`, `reduceByKey`, `join`, `distinct`, `repartition`.",
    "Wide dependency = shuffle = new stage.",
    "`reduceByKey` beats `groupByKey`.",
    "Prefer DataFrames; RDD functions are opaque to Catalyst.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 4, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
