import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): gap note. Parquet is named in many notes but had no dedicated explanation (A_CONTENT_AUDIT §6). No speed numbers by design. */
export default defineConceptNote({
  version: 1,
  id: "de-file-formats",
  subject: "data-engineering",
  category: "Storage",
  title: "Data file formats: CSV, JSON, Avro, Parquet and ORC",
  difficulty: "Beginner",
  summary: "Row formats (CSV, JSON Lines, Avro) store one record after another and suit writing and exchanging records; columnar formats (Parquet, ORC) store each column together with statistics and suit analytical reads.",
  keywords: ["file formats", "csv", "json lines", "parquet", "avro", "orc", "columnar", "row-oriented", "row group", "column chunk", "schema evolution", "compression"],
  tags: ["storage", "file-formats", "data-lakes", "parquet"],
  estMinutes: 15,
  topics: ["de-data-lakes", "de-data-ingestion"],
  prerequisites: ["klib:de-fundamentals"],
  related: ["note:cloud-object-storage", "note:cloud-data-lakes", "note:spark-partitioning", "note:python-csv-json", "klib:de-kafka"],
  status: "published",
  covers: {
    tags: ["parquet", "csv", "json", "file formats", "parsing"],
    learningTopics: ["python-csv-json", "cloud-object-storage", "cloud-data-lakes"],
    notes: ["python-csv-json", "cloud-object-storage", "cloud-data-lakes"],
  },

  learn: [
    "The difference between row-oriented and column-oriented layouts and which workloads each serves.",
    "What CSV and JSON lose (types, nulls, schema) and why that matters in pipelines.",
    "How a Parquet file is organised: row groups, column chunks, pages and footer metadata with statistics.",
    "Where Avro and ORC fit: Avro for record streams with schema evolution, ORC as the other big columnar format.",
  ],
  definition:
    "A **data file format** defines how records are laid out as bytes. **Row-oriented** formats (CSV, JSON Lines, Avro) write all fields of a record together, record after record. **Column-oriented** formats (Parquet, ORC) split the rows into large groups and, inside each group, store all values of one column together, with metadata such as the schema and per-column minimum and maximum values.",
  why:
    "The format decides what a reader must touch, what types survive the trip and whether a schema can change safely. An analytical query that sums one column of a wide table only needs that column, which a columnar file can read on its own while skipping groups whose statistics rule them out; a CSV must be parsed field by field, row by row, and every value comes back as text. Choosing the format per stage (exchange, landing, analytics) avoids type bugs and wasted reads.",
  analogy:
    "A row format is a stack of filled-in forms: easy to add one more form, slow to total one box across all forms. A columnar format is a spreadsheet stored column by column: totalling one column means reading one strip of paper.",
  howItWorks: [
    {
      heading: "The five formats at a glance",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Layout" }, { title: "Schema and types" }, { title: "Typical use" }],
          rows: [
            { label: "CSV", cells: ["Row, plain text.", "None: every value is text, no standard null, header row optional (RFC 4180 describes the common dialect).", "Exchange with people and legacy systems; small exports."] },
            { label: "JSON / JSON Lines", cells: ["Row, text; JSON Lines puts one object per line.", "Self-describing per record: strings, numbers, booleans, null, nesting. No dates or decimals, no enforced schema.", "APIs, logs, semi-structured events."] },
            { label: "Avro", cells: ["Row, binary; object container files with blocks and sync markers.", "Schema (JSON) stored in the file header; reader and writer schemas resolve schema evolution.", "Kafka messages with a schema registry; landing record streams."] },
            { label: "Parquet", cells: ["Columnar, binary: row groups → column chunks → pages.", "Schema and statistics in the footer; nested types supported.", "Data lakes, lakehouse tables, Spark and warehouse external tables."] },
            { label: "ORC", cells: ["Columnar, binary: stripes with index data, row data and a stripe footer.", "Schema, statistics and lightweight indexes in footers.", "Hive-era lakes and engines with strong ORC support."] },
          ],
          note: "Lakehouse table formats (Delta Lake, Apache Iceberg, Apache Hudi) are a layer above: they add transaction logs and metadata on top of Parquet (or ORC/Avro) data files.",
        },
      ],
    },
    {
      heading: "Inside a Parquet file",
      blocks: [
        { type: "bullets", style: "number", items: [
          "The file starts and ends with the magic bytes `PAR1`.",
          "Rows are split into **row groups**. Inside a row group, each column is stored as a **column chunk**, which is divided into **pages** (the unit of encoding and compression).",
          "The **footer** holds the file metadata: schema, row groups, and per column chunk its location, encodings, compression codec and **statistics** (min, max, null count).",
          "A reader reads the footer first, then fetches only the column chunks it needs (**projection**) and skips row groups whose statistics cannot match the filter (**predicate pushdown**).",
          "Encodings such as dictionary encoding and run-length / bit-packing shrink repetitive columns; pages can then be compressed (Snappy, Gzip, ZSTD and others).",
        ] },
      ],
    },
    {
      heading: "Practical rules",
      blocks: [
        { type: "bullets", items: [
          "Land data in the format it arrives in (keep the raw copy), convert to Parquet for analytics.",
          "Avoid many tiny files: each file has metadata overhead and too many small row groups weaken statistics.",
          "Sort or partition by common filter columns so row group min/max ranges are narrow and skipping works.",
          "Whole-file compression like gzip on a CSV makes the file unsplittable for parallel readers; columnar formats compress inside pages, so the file stays splittable by row group.",
        ] },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "Physical layout of a Parquet file",
        desc: "A Parquet file has a PAR1 header, then row group 1 and row group 2. Each row group contains one column chunk per column: order_id, country and amount. Each column chunk contains pages. The footer at the end stores the schema and, for every column chunk, its offset, encoding, codec and min, max and null count statistics, followed by the footer length and PAR1.",
        provenance: "conceptual",
        direction: "down",
        groups: [
          { id: "rg1", label: "Row group 1 (rows 1..N)", tone: "definition" },
          { id: "rg2", label: "Row group 2 (rows N+1..M)", tone: "definition" },
          { id: "footer", label: "Footer (file metadata)", tone: "advanced", style: "dashed" },
        ],
        nodes: [
          { id: "magic1", label: "PAR1", shape: "pill" },
          { id: "c1a", label: "column chunk: order_id", sub: "pages", shape: "doc", group: "rg1" },
          { id: "c1b", label: "column chunk: country", sub: "dictionary-encoded pages", shape: "doc", group: "rg1" },
          { id: "c1c", label: "column chunk: amount", sub: "pages", shape: "doc", group: "rg1", tone: "result" },
          { id: "c2a", label: "column chunk: order_id", shape: "doc", group: "rg2" },
          { id: "c2b", label: "column chunk: country", shape: "doc", group: "rg2" },
          { id: "c2c", label: "column chunk: amount", shape: "doc", group: "rg2", tone: "result" },
          { id: "meta", label: "schema + row group metadata", sub: "per chunk: offset, encoding, codec, min/max/nulls", shape: "note", group: "footer" },
          { id: "magic2", label: "footer length + PAR1", shape: "pill", group: "footer" },
        ],
        edges: [
          { from: "magic1", to: "c1a" },
          { from: "c1c", to: "c2a", style: "dotted" },
          { from: "c2c", to: "meta", style: "dotted" },
          { id: "read1", from: "meta", to: "c1c", label: "SUM(amount) reads only these", kind: "relates", style: "dashed", tone: "result" },
          { id: "read2", from: "meta", to: "c2c", kind: "relates", style: "dashed", tone: "result" },
        ],
        steps: [
          { label: "Rows are grouped into row groups", show: ["magic1", "c1a", "c1b", "c1c", "c2a", "c2b", "c2c"] },
          { label: "The footer describes every column chunk, with statistics", show: ["meta", "magic2"] },
          { label: "A query on amount reads the footer, then only the amount chunks", show: ["read1", "read2"] },
        ],
        caption: "Reading `SUM(amount)` touches the footer and the `amount` chunks, never `order_id` or `country`.",
      },
    },
  ],
  examples: [
    {
      title: "What survives a round trip, and a simulation of row vs columnar layout",
      lang: "python",
      code: `import csv, io, json

rows = [
    {"order_id": 1, "country": "IN", "amount": 120.5, "coupon": None},
    {"order_id": 2, "country": "UK", "amount": 40.0, "coupon": "SPRING"},
    {"order_id": 3, "country": "IN", "amount": 300.0, "coupon": None},
]

# CSV: text cells only, no types, no real null
buf = io.StringIO()
writer = csv.DictWriter(buf, fieldnames=list(rows[0]))
writer.writeheader()
writer.writerows(rows)
back = next(csv.DictReader(io.StringIO(buf.getvalue())))
print("CSV  :", {k: type(v).__name__ for k, v in back.items()}, repr(back["coupon"]))

# JSON Lines: numbers, strings and null survive; still one self-describing record per line
jsonl = "\\n".join(json.dumps(r) for r in rows)
back = json.loads(jsonl.splitlines()[0])
print("JSONL:", {k: type(v).__name__ for k, v in back.items()})

# Simulation of the two physical layouts (not a real Parquet writer)
row_layout = [list(r.values()) for r in rows]                 # CSV/JSON/Avro: record after record
col_layout = {k: [r[k] for r in rows] for k in rows[0]}       # Parquet/ORC: column after column
print("row-oriented   :", row_layout)
print("column-oriented:", col_layout)

# "SUM(amount)" touches every value of every row in the row layout, one column chunk in the columnar one
touched_row = sum(len(r) for r in row_layout)
touched_col = len(col_layout["amount"])
print("values touched for SUM(amount): row", touched_row, "| columnar", touched_col)
print("distinct countries (dictionary encoding candidate):", sorted(set(col_layout["country"])))`,
      run: "cpython",
      output: {
        kind: "text",
        text: `CSV  : {'order_id': 'str', 'country': 'str', 'amount': 'str', 'coupon': 'str'} ''
JSONL: {'order_id': 'int', 'country': 'str', 'amount': 'float', 'coupon': 'NoneType'}
row-oriented   : [[1, 'IN', 120.5, None], [2, 'UK', 40.0, 'SPRING'], [3, 'IN', 300.0, None]]
column-oriented: {'order_id': [1, 2, 3], 'country': ['IN', 'UK', 'IN'], 'amount': [120.5, 40.0, 300.0], 'coupon': [None, 'SPRING', None]}
values touched for SUM(amount): row 12 | columnar 3
distinct countries (dictionary encoding candidate): ['IN', 'UK']`,
      },
      walkthrough: [
        { lines: [9, 15], md: "CSV writes every value as text. Reading it back gives strings only, and `None` became an empty string: the reader cannot tell a missing coupon from an empty one." },
        { lines: [17, 20], md: "JSON Lines keeps numbers, strings and `null`, one object per line. It still has no date or decimal type and no enforced schema." },
        { lines: [22, 26], md: "A simulation, not a Parquet writer: the same rows laid out record by record versus column by column." },
        { lines: [28, 32], md: "Counting values a reader must touch to sum `amount`: all 12 in the row layout, only the 3 values of one column in the columnar layout. The repeated `country` values are what dictionary encoding stores once." },
      ],
    },
    {
      title: "Writing Parquet and reading its metadata with pyarrow",
      lang: "python",
      code: `import pyarrow as pa
import pyarrow.parquet as pq

table = pa.table({"order_id": [1, 2, 3], "country": ["IN", "UK", "IN"], "amount": [120.5, 40.0, 300.0]})
pq.write_table(table, "orders.parquet", row_group_size=2, compression="zstd")

meta = pq.ParquetFile("orders.parquet").metadata
print(meta.num_row_groups, meta.num_columns)
stats = meta.row_group(0).column(2).statistics
print(stats.min, stats.max, stats.null_count)
print(pq.read_table("orders.parquet", columns=["amount"]).column_names)`,
      run: "none",
      output: { kind: "text", text: "2 3\n40.0 120.5 0\n['amount']" },
      walkthrough: [
        { lines: [4, 5], md: "`row_group_size=2` splits three rows into two row groups; pages are compressed with ZSTD." },
        { lines: [7, 8], md: "The footer metadata reports 2 row groups and 3 columns without reading any data pages." },
        { lines: [9, 10], md: "Row group 0 holds orders 1 and 2, so the `amount` statistics are min 40.0, max 120.5, no nulls: what a reader uses to skip groups." },
        { lines: [11, 11], md: "`columns=[\"amount\"]` reads only that column's chunks (projection)." },
      ],
      outputNote: "Illustrative: pyarrow is not installed in the verified runner (stdlib, pandas and numpy only). The output shown is what this code is expected to print, derived from the data; it was not executed here.",
    },
  ],
  mistakes: [
    {
      title: "Trusting CSV types",
      wrong: { md: "Loading a CSV and assuming `00123` stays a string id and `2026-03-01` is a date." },
      right: { md: "Declare the schema on read (`dtype=`, `parse_dates=`, or an explicit table DDL) and validate it." },
      why: "CSV carries no types; readers guess, and guesses drop leading zeros, misread dates and turn missing values into empty strings.",
    },
    {
      title: "Writing thousands of tiny Parquet files",
      wrong: { md: "A streaming job writing one Parquet file per few records into the lake." },
      right: { md: "Batch writes into reasonably sized files, or compact small files on a schedule (table formats provide compaction)." },
      why: "Every file and row group carries metadata; many tiny ones add overhead and give weak statistics for skipping.",
    },
    {
      title: "Using Parquet as a record-by-record exchange format",
      wrong: { md: "Appending single events to a Parquet file as they arrive." },
      right: { md: "Use a row format (Avro, JSON Lines) or a log like Kafka for record-at-a-time writes; convert to Parquet in batches." },
      why: "Parquet files are written in large row groups and are immutable once closed; appending one row means rewriting or adding a new file.",
    },
  ],
  whenToUse: [
    "Parquet or ORC: analytical tables in a lake or lakehouse that are read by column with filters.",
    "Avro: record streams and messages that need a schema and safe schema evolution (Kafka with a schema registry).",
    "JSON Lines: semi-structured logs and API payloads at the landing stage.",
    "CSV: handing data to people or legacy tools, and small exports.",
  ],
  whenNotToUse: [
    "Do not use CSV as the long-term analytical store: no types, no schema, no statistics.",
    "Do not use columnar files for workloads that update or read single records by key: use a database.",
  ],
  interview: [
    { q: "Row-oriented vs column-oriented: when is each better?", a: "Row formats keep a record's fields together, which suits writing and reading whole records (OLTP, message exchange). Columnar formats keep each column together, which suits analytical scans of a few columns over many rows and compresses repetitive values well.", level: "Beginner" },
    { q: "How is a Parquet file structured?", a: "Rows are divided into row groups; each row group has one column chunk per column, made of pages. The footer stores the schema and per-chunk metadata including encodings, codec and min/max/null statistics, so readers can project columns and skip row groups.", level: "Intermediate" },
    { q: "Why is Avro popular with Kafka?", a: "It is a compact binary row format with an explicit schema; with a schema registry each message carries only a schema id, and reader/writer schema resolution allows compatible evolution such as adding fields with defaults.", level: "Intermediate" },
    { q: "What is predicate pushdown in Parquet?", a: "The reader evaluates a filter against row group statistics in the footer and skips groups whose min/max range cannot match, so it never reads their pages.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "note:cloud-object-storage", label: "Theory note: cloud object storage", href: "/notes/cloud-object-storage" },
    { entryId: "note:cloud-data-lakes", label: "Theory note: data lakes and table formats", href: "/notes/cloud-data-lakes" },
    { entryId: "note:python-csv-json", label: "Theory note: CSV and JSON in Python", href: "/notes/python-csv-json" },
    { entryId: "day:e167", label: "Daily e167: reading and writing data with PySpark (Parquet, CSV, JSON)", href: "/daily/engineer/day/167" },
    { entryId: "day:d069", label: "Daily d069: reading and writing CSV, Excel and JSON with pandas", href: "/daily/day/69" },
  ],
  practice: [
    { kind: "python-exercise", ref: "parse-csv-string", href: "/practice/python/parse-csv-string", label: "Parse a CSV string" },
    { kind: "python-exercise", ref: "count-valid-json-lines", href: "/practice/python/count-valid-json-lines", label: "Count valid JSON lines" },
    { kind: "python-exercise", ref: "flatten-json-records", href: "/practice/python/flatten-json-records", label: "Flatten nested JSON records" },
    { kind: "python-exercise", ref: "split-jsonl-good-bad", href: "/practice/python/split-jsonl-good-bad", label: "Split a JSON Lines file into good and rejected" },
    { kind: "daily", ref: "e167", href: "/daily/engineer/day/167", label: "Day 167: Reading and writing data with PySpark" },
  ],
  revision: [
    "Row formats (CSV, JSON Lines, Avro): record after record; good for writing and exchange.",
    "Columnar (Parquet, ORC): column chunks inside row groups/stripes; good for analytical scans.",
    "Parquet footer = schema + per-chunk stats → projection and predicate pushdown.",
    "CSV has no types or nulls; JSON has no dates/decimals; Avro carries a schema and supports evolution.",
    "Avoid tiny files; land raw, convert to Parquet for analytics.",
  ],
  keyTerms: [
    { term: "Row group", md: "A horizontal slice of a Parquet file containing one column chunk per column." },
    { term: "Column chunk", md: "All values of one column within one row group, stored as pages." },
    { term: "Projection", md: "Reading only the columns a query needs." },
    { term: "Predicate pushdown", md: "Skipping data using filters evaluated against stored statistics." },
  ],
  references: [
    "Apache Parquet format specification (File Format, Metadata, Encodings)",
    "Apache Avro specification (Object Container Files, Schema Resolution)",
    "Apache ORC specification (File Tail, Stripes, Indexes)",
    "RFC 4180: Common Format and MIME Type for CSV Files",
    "JSON Lines specification (jsonlines.org)",
  ],
});
