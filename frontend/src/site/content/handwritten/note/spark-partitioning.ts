import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-partitioning.md (/notes/spark-partitioning). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-partitioning",
  sourceHash: "c1ef5100b971",
  title: "Spark partitioning: in memory, on disk, and bucketing",
  summary: "Partitions as Spark's unit of parallelism: where partition counts come from (file splits, shuffles, AQE), repartition versus coalesce, on-disk partitionBy with partition pruning, bucketing, and how to size partitions and avoid the small-file problem.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD5", notes: ["Content: passed. Read in full against spark-partitioning.md: in-memory vs on-disk partitioning, bucketing, maxPartitionBytes 128 MB, openCostInBytes 4 MB, shuffle.partitions 200, AQE advisory 64 MB, repartition/repartitionByRange/coalesce table, defaultParallelism, practical case, exercises and interview answers match source and Spark 3.5/4.x. Code verbatim; annotation lines checked. Both pandas blocks re-run ({0: [3, 6], 1: [1, 4, 7], 2: [2, 5, 8]}, {0: 2, 1: 6}; 1200) match captions and the coalesce diagram.","Visual: passed (text evidence only). DOM scan clean; static clean; PDF 7 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: the unit of parallelism",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Too few partitions", tone: "warning", blocks: [{ type: "prose", md: "Cores **sit idle**, or tasks **run out of memory**." }] },
          right: { title: "Too many partitions", tone: "warning", blocks: [{ type: "prose", md: "**Scheduling overhead** and **tiny files** dominate." }] },
          verdict: "Getting partitioning right is the **most common tuning task**.",
        },
        {
          type: "glossary",
          items: [
            { term: "Tasks per stage", md: "= number of partitions.", tone: "definition" },
            { term: "Partition pruning", md: "Can reduce a scan **from TBs to GBs**.", tone: "result" },
            { term: "Small files", md: "Millions of tiny files slow down **every reader**.", tone: "warning" },
          ],
        },
      ],
    },
    {
      id: "definition",
      heading: "Definition: two meanings, plus bucketing",
      kicker: "2",
      layout: "wide",
      covers: ["Definition"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "In-memory partitioning", md: "How a DataFrame's rows are split **across tasks**. Set by the source split size, `repartition`, `coalesce` and `spark.sql.shuffle.partitions`.", tone: "definition" },
            { term: "On-disk partitioning", md: "How output files are laid out **in folders**: `df.write.partitionBy(\"col\")`, e.g. `country=DE/`.", tone: "definition" },
            { term: "Bucketing", md: "`bucketBy(n, col)` with `saveAsTable` **hashes rows into a fixed number of files** per key, so later joins and aggregations on that key can **skip the shuffle**.", tone: "advanced" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Partition pruning on a partitioned folder",
            desc: "A table written with partitionBy(\"order_date\") has one folder per date. A read that filters order_date = '2024-06-01' opens only that folder and skips the others.",
            provenance: "conceptual",
            direction: "right",
            groups: [{ id: "lake", label: "/lake/orders", tone: "definition" }],
            nodes: [
              { id: "q", label: "filter on order_date", sub: "= '2024-06-01'", shape: "service" },
              { id: "d1", label: "order_date=2024-05-31", group: "lake", tone: "graphite" },
              { id: "d2", label: "order_date=2024-06-01", group: "lake", tone: "result" },
              { id: "d3", label: "order_date=2024-06-02", group: "lake", tone: "graphite" },
            ],
            edges: [
              { from: "q", to: "d2", label: "reads only this" },
            ],
            caption: "Readers that filter on the partition column **skip folders**: partition pruning. The two grey folders are never opened.",
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: where partition counts come from",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Partition count through a job",
            desc: "Reading files: partitions of up to spark.sql.files.maxPartitionBytes (128 MB); small files are packed together, weighted by spark.sql.files.openCostInBytes (4 MB). After a shuffle: spark.sql.shuffle.partitions (200). With AQE, coalescePartitions merges small shuffle partitions toward advisoryPartitionSizeInBytes (64 MB). repartition and coalesce change the count explicitly.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "read", label: "read files", sub: "up to 128 MB each", shape: "doc" },
              { id: "shuf", label: "after a shuffle", sub: "200 partitions", tone: "warning" },
              { id: "aqe", label: "AQE coalesces", sub: "toward 64 MB each", tone: "advanced" },
              { id: "user", label: "repartition / coalesce", sub: "explicit count", tone: "result" },
            ],
            edges: [
              { from: "read", to: "shuf", label: "join, groupBy" },
              { from: "shuf", to: "aqe", label: "small partitions" },
              { from: "aqe", to: "user" },
            ],
            caption: "Small files are **packed** into one read partition, each weighted by `openCostInBytes` (4 MB).",
          },
        },
        {
          type: "comparison",
          title: "Ways to change the partitioning",
          rowHeader: "Call",
          columns: [{ title: "Shuffle?" }, { title: "Direction" }, { title: "Partitioning" }],
          rows: [
            { label: "`repartition(n)`", cells: ["Full shuffle", "Up or down", "Round-robin"] },
            { label: "`repartition(n, col)`", cells: ["Full shuffle", "Up or down", "Hash by key"] },
            { label: "`repartitionByRange`", cells: ["Full shuffle", "Up or down", "Sorted ranges"] },
            { label: "`coalesce(n)`", cells: ["**No shuffle**", "**Down only**", "Merges existing; may be uneven"], verdict: "neutral" },
          ],
          note: "`coalesce` can also **reduce upstream parallelism** when it is pushed into the same stage. `spark.sparkContext.defaultParallelism` (typically total cores) is the default for RDD operations, `spark.range` and `parallelize`.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: inspect, repartition, write, bucket",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "df.rdd.getNumPartitions()\n\ndf2 = df.repartition(400)                       # shuffle to 400 partitions\ndf3 = df.repartition(100, \"customer_id\")        # hash by key\ndf4 = df.repartitionByRange(100, \"order_date\")  # sorted ranges\ndf5 = df.coalesce(10)                           # merge, no shuffle\n\nspark.conf.set(\"spark.sql.shuffle.partitions\", \"400\")\nspark.conf.set(\"spark.sql.adaptive.coalescePartitions.enabled\", \"true\")\n\n# On-disk layout\n(df.repartition(\"order_date\")                  # one task per date → fewer files\n   .write.mode(\"overwrite\")\n   .partitionBy(\"order_date\")\n   .parquet(\"/lake/orders\"))\n\nspark.read.parquet(\"/lake/orders\").filter(\"order_date = '2024-06-01'\")  # pruning\n\n# Bucketing for repeated joins on customer_id\n(df.write.bucketBy(64, \"customer_id\").sortBy(\"customer_id\")\n   .mode(\"overwrite\").saveAsTable(\"lake.orders_bucketed\"))",
          caption: "The printed syntax block. Not run here (no PySpark in this environment).",
          annotations: [
            { line: 1, note: "How many partitions now." },
            { line: 6, note: "Merge to 10, **no shuffle**." },
            { line: 8, note: "Partitions after every DataFrame shuffle." },
            { line: 12, note: "All rows of a date in one task: **fewer, larger files**.", tone: "result" },
            { line: 14, note: "One folder per date on disk." },
            { line: 17, note: "Filter on the partition column: **pruning**.", tone: "definition" },
            { line: 20, note: "64 buckets by `customer_id`, sorted within.", tone: "advanced" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: hash, coalesce, and a partition count",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import pandas as pd\n\ndf = pd.DataFrame({\"customer_id\": [1, 2, 3, 4, 5, 6, 7, 8], \"amount\": range(10, 90, 10)})\n\nn = 3\ndf[\"partition\"] = df[\"customer_id\"] % n          # like repartition(3, \"customer_id\") (Spark uses Murmur3 hash)\nprint(df.groupby(\"partition\")[\"customer_id\"].apply(list).to_dict())\n\n# coalesce(2): merge whole partitions, no row moves between them\nmerge_map = {0: 0, 1: 1, 2: 1}\ndf[\"coalesced\"] = df[\"partition\"].map(merge_map)\nprint(df.groupby(\"coalesced\").size().to_dict())",
          caption: "Hash partitioning and coalesce simulated in pandas, as printed. Run here, it prints `{0: [3, 6], 1: [1, 4, 7], 2: [2, 5, 8]}` and `{0: 2, 1: 6}`.",
          annotations: [
            { line: 6, note: "Modulo stands in for Spark's **Murmur3** hash." },
            { line: 10, note: "Partitions 1 and 2 merge whole; partition 0 stays." },
            { line: 12, note: "Uneven result: 2 rows vs 6 rows.", tone: "warning" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "coalesce(2) merges whole partitions",
            desc: "customer_id modulo 3 gives partition 0 = [3, 6], partition 1 = [1, 4, 7], partition 2 = [2, 5, 8]. coalesce(2) keeps partition 0 and merges partitions 1 and 2, giving 2 rows and 6 rows: no row moves between partitions, but the sizes become uneven. Values from running the printed code here.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "p0", label: "partition 0", sub: "[3, 6]" },
              { id: "p1", label: "partition 1", sub: "[1, 4, 7]" },
              { id: "p2", label: "partition 2", sub: "[2, 5, 8]" },
              { id: "c0", label: "coalesced 0", sub: "2 rows", tone: "result" },
              { id: "c1", label: "coalesced 1", sub: "6 rows", tone: "warning" },
            ],
            edges: [
              { from: "p0", to: "c0" },
              { from: "p1", to: "c1" },
              { from: "p2", to: "c1" },
            ],
          },
        },
        {
          type: "code", lang: "python",
          code: "shuffle_bytes = 150 * 1024**3        # 150 GB of shuffle data\ntarget = 128 * 1024**2               # ~128 MB per partition\ncores = 200\npartitions = max(cores * 2, -(-shuffle_bytes // target))\nprint(partitions)",
          caption: "Picking a shuffle partition count from data size, as printed. Run here, it prints `1200`.",
          annotations: [
            { line: 4, note: "Ceiling of 150 GB / 128 MB = 1200, at least 2 x cores = 400.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: repartition vs coalesce",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Shuffle evenly, or merge neighbours",
            desc: "Six input partitions can become three either by repartition(3), a full shuffle with even sizes, or by coalesce(3), which merges pairs without a shuffle. Both lead to a write of 3 files.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "p", label: "6 input partitions" },
              { id: "r", label: "repartition(3)", sub: "full shuffle, even", tone: "warning" },
              { id: "c", label: "coalesce(3)", sub: "merge pairs, no shuffle", tone: "result" },
              { id: "w", label: "write: 3 files", shape: "doc" },
            ],
            edges: [
              { from: "p", to: "r" },
              { from: "p", to: "c" },
              { from: "r", to: "w" },
              { from: "c", to: "w" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: millions of tiny folders",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: { title: "Before", tone: "warning", blocks: [{ type: "prose", md: "`partitionBy(\"event_date\", \"user_id\")`: **millions of folders**, one tiny file each. Reads took **hours listing files**." }] },
          right: {
            title: "Fix",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Partition on disk by `event_date` **only** (low cardinality, used in filters).",
                "`repartition(\"event_date\")` before writing: a **few large files** per date.",
                "**Bucketing or Z-ordering** for `user_id` lookups.",
              ],
            }],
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
                "**200 shuffle partitions** for both 1 GB and 5 TB jobs.",
                "`partitionBy` on **high-cardinality** columns.",
                "`coalesce(1)` on big data: **one task** does all the work.",
                "Writing **without repartitioning**: one file per task per output partition.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "**100-200 MB** per partition; at least **2-3x** the number of cores.",
                "Let AQE coalesce; set a **generous initial** count.",
                "Partition on disk by **date-like** columns; compact small files.",
                "**Bucket** tables repeatedly joined on the same key.",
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
      covers: ["Exercises", "Interview questions", "What is the difference between repartition and coalesce?", "What does spark.sql.shuffle.partitions control?", "What is partition pruning?", "What is bucketing?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "10 files from 1,000 balanced partitions: `repartition(10)` or `coalesce(10)`?", md: "`coalesce(10)` avoids a shuffle. But it can cut the parallelism of heavy **upstream narrow steps** in the same stage; then `repartition(10)` may be faster overall." },
            { title: "A good column for `partitionBy`?", md: "**Low-to-moderate cardinality**, often filtered on, such as a date. Not a high-cardinality ID." },
            { title: "200 tasks of 5 MB after a groupBy: change what?", md: "Lower `spark.sql.shuffle.partitions`, or rely on **AQE coalescing** toward 64 MB." },
            { title: "repartition vs coalesce?", md: "`repartition`: full shuffle, up or down, even sizes. `coalesce`: down only, merges without a shuffle, possibly uneven." },
            { title: "What does `spark.sql.shuffle.partitions` control?", md: "Partitions after a DataFrame shuffle (joins, aggregations). Default **200**; AQE can coalesce them at runtime." },
            { title: "What is partition pruning?", md: "Filters on a `partitionBy` column read only matching folders. **Dynamic partition pruning** extends this to filters from a join with a dimension table." },
            { title: "What is bucketing?", md: "A table hashed into a **fixed number of buckets** by a key; joins and aggregations on that key between compatibly bucketed tables can **skip the shuffle**." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Tasks per stage = partitions.",
    "File reads: up to 128 MB per partition. Shuffles: 200 by default.",
    "`repartition` shuffles; `coalesce` merges without shuffle.",
    "`partitionBy` on write enables pruning; avoid high cardinality.",
    "AQE coalesces small shuffle partitions.",
    "Bucketing avoids repeat shuffles for joins.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
