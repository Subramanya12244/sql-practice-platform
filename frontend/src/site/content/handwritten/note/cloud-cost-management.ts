import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/cloud/cloud-cost-management.md (/notes/cloud-cost-management). Converter D4. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:cloud-cost-management",
  sourceHash: "2c35a50a9ed6",
  title: "Cloud cost management: learn the meters, not the numbers",
  summary: "The six meters a cloud bill is made of (storage, requests, compute time, data scanned, data transfer, commitments), the engineering lever for each, and the tag-measure-alert-fix loop that keeps a data platform's bill owned.",
  author: "D4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Content: passed. Meter table unchanged; how-it-works, all four code blocks verbatim with correct annotations, lifecycle timeline, redrawn feedback loop (caption discloses the shortened billing node and fix list), practical review, exercises, mistakes and interview answers match. Scanned-GB example verified by the gate and labelled as assumptions. Cloud facts checked (BigQuery JOBS view, TiB, budgets thresholds, egress vs ingress): no error found.", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: bills grow quietly",
      kicker: "1",
      covers: ["Introduction", "Why it matters"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "A **forgotten cluster**.",
            "A dashboard that **scans a full table every five minutes**.",
            "Raw data **kept hot forever**.",
          ],
        },
        { type: "callout", tone: "definition", title: "Cost management is mostly engineering", md: "Engineers set cost through **file formats, partition keys, schedules and cluster sizes**. **FinOps** practices make those costs **visible and owned**." },
      ],
    },
    {
      id: "definition",
      heading: "Definition: six meters, one lever each",
      kicker: "2",
      layout: "wide",
      covers: ["Definition"],
      blocks: [
        { type: "margin", tone: "warning", md: "**Prices change**, so learn the meters, not the numbers." },
        {
          type: "comparison",
          title: "What you pay for, and what lowers it",
          rowHeader: "Meter",
          columns: [{ title: "Examples" }, { title: "Lever", tone: "result" }],
          rows: [
            { label: "Storage per GB-month", cells: ["S3, ADLS, GCS, warehouse storage", "Tiers, lifecycle, compression, retention"] },
            { label: "Requests", cells: ["PUT/GET/LIST per object", "Fewer, larger files"] },
            { label: "Compute time", cells: ["VMs, Spark clusters, DWUs, Redshift nodes", "Autoscale, auto-pause, right-size, spot"] },
            { label: "Data scanned", cells: ["Athena, BigQuery on-demand, Synapse serverless", "Columnar formats, partition pruning, clustering"] },
            { label: "Data transfer", cells: ["Internet egress, cross-region, NAT processing", "Same region, private endpoints, caching"] },
            { label: "Commitments", cells: ["Reserved instances, Savings Plans, Azure reservations, Google committed use discounts, BigQuery slot commitments", "Commit for steady baseline only"] },
          ],
          note: "The printed note's meter table, as a grid.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: what each billing model rewards",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Commit the steady base, not the spikes",
            desc: "Split usage into a steady baseline you know you will use and spikes. Cover the steady baseline with a commitment, which trades flexibility for a discount. Leave spikes on demand or on spot capacity.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "use", label: "your usage", shape: "pill" },
              { id: "base", label: "steady baseline", sub: "you know you'll use it" },
              { id: "spike", label: "spikes" },
              { id: "commit", label: "commitment", sub: "discount, less flexible", tone: "result" },
              { id: "od", label: "on demand or spot", tone: "advanced" },
            ],
            edges: [
              { from: "use", to: "base" },
              { from: "use", to: "spike" },
              { from: "base", to: "commit", label: "cover with" },
              { from: "spike", to: "od", label: "leave on" },
            ],
          },
        },
        {
          type: "comparison",
          title: "Two kinds of engine, two different levers",
          columns: [{ title: "Scanned-bytes engines" }, { title: "Provisioned engines" }],
          rows: [
            { label: "Bills by", cells: ["**data read**", "**time running**"] },
            { label: "So what matters", cells: ["pruning and column selection cut cost **directly**", "pausing, auto-suspend and right-sizing matter **more than query shape**"] },
          ],
        },
        { type: "callout", tone: "definition", title: "Showback / chargeback", md: "**Tags or labels** on resources let billing reports **split cost** by team, environment and pipeline." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: tags, budgets and a lifecycle rule",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "aws resourcegroupstaggingapi tag-resources \\\n  --resource-arn-list arn:aws:glue:eu-west-1:123456789012:job/orders-to-silver \\\n  --tags team=data,env=prod,pipeline=orders\n\naz consumption budget create --budget-name data-prod-monthly --amount 5000 \\\n  --category cost --time-grain monthly \\\n  --start-date 2025-01-01 --end-date 2026-12-31 --resource-group rg-data-prod\n\ngcloud billing budgets create --billing-account=XXXXXX-XXXXXX-XXXXXX \\\n  --display-name=\"data-prod\" --budget-amount=5000 \\\n  --threshold-rule=percent=0.8 --threshold-rule=percent=1.0",
          caption: "Tagging and budgets on the three clouds, as printed. Not run here (needs cloud accounts).",
          annotations: [
            { line: 3, note: "AWS: tag a Glue job with **team, env, pipeline**: the showback keys.", tone: "definition" },
            { line: 5, note: "Azure: a **monthly cost budget** on one resource group." },
            { line: 11, note: "Google Cloud: alert at **80 %** and **100 %** of the budget.", tone: "warning" },
          ],
        },
        { type: "margin", tone: "warning", md: "The budget amounts are **placeholders**; set them from **your own baseline**." },
        {
          type: "code", lang: "text",
          code: "{\n  \"rule\": [\n    {\"action\": {\"type\": \"SetStorageClass\", \"storageClass\": \"COLDLINE\"},\n     \"condition\": {\"age\": 90, \"matchesPrefix\": [\"raw/\"]}},\n    {\"action\": {\"type\": \"Delete\"},\n     \"condition\": {\"age\": 730, \"matchesPrefix\": [\"raw/\"]}}\n  ]\n}",
          caption: "GCS lifecycle rule (JSON), as printed: moves old objects to a colder class.",
          annotations: [
            { line: 3, note: "Move to **COLDLINE**...", tone: "definition" },
            { line: 4, note: "...objects under `raw/` older than **90 days**." },
            { line: 6, note: "Delete `raw/` objects after **730 days** (2 years).", tone: "warning" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "One raw/ object under that rule",
            desc: "An object written under raw/ starts in its default storage class. At age 90 days the rule moves it to COLDLINE. At age 730 days the rule deletes it.",
            provenance: "conceptual",
            nodes: [
              { id: "d0", label: "day 0: written", sub: "default class" },
              { id: "d90", label: "day 90", sub: "SetStorageClass COLDLINE", tone: "definition" },
              { id: "d730", label: "day 730", sub: "Delete", tone: "warning" },
            ],
            edges: [
              { from: "d0", to: "d90", label: "age 90 days" },
              { from: "d90", to: "d730", label: "age 730 days" },
            ],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: scan less, find the costly queries",
      kicker: "5",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "-- Expensive: all columns, all partitions\nSELECT * FROM sales.fact_sales;\n\n-- Cheaper: two columns, one month of partitions\nSELECT customer_id, amount\nFROM sales.fact_sales\nWHERE sale_date BETWEEN '2024-06-01' AND '2024-06-30';",
          caption: "Scan less in BigQuery or Athena, as printed.",
          annotations: [
            { line: 2, note: "Reads **every column** of **every partition**.", tone: "warning" },
            { line: 5, note: "Columnar storage: only **two columns** are read." },
            { line: 7, note: "Filter on the partition column: **one month** of partitions.", tone: "result" },
          ],
        },
        {
          type: "code", lang: "sql",
          code: "SELECT user_email, SUM(total_bytes_billed) / POW(1024, 4) AS tib_billed\nFROM `region-eu`.INFORMATION_SCHEMA.JOBS\nWHERE creation_time > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)\nGROUP BY user_email\nORDER BY tib_billed DESC\nLIMIT 10;",
          caption: "Find the costliest queries on BigQuery from job metadata, as printed. Runs only in BigQuery.",
          annotations: [
            { line: 1, note: "Bytes billed per user, converted to **TiB** (1024⁴ bytes)." },
            { line: 2, note: "BigQuery's job history for the EU multi-region." },
            { line: 3, note: "Last **30 days** only." },
            { line: 5, note: "Biggest spenders first; top 10.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the cost feedback loop",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Tag, measure, alert, fix",
            desc: "Tag resources with team, env and pipeline. Tags flow into the billing export, Cost Explorer or Cost Management. Billing data feeds cost dashboards per team and budgets with anomaly alerts. Budget alerts reach the pipeline owner, who fixes the cause with tiers, pruning, autoscale or commitments, and the fixed resources are tagged again.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "tag", label: "tag resources", sub: "team, env, pipeline", tone: "definition" },
              { id: "bill", label: "billing export", sub: "and cost consoles", shape: "db" },
              { id: "dash", label: "cost dashboards", sub: "per team" },
              { id: "budget", label: "budgets and", sub: "anomaly alerts", tone: "warning" },
              { id: "owner", label: "pipeline owner", shape: "actor" },
              { id: "fix", label: "fix", sub: "tiers, pruning, autoscale", tone: "result" },
            ],
            edges: [
              { from: "tag", to: "bill" },
              { from: "bill", to: "dash" },
              { from: "bill", to: "budget" },
              { from: "budget", to: "owner" },
              { from: "owner", to: "fix" },
              { from: "fix", to: "tag", style: "dashed" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn. The billing node there reads *Billing export / Cost Explorer / Cost Management*; its fix list also names **commitments**.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a monthly review finds three problems",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "comparison",
          title: "Problem and fix",
          columns: [{ title: "Problem", tone: "warning" }, { title: "Fix", tone: "result" }],
          rows: [
            { label: "1. Idle cluster", cells: ["A dev Databricks or EMR cluster with **no auto-termination** runs all weekend", "Auto-terminate after idle minutes; use **job clusters**"] },
            { label: "2. Hot dashboard", cells: ["Refreshes **every 5 minutes**, scanning a **whole unpartitioned table** on BigQuery on-demand", "Partition by date, cluster, **require a partition filter**, refresh **hourly** from a pre-aggregated table or materialized view"] },
            { label: "3. Hot raw data", cells: ["**Five years** of raw JSON in the hot tier", "Convert to **Parquet**, keep recent data hot, lifecycle older data to cold/archive, **delete beyond retention**"] },
          ],
          note: "Only **after the waste is gone**, buy commitments for the remaining steady baseline.",
        },
        {
          type: "example",
          example: {
            title: "Problem 2 in scanned gigabytes per day",
            lang: "python",
            code: "table_gb = 730                 # assumed: unpartitioned, about 1 GB per day for 2 years\nagg_gb = 1                     # assumed: size of the pre-aggregated table\nruns_before = 24 * 60 // 5     # refresh every 5 minutes\nruns_after = 24                # refresh hourly\nbefore = runs_before * table_gb   # every run scans the whole table\nafter = runs_after * agg_gb       # every run scans the small aggregate\nprint(\"runs/day:\", runs_before, \"->\", runs_after)\nprint(\"GB scanned/day:\", before, \"->\", after)\nprint(f\"{before / after:,.0f}x less data scanned\")",
            run: "cpython",
            output: { kind: "text", text: "runs/day: 288 -> 24\nGB scanned/day: 210240 -> 24\n8,760x less data scanned" },
            walkthrough: [
              { lines: [1, 2], md: "Assumed sizes: a 730 GB unpartitioned table, a 1 GB pre-aggregated table." },
              { lines: [3, 4], md: "Every 5 minutes is 288 runs a day; hourly is 24." },
              { lines: [5, 6], md: "Data scanned is the meter: runs times bytes read per run." },
              { lines: [7, 9], md: "Print both totals and the ratio." },
            ],
            outputNote: "Table sizes are assumptions for illustration, not from the printed note; no prices are used. The ratio is only the data-scanned meter: fewer runs times a smaller table read.",
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "8",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "**No tags**, so nobody owns the bill.",
            "**Archiving data that is read often**, paying retrieval fees.",
            "`SELECT *` and `LIMIT` assumptions on **scanned-bytes engines**.",
            "**Committing** to capacity **before right-sizing**.",
            "Ignoring **idle provisioned** warehouses and clusters.",
            "Copying the same data into **many regions or tools**.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "9",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "**Parquet/ORC** with compression; **compact small files**.",
            "**Partition and cluster** by real filter columns.",
            "Autoscaling, auto-pause and auto-termination **everywhere**.",
            "**Spot** capacity for retryable batch executors.",
            "**Budgets** with alerts at thresholds, plus **anomaly detection**.",
            "Export billing data to the warehouse; build **cost dashboards per pipeline**.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "10",
      covers: [
        "Exercises",
        "Interview questions",
        "How would you reduce a BigQuery or Athena bill?",
        "Reserved instances vs savings plans vs spot?",
        "How do you make cloud costs visible to teams?",
        "What drives data transfer costs?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why buy commitments last, not first?", md: "A commitment **locks in today's usage**. Removing waste first avoids committing to capacity you would have turned off." },
            { title: "Most important lever for an on-demand scanned-bytes engine?", md: "**Reading less**: columnar formats, only needed columns, partition pruning/clustering." },
            { title: "Two hidden network costs in pipelines?", md: "**NAT gateway data processing** and **cross-region or internet egress**. Keep compute and data in one region; use private endpoints." },
            { title: "How would you reduce a BigQuery or Athena bill?", md: "**Scan less**: partition and cluster, select only needed columns, require partition filters, store Parquet, pre-aggregate hot queries. **Then** consider capacity pricing (BigQuery reservations, provisioned capacity) if usage is steady." },
            { title: "How do you make cloud costs visible to teams?", md: "Enforce tags or labels **through policy**, export billing data, dashboards per team and pipeline, budgets with alerts, **monthly review with owners**." },
            { title: "What drives data transfer costs?", md: "Data leaving to the **internet**, moving **between regions or zones**, and traffic through **NAT gateways**. Ingress is usually free; egress is not." },
          ],
        },
        {
          type: "comparison",
          title: "Reserved instances vs savings plans vs spot",
          columns: [{ title: "You commit to" }, { title: "In exchange" }],
          rows: [
            { label: "Reserved instances / committed use", cells: ["specific capacity or spend, for a term", "a discount"] },
            { label: "Savings Plans", cells: ["a spend level", "a discount, more flexible across instance types"] },
            { label: "Spot", cells: ["nothing: unused capacity, can be reclaimed", "a discount; suits interruptible work"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Learn the meters: storage, requests, compute, scanned bytes, transfer.",
    "Tiers + lifecycle for storage.",
    "Pruning + columnar for scanned-bytes engines.",
    "Auto-pause/terminate + spot for compute.",
    "Commit only for steady baseline, after removing waste.",
    "Tags, budgets and dashboards create ownership.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 4, reason: "Mermaid flowchart source; redrawn natively as the cost feedback loop in section 6 with the same nodes and edges." }],
});
