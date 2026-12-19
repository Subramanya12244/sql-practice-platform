import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-dataframes.md (/notes/spark-dataframes). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:spark-dataframes",
  sourceHash: "a3368b0ec572",
  title: "Spark DataFrames: distributed, typed, lazy tables",
  summary: "What a Spark DataFrame is (a distributed, immutable table with a schema), how its methods build a plan that Catalyst optimises and Tungsten executes, how to define schemas and pipelines, and how it differs from pandas, RDDs and Datasets.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD5", notes: ["Content: passed. Read in full against spark-dataframes.md: definition (StructType, Dataset[Row], Catalyst), why (JVM execution, pushdown/pruning/join selection, Tungsten), how it works (immutable steps, schema without a job), practical, 3 exercises, 4 interview answers all present and correct. 3 of 4 printed code blocks verbatim (Mermaid redrawn with same nodes/edges); annotation lines checked. pandas block re-run with .venv-daily: o1 DE high / o2 FR low / o4 US high, matching the transform block. PySpark blocks labelled not run.","Visual: passed (text evidence only). DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded; PDF 8 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: looks like pandas, runs like a cluster",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "DataFrame", md: "A **distributed** collection of rows organised into **named columns** with a **schema** (`StructType`). In Scala it is `Dataset[Row]`. Operations build a **logical plan** that the **Catalyst** optimiser compiles into an efficient physical plan." },
        {
          type: "comparison",
          title: "pandas DataFrame vs Spark DataFrame",
          columns: [{ title: "pandas" }, { title: "Spark", tone: "definition" }],
          rows: [
            { label: "Shape", cells: ["Named, typed columns", "Named, typed columns"] },
            { label: "Where the data lives", cells: ["One machine's memory", "**Distributed** across executors"] },
            { label: "When work runs", cells: ["Immediately", "**Lazily**, at an action"] },
            { label: "Role", cells: ["Single-machine analysis", "The **main API** for PySpark work"] },
          ],
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: one optimiser for every language",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "Same speed from Python, SQL, Scala", md: "The plan executes **in the JVM**, whichever language built it.", tone: "result" },
            { term: "Catalyst", md: "Applies **predicate pushdown**, **column pruning** and **join selection** automatically.", tone: "definition" },
            { term: "Tungsten", md: "Stores rows in a **compact binary format** and **generates code for whole stages**.", tone: "advanced" },
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: every method returns a new DataFrame",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Immutable steps grow one plan",
            desc: "Reading only defines a source; nothing is loaded. select, filter and withColumn each return a new immutable DataFrame whose plan is one step bigger; the earlier DataFrame is unchanged. Only an action makes Spark load data and run the plan.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "read", label: "spark.read...", sub: "defines a source", shape: "doc" },
              { id: "sel", label: "df2 = select(...)", sub: "new DataFrame" },
              { id: "fil", label: "df3 = filter(...)", sub: "new DataFrame" },
              { id: "wc", label: "df4 = withColumn(...)", sub: "new DataFrame" },
              { id: "act", label: "action", sub: "now data is loaded", tone: "result" },
            ],
            edges: [
              { from: "read", to: "sel", label: "plan + 1 step" },
              { from: "sel", to: "fil", label: "plan + 1 step" },
              { from: "fil", to: "wc", label: "plan + 1 step" },
              { from: "wc", to: "act", label: "runs the plan" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Describe without a job", md: "`df.schema`, `df.printSchema()` and `df.dtypes` run **no job**, unless schema inference must read data." },
            { term: "Referencing a column", md: "`F.col(\"x\")`, `df[\"x\"]` or `df.x`." },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: schema, read, create, transform, write",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from pyspark.sql import SparkSession, functions as F\nfrom pyspark.sql.types import StructType, StructField, StringType, DoubleType, DateType\n\nspark = SparkSession.builder.appName(\"df\").getOrCreate()\n\nschema = StructType([\n    StructField(\"order_id\", StringType(), False),\n    StructField(\"country\", StringType(), True),\n    StructField(\"amount\", DoubleType(), True),\n    StructField(\"order_date\", DateType(), True),\n])\n\norders = spark.read.csv(\"/data/orders.csv\", header=True, schema=schema)\norders.printSchema()\n\nsmall = spark.createDataFrame(\n    [(\"o1\", \"DE\", 120.0), (\"o2\", \"FR\", 80.0)],\n    [\"order_id\", \"country\", \"amount\"],\n)\n\n(orders.select(\"order_id\", \"country\", \"amount\")\n       .filter(F.col(\"amount\") > 100)\n       .withColumn(\"amount_eur\", F.round(F.col(\"amount\") * 0.92, 2))\n       .write.mode(\"overwrite\").partitionBy(\"country\").parquet(\"/out/orders\"))",
          caption: "The printed syntax block. It needs a Spark session, so it is not run here (no PySpark in this environment).",
          annotations: [
            { line: 4, note: "Entry point: one `SparkSession` per application." },
            { line: 6, note: "Explicit schema: column name, type, **nullable**.", tone: "definition" },
            { line: 7, note: "`False`: `order_id` may not be null." },
            { line: 13, note: "Read with the schema: **no inference pass**." },
            { line: 14, note: "Describes the columns; runs no job." },
            { line: 16, note: "A small DataFrame from local rows and column names." },
            { line: 21, note: "Select only the needed columns **early**." },
            { line: 23, note: "Built-in functions: run in the JVM, no Python per row.", tone: "result" },
            { line: 24, note: "`write` is the action: Parquet, one folder per country." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: a PySpark pipeline and its pandas equivalent",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "PySpark (not run here)",
            blocks: [{
              type: "code", lang: "python",
              code: "result = (\n    orders.filter(F.col(\"amount\") > 50)\n          .withColumn(\"band\", F.when(F.col(\"amount\") >= 100, \"high\").otherwise(\"low\"))\n          .select(\"order_id\", \"country\", \"band\")\n          .orderBy(\"order_id\")\n)\nresult.show()",
              annotations: [
                { line: 2, note: "Keep rows with amount over 50." },
                { line: 3, note: "`F.when(...).otherwise(...)`: a conditional column." },
                { line: 7, note: "`show()` is the action." },
              ],
            }],
          },
          right: {
            title: "pandas (run here)",
            blocks: [{
              type: "code", lang: "python",
              code: "import pandas as pd\n\norders = pd.DataFrame({\n    \"order_id\": [\"o1\", \"o2\", \"o3\", \"o4\"],\n    \"country\": [\"DE\", \"FR\", \"DE\", \"US\"],\n    \"amount\": [120.0, 80.0, 40.0, 300.0],\n})\nresult = orders[orders[\"amount\"] > 50].copy()\nresult[\"band\"] = result[\"amount\"].apply(lambda a: \"high\" if a >= 100 else \"low\")\nprint(result[[\"order_id\", \"country\", \"band\"]].sort_values(\"order_id\").to_string(index=False))",
              annotations: [
                { line: 8, note: "Same filter, as a boolean mask." },
                { line: 9, note: "Same banding, as a Python function per value." },
              ],
            }],
          },
          verdict: "Both pipelines printed in the note. The pandas one runs eagerly on one machine; the PySpark one builds a plan that runs on executors when `show()` is called.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "country", "amount"], rows: [["o1", "DE", 120.0], ["o2", "FR", 80.0], ["o3", "DE", 40.0], ["o4", "US", 300.0]], caption: "orders (pandas sample)" }],
          op: "amount > 50, band = high if amount >= 100 else low",
          opLang: "text",
          output: { type: "table", columns: ["order_id", "country", "band"], rows: [["o1", "DE", "high"], ["o2", "FR", "low"], ["o4", "US", "high"]], tone: "result" },
          caption: "Output of the pandas version, executed here with Python and pandas. `o3` (amount 40) is filtered out.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: from Python code to executor tasks",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "DataFrame code to running tasks",
            desc: "DataFrame code written in Python becomes a logical plan. The Catalyst optimiser turns it into a physical plan. Tungsten generates code, and executors run the tasks.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "code", label: "DataFrame code", sub: "in Python", shape: "doc" },
              { id: "logical", label: "logical plan" },
              { id: "catalyst", label: "Catalyst optimiser", tone: "definition" },
              { id: "physical", label: "physical plan" },
              { id: "tungsten", label: "Tungsten", sub: "code generation", tone: "advanced" },
              { id: "exec", label: "executors run tasks", tone: "result" },
            ],
            edges: [
              { from: "code", to: "logical" },
              { from: "logical", to: "catalyst" },
              { from: "catalyst", to: "physical" },
              { from: "physical", to: "tungsten" },
              { from: "tungsten", to: "exec" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: ingest daily CSV exports",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Read with an explicit schema", md: "Avoids the **extra pass** of `inferSchema` and wrong types." },
            { title: "Cast and clean columns" },
            { title: "Deduplicate", md: "`dropDuplicates([\"order_id\"])`." },
            { title: "Write Parquet partitioned by `order_date`", md: "Downstream jobs read **only the needed dates and columns**.", tone: "result" },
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
                "Treating Spark DataFrames like pandas: `df[\"x\"] = ...` does not work.",
                "**Python UDFs** where a built-in function exists.",
                "`inferSchema` on **large CSV** files.",
                "`withColumn` in a **long loop**: huge plans. Use one `select` or `withColumns`.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "Built-in functions from `pyspark.sql.functions`.",
                "Select only needed columns **early**: Parquet reads fewer bytes.",
                "**Parquet or Delta**, not CSV, for intermediate data.",
                "`df.explain(\"formatted\")` to see the plan.",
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
      covers: ["Exercises", "Interview questions", "What is a DataFrame in Spark?", "Why are DataFrames faster than RDDs?", "What is the difference between a DataFrame and a Dataset?", "How do you inspect the plan?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Does `df.withColumn(\"x\", F.lit(1))` change `df`?", md: "**No.** DataFrames are immutable; it returns a new DataFrame." },
            { title: "Why a schema instead of `inferSchema=True`?", md: "Inference needs an **extra pass** and can guess wrong types. An explicit schema is faster and stable." },
            { title: "Does a DataFrame filter run Python per row?", md: "**No.** Built-in column expressions run in the JVM. Only **Python UDFs** run Python per row (per batch for pandas UDFs)." },
            { title: "What is a DataFrame in Spark?", md: "A distributed, **immutable** table with a schema; operations build a logical plan that Catalyst optimises before execution." },
            { title: "How do you inspect the plan?", md: "`df.explain()` or `df.explain(\"formatted\")`; `explain(True)` shows the **parsed, analysed, optimised and physical** plans." },
          ],
        },
        {
          type: "comparison",
          title: "Why DataFrames are faster than RDDs",
          columns: [{ title: "DataFrame", tone: "result" }, { title: "RDD" }],
          rows: [
            { label: "Optimiser", cells: ["Catalyst can optimise **structured** operations", "Lambdas are **opaque** to Spark"] },
            { label: "Execution", cells: ["Tungsten: compact binary storage, whole-stage code generation", "In Python, data is **serialised per row**"] },
          ],
          note: "DataFrame vs Dataset: a **Dataset** is a typed API in Scala and Java; a DataFrame is `Dataset[Row]`. Python has only DataFrames.",
        },
      ],
    },
  ],
  takeaways: [
    "DataFrame = distributed table with a schema, immutable, lazy.",
    "Catalyst optimises; Tungsten executes efficiently.",
    "Prefer built-in functions to Python UDFs.",
    "Give explicit schemas for CSV/JSON.",
    "Write columnar formats, partitioned where useful.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
