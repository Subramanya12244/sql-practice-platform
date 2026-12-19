import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-joins.md (/notes/spark-joins). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-joins",
  sourceHash: "4b73824a596d",
  title: "Spark joins: types, strategies, broadcast and skew",
  summary: "Spark's logical join types and the physical strategies behind them (broadcast hash, shuffle hash, sort-merge, nested loop), how Catalyst and AQE choose between them, which side can be broadcast, and how to handle skew with AQE or salting.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD5", notes: ["Content: passed. Read in full against spark-joins.md. Join types and the 4 strategy families, autoBroadcastJoinThreshold 10 MB, Exchange hashpartitioning with shuffle.partitions 200, AQE runtime broadcast and skew split (skewedPartitionFactor 5 and 256 MB threshold), preserved-side broadcast rule and the 2 exercises on it, salting, practical scenario, interview answers: all match source and Spark 3.5/4.x. 3 printed code blocks verbatim; both Mermaid diagrams redrawn with same nodes/edges; annotation lines checked. pandas block re-run (inner 3, left 5, semi [Ann, Cy], anti [Bo, Di]) as captioned. PySpark blocks labelled not run.","Visual: passed (text evidence only). DOM scan clean (5 SVGs, none empty/clipped); static clean; PDF 10 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: same logic, very different cost",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Where the time goes", md: "Joins are where most Spark jobs spend their time. The **logic** is the same as SQL joins; the **physical strategy** decides whether **terabytes move** across the network or only a **small table is copied**." },
        {
          type: "glossary",
          items: [
            { term: "Broadcast pays off", md: "A broadcast join can turn a **30-minute** job into a **2-minute** job.", tone: "result" },
            { term: "Skew hurts", md: "Skewed keys make **one task run for hours** while others finish in seconds.", tone: "warning" },
            { term: "You can see it", md: "The chosen join shows in `explain()` and the **SQL tab** of the Spark UI." },
          ],
        },
      ],
    },
    {
      id: "definition",
      heading: "Definition: join types and join strategies",
      kicker: "2",
      layout: "wide",
      covers: ["Definition"],
      blocks: [
        { type: "prose", md: "Join **types** (logical): `inner`, `left`/`left_outer`, `right`, `full`/`outer`, `left_semi`, `left_anti`, `cross`." },
        {
          type: "comparison",
          title: "Join strategies (physical, for equi-joins)",
          rowHeader: "Strategy",
          columns: [{ title: "Shuffle?" }, { title: "How it joins" }, { title: "When", tone: "result" }],
          rows: [
            { label: "Broadcast hash (BHJ)", cells: ["Large side **not** shuffled", "Small side collected and broadcast to every executor", "A side is under the threshold (10 MB), or hinted"], verdict: "good" },
            { label: "Shuffle hash (SHJ)", cells: ["Both sides, by key", "Hash table per partition from the smaller side", "Hinted or chosen by the planner"] },
            { label: "Sort-merge (SMJ)", cells: ["Both sides, by key", "Sort both sides, then merge; can spill to disk", "**Default** for large-to-large joins"] },
            { label: "Broadcast nested loop, cartesian", cells: ["Varies", "Compares rows pairwise", "Non-equi or cross joins: **expensive**"], verdict: "bad" },
          ],
          note: "The broadcast threshold is `spark.sql.autoBroadcastJoinThreshold`, default 10 MB.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: plan, then let AQE correct",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How Spark picks an equi-join strategy",
            desc: "Catalyst estimates the size of each side. If one side fits the broadcast threshold, it plans a broadcast hash join. Otherwise it plans a sort-merge join with an Exchange hashpartitioning(key, N) on both sides, N = spark.sql.shuffle.partitions (default 200). With AQE, on by default, the shuffle stages run first and Spark learns the real sizes: it can switch the sort-merge join to a broadcast join if one side turned out small, and split skewed partitions.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "est", label: "Catalyst estimates sizes", tone: "definition" },
              { id: "fits", label: "a side under threshold?", shape: "diamond" },
              { id: "bhj", label: "broadcast hash join", tone: "result" },
              { id: "smj", label: "sort-merge join", sub: "Exchange on both sides" },
              { id: "aqe", label: "AQE: real sizes known", sub: "after shuffle stages", tone: "advanced" },
              { id: "skew", label: "split skewed partitions", sub: "skewJoin.enabled" },
            ],
            edges: [
              { from: "est", to: "fits" },
              { from: "fits", to: "bhj", label: "yes" },
              { from: "fits", to: "smj", label: "no" },
              { from: "smj", to: "aqe" },
              { from: "aqe", to: "bhj", label: "side turned out small", style: "dashed" },
              { from: "aqe", to: "skew", label: "skewed partition" },
            ],
            caption: "N in `Exchange hashpartitioning(key, N)` is `spark.sql.shuffle.partitions` (default **200**).",
          },
        },
        {
          type: "glossary",
          items: [
            { term: "AQE runtime broadcast", md: "Uses `spark.sql.adaptive.autoBroadcastJoinThreshold`." },
            { term: "Skewed partition", md: "Larger than `skewedPartitionFactor` (default **5**) x the median **and** larger than `skewedPartitionThresholdInBytes` (default **256 MB**).", tone: "warning" },
            { term: "Outer joins", md: "The **preserved** side cannot be broadcast: in a `left` join only the **right** side can be.", tone: "definition" },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: types, hints, thresholds, salting",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from pyspark.sql import functions as F\n\n# Join types\norders.join(customers, on=\"customer_id\", how=\"inner\")\norders.join(customers, on=\"customer_id\", how=\"left\")\ncustomers.join(orders, on=\"customer_id\", how=\"left_anti\")   # customers with no orders\ncustomers.join(orders, on=\"customer_id\", how=\"left_semi\")   # customers with orders, no order columns\n\n# Different column names\norders.join(customers, orders.cust_id == customers.id, \"inner\")\n\n# Force a broadcast\norders.join(F.broadcast(countries), \"country_code\")\n\n# Hints: broadcast, merge, shuffle_hash, shuffle_replicate_nl\norders.join(customers.hint(\"shuffle_hash\"), \"customer_id\")\n\nspark.conf.set(\"spark.sql.autoBroadcastJoinThreshold\", 50 * 1024 * 1024)  # 50 MB\nspark.conf.set(\"spark.sql.adaptive.skewJoin.enabled\", \"true\")",
          caption: "The printed syntax block. Not run here (no PySpark in this environment).",
          annotations: [
            { line: 4, note: "`on=` a shared column name: no duplicate key column." },
            { line: 6, note: "`left_anti`: like **NOT EXISTS**." },
            { line: 7, note: "`left_semi`: like **EXISTS**; left columns only." },
            { line: 10, note: "Expression join: both key columns are kept." },
            { line: 13, note: "`F.broadcast` forces a BHJ.", tone: "result" },
            { line: 16, note: "Hint a strategy: here shuffle hash." },
            { line: 18, note: "Raise the threshold **carefully**." },
          ],
        },
        { type: "prose", md: "**Manual salting**, for skew AQE cannot fix (for example a skewed aggregation, or older Spark):" },
        {
          type: "code", lang: "python",
          code: "N = 16\norders_salted = orders.withColumn(\"salt\", (F.rand() * N).cast(\"int\"))\ncustomers_salted = customers.crossJoin(spark.range(N).withColumnRenamed(\"id\", \"salt\"))\njoined = orders_salted.join(customers_salted, [\"customer_id\", \"salt\"]).drop(\"salt\")",
          caption: "As printed. Not run here.",
          annotations: [
            { line: 2, note: "Big side: random salt 0..15 per row spreads a hot key over 16 keys." },
            { line: 3, note: "Small side: **copied 16 times**, once per salt value.", tone: "warning" },
            { line: 4, note: "Join on key + salt, then drop the salt.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Salting splits one hot key",
            desc: "One hot customer_id lands in one partition and one long task. After salting, rows with that key carry salt values 0 to 15, so they spread over up to 16 partitions; the customers side is replicated once per salt so every salted row still finds its match.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "hot", label: "hot key k", sub: "one huge task", tone: "warning" },
              { id: "salt", label: "add salt 0..15", sub: "rand() * N" },
              { id: "k0", label: "(k, 0)", sub: "small task" },
              { id: "kmid", label: "...", sub: "small tasks" },
              { id: "k15", label: "(k, 15)", sub: "small task" },
            ],
            edges: [
              { from: "hot", to: "salt" },
              { from: "salt", to: "k0" },
              { from: "salt", to: "kmid" },
              { from: "salt", to: "k15" },
            ],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: semi and anti joins, shown in pandas",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import pandas as pd\n\ncustomers = pd.DataFrame({\"customer_id\": [1, 2, 3, 4], \"name\": [\"Ann\", \"Bo\", \"Cy\", \"Di\"]})\norders = pd.DataFrame({\"order_id\": [10, 11, 12], \"customer_id\": [1, 1, 3]})\n\ninner = customers.merge(orders, on=\"customer_id\", how=\"inner\")\nleft = customers.merge(orders, on=\"customer_id\", how=\"left\")\nsemi = customers[customers[\"customer_id\"].isin(orders[\"customer_id\"])]\nanti = customers[~customers[\"customer_id\"].isin(orders[\"customer_id\"])]\n\nprint(\"inner rows:\", len(inner), \"left rows:\", len(left))\nprint(\"left_semi:\", semi[\"name\"].tolist())\nprint(\"left_anti:\", anti[\"name\"].tolist())",
          caption: "As printed: what Spark's `left_semi` and `left_anti` return, in pandas. Run here, it prints `inner rows: 3 left rows: 5`, `left_semi: ['Ann', 'Cy']`, `left_anti: ['Bo', 'Di']`.",
          annotations: [
            { line: 6, note: "Ann has 2 orders: inner **duplicates** her row." },
            { line: 7, note: "Left keeps Bo and Di with no order: 3 + 2 = 5 rows." },
            { line: 8, note: "Semi: customers **with** a match, each once.", tone: "result" },
            { line: 9, note: "Anti: customers **without** a match.", tone: "warning" },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customer_id", "name"], rows: [[1, "Ann"], [2, "Bo"], [3, "Cy"], [4, "Di"]], caption: "customers" },
            { type: "table", columns: ["order_id", "customer_id"], rows: [[10, 1], [11, 1], [12, 3]], caption: "orders" },
          ],
          op: "left_semi | left_anti on customer_id",
          opLang: "text",
          output: { type: "table", columns: ["join", "names returned"], rows: [["left_semi", "Ann, Cy"], ["left_anti", "Bo, Di"]], tone: "result" },
          caption: "Executed with pandas. Ann appears **once** in the semi join even though she has two orders.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: broadcast hash join vs sort-merge join",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Broadcast hash join: small table travels",
            desc: "The small table (countries) goes to the driver, which collects and broadcasts it. Executor 1 and executor 2 each build a hash table from it and probe it with their own partitions of the big table (orders), which is not shuffled.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "small", label: "small table", sub: "countries", shape: "db", tone: "definition" },
              { id: "driver", label: "driver", sub: "collects, broadcasts" },
              { id: "e1", label: "executor 1", sub: "hash table + big parts" },
              { id: "e2", label: "executor 2", sub: "hash table + big parts" },
              { id: "big", label: "big table", sub: "orders, not shuffled", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "small", to: "driver" },
              { from: "driver", to: "e1" },
              { from: "driver", to: "e2" },
              { from: "big", to: "e1" },
              { from: "big", to: "e2" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Sort-merge join: both sides shuffle",
            desc: "The orders stage and the customers stage each go through an exchange by customer_id, so equal keys land in the same partition numbers. Then both sides are sorted and merged per partition.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "orders stage" },
              { id: "b", label: "customers stage" },
              { id: "xa", label: "Exchange", sub: "by customer_id", tone: "warning" },
              { id: "xb", label: "Exchange", sub: "by customer_id", tone: "warning" },
              { id: "smj", label: "sort both, merge", sub: "per partition", tone: "result" },
            ],
            edges: [
              { from: "a", to: "xa" },
              { from: "b", to: "xb" },
              { from: "xa", to: "smj" },
              { from: "xb", to: "smj" },
            ],
            caption: "Both printed Mermaid diagrams, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a missing statistic and a bot user",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: { title: "Before: 25 minutes", tone: "warning", blocks: [{ type: "prose", md: "**2 billion clicks** joined to a **3 MB** product table ran as a **sort-merge join**: statistics were missing, so Spark could not estimate the product table's size." }] },
          right: { title: "After: 4 minutes", tone: "result", blocks: [{ type: "prose", md: "`F.broadcast(products)` removed the **shuffle of the clicks** table." }] },
          verdict: "A second join on `user_id` had one **bot user with 40% of the rows**; enabling **AQE skew join** split that partition into many tasks.",
        },
        { type: "margin", md: "Timings as printed in the note's scenario; not re-run here." },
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
                "Broadcasting a table that is **too large**: driver or executor OOM.",
                "Join keys of **different types** (string vs int): casts, broken broadcast estimates.",
                "**Duplicate keys** on both sides: row explosion (many-to-many).",
                "**Ambiguous columns** after an expression join: use `on=\"col\"` or aliases.",
                "**NULL keys** never match, and many NULLs on one side can create a skewed partition.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Filter and select columns **before** joining.",
                "Broadcast dimension tables; raise the threshold carefully (e.g. 50-100 MB).",
                "Keep **AQE and skew join** enabled.",
                "**Bucket or pre-partition** large tables joined repeatedly on the same key.",
                "Check `explain()` for `BroadcastHashJoin` vs `SortMergeJoin`.",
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
      covers: ["Exercises", "Interview questions", "What join strategies does Spark have?", "When does Spark use a broadcast join?", "How do you handle a skewed join?", "What is the difference between left_semi and inner join?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "5 MB table joined to 1 TB, default settings?", md: "**Broadcast hash join**: 5 MB is below the 10 MB threshold (if the size estimate is accurate)." },
            { title: "`big.join(small, \"k\", \"left\")` vs `small.join(big, \"k\", \"left\")`: which side can be broadcast?", md: "Only the **right** side of a left outer join. First case: `small` can be broadcast. Second: only `big` could be, so Spark **will not broadcast `small`**." },
            { title: "Customers with no orders in PySpark?", md: "`customers.join(orders, \"customer_id\", \"left_anti\")`." },
            { title: "Which join strategies exist?", md: "Broadcast hash, shuffle hash, sort-merge, broadcast nested loop, cartesian. Sort-merge is the default for large equi-joins." },
            { title: "When is a broadcast join used?", md: "Estimated size under the threshold (10 MB default), a `broadcast()` hint, or **AQE** seeing at runtime that a side is small." },
            { title: "How do you handle a skewed join?", md: "**AQE skew join** splits large partitions. Otherwise **salt** the key, broadcast the small side, or handle hot keys separately and union the results." },
          ],
        },
        {
          type: "comparison",
          title: "left_semi vs inner",
          columns: [{ title: "left_semi" }, { title: "inner" }],
          rows: [
            { label: "Columns", cells: ["Left side only", "Both sides"] },
            { label: "Left row with 2 matches", cells: ["Returned **once**", "Returned **twice**"] },
            { label: "SQL analogue", cells: ["EXISTS", "JOIN"] },
          ],
          note: "And `left_anti` is NOT EXISTS.",
        },
      ],
    },
  ],
  takeaways: [
    "Strategies: broadcast hash, shuffle hash, sort-merge, nested loop.",
    "Default broadcast threshold: 10 MB.",
    "Sort-merge join shuffles both sides to `spark.sql.shuffle.partitions` partitions.",
    "AQE: runtime switch to broadcast, skew splitting.",
    "`left_anti` = NOT EXISTS; `left_semi` = EXISTS.",
    "Salting spreads hot keys across partitions.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    { index: 3, reason: "Mermaid flowchart of the broadcast hash join; redrawn natively in section 6 with the same nodes and edges." },
    { index: 4, reason: "Mermaid flowchart of the sort-merge join; redrawn natively in section 6 with the same nodes and edges." },
  ],
});
