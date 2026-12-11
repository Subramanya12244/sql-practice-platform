import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): gap note. Lineage was only mentioned (dbt-documentation, dbt-sources, spark notes). */
export default defineConceptNote({
  version: 1,
  id: "de-data-lineage",
  subject: "data-engineering",
  category: "Data operations",
  title: "Data lineage: table and column lineage, impact and root-cause analysis",
  difficulty: "Intermediate",
  summary: "Data lineage records where each dataset and column comes from and what reads it, as a graph of datasets and the jobs between them, so you can trace a wrong number to its source and see what a change will break.",
  keywords: ["data lineage", "column lineage", "table lineage", "impact analysis", "root cause", "dag", "openlineage", "provenance", "dependency graph", "dbt docs"],
  tags: ["lineage", "metadata", "governance", "operations"],
  estMinutes: 14,
  topics: ["de-data-lineage"],
  prerequisites: ["klib:de-fundamentals", "note:recursive-cte"],
  related: ["klib:de-data-observability", "klib:de-data-governance", "note:dbt-documentation", "note:dbt-sources", "note:airflow-dependencies"],
  status: "published",
  covers: {
    tags: ["lineage", "dependency graph", "topological sort"],
    learningTopics: ["dbt-documentation", "dbt-sources"],
    notes: ["dbt-documentation", "dbt-sources"],
  },

  learn: [
    "What lineage is, and the difference between table-level and column-level lineage.",
    "How lineage supports impact analysis (downstream) and root-cause analysis (upstream).",
    "Where lineage comes from: parsed SQL, orchestrator metadata, runtime events (OpenLineage).",
    "How to query a lineage graph with a recursive CTE and walk column lineage in Python.",
  ],
  definition:
    "**Data lineage** is metadata that describes how data flows: which source datasets and columns each dataset or column is derived from, through which jobs or transformations, and which datasets, reports and models consume it. It is usually stored and shown as a **directed graph** whose nodes are datasets (or columns) and whose edges are transformations.",
  why:
    "When a dashboard number is wrong, someone has to find which of dozens of upstream tables and jobs caused it; when an engineer wants to rename a column, someone has to know which models and reports will break. Without lineage both questions are answered by searching code and asking people. With lineage they become graph walks: upstream for the root cause, downstream for the impact.",
  analogy:
    "A family tree for data: follow the branches up to find a dataset's ancestors, or down to find every descendant that inherits a problem.",
  howItWorks: [
    {
      heading: "Granularity",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Table (dataset) lineage", tone: "definition" }, { title: "Column lineage", tone: "advanced" }],
          rows: [
            { label: "Nodes", cells: ["Tables, views, files, dashboards.", "Individual columns of those datasets."] },
            { label: "Answers", cells: ["Which tables feed `daily_revenue`? What reads `raw.orders`?", "Which source fields does `revenue` use? Is the PII column `email` copied anywhere?"] },
            { label: "Cost to capture", cells: ["Lower: job inputs and outputs are enough.", "Higher: requires parsing each SELECT expression."] },
          ],
        },
      ],
    },
    {
      heading: "Two directions",
      blocks: [
        { type: "bullets", items: [
          "**Upstream (root cause)**: walk from a broken asset back to its sources to find the change or failed load.",
          "**Downstream (impact analysis)**: walk from a changed or broken asset to every consumer, to warn owners, pause jobs or plan backfills in dependency order.",
        ] },
        { type: "callout", tone: "tip", title: "Lineage also serves governance", md: "Column lineage shows where a PII column propagates, so access rules and deletion requests can follow it to every copy." },
      ],
    },
    {
      heading: "Where lineage comes from",
      blocks: [
        { type: "steps", items: [
          { title: "Static: parse code", md: "SQL parsers and transformation tools derive edges from model code; dbt builds its DAG from `ref()` and `source()` calls and shows it in its docs site." },
          { title: "Orchestrator metadata", md: "Airflow and similar tools know task dependencies and, with integrations, each task's input and output datasets." },
          { title: "Runtime events", md: "Jobs emit lineage events while running. **OpenLineage** is an open standard whose events describe a *job*, a *run* and its input and output *datasets*, with optional facets such as schema and column lineage." },
        ] },
        { type: "prose", md: "Static lineage shows what code *could* do; runtime lineage shows what actually ran. Catalogs usually merge both." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Table lineage from sources to a dashboard, with impact of a change to raw.orders",
        desc: "Two sources, src.shop.orders and src.crm.customers, load raw.orders and raw.customers. These feed stg.orders and stg.customers, which feed mart.fct_orders and mart.dim_customer. Both feed mart.daily_revenue, which feeds the revenue dashboard. mart.fct_orders also feeds ml.churn_features. A change to raw.orders affects stg.orders, mart.fct_orders, mart.daily_revenue, the dashboard and ml.churn_features, but not the customer branch.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "so", label: "src.shop.orders", shape: "db" },
          { id: "sc", label: "src.crm.customers", shape: "db" },
          { id: "ro", label: "raw.orders", shape: "db", tone: "warning" },
          { id: "rc", label: "raw.customers", shape: "db" },
          { id: "stgo", label: "stg.orders", tone: "warning" },
          { id: "stgc", label: "stg.customers" },
          { id: "fct", label: "mart.fct_orders", tone: "warning" },
          { id: "dim", label: "mart.dim_customer" },
          { id: "rev", label: "mart.daily_revenue", tone: "warning" },
          { id: "dash", label: "dash.revenue_board", shape: "note", tone: "warning" },
          { id: "ml", label: "ml.churn_features", tone: "warning" },
        ],
        edges: [
          { from: "so", to: "ro", label: "ingest" },
          { from: "sc", to: "rc", label: "ingest" },
          { from: "ro", to: "stgo" },
          { from: "rc", to: "stgc" },
          { from: "stgo", to: "fct" },
          { from: "stgc", to: "dim" },
          { from: "fct", to: "rev" },
          { from: "dim", to: "rev" },
          { from: "rev", to: "dash", label: "BI query" },
          { from: "fct", to: "ml", label: "feature job" },
        ],
        steps: [
          { label: "Sources are ingested into raw tables", show: ["so", "sc", "ro", "rc"] },
          { label: "Staging and marts are built from raw", show: ["stgo", "stgc", "fct", "dim", "rev"] },
          { label: "Consumers: a dashboard and an ML feature job", show: ["dash", "ml"] },
        ],
        caption: "Highlighted nodes are the downstream impact of a change to `raw.orders`, as computed by the first example.",
      },
    },
  ],
  examples: [
    {
      title: "Impact analysis: everything downstream of raw.orders (recursive CTE)",
      lang: "sql",
      setup: `CREATE TABLE lineage_edges (upstream text NOT NULL, downstream text NOT NULL, via text NOT NULL);
INSERT INTO lineage_edges VALUES
  ('src.crm.customers',   'raw.customers',        'ingest job'),
  ('src.shop.orders',     'raw.orders',           'ingest job'),
  ('raw.orders',          'stg.orders',           'dbt model'),
  ('raw.customers',       'stg.customers',        'dbt model'),
  ('stg.orders',          'mart.fct_orders',      'dbt model'),
  ('stg.customers',       'mart.dim_customer',    'dbt model'),
  ('mart.fct_orders',     'mart.daily_revenue',   'dbt model'),
  ('mart.dim_customer',   'mart.daily_revenue',   'dbt model'),
  ('mart.daily_revenue',  'dash.revenue_board',   'BI query'),
  ('mart.fct_orders',     'ml.churn_features',    'feature job');`,
      code: `WITH RECURSIVE impact AS (
  SELECT downstream AS asset, 1 AS hops, upstream || ' -> ' || downstream AS path
  FROM lineage_edges
  WHERE upstream = 'raw.orders'
  UNION ALL
  SELECT e.downstream, i.hops + 1, i.path || ' -> ' || e.downstream
  FROM impact AS i
  JOIN lineage_edges AS e ON e.upstream = i.asset
)
SELECT asset, hops, path
FROM impact
ORDER BY hops, asset;`,
      run: "pglite",
      output: {
        kind: "table",
        columns: ["asset", "hops", "path"],
        rows: [
          ["stg.orders", 1, "raw.orders -> stg.orders"],
          ["mart.fct_orders", 2, "raw.orders -> stg.orders -> mart.fct_orders"],
          ["mart.daily_revenue", 3, "raw.orders -> stg.orders -> mart.fct_orders -> mart.daily_revenue"],
          ["ml.churn_features", 3, "raw.orders -> stg.orders -> mart.fct_orders -> ml.churn_features"],
          ["dash.revenue_board", 4, "raw.orders -> stg.orders -> mart.fct_orders -> mart.daily_revenue -> dash.revenue_board"],
        ],
      },
      walkthrough: [
        { lines: [1, 4], md: "The anchor finds the direct consumers of `raw.orders`: one hop away." },
        { lines: [5, 8], md: "The recursive part follows edges from every asset found so far, adding one hop and extending the path." },
        { lines: [10, 12], md: "Five assets are affected, including the dashboard four hops away and the ML features. The customer branch (`stg.customers`, `mart.dim_customer`) is not listed, so it needs no warning or backfill." },
      ],
    },
    {
      title: "Column lineage: sources of a metric and impact of a source column",
      lang: "python",
      code: `# Column-level lineage: each output column lists the input columns it is computed from.
lineage = {
    "mart.daily_revenue.revenue":   ["mart.fct_orders.amount_usd"],
    "mart.daily_revenue.order_day": ["mart.fct_orders.ordered_at"],
    "mart.fct_orders.amount_usd":   ["stg.orders.amount", "stg.fx_rates.rate"],
    "mart.fct_orders.ordered_at":   ["stg.orders.created_at"],
    "stg.orders.amount":            ["raw.orders.amount_text"],
    "stg.orders.created_at":        ["raw.orders.created_ts"],
    "stg.fx_rates.rate":            ["raw.fx.rate"],
}

def sources(column):
    """Walk upstream until columns with no recorded parents (the raw inputs)."""
    parents = lineage.get(column)
    if not parents:
        return {column}
    found = set()
    for p in parents:
        found |= sources(p)
    return found

def impacted(column):
    """Every downstream column that reads this one, directly or indirectly."""
    direct = [out for out, ins in lineage.items() if column in ins]
    result = set(direct)
    for d in direct:
        result |= impacted(d)
    return result

print("revenue comes from:", sorted(sources("mart.daily_revenue.revenue")))
print("changing raw.fx.rate affects:", sorted(impacted("raw.fx.rate")))`,
      run: "cpython",
      output: {
        kind: "text",
        text: `revenue comes from: ['raw.fx.rate', 'raw.orders.amount_text']
changing raw.fx.rate affects: ['mart.daily_revenue.revenue', 'mart.fct_orders.amount_usd', 'stg.fx_rates.rate']`,
      },
      walkthrough: [
        { lines: [1, 10], md: "Column lineage as a mapping from each derived column to the columns its expression reads. A SQL parser or OpenLineage column-lineage facet would produce this." },
        { lines: [12, 20], md: "`sources` walks upstream recursively and stops at columns with no parents: the raw inputs." },
        { lines: [22, 28], md: "`impacted` walks downstream: every column whose inputs include this one, then their consumers." },
        { lines: [30, 31], md: "Revenue depends on two raw columns, the amount text and the FX rate. A change to the FX rate reaches three columns, but not `order_day`; table lineage alone would flag the whole `daily_revenue` table." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Hand-drawn lineage diagrams",
      wrong: { md: "A wiki diagram of the pipeline updated once a year." },
      right: { md: "Generate lineage from code (dbt, SQL parsing) and runtime events, and store it in a catalog." },
      why: "Manual diagrams go stale as soon as a model changes, and stale lineage gives false confidence during incidents.",
    },
    {
      title: "Stopping at the warehouse boundary",
      wrong: { md: "Lineage that covers dbt models but not ingestion jobs, dashboards or ML features." },
      right: { md: "Include sources, ingestion, BI and ML consumers so impact analysis reaches the people affected." },
      why: "The most important consumers, dashboards and models, sit outside the transformation tool.",
    },
    {
      title: "Assuming table lineage is precise enough for PII",
      wrong: { md: "Concluding a table holds no email because its upstream table's lineage edge looks unrelated." },
      right: { md: "Use column lineage (or column classification) to trace sensitive fields." },
      why: "Table lineage cannot say which columns flow through; a single `SELECT *` can copy a PII column.",
    },
  ],
  whenToUse: [
    "Before changing or dropping a column or table: list downstream consumers.",
    "During incidents: trace upstream from the broken asset and downstream to warn owners.",
    "Planning backfills: rerun affected assets in dependency order.",
    "Governance: track where sensitive columns propagate and prove data provenance to auditors.",
  ],
  whenNotToUse: [
    "A single script with one input and one output: the code itself is the lineage.",
    "Do not rely on lineage alone to judge data quality; it shows dependencies, not correctness.",
  ],
  interview: [
    { q: "What is data lineage and why is it useful?", a: "Metadata describing where data comes from, how it is transformed and what consumes it, as a graph. It answers root-cause questions (walk upstream) and impact questions (walk downstream) and supports governance and audits.", level: "Beginner" },
    { q: "Table-level vs column-level lineage?", a: "Table lineage links datasets via jobs; column lineage links individual columns via the expressions that compute them. Column lineage is more precise for impact analysis and PII tracking but needs expression parsing.", level: "Intermediate" },
    { q: "How is lineage collected?", a: "Statically from code (SQL parsing, dbt's ref/source graph), from orchestrator metadata, and at runtime from job events such as OpenLineage run events that list input and output datasets.", level: "Intermediate" },
    { q: "How would you find all downstream tables of a source in SQL?", a: "Store edges as (upstream, downstream) rows and use a recursive CTE: the anchor selects direct children, the recursive member joins edges on the previous level's assets.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:dbt-documentation", label: "Theory note: dbt documentation and the lineage graph", href: "/notes/dbt-documentation" },
    { entryId: "note:dbt-sources", label: "Theory note: dbt sources", href: "/notes/dbt-sources" },
    { entryId: "note:recursive-cte", label: "Theory note: recursive CTEs", href: "/notes/recursive-cte" },
    { entryId: "note:airflow-dependencies", label: "Theory note: Airflow task dependencies", href: "/notes/airflow-dependencies" },
  ],
  practice: [
    { kind: "python-exercise", ref: "topological-sort", href: "/practice/python/topological-sort", label: "Topological sort with cycle detection" },
    { kind: "python-exercise", ref: "job-dependency-waves", href: "/practice/python/job-dependency-waves", label: "Group jobs into parallel waves" },
    { kind: "python-exercise", ref: "dag-runner-upstream-failed", href: "/practice/python/dag-runner-upstream-failed", label: "DAG runner with upstream failure propagation" },
    { kind: "lab", ref: "dag-simulator", href: "/dag-simulator", label: "DAG simulator" },
    { kind: "project", ref: "dbt-analytics-project", href: "/projects-lab/dbt-analytics-project", label: "Project: dbt analytics project" },
  ],
  revision: [
    "Lineage = graph of datasets/columns and the jobs between them.",
    "Upstream walk = root cause; downstream walk = impact analysis.",
    "Table lineage is cheap; column lineage is precise (PII, metric definitions).",
    "Sources: parsed code (dbt ref/source), orchestrator metadata, runtime events (OpenLineage).",
    "Query stored edges with a recursive CTE.",
  ],
  keyTerms: [
    { term: "Impact analysis", md: "Finding every downstream asset affected by a change or failure." },
    { term: "OpenLineage", md: "Open standard for lineage events describing jobs, runs and input/output datasets." },
    { term: "Provenance", md: "The origin and processing history of a piece of data." },
  ],
  references: [
    "OpenLineage specification (Job, Run and Dataset model; column lineage facet)",
    "dbt documentation: About documentation (the lineage graph / DAG)",
    "PostgreSQL 18 documentation: WITH Queries (recursive queries)",
  ],
});
