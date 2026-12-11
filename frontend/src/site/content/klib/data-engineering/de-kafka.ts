import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): Apache Kafka. Gap note: the existing theory only names Kafka (etl-streaming-fundamentals, etl-change-data-capture). */
export default defineConceptNote({
  version: 1,
  id: "de-kafka",
  subject: "data-engineering",
  category: "Streaming",
  title: "Apache Kafka: topics, partitions, offsets and consumer groups",
  difficulty: "Intermediate",
  summary: "Kafka stores events in partitioned, append-only logs; producers append by key, consumer groups split the partitions between their members and track progress with committed offsets.",
  keywords: ["kafka", "topic", "partition", "offset", "consumer group", "rebalance", "broker", "at-least-once", "exactly-once", "consumer lag", "event streaming"],
  tags: ["streaming", "kafka", "messaging", "event-driven"],
  estMinutes: 20,
  topics: ["de-kafka", "de-stream-processing"],
  prerequisites: ["klib:de-batch-vs-streaming", "note:etl-streaming-fundamentals"],
  related: ["klib:de-batch-vs-streaming", "note:etl-change-data-capture", "note:etl-idempotency", "note:spark-partitioning", "klib:de-file-formats"],
  status: "published",
  covers: {
    tags: ["kafka", "streaming", "consumer group", "offsets", "delivery semantics"],
    learningTopics: ["etl-streaming-fundamentals", "etl-change-data-capture"],
    notes: ["etl-streaming-fundamentals", "etl-change-data-capture"],
  },

  learn: [
    "How a topic is split into partitions, and why ordering is guaranteed only inside one partition.",
    "What an offset is, who stores it, and what consumer lag measures.",
    "How a consumer group shares partitions between its members, and what triggers a rebalance.",
    "The difference between at-most-once, at-least-once and exactly-once delivery as Kafka defines them.",
  ],
  definition:
    "**Apache Kafka** is a distributed event-streaming platform. It stores streams of records in **topics**; each topic is split into **partitions**, and each partition is an ordered, append-only log on a cluster of **brokers**. **Producers** append records, **consumers** read them at their own pace, and every record in a partition has a sequential position called its **offset**.",
  why:
    "Point-to-point integrations break down when many systems need the same events: the order service would have to call billing, search, the warehouse loader and fraud detection one by one, and any slow consumer would hold it up. Kafka decouples them. The producer writes each event once; every consuming application reads the same durable log independently, can replay it from an earlier offset, and can scale out by adding consumers up to the number of partitions.",
  analogy:
    "A topic is a set of numbered ledgers (partitions). Clerks (producers) only ever add lines at the bottom. Each team (consumer group) keeps its own bookmark per ledger (the committed offset), and inside a team every ledger is read by exactly one person at a time.",
  howItWorks: [
    {
      heading: "Topics, partitions and keys",
      blocks: [
        { type: "prose", md: "A record has an optional **key**, a **value**, a timestamp and headers. The producer's partitioner chooses the partition: with a key, the default partitioner hashes the key bytes (murmur2) modulo the partition count, so every record with the same key lands in the same partition and keeps its order. Without a key, records are spread across partitions (the sticky partitioner fills a batch for one partition, then moves on)." },
        { type: "callout", tone: "warning", title: "Ordering is per partition", md: "Kafka guarantees order only within a partition. Two events for `cust-7` stay in order because they share a key; events for different customers in different partitions have no global order. Adding partitions later changes `hash(key) % partitions`, so new records for a key can move to a different partition." },
      ],
    },
    {
      heading: "Brokers, replication and retention",
      blocks: [
        { type: "bullets", items: [
          "Each partition has one **leader** replica that serves writes and reads, and follower replicas on other brokers (the **replication factor**). Followers that are caught up form the **in-sync replica set (ISR)**.",
          "With `acks=all` the leader acknowledges a write only after all in-sync replicas have it; `min.insync.replicas` sets how many must be in sync for the write to be accepted.",
          "Reading does not delete anything. Records are removed by **retention** (`retention.ms` / `retention.bytes`) or, for compacted topics (`cleanup.policy=compact`), older records with the same key are eventually removed by the log cleaner, which runs in the background and never touches the active segment.",
          "Current Kafka runs in **KRaft** mode: cluster metadata is managed by a Raft quorum of controllers inside Kafka; Kafka 4.0 removed the ZooKeeper mode.",
        ] },
      ],
    },
    {
      heading: "Offsets, commits and lag",
      blocks: [
        { type: "prose", md: "An offset is a record's position in its partition (0, 1, 2 …). A consumer group **commits** offsets to the internal `__consumer_offsets` topic; by convention the committed value is the offset of the *next* record to read. After a restart or a rebalance, the new owner of the partition resumes from that committed offset. `auto.offset.reset` (`earliest` or `latest`) decides where to start when no offset has been committed." },
        { type: "prose", md: "**Consumer lag** for a partition is the log-end offset minus the group's committed offset: how many records are written but not yet processed. Growing lag is the main health signal of a consumer." },
      ],
    },
    {
      heading: "Consumer groups and rebalancing",
      blocks: [
        { type: "bullets", style: "number", items: [
          "Consumers that share a `group.id` form a group. Each partition is assigned to **exactly one** member of the group, so the group processes each record once between them.",
          "A consumer can own several partitions; members beyond the partition count sit idle. Partitions cap a group's parallelism.",
          "Different groups are independent: `billing` and `analytics` each receive every record and keep their own offsets.",
          "A **rebalance** reassigns partitions when a member joins, leaves, misses heartbeats (`session.timeout.ms`) or stops polling for longer than `max.poll.interval.ms`, or when the topic's partitions change.",
        ] },
        { type: "callout", tone: "advanced", title: "Eager vs cooperative rebalancing", md: "The classic *eager* protocol revokes every partition from every member, then reassigns. *Cooperative* (incremental) rebalancing, for example with `CooperativeStickyAssignor`, moves only the partitions that must change. Kafka 4.0 made the new consumer group protocol (KIP-848) generally available, which moves assignment to the broker-side group coordinator." },
      ],
    },
    {
      heading: "Delivery semantics",
      blocks: [
        {
          type: "comparison",
          title: "What happens when a consumer crashes",
          columns: [{ title: "At-most-once", tone: "warning" }, { title: "At-least-once", tone: "result" }, { title: "Exactly-once", tone: "advanced" }],
          rows: [
            { label: "Order of steps", cells: ["Commit offset, then process.", "Process, then commit offset.", "Read, process and write output plus offsets in one Kafka transaction."] },
            { label: "Crash between the steps", cells: ["Record is skipped (lost for this group).", "Record is processed again (duplicate).", "Transaction aborts; nothing is visible, the batch is redone."] },
            { label: "What you need", cells: ["Nothing; acceptable only when loss is tolerable.", "Idempotent processing or deduplication downstream.", "Idempotent producer, `transactional.id`, offsets sent in the transaction, readers with `isolation.level=read_committed`."] },
          ],
          note: "Kafka's exactly-once covers read-process-write **within Kafka**. When the output goes to an external database, you get the same effect only by making the write idempotent (upsert by key) or by storing offsets atomically with the output.",
        },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "A Kafka topic with three partitions read by two consumer groups",
        desc: "Two producers write keyed records to topic orders, which has partitions 0, 1 and 2 spread over brokers. Consumer group billing has two members: c1 owns partitions 0 and 1, c2 owns partition 2. Consumer group analytics has one member that owns all three partitions. Each group commits its own offsets.",
        provenance: "conceptual",
        direction: "right",
        groups: [
          { id: "producers", label: "Producers" },
          { id: "topic", label: "Topic orders (brokers)", tone: "definition" },
          { id: "billing", label: "Consumer group billing", tone: "result", style: "dashed" },
          { id: "analytics", label: "Consumer group analytics", tone: "advanced", style: "dashed" },
        ],
        nodes: [
          { id: "shop", label: "order service", sub: "key = customer id", shape: "service", group: "producers" },
          { id: "pay", label: "payment service", shape: "service", group: "producers" },
          { id: "p0", label: "partition 0", sub: "offsets 0..1", shape: "queue", group: "topic" },
          { id: "p1", label: "partition 1", sub: "offsets 0..2", shape: "queue", group: "topic" },
          { id: "p2", label: "partition 2", sub: "offsets 0..2", shape: "queue", group: "topic" },
          { id: "c1", label: "c1", sub: "owns p0, p1", shape: "service", group: "billing" },
          { id: "c2", label: "c2", sub: "owns p2", shape: "service", group: "billing" },
          { id: "a1", label: "a1", sub: "owns p0, p1, p2", shape: "service", group: "analytics" },
          { id: "offsets", label: "__consumer_offsets", sub: "committed offset per group and partition", shape: "db" },
        ],
        edges: [
          { from: "shop", to: "p1", label: "hash(key) % 3" },
          { from: "pay", to: "p2" },
          { from: "shop", to: "p0" },
          { from: "p0", to: "c1", kind: "flow" },
          { from: "p1", to: "c1", kind: "flow" },
          { from: "p2", to: "c2", kind: "flow" },
          { from: "p0", to: "a1", style: "dashed" },
          { from: "p1", to: "a1", style: "dashed" },
          { from: "p2", to: "a1", style: "dashed" },
          { from: "c1", to: "offsets", label: "commit", kind: "async", style: "dotted" },
          { from: "a1", to: "offsets", label: "commit", kind: "async", style: "dotted" },
        ],
        steps: [
          { label: "Producers append keyed records; the key picks the partition", show: ["shop", "pay", "p0", "p1", "p2"] },
          { label: "Group billing splits the partitions: one owner per partition", show: ["c1", "c2"] },
          { label: "Group analytics reads the same records independently", show: ["a1"] },
          { label: "Each group commits its own offsets", show: ["offsets"] },
        ],
        caption: "Every record is read once per **group**, not once in total.",
      },
    },
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "At-least-once: process first, then commit",
        desc: "The consumer polls records from offsets 0 to 2, writes them to the database, then crashes before committing. After the rebalance a new consumer resumes from committed offset 0 and processes the same three records again, then commits offset 3.",
        provenance: "conceptual",
        lanes: [
          { id: "broker", label: "Broker (partition 1)" },
          { id: "consumer", label: "Consumer" },
          { id: "db", label: "Target database" },
        ],
        nodes: [
          { id: "poll1", label: "poll from offset 0", lane: "consumer" },
          { id: "recs", label: "records 0, 1, 2", lane: "broker" },
          { id: "write1", label: "write 3 rows", lane: "db" },
          { id: "crash", label: "crash before commit", lane: "consumer", tone: "warning" },
          { id: "poll2", label: "new owner polls from offset 0", lane: "consumer" },
          { id: "write2", label: "same 3 rows again", lane: "db", tone: "warning" },
          { id: "commit", label: "commit offset 3", lane: "broker", tone: "result" },
        ],
        edges: [
          { from: "poll1", to: "recs", kind: "message" },
          { from: "recs", to: "poll1", kind: "return" },
          { from: "poll1", to: "write1", kind: "message" },
          { from: "write1", to: "crash", kind: "return" },
          { from: "poll2", to: "recs", kind: "message" },
          { from: "poll2", to: "write2", kind: "message" },
          { from: "poll2", to: "commit", kind: "message" },
        ],
        caption: "Duplicates are the price of never losing a record: make the database write an upsert keyed by event id.",
      },
    },
  ],
  interactive: [{ widget: "de-kafka-flow", caption: "Produce keyed records, add or remove consumers and watch partitions rebalance and offsets advance." }],
  syntax: {
    lang: "text",
    template: "{topic} / {partition} / {offset}  ←  {key} + {value}\nconsumer {group} commits {next_offset}",
    parts: [
      { key: "topic", label: "topic", md: "Named stream of records, for example `orders`." },
      { key: "partition", label: "partition", md: "One ordered log inside the topic; chosen from the key." },
      { key: "offset", label: "offset", md: "Sequential position of a record inside its partition." },
      { key: "key", label: "key", md: "Optional; same key → same partition → preserved order.", optional: true },
      { key: "value", label: "value", md: "The payload bytes (JSON, Avro, Protobuf …)." },
      { key: "group", label: "group.id", md: "Consumers sharing it divide the partitions between them.", tone: "result" },
      { key: "next_offset", label: "committed offset", md: "Offset of the next record to read for this group and partition.", tone: "result" },
    ],
  },
  examples: [
    {
      title: "Simulation: key partitioning, range assignment, rebalance and at-least-once replay",
      lang: "python",
      code: `import zlib

PARTITIONS = 3

def partition_for(key):
    # Simulation: Kafka's default partitioner hashes the key bytes with murmur2; crc32 stands in here.
    return zlib.crc32(key.encode()) % PARTITIONS

log = {p: [] for p in range(PARTITIONS)}           # each partition: an append-only list
events = [("cust-7", "cart"), ("cust-3", "view"), ("cust-7", "pay"), ("cust-4", "view"),
          ("cust-3", "cart"), ("cust-7", "ship"), ("cust-12", "view"), ("cust-4", "pay")]
for key, value in events:
    log[partition_for(key)].append((key, value))   # offset = position in its partition
for p, records in log.items():
    print(f"partition {p}:", [f"{off}:{k}/{v}" for off, (k, v) in enumerate(records)])

def assign(members, partitions):
    # Simulation of range-style assignment: contiguous slices, first members get the extra.
    members = sorted(members)
    out = {m: [] for m in members}
    for i, p in enumerate(sorted(partitions)):
        out[members[i * len(members) // len(partitions)]].append(p)
    return out

print("group billing, 2 consumers:", assign(["c1", "c2"], log))
print("c3 joins, rebalance:       ", assign(["c1", "c2", "c3"], log))
print("c2 leaves, rebalance:      ", assign(["c1", "c3"], log))

committed = {p: 0 for p in log}                    # next offset the group will read
processed = []
def poll_and_process(p, crash_before_commit=False):
    start = committed[p]
    for off in range(start, len(log[p])):
        processed.append(f"{off}:{log[p][off][1]}")  # side effect happens here
    if not crash_before_commit:
        committed[p] = len(log[p])                 # commit AFTER processing

poll_and_process(1, crash_before_commit=True)      # consumer dies before committing
poll_and_process(1)                                # new owner resumes at committed offset 0
print("partition 1 processed:", processed)
print("committed offsets:", committed)`,
      run: "cpython",
      output: {
        kind: "text",
        text: `partition 0: ['0:cust-4/view', '1:cust-4/pay']
partition 1: ['0:cust-7/cart', '1:cust-7/pay', '2:cust-7/ship']
partition 2: ['0:cust-3/view', '1:cust-3/cart', '2:cust-12/view']
group billing, 2 consumers: {'c1': [0, 1], 'c2': [2]}
c3 joins, rebalance:        {'c1': [0], 'c2': [1], 'c3': [2]}
c2 leaves, rebalance:       {'c1': [0, 1], 'c3': [2]}
partition 1 processed: ['0:cart', '1:pay', '2:ship', '0:cart', '1:pay', '2:ship']
committed offsets: {0: 0, 1: 3, 2: 0}`,
      },
      walkthrough: [
        { lines: [1, 7], md: "A pure-Python model, not Kafka. `crc32` stands in for Kafka's murmur2 hash; the point is that the same key always maps to the same partition." },
        { lines: [9, 15], md: "Each partition is an append-only list, so a record's offset is its index. All three `cust-7` events land in partition 1, in the order they were produced." },
        { lines: [17, 23], md: "A range-style assignor gives each member a contiguous slice of partitions; with 3 partitions and 2 members, the first member gets the extra partition." },
        { lines: [25, 27], md: "Membership changes trigger a rebalance: with 3 members each owns one partition; when `c2` leaves, its partition moves to a surviving member." },
        { lines: [29, 36], md: "`committed` holds the next offset to read per partition. Processing happens before the commit: the at-least-once order." },
        { lines: [38, 41], md: "The first consumer processes offsets 0 to 2 and dies before committing. The new owner starts from committed offset 0, so all three records are processed twice. Partitions 0 and 2 were never read, so their committed offsets stay 0." },
      ],
    },
    {
      title: "An at-least-once consumer with manual commits (confluent-kafka)",
      lang: "python",
      code: `from confluent_kafka import Consumer

consumer = Consumer({
    "bootstrap.servers": "localhost:9092",
    "group.id": "billing",
    "enable.auto.commit": False,
    "auto.offset.reset": "earliest",
})
consumer.subscribe(["orders"])
try:
    while True:
        msg = consumer.poll(1.0)
        if msg is None:
            continue
        if msg.error():
            raise RuntimeError(msg.error())
        apply_payment(msg.key(), msg.value())   # must be idempotent: it may run twice
        consumer.commit(message=msg, asynchronous=False)
finally:
    consumer.close()`,
      run: "none",
      walkthrough: [
        { lines: [3, 8], md: "`group.id` joins the `billing` group. Auto-commit is off, so offsets move only when the code says so. `earliest` applies only when the group has no committed offset yet." },
        { lines: [9, 9], md: "`subscribe` lets the group coordinator assign partitions and rebalance them as members come and go." },
        { lines: [11, 16], md: "`poll` returns at most one message here, or `None` on timeout. Errors are surfaced, not ignored." },
        { lines: [17, 18], md: "Process first, then commit the message's offset (the client commits `offset + 1`, the next record to read). A crash between the two lines replays the message: at-least-once." },
        { lines: [19, 20], md: "`close()` leaves the group cleanly so the rebalance happens at once instead of after the session timeout." },
      ],
      outputNote: "Illustrative: it needs a running Kafka broker and the `confluent-kafka` package, neither of which is available in the verified runner. `apply_payment` stands for your own idempotent write. The simulation above shows the same commit-after-process behaviour with a real run.",
    },
  ],
  mistakes: [
    {
      title: "Expecting a global order across the topic",
      wrong: { md: "Producing order events without a key and assuming consumers see `created → paid → shipped` in order." },
      right: { md: "Use the entity id (order or customer id) as the key so all its events share one partition, and design consumers to rely only on per-key order." },
      why: "Kafka orders records only within a partition; unkeyed records are spread across partitions.",
    },
    {
      title: "Adding consumers beyond the partition count",
      wrong: { md: "A topic with 3 partitions and a group scaled to 6 consumers to go faster." },
      right: { md: "Plan the partition count for the parallelism you need, then run up to that many consumers in the group." },
      why: "Each partition has exactly one owner in a group, so 3 of the 6 consumers receive nothing.",
    },
    {
      title: "Committing before the work is done",
      wrong: { md: "Auto-commit enabled while records are processed slowly in a background thread." },
      right: { md: "Disable auto-commit and commit after the side effect succeeds, with an idempotent write (upsert by event id)." },
      why: "If the commit runs first and the process crashes, those records are skipped for this group: at-most-once by accident.",
    },
    {
      title: "Long processing inside the poll loop",
      wrong: { md: "Calling a slow external API for every record, so minutes pass between `poll()` calls." },
      right: { md: "Keep per-poll work bounded (smaller `max.poll.records`, batching, async I/O) or raise `max.poll.interval.ms` deliberately." },
      why: "A consumer that does not poll within `max.poll.interval.ms` is removed from the group, which triggers a rebalance and replays uncommitted records.",
    },
  ],
  whenToUse: [
    "Many independent applications need the same stream of events (fan-out with replay).",
    "Change data capture: database change events published once and consumed by search, cache and warehouse loaders.",
    "Decoupling producers from slow or bursty consumers with a durable buffer.",
    "Event-time processing with stream processors (Kafka Streams, Flink, Spark Structured Streaming) that need ordered, replayable input.",
  ],
  whenNotToUse: [
    "A nightly batch file load with one consumer: object storage plus a scheduler is simpler to run.",
    "Request/response calls that need an immediate answer: use an API, not a log.",
    "Small teams without capacity to operate a cluster, when a managed queue covers the need.",
  ],
  interview: [
    { q: "How does Kafka guarantee ordering?", a: "Only within a partition: records are appended and read in offset order. To keep the order of related events, give them the same key so the partitioner sends them to the same partition.", level: "Beginner" },
    { q: "What is a consumer group and what happens if it has more consumers than partitions?", a: "Consumers with the same `group.id` divide the topic's partitions so each partition has one owner in the group. Extra consumers beyond the partition count get no partitions and sit idle until a rebalance gives them one.", level: "Intermediate" },
    { q: "What triggers a rebalance?", a: "A member joining or leaving, a member missing heartbeats within `session.timeout.ms`, a member not polling within `max.poll.interval.ms`, or a change in the subscribed topics' partitions. Cooperative rebalancing moves only the partitions that must change.", level: "Intermediate" },
    { q: "Explain at-least-once vs exactly-once in Kafka.", a: "At-least-once: process, then commit; a crash between them replays records, so duplicates are possible. Exactly-once: an idempotent, transactional producer writes the output records and the consumer offsets in one transaction, and downstream readers use `read_committed`. It applies to Kafka-to-Kafka processing; external sinks need idempotent writes.", level: "Advanced" },
    { q: "What is consumer lag and why monitor it?", a: "Log-end offset minus the group's committed offset per partition. Rising lag means consumers fall behind producers, so data in downstream systems gets staler.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:etl-streaming-fundamentals", label: "Theory note: streaming fundamentals (windows, watermarks, lag)", href: "/notes/etl-streaming-fundamentals" },
    { entryId: "note:etl-change-data-capture", label: "Theory note: change data capture", href: "/notes/etl-change-data-capture" },
    { entryId: "note:etl-idempotency", label: "Theory note: idempotent pipelines", href: "/notes/etl-idempotency" },
    { entryId: "day:e127", label: "Daily e127: change data capture", href: "/daily/engineer/day/127" },
  ],
  practice: [
    { kind: "python-exercise", ref: "watermark-tumbling-windows", href: "/practice/python/watermark-tumbling-windows", label: "Tumbling windows with watermarks" },
    { kind: "python-exercise", ref: "apply-cdc-change-log", href: "/practice/python/apply-cdc-change-log", label: "Apply an out-of-order CDC log" },
    { kind: "python-exercise", ref: "idempotent-upsert", href: "/practice/python/idempotent-upsert", label: "Idempotent upsert (safe replays)" },
    { kind: "python-exercise", ref: "sessionize-events", href: "/practice/python/sessionize-events", label: "Sessionise click events" },
  ],
  revision: [
    "Topic → partitions → append-only logs; offset = position in a partition.",
    "Same key → same partition → ordered. No global order across partitions.",
    "One owner per partition inside a group; groups are independent; parallelism ≤ partitions.",
    "Committed offset = next record to read, stored in `__consumer_offsets`; lag = log end − committed.",
    "Process-then-commit = at-least-once (make writes idempotent); commit-then-process = at-most-once; transactions = exactly-once inside Kafka.",
  ],
  keyTerms: [
    { term: "Partition", md: "An ordered, append-only log; the unit of parallelism and ordering." },
    { term: "Offset", md: "A record's sequential position within its partition." },
    { term: "Consumer group", md: "Consumers sharing a `group.id` that divide a topic's partitions between them." },
    { term: "Rebalance", md: "Reassignment of partitions among group members after membership or topic changes." },
    { term: "ISR", md: "In-sync replicas: replicas fully caught up with the partition leader." },
  ],
  references: [
    "Apache Kafka documentation: Introduction and Design (Message Delivery Semantics, Replication, Log Compaction)",
    "Apache Kafka documentation: Consumer Configs (group.id, enable.auto.commit, max.poll.interval.ms, isolation.level)",
    "KIP-848: The Next Generation of the Consumer Rebalance Protocol",
    "confluent-kafka Python client documentation: Consumer",
  ],
});
