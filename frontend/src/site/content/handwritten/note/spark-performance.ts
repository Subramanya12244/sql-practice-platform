import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-performance.md (/notes/spark-performance). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-performance",
  sourceHash: "f04179792410",
  title: "Spark performance tuning: read less, shuffle less, balance work",
  summary: "A structured way to tune Spark: measure in the Spark UI, then work through a seven-step checklist (read less, shuffle less, balance skew, size partitions, stay in the JVM, use memory wisely, right-size resources), with AQE, UDF choices, skew detection and two-stage salted aggregation.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX5", notes: ["HX5 re-check: passed. Diff vs pre-fix copy shows only line-8 annotation and the review block changed. Annotation is exactly HTD5 text: \"Same **5 x median** factor as AQE's skew test (AQE also needs the partition to exceed 256 MB).\" Correct: spark.sql.adaptive.skewJoin.skewedPartitionFactor default 5 and skewedPartitionThresholdInBytes default 256MB (also stated in spark-joins.ts:93). Gate 18 passed; lead static/PDF/visual desktop+mobile JSON clean.","lead: fixed line-8 annotation per HTD5 [minor].", "Content: changes-requested, 1 [minor]. Read in full against spark-performance.md: definition levers, 7-step checklist, AQE three runtime optimisations, DPP, config block, tuning loop, 3-hour practical case, exercises and interview answers match. Code verbatim; annotation lines checked. Both pandas blocks re-run: skew block prints {'u1': 9000, 'u673': 1, 'u660': 1}, 9000.0, 1 key(s); salted block {'cold': 6, 'hot': 8} / {'cold': 10, 'hot': 1000}: as captioned and drawn.","[minor] examples / skew code block, annotation line 8 (spark-performance.ts:128) | \"Same rule as AQE: more than **5 x the median**.\" (AQE's skew test is in bytes and also needs > skewedPartitionThresholdInBytes, 256 MB, as spark-joins states) | \"Same **5 x median** factor as AQE's skew test (AQE also needs the partition to exceed 256 MB).\"","Visual: passed (text evidence only). DOM scan clean; static clean; PDF 9 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: move less data, fewer times, evenly",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Performance optimisation", md: "Reducing **I/O, shuffle volume, skew, serialisation and memory pressure**. Before turning knobs, find **where the time goes** in the Spark UI: most wins come from a handful of fixes." },
        {
          type: "mindmap",
          center: "Tuning levers",
          branches: [
            { label: "Optimiser", tone: "definition", children: ["Catalyst rules", "cost-based optimisation", "AQE"] },
            { label: "Engine", tone: "advanced", children: ["Tungsten binary format", "whole-stage codegen"] },
            { label: "Your code", tone: "result", children: ["filters, projections", "join strategy", "partitioning, caching", "file layout"] },
            { label: "Resources", children: ["executor size", "cores", "memory"] },
          ],
          caption: "The four levers the printed note names.",
        },
        {
          type: "bullets", style: "arrow",
          items: [
            "**Cloud cost** scales with runtime.",
            "Faster jobs meet **SLAs** and reduce failure windows.",
            "Interviewers expect a **structured approach**, not random config changes.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: a seven-step checklist, in order",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1 Read less", md: "Parquet/Delta, partition pruning, column pruning, predicate pushdown. Avoid CSV/JSON for intermediate data.", tone: "result" },
            { title: "2 Shuffle less", md: "Filter early, **aggregate before joining**, broadcast small tables, avoid unneeded `distinct`, `orderBy`, `repartition`." },
            { title: "3 Balance work", md: "Detect skew (**one task far slower** in the Stage tab); AQE skew join or salting.", tone: "warning" },
            { title: "4 Size partitions", md: "**100-200 MB**; AQE coalescing; fix small files on write." },
            { title: "5 Stay in the JVM", md: "Built-ins over Python UDFs; if a UDF is needed, a **vectorised pandas UDF** (Arrow)." },
            { title: "6 Use memory wisely", md: "Cache only reused data; enough **memory overhead** for Python." },
            { title: "7 Right-size resources", md: "**4-5 cores** per executor; enough executors to cover partitions." },
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "AQE (on by default since 3.2)", md: "At runtime: **coalesce** shuffle partitions, **convert** sort-merge to broadcast joins, **split** skewed join partitions.", tone: "advanced" },
            { term: "Dynamic partition pruning (Spark 3)", md: "Prunes **fact-table** partitions using a filter on a **joined dimension**.", tone: "advanced" },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: configs, built-ins and pandas UDFs",
      kicker: "3",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from pyspark.sql import functions as F\nfrom pyspark.sql.functions import pandas_udf\nimport pandas as pd\n\nconf = {\n    \"spark.sql.adaptive.enabled\": \"true\",\n    \"spark.sql.adaptive.coalescePartitions.enabled\": \"true\",\n    \"spark.sql.adaptive.skewJoin.enabled\": \"true\",\n    \"spark.sql.autoBroadcastJoinThreshold\": str(50 * 1024 * 1024),\n    \"spark.sql.shuffle.partitions\": \"1000\",\n    \"spark.sql.execution.arrow.pyspark.enabled\": \"true\",\n    \"spark.serializer\": \"org.apache.spark.serializer.KryoSerializer\",   # helps RDD workloads\n}\nfor k, v in conf.items():\n    spark.conf.set(k, v)\n\n# Slow: row-at-a-time Python UDF\n# to_eur = F.udf(lambda x: x * 0.92, \"double\")\n\n# Better: built-in expression\ndf = df.withColumn(\"amount_eur\", F.col(\"amount\") * 0.92)\n\n# If Python is required: vectorised pandas UDF\n@pandas_udf(\"double\")\ndef score(amount: pd.Series) -> pd.Series:\n    return (amount.clip(upper=1000) / 1000).round(3)\n\ndf = df.withColumn(\"score\", score(\"amount\"))\n\ndf.explain(\"formatted\")",
          caption: "The printed syntax block. Not run here (no PySpark in this environment).",
          annotations: [
            { line: 6, note: "AQE and its two runtime fixes: coalescing, skew join.", tone: "advanced" },
            { line: 9, note: "Broadcast tables up to **50 MB**." },
            { line: 10, note: "A generous **initial** count; AQE coalesces it down." },
            { line: 11, note: "Arrow for pandas conversions and pandas UDFs." },
            { line: 18, note: "Row-at-a-time Python UDF: **slow**.", tone: "warning" },
            { line: 21, note: "Built-in expression: stays in the JVM.", tone: "result" },
            { line: 24, note: "Vectorised: a whole `pd.Series` per call." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Built-ins beat pandas UDFs beat Python UDFs",
            desc: "A built-in expression runs in the JVM with code generation. A pandas UDF ships batches of rows to Python through Arrow. A row Python UDF serialises every row from the JVM to a Python process and back, and Catalyst cannot optimise inside it.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "bi", label: "built-in function", sub: "JVM + codegen", tone: "result" },
              { id: "pu", label: "pandas UDF", sub: "Arrow batches", tone: "definition" },
              { id: "ru", label: "row Python UDF", sub: "row by row to Python", tone: "warning" },
            ],
            edges: [
              { from: "bi", to: "pu", label: "if Python is needed" },
              { from: "pu", to: "ru", label: "last resort" },
            ],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: detect skew, then salt the aggregation",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "Detecting skew from per-key row counts, as you would with `df.groupBy(\"key\").count().orderBy(F.desc(\"count\"))`:" },
        {
          type: "code", lang: "python",
          code: "import pandas as pd\n\nkeys = [\"u1\"] * 9000 + [f\"u{i}\" for i in range(2, 1002)]\ncounts = pd.Series(keys).value_counts()\nmedian = counts.median()\nprint(counts.head(3).to_dict())\nprint(\"max / median:\", counts.max() / median)\nprint(\"skewed:\", (counts > 5 * median).sum(), \"key(s)\")",
          caption: "As printed. Run here, it prints `{'u1': 9000, 'u673': 1, 'u660': 1}`, `max / median: 9000.0` and `skewed: 1 key(s)`. Which count-1 keys follow `u1` is a tie order chosen by pandas.",
          annotations: [
            { line: 3, note: "`u1` has 9,000 rows; 1,000 other users have 1 each." },
            { line: 5, note: "Median = 1 row per key." },
            { line: 8, note: "Same **5 x median** factor as AQE's skew test (AQE also needs the partition to exceed 256 MB).", tone: "warning" },
          ],
        },
        { type: "prose", md: "**Two-stage salted aggregation**, the standard fix for a skewed `groupBy`:" },
        {
          type: "code", lang: "python",
          code: "import numpy as np\nimport pandas as pd\n\nrng = np.random.default_rng(0)\ndf = pd.DataFrame({\"key\": [\"hot\"] * 1000 + [\"cold\"] * 10, \"v\": 1})\ndf[\"salt\"] = rng.integers(0, 8, len(df))\nstage1 = df.groupby([\"key\", \"salt\"], as_index=False)[\"v\"].sum()   # spread hot key over 8 tasks\nstage2 = stage1.groupby(\"key\")[\"v\"].sum()                          # combine\nprint(stage1.groupby(\"key\").size().to_dict())\nprint(stage2.to_dict())",
          caption: "As printed. Run here, it prints `{'cold': 6, 'hot': 8}` and `{'cold': 10, 'hot': 1000}`.",
          annotations: [
            { line: 6, note: "Random salt 0..7 per row (seeded, so repeatable)." },
            { line: 7, note: "Stage 1: group by key **and** salt: the hot key becomes 8 groups.", tone: "definition" },
            { line: 8, note: "Stage 2: combine the partial sums per key.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Two-stage aggregation of a hot key",
            desc: "1,000 rows of key hot and 10 rows of key cold get a random salt 0 to 7. Stage 1 groups by key and salt: hot becomes 8 partial groups, cold 6 (only 6 salt values happened to be drawn for its 10 rows). Stage 2 sums the partials per key: hot = 1000, cold = 10. Values from running the printed code here.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "in", label: "1,010 rows", sub: "hot 1000, cold 10", shape: "doc" },
              { id: "salt", label: "add salt 0..7" },
              { id: "s1", label: "stage 1: key + salt", sub: "hot: 8 groups, cold: 6", tone: "definition" },
              { id: "s2", label: "stage 2: key", sub: "hot 1000, cold 10", tone: "result" },
            ],
            edges: [
              { from: "in", to: "salt" },
              { from: "salt", to: "s1", label: "spreads hot key" },
              { from: "s1", to: "s2", label: "combine partials" },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the tuning loop",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Measure, fix one thing, measure again",
            desc: "Start in the Spark UI (jobs, stages, SQL tab) and find the slowest stage. Large input: prune and use Parquet. Large shuffle: broadcast, filter early. One slow task: AQE skew join or salting. Spill or out-of-memory: more partitions or memory. After each fix, go back to the Spark UI.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "ui", label: "Spark UI", sub: "jobs, stages, SQL tab", tone: "definition" },
              { id: "find", label: "find slowest stage", shape: "diamond" },
              { id: "io", label: "large input", sub: "prune, use Parquet" },
              { id: "shuffle", label: "large shuffle", sub: "broadcast, filter early" },
              { id: "skew", label: "one slow task", sub: "AQE skew or salting", tone: "warning" },
              { id: "spill", label: "spill or OOM", sub: "more partitions/memory", tone: "warning" },
            ],
            edges: [
              { from: "ui", to: "find" },
              { from: "find", to: "io" },
              { from: "find", to: "shuffle" },
              { from: "find", to: "skew" },
              { from: "find", to: "spill" },
              { from: "io", to: "ui", style: "dashed" },
              { from: "shuffle", to: "ui", style: "dashed" },
              { from: "skew", to: "ui", style: "dashed" },
              { from: "spill", to: "ui", style: "dashed" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges; dashed edges return to the UI to measure again.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a 3-hour nightly job",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "comparison",
          title: "Symptom and fix",
          rowHeader: "Found in the SQL tab",
          columns: [{ title: "Fix", tone: "result" }],
          rows: [
            { label: "Sort-merge join: 2 TB fact x 30 MB dimension (above the 10 MB default)", cells: ["Broadcast the dimension"] },
            { label: "One task ran for 2 hours", cells: ["Enable AQE skew join"] },
            { label: "A Python UDF", cells: ["`F.regexp_extract`"] },
            { label: "40,000 small output files", cells: ["Write with `repartition(\"dt\")`"] },
          ],
          note: "Runtime: **3 hours to 25 minutes**. Figures as printed in the note's scenario; not re-run here.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and best practices",
      kicker: "7",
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
                "Tuning configs **before reading the Spark UI**.",
                "Raising executor memory to **hide skew**.",
                "Python UDFs for simple logic.",
                "Caching everything.",
                "Disabling AQE, or **200 shuffle partitions** on huge jobs.",
                "Writing thousands of **tiny files**.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Columnar formats, pruning and pushdown **first**.",
                "Broadcast small dimensions; aggregate before joins.",
                "Keep AQE on; a generous initial shuffle partition count.",
                "Check for skew with `groupBy(key).count()`.",
                "Built-ins, then pandas UDFs, row UDFs last.",
                "Compact output files to **128 MB-1 GB**.",
              ],
            }],
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: ["Exercises", "Interview questions", "How would you approach a slow Spark job?", "What is AQE?", "What are Catalyst and Tungsten?", "How do you handle data skew?", "Why avoid many small files?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "One task 40 min, median 20 s: cause and fix?", md: "**Skew** on the shuffle key. AQE skew join for joins, or salting / two-stage aggregation; check for NULL or default keys.", tone: "warning" },
            { title: "Why is a Python UDF slow?", md: "Rows are **serialised JVM to Python and back**, and Catalyst cannot optimise inside it. Built-ins run in the JVM with codegen." },
            { title: "AQE's three runtime optimisations?", md: "Coalesce shuffle partitions, switch join strategy (e.g. to broadcast), split skewed join partitions." },
            { title: "How would you approach a slow job?", md: "Spark UI: slowest stages; input size, shuffle size, spill, task-time distribution. Then prune reads, cut shuffles, fix skew, resize partitions or replace UDFs." },
            { title: "Catalyst and Tungsten?", md: "**Catalyst**: optimiser that rewrites logical plans and picks physical plans. **Tungsten**: execution layer, binary memory management, whole-stage codegen." },
            { title: "How do you handle data skew?", md: "AQE skew join, broadcast the small side, salt hot keys, two-stage aggregation, or process hot keys separately. Filter out NULL keys if not needed." },
            { title: "Why avoid many small files?", md: "Each file adds **open and listing overhead** and metadata load; tasks become tiny and scheduling dominates." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Read less, shuffle less, balance work.",
    "Broadcast small tables; threshold 10 MB by default.",
    "AQE: coalesce, broadcast switch, skew split.",
    "Built-ins beat pandas UDFs beat Python UDFs.",
    "Skew: AQE, salting, two-stage aggregation.",
    "Measure in the Spark UI before and after each change.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart of the tuning loop; redrawn natively in section 5 with the same nodes and edges." }],
});
