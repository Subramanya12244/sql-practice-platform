import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/cloud/cloud-compute.md (/notes/cloud-compute). Converter D4. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:cloud-compute",
  sourceHash: "b9310a079bc4",
  title: "Cloud compute: where does this code run?",
  summary: "VMs, orchestrated containers, serverless containers, functions, managed Spark and streaming services on AWS, Azure and Google Cloud, the control-versus-operations trade-off between them, and how to pick one per job (including spot capacity).",
  author: "D4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Re-check HP2: passed. Big-idea flow edges are unlabelled, so no step is implied to reduce only one property; title carries 'Less control, less ops'. Checked at 390 px (light and dark) on the rebuilt dist-site-p2: no clipping, overlap, overflow or errors.", "lead: fixed per-edge labels removed; chain title 'Less control, less ops' now carries the property for every step per HP2", "Content: changes-requested [minor]. Definition table, how-it-works, all three code blocks (verbatim, annotations correct), decision guide, redrawn Mermaid, practical example, exercises and interview answers are correct. The unquote_plus and node-hours examples verified by the gate (120 vs 10 node-hours, 92%). Cloud facts checked (Lambda 15 min, Cloud Run functions, Managed Service for Apache Flink): no error found.", "big-idea / flow 'Less control, less ops' edge labels | 'less control' (VMs to containers), 'less ops' (containers to serverless containers), 'less of both' (to functions) imply only the last step reduces both | every step gives up both control and ops (source Quick revision: 'VMs > containers > serverless containers > functions: less control, less ops'); label each edge 'less control, less ops' or drop the per-edge labels [minor]", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: control versus operations",
      kicker: "1",
      covers: ["Introduction", "Why it matters"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Less control, less ops",
            desc: "From virtual machines to orchestrated containers to serverless containers to functions, you give up control and also give up operational responsibility. VMs give full control and full responsibility; serverless gives neither.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "vm", label: "VMs", sub: "full control + full ops", tone: "warning" },
              { id: "k8s", label: "containers", sub: "orchestrated" },
              { id: "sc", label: "serverless containers", sub: "jobs, scale to zero" },
              { id: "fn", label: "functions", sub: "short, event-driven", tone: "result" },
            ],
            edges: [
              { from: "vm", to: "k8s" },
              { from: "k8s", to: "sc" },
              { from: "sc", to: "fn" },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Too big: expensive", tone: "warning", blocks: [{ type: "prose", md: "A **cluster idling** for a 2-minute job." }] },
          right: { title: "Too small: fragile", tone: "warning", blocks: [{ type: "prose", md: "A **function hitting its time limit** on a large file." }] },
          verdict: "Why it matters: the wrong choice is one of these two.",
        },
      ],
    },
    {
      id: "definition",
      heading: "Definition: six compute models on three clouds",
      kicker: "2",
      layout: "wide",
      covers: ["Definition"],
      blocks: [
        {
          type: "comparison",
          title: "Compute models and their names per cloud",
          rowHeader: "Model",
          columns: [{ title: "AWS" }, { title: "Azure" }, { title: "Google Cloud" }, { title: "Good for", tone: "result" }],
          rows: [
            { label: "Virtual machines", cells: ["EC2", "Virtual Machines", "Compute Engine", "Legacy tools, full control"] },
            { label: "Containers (orchestrated)", cells: ["ECS, EKS", "AKS, Container Apps", "GKE", "Long-running services, custom images"] },
            { label: "Serverless containers / jobs", cells: ["Fargate, AWS Batch", "Container Apps jobs, Container Instances", "Cloud Run (services and jobs)", "Batch scripts in containers"] },
            { label: "Functions", cells: ["Lambda", "Azure Functions", "Cloud Run functions", "Short event-driven tasks"] },
            { label: "Managed Spark", cells: ["Glue, EMR, EMR Serverless", "Databricks, Synapse Spark, Fabric Spark", "Dataproc, Dataproc Serverless", "Large distributed transforms"] },
            { label: "Beam / streaming", cells: ["Managed Service for Apache Flink", "Stream Analytics", "Dataflow", "Streaming pipelines"] },
          ],
          note: "The printed note's definition table, as a grid.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: four behaviours to know",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "Functions", md: "Start on an **event** (file upload, message, HTTP), run briefly, stop. **Max duration and memory**, may have a **cold start**. Lambda caps one invocation at **15 minutes**." },
            { term: "Serverless containers", md: "Run **your image** on demand; jobs can run **longer than functions** and **scale to zero**." },
            { term: "Managed Spark", md: "A cluster of **driver and executors**, allocated **per job** or kept running." },
            { term: "Spot / preemptible", md: "Spare capacity at a **discount** that the provider can **reclaim at short notice** (EC2 Spot, Azure Spot VMs, Spot VMs on Google Cloud).", tone: "warning" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Spot for executors, never the driver",
            desc: "A Spark job has one driver and several executors. The driver runs on regular on-demand capacity because losing it fails the whole job. Executors may run on spot capacity: if one is reclaimed, only its tasks are retried.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "od", label: "on-demand capacity", tone: "definition" },
              { id: "spot", label: "spot capacity", tone: "warning", style: "dashed" },
            ],
            nodes: [
              { id: "drv", label: "driver", sub: "loss fails the job", group: "od", shape: "service" },
              { id: "e1", label: "executor 1", group: "spot" },
              { id: "e2", label: "executor 2", sub: "reclaimed: tasks retried", group: "spot", tone: "warning" },
              { id: "e3", label: "executor 3", group: "spot" },
            ],
            edges: [
              { from: "drv", to: "e1", label: "tasks" },
              { from: "drv", to: "e2", label: "tasks" },
              { from: "drv", to: "e3", label: "tasks" },
            ],
            caption: "Spot suits **fault-tolerant batch executors**, not drivers or databases.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: a function, a container job, a trigger binding",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import json, urllib.parse\nimport boto3\n\ns3 = boto3.client(\"s3\")\n\ndef handler(event, context):\n    rec = event[\"Records\"][0][\"s3\"]\n    bucket = rec[\"bucket\"][\"name\"]\n    key = urllib.parse.unquote_plus(rec[\"object\"][\"key\"])\n    head = s3.head_object(Bucket=bucket, Key=key)\n    if head[\"ContentLength\"] == 0:\n        raise ValueError(f\"empty file {key}\")\n    return {\"statusCode\": 200, \"body\": json.dumps({\"validated\": key})}",
          caption: "A minimal Lambda handler triggered by an S3 upload, as printed. It needs AWS, so it is not run here.",
          annotations: [
            { line: 4, note: "Client created **once**, outside the handler, so warm invocations reuse it." },
            { line: 6, note: "Lambda calls `handler(event, context)` for each event." },
            { line: 7, note: "The S3 event notification: first record's `s3` part." },
            { line: 9, note: "Object keys arrive **URL-encoded** in the event; decode before use.", tone: "definition" },
            { line: 10, note: "`head_object` reads metadata only, not the file." },
            { line: 12, note: "An empty file **fails** the invocation.", tone: "warning" },
            { line: 13, note: "Otherwise return status 200 and the validated key.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Why line 9 decodes the key",
            lang: "python",
            code: "import urllib.parse\n\nraw_key = \"orders/dt%3D2024-06-01/new+orders.csv\"   # as an S3 event delivers it\nprint(urllib.parse.unquote_plus(raw_key))",
            run: "cpython",
            output: { kind: "text", text: "orders/dt=2024-06-01/new orders.csv" },
            walkthrough: [
              { lines: [3, 3], md: "A key as it appears in an S3 event: `=` is `%3D` and a space is `+`." },
              { lines: [4, 4], md: "`unquote_plus` turns it back into the real object key that `head_object` needs." },
            ],
            outputNote: "The encoded key is a made-up sample in the form S3 event notifications use; only the decoding is executed here.",
          },
        },
        {
          type: "code", lang: "text",
          code: "gcloud run jobs create orders-loader \\\n  --image=europe-west1-docker.pkg.dev/acme/etl/orders-loader:1.4 \\\n  --region=europe-west1 --tasks=1 --max-retries=2 \\\n  --service-account=orders-loader@acme-data-prod.iam.gserviceaccount.com\ngcloud run jobs execute orders-loader --region=europe-west1",
          caption: "Deploy a containerised batch job on Cloud Run, as printed. Not run here (needs a Google Cloud project).",
          annotations: [
            { line: 2, note: "**Pinned** image tag `1.4`: reproducible runs." },
            { line: 3, note: "One task; **retry up to 2 times** on failure." },
            { line: 4, note: "Runs as a **service account**, not with keys in the image.", tone: "definition" },
            { line: 5, note: "Runs the job **to completion**, now." },
          ],
        },
        {
          type: "code", lang: "text",
          code: "{\n  \"bindings\": [{\n    \"name\": \"blob\",\n    \"type\": \"blobTrigger\",\n    \"direction\": \"in\",\n    \"path\": \"raw/orders/{name}\",\n    \"connection\": \"LakeStorage\"\n  }]\n}",
          caption: "An Azure Functions blob trigger binding (`function.json`, classic model), as printed.",
          annotations: [
            { line: 4, note: "Trigger: a **new blob** starts the function." },
            { line: 6, note: "Watches `raw/orders/`; `{name}` binds the blob name." },
            { line: 7, note: "Name of the app setting that holds the storage connection." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: a decision guide",
      kicker: "5",
      covers: ["Examples"],
      blocks: [
        {
          type: "comparison",
          title: "Pick compute by the job",
          rowHeader: "Job",
          columns: [{ title: "Choice", tone: "result" }],
          rows: [
            { label: "Validate each uploaded file, under a minute", cells: ["Function"] },
            { label: "Pull a REST API every hour, 10 minutes", cells: ["Serverless container job"] },
            { label: "Join 2 TB of Parquet nightly", cells: ["Managed Spark (Glue, Databricks, Dataproc)"] },
            { label: "Transform data already in the warehouse", cells: ["SQL/dbt in the warehouse, no extra compute"] },
            { label: "Always-on Kafka consumer", cells: ["Container on Kubernetes or a managed streaming service"] },
          ],
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: event-driven ingestion",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A function validates fast; heavy work goes to Spark",
            desc: "A file lands in object storage and raises a storage event. A function validates and registers it, then posts to a queue or topic. An orchestrator picks it up and runs a managed Spark job, which writes curated tables.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "upload", label: "file lands", sub: "object storage", shape: "doc" },
              { id: "event", label: "storage event", shape: "pill" },
              { id: "fn", label: "function", sub: "validate and register", tone: "definition" },
              { id: "queue", label: "queue or topic", shape: "queue" },
              { id: "orch", label: "orchestrator" },
              { id: "spark", label: "managed Spark job", tone: "advanced" },
              { id: "curated", label: "curated tables", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "upload", to: "event" },
              { from: "event", to: "fn" },
              { from: "fn", to: "queue" },
              { from: "queue", to: "orch" },
              { from: "orch", to: "spark" },
              { from: "spark", to: "curated" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: from always-on to job clusters",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "A team runs a **5-node always-on** Spark cluster for jobs that total **2 hours per day**. Job clusters (Glue jobs, Databricks job clusters with auto-termination, or Dataproc Serverless) run compute **only during those 2 hours**." },
        {
          type: "example",
          example: {
            title: "Node-hours per day, before and after",
            lang: "python",
            code: "nodes, busy_hours = 5, 2            # from the printed scenario\nalways_on = nodes * 24              # node-hours billed per day\njob_clusters = nodes * busy_hours   # compute runs only while jobs run\nprint(\"always-on node-hours/day:\", always_on)\nprint(\"job-cluster node-hours/day:\", job_clusters)\nprint(f\"cut: {1 - job_clusters / always_on:.0%}\")",
            run: "cpython",
            output: { kind: "text", text: "always-on node-hours/day: 120\njob-cluster node-hours/day: 10\ncut: 92%" },
            walkthrough: [
              { lines: [1, 1], md: "The printed scenario: 5 nodes, 2 busy hours a day." },
              { lines: [2, 3], md: "Always-on bills all 24 hours; job clusters bill only the busy hours." },
              { lines: [4, 6], md: "Print both totals and the share removed." },
            ],
            outputNote: "Assumes the always-on cluster runs 24 hours a day and job clusters run exactly the 2 busy hours; cluster start-up time and per-node prices are ignored. The printed note gives no prices.",
          },
        },
        { type: "margin", tone: "advanced", md: "Executors on **spot** capacity cut cost further, with **retries** covering reclaimed nodes." },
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
            "**Always-on clusters** for short daily jobs.",
            "**Functions calling each other in long chains** instead of using an orchestrator.",
            "**Hard-coded credentials in container images** instead of an attached role, managed identity or service account.",
            "Ignoring **function concurrency limits**, which can overwhelm a downstream database.",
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
            "**Push SQL transforms down** to the warehouse when data is already there.",
            "**Right-size executors**: check CPU and memory metrics before adding nodes.",
            "**Autoscaling and auto-termination.**",
            "Every job **idempotent**, so retries after spot interruptions are safe.",
            "**Pin container image versions** for reproducible runs.",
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
        "Lambda vs Glue for ETL?",
        "What are spot or preemptible instances and when are they safe?",
        "What is the difference between Cloud Run services and Cloud Run jobs?",
        "How do you choose between Kubernetes and serverless containers?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why is a function a poor fit for converting a 40 GB file?", md: "Functions have **time, memory and temporary-disk limits**. Use a container job or Spark." },
            { title: "Which part of a Spark job should not run on spot capacity?", md: "The **driver**. Losing it fails the whole job; losing an executor only retries its tasks." },
            { title: "What is a cold start?", md: "Extra latency when the platform must **create a new execution environment** before running your function, e.g. after idle time or during scale-out." },
            { title: "Spot or preemptible: when is it safe?", md: "Discounted spare capacity, reclaimable at short notice. **Safe** for stateless, retryable work (Spark executors, batch tasks); **unsafe** for drivers, databases or anything with a strict deadline and no fallback." },
          ],
        },
        {
          type: "comparison",
          title: "Three choices interviewers ask about",
          columns: [{ title: "First" }, { title: "Second" }],
          rows: [
            { label: "Lambda vs Glue", cells: ["**Lambda**: small, short, event-driven tasks within its time and memory limits; often triggers or validates", "**Glue**: distributed Spark over large data; transforms"] },
            { label: "Cloud Run services vs jobs", cells: ["**Services**: handle HTTP requests, scale with traffic", "**Jobs**: run containers to completion, with task counts and retries: batch ETL"] },
            { label: "Kubernetes vs serverless containers", cells: ["**Kubernetes**: control over networking, scheduling, long-running work; you operate the cluster", "**Serverless containers**: no cluster management, scale to zero, fewer knobs"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "VMs > containers > serverless containers > functions: less control, less ops.",
    "Functions: short, event-driven, time-limited.",
    "Managed Spark for big transforms: Glue/EMR, Databricks/Synapse, Dataproc.",
    "Spot for executors, never the driver.",
    "Scale to zero; auto-terminate clusters.",
    "Prefer in-warehouse SQL when data is already there.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the event-driven ingestion diagram in section 6 with the same nodes and edges." }],
});
