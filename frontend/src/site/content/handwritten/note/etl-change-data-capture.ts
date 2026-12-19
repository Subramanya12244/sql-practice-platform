import { defineHandwrittenNote } from "../../../lib/dual/types";

const SHIPPERS = "CREATE TABLE shippers (shipper_id int PRIMARY KEY, company_name text NOT NULL, phone text);\nINSERT INTO shippers VALUES (1, 'Speedy Express', '(503) 555-9831'), (2, 'United Package', '(503) 555-3199'), (3, 'Federal Shipping', '(503) 555-9931');";

/** Handwritten counterpart of content/notes/etl/etl-change-data-capture.md (/notes/etl-change-data-capture). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:etl-change-data-capture",
  sourceHash: "bd4a94d5f119",
  title: "Change Data Capture: every insert, update and delete, in order",
  summary: "CDC delivers row-level changes from a source as an ordered stream of events with a position; timestamp polling misses deletes, triggers add write cost, and log-based CDC (PostgreSQL logical decoding, replication slots, Debezium) is complete, so consumers snapshot first, then apply events idempotently by key and position.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. Source issue annotated on the code: pg_logical_slot_get_changes needs a test_decoding slot, a pgoutput slot is read by a replication client (correct: pgoutput is binary); trigger CDC and change-batch apply verbatim with DROP guards; two-pass timeline marked simulated with executed values; offset-commit compare correct.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: changes, not states",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Change Data Capture (CDC)", md: "Identifies and delivers **row-level changes** (insert, update, delete) from a source, usually as an **ordered stream of change events** with before/after values and a **position** (LSN, offset)." },
        {
          type: "compare",
          left: { title: "Incremental query", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Sees only the **latest state**.", "**Misses deletes**."] }] },
          right: { title: "CDC", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["**Every change, in order.**", "Low latency."] }] },
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Captures **hard deletes** and **every intermediate version**.",
            "Near-real-time replication with **low load** on the source.",
            "Foundation of **streaming pipelines** and **SCD Type 2** history.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: three ways to capture",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "Three CDC approaches",
          columns: [{ title: "Mechanism" }, { title: "Pros" }, { title: "Cons" }],
          rows: [
            { label: "Timestamp-based", cells: ["poll `updated_at > watermark`", "simple, no DB setup", "**misses deletes** and intermediate updates; needs a reliable column"], verdict: "bad" },
            { label: "Trigger-based", cells: ["triggers write to an audit/change table", "captures deletes; works anywhere", "**write overhead** on every transaction; triggers to maintain"], verdict: "neutral" },
            { label: "Log-based", cells: ["read the transaction log (PostgreSQL WAL via logical decoding, MySQL binlog)", "**complete, ordered, low overhead**", "needs privileges and setup; log retention to manage"], verdict: "good" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why polling misses what the log keeps",
            desc: "Between two polls a row is inserted, updated and deleted. The poll after it sees nothing, because the row no longer exists. The transaction log recorded all three changes, so log-based CDC delivers I, U and D in order.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ch", label: "I, then U, then D", sub: "between two polls", tone: "definition" },
              { id: "poll", label: "poll updated_at", sub: "row is gone", tone: "warning" },
              { id: "none", label: "sees nothing" },
              { id: "log", label: "transaction log", sub: "WAL or binlog", shape: "db" },
              { id: "all", label: "I, U, D in order", tone: "result" },
            ],
            edges: [
              { from: "ch", to: "poll" },
              { from: "poll", to: "none" },
              { from: "ch", to: "log", label: "every write logged" },
              { from: "log", to: "all", label: "decoded" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "PostgreSQL log-based CDC", md: "Logical replication slots (`wal_level = logical`) and an output plugin like `pgoutput`; tools such as **Debezium** publish the changes to Kafka.", tone: "definition" },
            { term: "Consumers", md: "Apply events **in order**, keyed by primary key, and **remember the last applied position** so restarts resume correctly." },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: publication, slot, Debezium config",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          caption: "PostgreSQL log-based CDC (requires `wal_level = logical` and replication privileges).",
          code: "CREATE PUBLICATION orders_pub FOR TABLE orders, order_details;\nSELECT pg_create_logical_replication_slot('etl_slot', 'pgoutput');\n-- or with the test_decoding plugin to peek at changes:\nSELECT * FROM pg_logical_slot_get_changes('etl_slot', NULL, NULL);",
          annotations: [
            { line: 1, note: "Which tables `pgoutput` publishes." },
            { line: 2, note: "The slot keeps WAL until the consumer confirms.", tone: "warning" },
            { line: 4, note: "Text output needs a slot created with `test_decoding`; a `pgoutput` slot is read by a replication client such as Debezium.", tone: "advanced" },
          ],
        },
        {
          type: "code", lang: "text",
          caption: "Debezium connector configuration (abridged).",
          code: "{\n  \"connector.class\": \"io.debezium.connector.postgresql.PostgresConnector\",\n  \"database.hostname\": \"db\",\n  \"database.dbname\": \"northwind\",\n  \"plugin.name\": \"pgoutput\",\n  \"slot.name\": \"etl_slot\",\n  \"table.include.list\": \"public.orders\",\n  \"topic.prefix\": \"nw\"\n}",
          annotations: [
            { line: 5, note: "Same plugin and slot as above.", tone: "definition" },
            { line: 7, note: "Capture only `public.orders`." },
            { line: 8, note: "Topics are named from this prefix." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: trigger-based capture, then applying a batch",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A trigger logs every change on shippers (as printed)",
            lang: "sql",
            setup: "DROP TABLE IF EXISTS pg_temp.shippers_changes;\nDROP FUNCTION IF EXISTS pg_temp.capture_shipper();\n" + SHIPPERS,
            code: "CREATE TEMP TABLE shippers_changes (\n  change_id  BIGSERIAL PRIMARY KEY,\n  op         CHAR(1) NOT NULL,\n  shipper_id INT NOT NULL,\n  row_data   JSONB,\n  changed_at TIMESTAMPTZ DEFAULT clock_timestamp()\n);\n\nCREATE FUNCTION pg_temp.capture_shipper() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  IF TG_OP = 'DELETE' THEN\n    INSERT INTO shippers_changes(op, shipper_id, row_data) VALUES ('D', OLD.shipper_id, to_jsonb(OLD));\n    RETURN OLD;\n  END IF;\n  INSERT INTO shippers_changes(op, shipper_id, row_data) VALUES (left(TG_OP, 1), NEW.shipper_id, to_jsonb(NEW));\n  RETURN NEW;\nEND $$;\n\nCREATE TRIGGER shippers_cdc AFTER INSERT OR UPDATE OR DELETE ON shippers\nFOR EACH ROW EXECUTE FUNCTION pg_temp.capture_shipper();\n\nINSERT INTO shippers (shipper_id, company_name) VALUES (99, 'Test Freight');\nUPDATE shippers SET company_name = 'Test Freight Ltd' WHERE shipper_id = 99;\nDELETE FROM shippers WHERE shipper_id = 99;\n\nSELECT change_id, op, shipper_id, row_data->>'company_name' AS company_name\nFROM shippers_changes ORDER BY change_id",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["change_id", "op", "shipper_id", "company_name"],
              rows: [["1", "I", "99", "Test Freight"], ["2", "U", "99", "Test Freight Ltd"], ["3", "D", "99", "Test Freight Ltd"]],
            },
            walkthrough: [
              { lines: [1, 7], md: "The **change table**: an ordered id, the operation, the key and the row as JSON." },
              { lines: [11, 14], md: "A delete logs the **old** row (`OLD`) with op `D`." },
              { lines: [15, 16], md: "Insert and update log the **new** row; `left(TG_OP, 1)` gives `I` or `U`." },
              { lines: [22, 24], md: "Three writes to shipper 99: the row ends up **gone**, but all three changes are logged." },
            ],
            outputNote: "The SQL is the printed note's; the three `shippers` rows are Northwind's. The setup's first two lines only clear temp objects left by an earlier run. `changed_at` is not selected, so the output does not depend on the clock.",
          },
        },
        {
          type: "example",
          example: {
            title: "Apply a change batch to a replica (as printed)",
            lang: "sql",
            setup: "DROP TABLE IF EXISTS pg_temp.replica_shippers, pg_temp.change_batch, pg_temp.latest;\n" + SHIPPERS,
            code: "CREATE TEMP TABLE replica_shippers AS SELECT shipper_id, company_name FROM shippers;\nALTER TABLE replica_shippers ADD PRIMARY KEY (shipper_id);\n\nCREATE TEMP TABLE change_batch (lsn INT, op CHAR(1), shipper_id INT, company_name TEXT);\nINSERT INTO change_batch VALUES\n  (1, 'I', 50, 'New Co'), (2, 'U', 50, 'New Co Ltd'), (3, 'U', 1, 'Renamed Express'), (4, 'D', 2, NULL);\n\nCREATE TEMP TABLE latest AS\nSELECT DISTINCT ON (shipper_id) * FROM change_batch ORDER BY shipper_id, lsn DESC;\n\nDELETE FROM replica_shippers r USING latest l WHERE l.op = 'D' AND r.shipper_id = l.shipper_id;\n\nINSERT INTO replica_shippers (shipper_id, company_name)\nSELECT shipper_id, company_name FROM latest WHERE op <> 'D'\nON CONFLICT (shipper_id) DO UPDATE SET company_name = EXCLUDED.company_name;\n\nSELECT * FROM replica_shippers ORDER BY shipper_id",
            run: "pglite",
            output: { kind: "table", columns: ["shipper_id", "company_name"], rows: [["1", "Renamed Express"], ["3", "Federal Shipping"], ["50", "New Co Ltd"]] },
            walkthrough: [
              { lines: [1, 2], md: "The replica starts as a copy of shippers 1, 2, 3." },
              { lines: [8, 9], md: "**Collapse**: keep only the latest event per key (shipper 50: `U` at lsn 2 wins over `I`)." },
              { lines: [11, 11], md: "Latest event `D`: delete shipper 2." },
              { lines: [13, 15], md: "Everything else: **upsert** by key." },
            ],
            outputNote: "The SQL is the printed note's, on Northwind's three shippers. The setup's first line only clears temp tables left by an earlier run.",
          },
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["shipper_id", "company_name"], rows: [[1, "Speedy Express"], [2, "United Package"], [3, "Federal Shipping"]], caption: "replica before" },
            { type: "table", columns: ["lsn", "op", "shipper_id", "company_name"], rows: [[1, "I", 50, "New Co"], [2, "U", 50, "New Co Ltd"], [3, "U", 1, "Renamed Express"], [4, "D", 2, null]], caption: "change_batch", tone: "definition" },
          ],
          op: "latest per key, then delete or upsert",
          opLang: "text",
          output: { type: "table", columns: ["shipper_id", "company_name"], rows: [[1, "Renamed Express"], [3, "Federal Shipping"], [50, "New Co Ltd"]], caption: "replica after", highlightRows: [0, 2], tone: "result" },
          caption: "Values from the executed example above.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: WAL to warehouse",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Log-based CDC end to end",
            desc: "Application writes go to PostgreSQL, which records them in the WAL. A logical replication slot decodes the WAL for a CDC connector, which publishes to a change topic. An apply job consumes the topic, upserts or deletes, and writes to the warehouse.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "app", label: "Application writes", shape: "actor" },
              { id: "db", label: "PostgreSQL", shape: "db" },
              { id: "wal", label: "WAL", shape: "doc" },
              { id: "slot", label: "Logical replication slot", tone: "definition" },
              { id: "dbz", label: "CDC connector", shape: "service" },
              { id: "topic", label: "Change topic", shape: "queue" },
              { id: "apply", label: "Apply job", sub: "upsert/delete" },
              { id: "dwh", label: "Warehouse", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "app", to: "db" },
              { from: "db", to: "wal" },
              { from: "wal", to: "slot" },
              { from: "slot", to: "dbz" },
              { from: "dbz", to: "topic" },
              { from: "topic", to: "apply" },
              { from: "apply", to: "dwh" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges. The apply job consumes **in order** and commits its position **after** applying.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: idempotent apply with an offset checkpoint",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Replaying from an old offset does not corrupt the target (as printed)",
            lang: "python",
            code: "import json\n\nevents = [json.dumps(e) for e in [\n    {\"lsn\": 1, \"op\": \"c\", \"key\": 1, \"after\": {\"name\": \"Speedy\", \"city\": \"Berlin\"}},\n    {\"lsn\": 2, \"op\": \"c\", \"key\": 2, \"after\": {\"name\": \"United\", \"city\": \"Paris\"}},\n    {\"lsn\": 3, \"op\": \"u\", \"key\": 1, \"after\": {\"name\": \"Speedy\", \"city\": \"Hamburg\"}},\n    {\"lsn\": 4, \"op\": \"d\", \"key\": 2, \"after\": None},\n]]\n\ntarget, state = {}, {\"applied_lsn\": 0}\n\ndef apply(stream):\n    for raw in stream:\n        e = json.loads(raw)\n        if e[\"lsn\"] <= state[\"applied_lsn\"]:\n            continue  # already applied: skip duplicates on replay\n        if e[\"op\"] == \"d\":\n            target.pop(e[\"key\"], None)\n        else:\n            target[e[\"key\"]] = e[\"after\"]\n        state[\"applied_lsn\"] = e[\"lsn\"]  # checkpoint after apply\n\napply(events[:3])\napply(events)        # consumer restarted from offset 0: replays 1-3, applies 4\nprint(target, state)\nassert target == {1: {\"name\": \"Speedy\", \"city\": \"Hamburg\"}} and state[\"applied_lsn\"] == 4",
            run: "cpython",
            output: { kind: "text", text: "{1: {'name': 'Speedy', 'city': 'Hamburg'}} {'applied_lsn': 4}" },
            walkthrough: [
              { lines: [3, 8], md: "Four ordered events: create 1, create 2, update 1, delete 2." },
              { lines: [15, 16], md: "**Idempotency**: an event at or below the checkpoint is skipped." },
              { lines: [17, 20], md: "Delete or upsert **by key**." },
              { lines: [21, 21], md: "Checkpoint **after** the write, never before." },
              { lines: [23, 24], md: "First pass applies 1-3; the restart replays 1-3 (skipped) and applies 4." },
            ],
            outputNote: "The printed note's program, run unchanged; the printed note does not show its output.",
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Two passes over the stream",
            desc: "Pass 1 applies lsn 1, 2 and 3, leaving the checkpoint at 3. The consumer restarts from offset 0. Pass 2 skips lsn 1 to 3 because they are at or below the checkpoint, and applies lsn 4, deleting key 2. Final checkpoint 4.",
            provenance: "simulated",
            nodes: [
              { id: "p1", label: "pass 1: lsn 1-3", sub: "applied, checkpoint 3" },
              { id: "rs", label: "restart at offset 0", tone: "warning" },
              { id: "p2", label: "pass 2: lsn 1-3", sub: "skipped (<= 3)" },
              { id: "l4", label: "lsn 4 applied", sub: "key 2 deleted", tone: "result" },
            ],
            edges: [
              { from: "p1", to: "rs" },
              { from: "rs", to: "p2", label: "replay" },
              { from: "p2", to: "l4" },
            ],
            caption: "Values from the executed program: final target `{1: Hamburg}`, `applied_lsn` 4.",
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
          type: "compare",
          left: { title: "Commit offset, then write", tone: "warning", blocks: [{ type: "prose", md: "A crash in between: the event is marked done but never written. **Data loss.**" }] },
          right: { title: "Write, then commit offset", tone: "result", blocks: [{ type: "prose", md: "A crash in between: the event is **redelivered**, and the idempotent apply makes it harmless." }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Calling timestamp polling \"CDC\" and expecting deletes.",
            "Applying events **out of order** (e.g. parallel consumers on the same key).",
            "Forgetting the **initial snapshot**: CDC only sends changes after the slot was created.",
            "Leaving unused replication slots that **retain WAL**.",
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
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Snapshot first, then stream",
            desc: "Create the slot, which fixes a starting position. Take a consistent snapshot tied to that position and load it. Then stream changes from the slot position onward.",
            provenance: "conceptual",
            nodes: [
              { id: "slot", label: "create slot", sub: "start position" },
              { id: "snap", label: "consistent snapshot", sub: "load existing rows", tone: "definition" },
              { id: "str", label: "stream changes", sub: "from slot position", tone: "result" },
            ],
            edges: [
              { from: "slot", to: "snap" },
              { from: "snap", to: "str" },
            ],
          },
        },
        {
          type: "bullets", style: "check",
          items: [
            "Partition topics **by primary key** to keep per-key ordering.",
            "Idempotent apply: skip `lsn <= applied`, upsert by key.",
            "Monitor **replication slot lag** and WAL size.",
            "`REPLICA IDENTITY FULL` only when you need full before-images.",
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
        "Compare log-based, trigger-based and timestamp-based CDC.",
        "How does PostgreSQL support log-based CDC?",
        "How do you guarantee correctness with at-least-once delivery?",
        "How do you start CDC on a table with existing data?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Busy 500 GB PostgreSQL table, deletes matter: which approach?", md: "**Log-based** via logical decoding (e.g. Debezium with `pgoutput`): complete, ordered, low write overhead." },
            { title: "A slot's consumer stops for days. What happens?", md: "PostgreSQL keeps WAL for the slot and **disk fills up**. Monitor slot lag; drop or advance abandoned slots.", tone: "warning" },
            { title: "Why collapse a batch to the latest event per key?", md: "Less work, and no key twice in one upsert statement, which PostgreSQL rejects." },
            { title: "Compare the three approaches.", md: "Timestamp: simple polling, misses deletes and intermediate changes. Trigger: captures everything, slows every write. Log-based: complete, low overhead, needs setup and slot management." },
            { title: "How does PostgreSQL support log-based CDC?", md: "Logical decoding: with `wal_level = logical`, a replication slot decodes WAL through an output plugin (`pgoutput`, `wal2json`, `test_decoding`) and retains WAL until the consumer confirms." },
            { title: "Correctness with at-least-once delivery?", md: "Idempotent apply: track the last applied position, upsert/delete by key, so redelivered events have no extra effect." },
            { title: "Start CDC on a table with existing data?", md: "Consistent snapshot tied to the slot's start position, load it, then apply changes from that position." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "CDC delivers inserts, updates and deletes in order.",
    "Timestamp polling misses deletes; triggers add write cost; log-based is complete.",
    "PostgreSQL: logical decoding, replication slots, `pgoutput`.",
    "Snapshot first, then stream.",
    "Apply idempotently by key and position.",
    "Monitor slot lag to avoid WAL bloat.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 4, reason: "Mermaid flowchart source; redrawn natively as the WAL-to-warehouse diagram in section 6 with the same nodes and edges." }],
});
