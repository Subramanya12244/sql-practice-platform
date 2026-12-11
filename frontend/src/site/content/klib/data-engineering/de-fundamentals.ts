import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): gap note (A_CONTENT_AUDIT §2: "Fundamentals" had 0 hits). Entry point to the DE track. */
export default defineConceptNote({
  version: 1,
  id: "de-fundamentals",
  subject: "data-engineering",
  category: "Foundations",
  title: "What data engineering is: lifecycle, roles and the modern data stack",
  difficulty: "Beginner",
  summary: "Data engineering builds and runs the systems that move data from where it is generated to where it is used: ingestion, storage, transformation and serving, held together by orchestration, quality, security and governance.",
  keywords: ["data engineering", "data lifecycle", "data engineer", "analytics engineer", "modern data stack", "data platform", "ingestion", "serving", "pipeline"],
  tags: ["foundations", "data-engineering", "architecture", "careers"],
  estMinutes: 15,
  topics: ["de-data-engineering-fundamentals", "de-data-pipelines", "de-data-ingestion"],
  prerequisites: ["note:intro-to-sql", "note:python-fundamentals"],
  related: ["klib:de-etl-vs-elt", "klib:de-batch-vs-streaming", "klib:de-file-formats", "klib:de-data-observability", "klib:de-data-governance", "note:dwh-architecture"],
  status: "published",
  covers: {
    tags: ["data engineering", "pipeline", "ingestion"],
    learningTopics: ["etl-architecture", "python-etl-pipelines", "dwh-architecture"],
    notes: ["etl-architecture", "elt-architecture", "dwh-architecture"],
  },

  learn: [
    "The stages of the data engineering lifecycle and what each one produces.",
    "The cross-cutting concerns (orchestration, quality, security, governance) that apply to every stage.",
    "How the data engineer's role differs from analytics engineers, analysts, data scientists and ML engineers.",
    "What \"the modern data stack\" refers to and which tool categories it contains.",
  ],
  definition:
    "**Data engineering** is the discipline of designing, building and operating the systems that collect data from source systems, store it, transform it into reliable, well-modelled datasets and serve it to analytics, applications and machine learning. Its product is not one report but **trustworthy, timely data** delivered repeatedly.",
  why:
    "Every dashboard, model and data product depends on data that arrives on time, in the right shape and with known quality. Without engineered pipelines, analysts copy spreadsheets by hand, numbers disagree between teams, and nobody notices when a source silently changes. Data engineering turns those one-off efforts into automated, tested, monitored flows that the rest of the organisation can build on.",
  analogy:
    "A city's water system: sources (reservoirs) feed intake (ingestion), treatment plants (transformation) and storage tanks (warehouses), then the network delivers to taps (serving). Engineers care less about any single glass of water than about pressure, purity and supply never stopping.",
  howItWorks: [
    {
      heading: "The lifecycle",
      blocks: [
        { type: "steps", items: [
          { title: "Generation", md: "Source systems create data: application databases, SaaS tools, event streams, files, APIs, IoT devices. Engineers usually do not own them, so they must understand their schemas and change patterns." },
          { title: "Ingestion", md: "Moving data from sources into the platform: batch extracts, incremental loads with watermarks, change data capture, streaming consumers." },
          { title: "Storage", md: "Where data lives at each step: object storage (data lake), warehouse tables, lakehouse table formats, operational stores. Chosen for cost, access pattern and format." },
          { title: "Transformation", md: "Cleaning, typing, deduplicating, joining and modelling (facts and dimensions) so data answers business questions." },
          { title: "Serving", md: "Delivering data to its users: BI dashboards, reverse ETL into business tools, feature tables for ML, APIs.", tone: "result" },
        ] },
      ],
    },
    {
      heading: "Undercurrents: what applies to every stage",
      blocks: [
        { type: "bullets", items: [
          "**Orchestration**: scheduling and dependency management (Airflow, Dagster, cloud schedulers).",
          "**Data quality and observability**: tests, contracts, freshness and volume monitoring.",
          "**Security and governance**: access control, PII handling, ownership, retention, lineage.",
          "**DataOps and software engineering**: version control, code review, CI, testing, infrastructure as code.",
          "**Data architecture**: choosing patterns (batch vs stream, ETL vs ELT, lake vs warehouse) that fit the requirements.",
        ] },
      ],
    },
    {
      heading: "Roles around the data",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Main output" }, { title: "Typical tools" }],
          rows: [
            { label: "Data engineer", cells: ["Reliable pipelines, platforms and raw-to-clean datasets.", "Python, SQL, Spark, Kafka, Airflow, cloud services."] },
            { label: "Analytics engineer", cells: ["Tested, documented SQL models (staging, marts) and metric definitions.", "SQL, dbt, version control, the warehouse."] },
            { label: "Data analyst", cells: ["Answers, dashboards and recommendations for the business.", "SQL, spreadsheets, BI tools, pandas."] },
            { label: "Data scientist", cells: ["Statistical analyses, experiments and predictive models.", "Python, notebooks, statistics and ML libraries."] },
            { label: "ML engineer", cells: ["Models running in production: training pipelines, serving, monitoring.", "Python, feature stores, model serving, MLOps tooling."] },
          ],
          note: "Titles vary by company; small teams often combine several roles in one person.",
        },
      ],
    },
    {
      heading: "The modern data stack",
      blocks: [
        { type: "prose", md: "\"Modern data stack\" is an industry label for a cloud-based, mostly ELT architecture assembled from specialised tools: **managed ingestion** connectors, a **cloud warehouse or lakehouse**, **SQL transformation** (dbt), **orchestration**, **BI**, plus **observability**, **catalog** and **reverse ETL**. It is a set of categories, not a fixed product list; open-source and cloud-native alternatives fill each slot." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "The data engineering lifecycle and its undercurrents",
        desc: "Source systems feed ingestion, which writes to storage. Transformation reads from and writes back to storage, and serving delivers to BI, ML and applications. Orchestration, quality and observability, and security and governance span all stages.",
        provenance: "conceptual",
        direction: "right",
        groups: [
          { id: "lifecycle", label: "Lifecycle", tone: "definition" },
          { id: "under", label: "Undercurrents (every stage)", tone: "advanced", style: "dashed" },
        ],
        nodes: [
          { id: "gen", label: "Generation", sub: "app DBs, APIs, events, files", shape: "service" },
          { id: "ing", label: "Ingestion", sub: "batch, incremental, CDC, stream", shape: "box", group: "lifecycle" },
          { id: "sto", label: "Storage", sub: "lake, warehouse, lakehouse", shape: "db", group: "lifecycle" },
          { id: "tra", label: "Transformation", sub: "clean, model, test", shape: "box", group: "lifecycle" },
          { id: "ser", label: "Serving", sub: "BI, ML features, reverse ETL", shape: "box", group: "lifecycle", tone: "result" },
          { id: "users", label: "Users", sub: "analysts, apps, models", shape: "actor" },
          { id: "orch", label: "Orchestration", shape: "pill", group: "under" },
          { id: "qual", label: "Quality + observability", shape: "pill", group: "under" },
          { id: "gov", label: "Security + governance", shape: "pill", group: "under" },
        ],
        edges: [
          { from: "gen", to: "ing" },
          { from: "ing", to: "sto", label: "land" },
          { from: "sto", to: "tra", label: "read" },
          { from: "tra", to: "sto", label: "write models", style: "dashed" },
          { from: "sto", to: "ser" },
          { from: "ser", to: "users" },
          { from: "orch", to: "ing", kind: "relates", style: "dotted" },
          { from: "qual", to: "tra", kind: "relates", style: "dotted" },
          { from: "gov", to: "sto", kind: "relates", style: "dotted" },
        ],
        steps: [
          { label: "Data is generated in systems you usually do not own", show: ["gen"] },
          { label: "Ingest it and land it in storage", show: ["ing", "sto"] },
          { label: "Transform it into modelled, tested datasets", show: ["tra"] },
          { label: "Serve it to the people and systems that use it", show: ["ser", "users"] },
          { label: "Orchestration, quality and governance apply everywhere", show: ["orch", "qual", "gov"] },
        ],
      },
    },
  ],
  interactive: [{ widget: "de-airflow-dag", caption: "Run a small pipeline DAG: see tasks wait for upstream dependencies, fail, retry and block what depends on them." }],
  examples: [
    {
      title: "The whole lifecycle in one small stdlib script",
      lang: "python",
      code: String.raw`import csv, io, sqlite3

# 1 Generation: a source system exports orders (here, an in-memory CSV)
source = io.StringIO("order_id,customer,amount,country\n1,asha,120.50,IN\n2,ben,abc,UK\n3,chen,300,IN\n3,chen,300,IN\n4,dara,90,UK\n")

# 2 Ingestion: read the raw records exactly as delivered
raw = list(csv.DictReader(source))
print("ingested:", len(raw), "rows")

# 3 Transformation: validate, cast, deduplicate
clean, rejected, seen = [], [], set()
for row in raw:
    try:
        amount = float(row["amount"])
    except ValueError:
        rejected.append(row["order_id"])
        continue
    if row["order_id"] in seen:
        continue
    seen.add(row["order_id"])
    clean.append((int(row["order_id"]), row["customer"].title(), amount, row["country"]))
print("clean:", len(clean), "| rejected order_ids:", rejected)

# 4 Storage: load into an analytical table
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE fact_orders (order_id INTEGER PRIMARY KEY, customer TEXT, amount REAL, country TEXT)")
db.executemany("INSERT INTO fact_orders VALUES (?, ?, ?, ?)", clean)

# 5 Serving: answer a business question
for country, revenue in db.execute("SELECT country, SUM(amount) FROM fact_orders GROUP BY country ORDER BY country"):
    print(country, revenue)`,
      run: "cpython",
      output: {
        kind: "text",
        text: `ingested: 5 rows
clean: 3 | rejected order_ids: ['2']
IN 420.5
UK 90.0`,
      },
      walkthrough: [
        { lines: [3, 4], md: "Generation: the source exports five rows, including a non-numeric amount (order 2) and a duplicate (order 3). Real pipelines receive files, API pages or change events." },
        { lines: [6, 8], md: "Ingestion reads the records without changing them, so you can always count what arrived." },
        { lines: [10, 22], md: "Transformation: cast `amount` (order 2 is rejected, not silently dropped), skip the repeated order 3, and normalise names." },
        { lines: [24, 27], md: "Storage: an in-memory SQLite database stands in for the warehouse; the primary key guards against duplicates." },
        { lines: [29, 31], md: "Serving: a business question (revenue per country) answered from the modelled table: IN 120.50 + 300 = 420.5, UK 90." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Treating a pipeline as a one-off script",
      wrong: { md: "A notebook run by hand each Monday that copies data into a shared sheet." },
      right: { md: "A version-controlled job with a schedule, tests, logging and alerts, that can be rerun safely." },
      why: "Data engineering is about repeatable delivery: the second, hundredth and failed-then-retried runs matter more than the first.",
    },
    {
      title: "Dropping bad rows silently",
      wrong: { md: "`except ValueError: continue` with no count or record of what was skipped." },
      right: { md: "Quarantine or log rejected rows and report counts (ingested, loaded, rejected) every run." },
      why: "Silent drops make totals wrong without any signal; counts are the cheapest data quality check.",
    },
    {
      title: "Starting from tools instead of requirements",
      wrong: { md: "Adopting Kafka, Spark and a lakehouse for a few gigabytes refreshed daily." },
      right: { md: "Write down volume, freshness, consumers and quality needs first, then choose the simplest architecture that meets them." },
      why: "Every component adds operational cost; architecture should follow requirements.",
    },
  ],
  whenToUse: [
    "Start here before the ETL, warehousing, Spark or Airflow tracks to see where each fits in the lifecycle.",
    "Use the lifecycle as a checklist when designing a new pipeline: source, ingestion, storage, transformation, serving, and each undercurrent.",
    "Use the roles table to decide who owns which part of a data platform.",
  ],
  whenNotToUse: [
    "This is an overview: for implementation details go to the linked theory notes and Daily lessons.",
  ],
  interview: [
    { q: "What does a data engineer do?", a: "Builds and operates the systems that ingest data from sources, store it, transform it into reliable models and serve it to analytics, applications and ML, with orchestration, testing, monitoring and governance around them.", level: "Beginner" },
    { q: "What is the difference between a data engineer and an analytics engineer?", a: "The data engineer focuses on ingestion, infrastructure and platform reliability; the analytics engineer focuses on transforming warehouse data into tested, documented models and metrics, mostly in SQL with tools like dbt.", level: "Beginner" },
    { q: "Walk through the data engineering lifecycle.", a: "Generation in source systems, ingestion into the platform, storage, transformation into modelled datasets, and serving to users; undercurrents such as security, data management, DataOps, architecture, orchestration and software engineering apply to every stage.", level: "Intermediate" },
    { q: "What is the modern data stack?", a: "An industry label for a cloud, mostly ELT architecture made of specialised tools: managed ingestion, a cloud warehouse or lakehouse, SQL transformation (dbt), orchestration, BI, plus observability, catalog and reverse ETL.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:etl-architecture", label: "Theory note: ETL architecture", href: "/notes/etl-architecture" },
    { entryId: "note:dwh-architecture", label: "Theory note: data warehouse architecture", href: "/notes/dwh-architecture" },
    { entryId: "note:cloud-data-lakes", label: "Theory note: data lakes and lakehouses", href: "/notes/cloud-data-lakes" },
    { entryId: "map:etl-track", label: "Mind map: ETL track", href: "/mindmaps/etl-track" },
    { entryId: "vn:subject:data-engineering", label: "Visual Notes: data engineering subject map", href: "/visual-notes/subject/data-engineering" },
    { entryId: "day:e120", label: "Daily e120: ETL versus ELT", href: "/daily/engineer/day/120" },
  ],
  practice: [
    { kind: "python-exercise", ref: "parse-csv-string", href: "/practice/python/parse-csv-string", label: "Parse a CSV string" },
    { kind: "python-exercise", ref: "transform-with-quarantine", href: "/practice/python/transform-with-quarantine", label: "Transform records and quarantine failures" },
    { kind: "project", ref: "end-to-end-pipeline", href: "/projects-lab/end-to-end-pipeline", label: "Project: end-to-end data engineering pipeline" },
    { kind: "lab", ref: "pipeline", href: "/lab/pipeline", label: "Pipeline lab" },
    { kind: "visual-tool", ref: "etl", href: "/visual/etl", label: "ETL Pipeline Playback" },
  ],
  revision: [
    "Lifecycle: generation → ingestion → storage → transformation → serving.",
    "Undercurrents: orchestration, quality/observability, security/governance, DataOps, architecture.",
    "Product = trustworthy, timely, repeatable data, not a single report.",
    "Choose architecture from requirements (volume, freshness, consumers), then tools.",
  ],
  keyTerms: [
    { term: "Pipeline", md: "An automated sequence of steps that moves and transforms data from sources to targets." },
    { term: "Reverse ETL", md: "Syncing modelled warehouse data back into operational tools (CRM, marketing)." },
    { term: "Data platform", md: "The shared infrastructure (storage, compute, orchestration, catalog) pipelines run on." },
  ],
  references: [
    "Joe Reis and Matt Housley, Fundamentals of Data Engineering (O'Reilly, 2022): the data engineering lifecycle and undercurrents",
    "Martin Kleppmann, Designing Data-Intensive Applications (O'Reilly, 2017)",
  ],
});
