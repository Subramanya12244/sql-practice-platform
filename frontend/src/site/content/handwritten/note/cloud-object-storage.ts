import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/cloud/cloud-object-storage.md (/notes/cloud-object-storage). Converter TD2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:cloud-object-storage",
  sourceHash: "e8fc87e6321f",
  title: "Object storage: buckets, keys and the layout every query depends on",
  summary: "Object storage on S3, ADLS Gen2 and Google Cloud Storage: objects, keys and buckets, flat versus hierarchical namespaces, consistency, listing and renames, storage tiers and lifecycle rules, Hive-style partition layout, file sizing and safe publishing.",
  author: "TD2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX1", notes: ["lead: fixed HTD2 [minor] timeline caption (no 'slower to read'; Glacier needs a restore) and [minor visual] Path scheme row: the abfss path is now two code spans so it can wrap in the PDF. Please re-check content, the PDF outOfPage list and the DOM.", "[minor] syntax / lifecycle timeline diagram caption (cloud-object-storage.ts:144) | \"Cheaper to store at each step, but **dearer and slower to read**.\" | \"Cheaper to store at each step, but **dearer to read**; Glacier objects must also be **restored** before they can be read.\" Reason: STANDARD_IA is read with the same latency as Standard (only a retrieval fee); the source says colder tiers 'may have' retrieval delays.", "[minor visual] definition / comparison 'The three object stores', Path scheme row (cloud-object-storage.ts:65) | the single unbreakable cell `abfss://container@account.dfs.core.windows.net/path` | split it so it can wrap, e.g. cells: \"`abfss://container@account`<br>`.dfs.core.windows.net/path`\" (or move the three path schemes into a short code block below the grid). Evidence: PDF p2 outOfPage fragments 'G', 'gs', 'Pr', 'na', 'St' are the starts of the Google Cloud column (header, gs://, Prefixes, Nearline/namespace, Standard), so that column runs off the page. The web DOM scan is clean. If the lead judges this an engine defect (PDF table cells do not break long code tokens), visual may pass.", "Content otherwise passed. The pruning model is labelled as a model ('key prefixes only; real engines also read file statistics'). Rename compare, conceptmap edges and the 50,000 x 10 KB = 500 MB arithmetic were checked. CLI, JSON and boto3 are verbatim, and the annotation lines are right.", "Checks: printed .md read side by side in full; code verbatim; every annotation and walkthrough line counted; every diagram edge checked against the source flow; gate handwrittenNotes -t note:cloud-object-storage passed; static check 0 broken/longLines/crowded; PDF check 0 missing headings/code lines, no blank pages; lead DOM JSON 390/1280 light/dark bad [] (no overflow, clipping, contrast, heading or console issues).", "HX1 re-check: diff vs pre-fix = line 12, caption l.144, Path scheme cell l.65 only. Caption now says dearer to read plus Glacier restore, matching HTD2 text. Abfss path split into two adjacent code spans (`abfss://container@account` and `.dfs.core.windows.net/path`) so the cell can wrap; still reads as one URL (a thin space shows between the spans; acceptable). de-note-02-fix-pdf.json outOfPage [] (was G/gs/Pr/na/St); DOM JSON desktop/mobile bad [] (text-only change). Gate passed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: where every platform starts",
      kicker: "1",
      covers: ["Introduction", "Why it matters"],
      blocks: [
        { type: "prose", md: "Almost every cloud data platform **starts with object storage**: **cheap, durable, effectively unlimited**, and every engine (Spark, Athena, BigQuery, Synapse) can read it." },
        {
          type: "compare",
          left: { title: "File layout decides", tone: "definition", blocks: [{ type: "prose", md: "**How fast and how cheaply** every downstream query runs." }] },
          right: { title: "Tiers and lifecycle rules decide", tone: "definition", blocks: [{ type: "prose", md: "A **large part of the storage bill**." }] },
        },
      ],
    },
    {
      id: "definition",
      heading: "Definition: an object is bytes, a key and metadata",
      kicker: "2",
      layout: "wide",
      covers: ["Definition"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Anatomy of an object",
            desc: "A bucket (S3, GCS) or container (Azure Blob / ADLS Gen2) holds objects. Each object has a key, which is its name, the bytes themselves, and metadata. Objects are not updated in place: a write replaces the whole object.",
            provenance: "conceptual",
            nodes: [
              { id: "bucket", label: "bucket / container", tone: "definition" },
              { id: "obj", label: "object", sub: "no in-place update", tone: "warning" },
              { id: "key", label: "key", sub: "the object's name" },
              { id: "bytes", label: "bytes", sub: "a blob" },
              { id: "meta", label: "metadata" },
            ],
            edges: [
              { from: "bucket", to: "obj", label: "holds", kind: "relates" },
              { from: "obj", to: "key", label: "named by", kind: "relates" },
              { from: "obj", to: "bytes", label: "contains", kind: "relates" },
              { from: "obj", to: "meta", label: "carries", kind: "relates" },
            ],
            caption: "You write a **whole object** or replace it.",
          },
        },
        {
          type: "comparison",
          title: "The three object stores",
          rowHeader: "Concept",
          columns: [{ title: "AWS S3" }, { title: "Azure ADLS Gen2" }, { title: "Google Cloud Storage" }],
          rows: [
            { label: "Top level", cells: ["Bucket", "Storage account > container", "Bucket"] },
            { label: "Path scheme", cells: ["`s3://bucket/key`", "`abfss://container@account` `.dfs.core.windows.net/path`", "`gs://bucket/object`"] },
            { label: "Directories", cells: ["Key prefixes (flat)", "Real directories (hierarchical namespace)", "Prefixes (flat; optional hierarchical namespace on new buckets)"] },
            { label: "Tiers", cells: ["Standard, Intelligent-Tiering, Standard-IA, Glacier classes", "Hot, Cool, Cold, Archive", "Standard, Nearline, Coldline, Archive"] },
          ],
          note: "The printed note's definition table, as a grid.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: five behaviours to know",
      kicker: "3",
      covers: ["How it works"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "Durability", md: "Data is **replicated** across devices and, depending on the redundancy option, **zones or regions**." },
            { term: "Consistency", md: "S3, GCS and Azure Blob all offer **strong read-after-write consistency** for object writes and lists today.", tone: "result" },
            { term: "Listing", md: "Listing a prefix is an **API call that pages through keys**; millions of tiny files make listing slow." },
            { term: "Renames", md: "On **flat** namespaces a rename is **copy plus delete per object**, so renaming a directory is **not atomic**. ADLS Gen2 hierarchical namespace makes directory renames **atomic**.", tone: "warning" },
            { term: "Tiers", md: "Colder tiers **cost less to store but more to read**, and may have **minimum storage durations** and **retrieval delays**." },
          ],
        },
        {
          type: "compare",
          left: { title: "Flat namespace (S3, GCS default)", tone: "warning", blocks: [{ type: "steps", items: [{ title: "copy object 1, delete object 1" }, { title: "copy object 2, delete object 2" }, { title: "... one pair per object", md: "Readers can see a **half-renamed** folder." }] }] },
          right: { title: "Hierarchical namespace (ADLS Gen2)", tone: "result", blocks: [{ type: "steps", items: [{ title: "rename the directory", md: "**One atomic** operation." }] }] },
          verdict: "Renaming a \"folder\" of N objects: N copies and N deletes, or one directory rename.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: one upload on three clouds, one lifecycle rule",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "aws s3 cp orders.parquet s3://acme-lake/raw/orders/dt=2024-06-01/\naz storage fs file upload --account-name acmelake --file-system raw \\\n  --path orders/dt=2024-06-01/orders.parquet --source orders.parquet --auth-mode login\ngcloud storage cp orders.parquet gs://acme-lake/raw/orders/dt=2024-06-01/",
          caption: "The same upload on each cloud, as printed. Not run here (needs cloud accounts).",
          annotations: [
            { line: 1, note: "AWS: copy into a **date partition prefix**." },
            { line: 2, note: "Azure: the **file system** (container) is `raw` in account `acmelake`." },
            { line: 3, note: "`--auth-mode login`: your Entra identity, **no account key**.", tone: "definition" },
            { line: 4, note: "Google Cloud: same prefix layout." },
          ],
        },
        {
          type: "code", lang: "text",
          code: "{\n  \"Rules\": [{\n    \"ID\": \"raw-orders-tiering\",\n    \"Filter\": {\"Prefix\": \"raw/orders/\"},\n    \"Status\": \"Enabled\",\n    \"Transitions\": [{\"Days\": 30, \"StorageClass\": \"STANDARD_IA\"},\n                    {\"Days\": 180, \"StorageClass\": \"GLACIER\"}],\n    \"Expiration\": {\"Days\": 730}\n  }]\n}",
          caption: "An S3 lifecycle rule that moves old raw data to a colder class and expires it later, as printed.",
          annotations: [
            { line: 4, note: "Applies only under `raw/orders/`." },
            { line: 6, note: "After **30 days**: Standard-IA." },
            { line: 7, note: "After **180 days**: Glacier." },
            { line: 8, note: "After **730 days**: deleted.", tone: "warning" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "One raw object's life under the rule",
            desc: "An object written under raw/orders/ starts in S3 Standard. After 30 days it moves to Standard-IA, after 180 days to Glacier, and after 730 days it expires and is deleted.",
            provenance: "conceptual",
            nodes: [
              { id: "d0", label: "day 0", sub: "Standard", tone: "result" },
              { id: "d30", label: "day 30", sub: "STANDARD_IA" },
              { id: "d180", label: "day 180", sub: "GLACIER", tone: "advanced" },
              { id: "d730", label: "day 730", sub: "expired: deleted", tone: "warning" },
            ],
            edges: [
              { from: "d0", to: "d30", label: "transition" },
              { from: "d30", to: "d180", label: "transition" },
              { from: "d180", to: "d730", label: "expiration" },
            ],
            caption: "Cheaper to store at each step, but **dearer to read**; Glacier objects must also be **restored** before they can be read.",
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: listing a partition, page by page",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import boto3\n\ns3 = boto3.client(\"s3\")\npaginator = s3.get_paginator(\"list_objects_v2\")\ntotal = 0\nfor page in paginator.paginate(Bucket=\"acme-lake\", Prefix=\"raw/orders/dt=2024-06-01/\"):\n    for obj in page.get(\"Contents\", []):\n        total += obj[\"Size\"]\nprint(f\"{total / 1e6:.1f} MB\")",
          caption: "List one partition's objects with boto3, paging correctly, as printed. Needs AWS, so not run here.",
          annotations: [
            { line: 4, note: "A **paginator**: one listing call returns only one page of keys.", tone: "definition" },
            { line: 6, note: "Only keys under **one partition prefix**." },
            { line: 7, note: "`.get(\"Contents\", [])`: an empty page has **no Contents key**.", tone: "warning" },
            { line: 9, note: "Total size in MB.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: landing to curated, raw to cold",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Prefixes as pipeline stages",
            desc: "Ingestion jobs write to landing/ in the hot tier. Files move to raw/ as partitioned Parquet, then to curated/ tables that Spark, Athena, BigQuery and Synapse read. Lifecycle rules age the raw copies into a cold or archive tier after N days.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ingest", label: "ingestion jobs" },
              { id: "landing", label: "landing/", sub: "hot tier" },
              { id: "raw", label: "raw/", sub: "partitioned Parquet", tone: "definition" },
              { id: "curated", label: "curated/ tables", tone: "result" },
              { id: "cold", label: "cold or archive tier", sub: "after N days", tone: "advanced" },
              { id: "engines", label: "query engines", sub: "Spark, Athena, BigQuery" },
            ],
            edges: [
              { from: "ingest", to: "landing" },
              { from: "landing", to: "raw" },
              { from: "raw", to: "curated" },
              { from: "raw", to: "cold", label: "lifecycle rule", style: "dashed" },
              { from: "curated", to: "engines" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges. Engines: Spark, Athena, BigQuery, Synapse.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: an orders feed layout",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "s3://acme-lake/raw/orders/dt=2024-06-01/part-0000.parquet\ns3://acme-lake/raw/orders/dt=2024-06-02/part-0000.parquet\ns3://acme-lake/curated/orders/order_date=2024-06-01/...",
          caption: "Layout for an orders feed, as printed.",
          annotations: [
            { line: 1, note: "`dt=2024-06-01`: a **Hive-style partition**; engines prune on it.", tone: "definition" },
            { line: 3, note: "Curated data partitioned by `order_date`." },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "`key=value` folders are **Hive-style partitions**; engines **prune** on them.",
            "Aim for files of roughly **100 MB to 1 GB**, not thousands of kilobyte files.",
            "Write to a **temporary prefix** and publish via a **table format commit** (Delta, Iceberg) or a **manifest**, so readers never see half-written output.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Pruning on key=value prefixes, and sizing files",
            lang: "python",
            code: "keys = [\n    \"raw/orders/dt=2024-06-01/part-0000.parquet\",\n    \"raw/orders/dt=2024-06-01/part-0001.parquet\",\n    \"raw/orders/dt=2024-06-02/part-0000.parquet\",\n    \"raw/orders/dt=2024-06-03/part-0000.parquet\",\n]\n\ndef partition(key):\n    return dict(part.split(\"=\", 1) for part in key.split(\"/\") if \"=\" in part)\n\nwanted = [k for k in keys if partition(k)[\"dt\"] == \"2024-06-02\"]\nprint(\"read:\", wanted)\nprint(\"skipped:\", len(keys) - len(wanted), \"of\", len(keys))\n\ntotal_mb = 50_000 * 10 / 1000   # 50,000 files of 10 KB\nprint(f\"{total_mb:.0f} MB in 50000 files = {total_mb / 250:.0f} files of 250 MB\")",
            run: "cpython",
            output: { kind: "text", text: "read: ['raw/orders/dt=2024-06-02/part-0000.parquet']\nskipped: 3 of 4\n500 MB in 50000 files = 2 files of 250 MB" },
            walkthrough: [
              { lines: [1, 6], md: "Object keys in the printed layout." },
              { lines: [8, 9], md: "Read `dt=...` straight from the key: the partition value lives **in the path**." },
              { lines: [11, 13], md: "A filter on `dt` keeps one key and **skips the other three without opening them**." },
              { lines: [15, 16], md: "The exercise's 50,000 files of 10 KB are only 500 MB: two files in the target size range." },
            ],
            outputNote: "A model of how engines prune on Hive-style prefixes, executed with CPython; real engines also read file statistics. 250 MB is one choice within the printed 100 MB to 1 GB range.",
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
            "**Public buckets or containers** by accident; block public access at account level.",
            "**Tiny files** from streaming or over-partitioning.",
            "Partitioning by a **high-cardinality column** such as `customer_id`.",
            "Moving data to **cold tiers that are still queried daily**.",
            "Assuming a **directory rename is atomic** on S3 or GCS flat buckets.",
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
            "**Columnar formats** (Parquet, ORC) with compression.",
            "Partition by **date** or another **low-cardinality** filter column.",
            "**Lifecycle rules**, **versioning** for important buckets, **object lock or retention policies** for compliance data.",
            "Keep compute and storage **in the same region**.",
            "Reach storage privately: **VPC endpoints / private endpoints / Private Google Access**.",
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
        "What is the difference between block, file and object storage?",
        "Why does a data lake prefer Parquet over CSV in object storage?",
        "What does the ADLS Gen2 hierarchical namespace add?",
        "How do lifecycle policies save money?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why is renaming a \"folder\" in S3 slow and non-atomic?", md: "S3 has **no folders, only key prefixes**. A rename copies and deletes **each object separately**." },
            { title: "A job writes 50,000 files of 10 KB per day. What follows?", md: "**Slow listing**, high **per-request cost**, and slow queries because engines open many tiny files. **Compact** into larger files." },
            { title: "When is an archive tier a bad choice?", md: "When data is **read often** or needs **fast access**. Archive tiers charge for retrieval, may take **hours to restore** and have minimum storage durations." },
            { title: "Why does a lake prefer Parquet over CSV?", md: "Parquet is **columnar, compressed and stores statistics**: engines read only needed columns and skip row groups. CSV must be **read in full** and has **no types**." },
            { title: "What does the ADLS Gen2 hierarchical namespace add?", md: "**Real directories**, **atomic** directory renames and deletes, and **POSIX-style ACLs**: simpler commits and permissions for analytics engines." },
            { title: "How do lifecycle policies save money?", md: "They **move objects to colder tiers or delete them** automatically by age or prefix, so you do not pay hot-tier prices for data no one reads." },
          ],
        },
        {
          type: "comparison",
          title: "Block, file and object storage",
          rowHeader: "Kind",
          columns: [{ title: "Gives you" }, { title: "Trade-off" }],
          rows: [
            { label: "Block", cells: ["Raw disk volumes", "Attached to **one machine**"] },
            { label: "File", cells: ["A shared **POSIX file system**", "Shared by many machines"] },
            { label: "Object", cells: ["An **HTTP API** over whole objects with keys and metadata", "Scales furthest, cheapest, but **no in-place edits**"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Bucket/container + key + bytes; no in-place updates.",
    "S3 / ADLS Gen2 / GCS; paths `s3://`, `abfss://`, `gs://`.",
    "Strong read-after-write consistency on all three.",
    "Hive-style `key=value` prefixes enable partition pruning.",
    "Avoid tiny files; target large Parquet files.",
    "Lifecycle rules + tiers control storage cost.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the prefixes-as-stages diagram in section 6 with the same nodes and edges." }],
});
