import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): visual entry note. Long-form theory: notes etl-batch-processing, etl-streaming-fundamentals; Daily e123, e128. */
export default defineConceptNote({
  version: 1,
  id: "de-batch-vs-streaming",
  subject: "data-engineering",
  category: "Pipelines",
  title: "Batch vs stream processing",
  difficulty: "Intermediate",
  summary: "Batch processing computes over a bounded set of data on a schedule; stream processing handles an unbounded flow record by record, using windows, state and watermarks to decide when a result is ready.",
  keywords: ["batch", "streaming", "stream processing", "event time", "processing time", "window", "watermark", "late data", "micro-batch", "latency"],
  tags: ["batch", "streaming", "pipelines", "architecture"],
  estMinutes: 15,
  topics: ["de-batch-processing", "de-stream-processing"],
  prerequisites: ["klib:de-fundamentals", "klib:de-etl-vs-elt"],
  related: ["klib:de-kafka", "note:etl-batch-processing", "note:etl-streaming-fundamentals", "note:etl-incremental-load", "note:airflow-scheduling"],
  status: "published",
  covers: {
    tags: ["batch", "streaming", "watermark", "windows"],
    learningTopics: ["etl-batch-processing", "etl-streaming-fundamentals"],
    notes: ["etl-batch-processing", "etl-streaming-fundamentals"],
  },

  learn: [
    "The difference between bounded (batch) and unbounded (stream) data, and what it means for latency and correctness.",
    "Event time vs processing time, and why streams need windows and watermarks.",
    "How late data is handled differently in a batch rerun and in a streaming job.",
    "How to choose between batch, micro-batch and continuous streaming for a requirement.",
  ],
  definition:
    "**Batch processing** runs a job over a *bounded* dataset (yesterday's files, one partition) and produces a complete result when it finishes. **Stream processing** runs continuously over an *unbounded* sequence of events, updating results as each record arrives; because the input never ends, it groups events into **windows** and uses a **watermark** to decide when a window is complete enough to emit.",
  why:
    "The two models trade freshness for simplicity. A batch job sees all the data for its period, is easy to rerun and test, and fits reporting that is read once a day. Fraud checks, live inventory or alerting cannot wait for tomorrow's batch, but a streaming job must keep state, cope with out-of-order and late events, and run all the time. Knowing which properties a requirement needs prevents both stale dashboards and needlessly complex infrastructure.",
  analogy:
    "Batch is emptying the post box once a day and sorting everything at once. Streaming is opening each letter as it arrives, keeping a running tally per sender, and deciding at some point to stop waiting for a letter that is still in the post.",
  howItWorks: [
    {
      heading: "Bounded vs unbounded input",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Batch", tone: "definition" }, { title: "Streaming", tone: "advanced" }],
          rows: [
            { label: "Input", cells: ["Bounded: a file, a day's partition, a table snapshot.", "Unbounded: events keep arriving (topic, change log, sensor feed)."] },
            { label: "Trigger", cells: ["Schedule or arrival of a complete input (cron, Airflow).", "Always running; each record or small micro-batch is processed on arrival."] },
            { label: "Latency", cells: ["The schedule interval plus the job run time.", "From the arrival of an event to its effect on the output, typically much shorter."] },
            { label: "Completeness", cells: ["Waits until the period has landed, so results are complete for that input.", "Emits windows before all late events can arrive; completeness is a policy (watermark, allowed lateness)."] },
            { label: "Reprocessing", cells: ["Rerun the job for the partition (backfill).", "Replay from an earlier offset or checkpoint; state must be rebuilt."] },
            { label: "Typical tools", cells: ["SQL in the warehouse, Spark batch, dbt, Airflow.", "Kafka plus Kafka Streams, Flink or Spark Structured Streaming."] },
          ],
        },
      ],
    },
    {
      heading: "Event time, processing time and windows",
      blocks: [
        { type: "prose", md: "**Event time** is when something happened (stored in the record). **Processing time** is when the pipeline handles it. Network delays, retries and offline devices make the two differ, and events arrive out of order. Correct business results (revenue per 10 minutes) group by event time." },
        { type: "bullets", items: [
          "**Tumbling** windows: fixed size, no overlap (every 10 minutes).",
          "**Sliding / hopping** windows: fixed size that advance by a smaller step, so windows overlap.",
          "**Session** windows: close after a gap of inactivity per key.",
        ] },
      ],
    },
    {
      heading: "Watermarks and late data",
      blocks: [
        { type: "prose", md: "A **watermark** is the processor's estimate that no more events older than time *T* will arrive. A common rule is *max event time seen minus allowed lateness*. When the watermark passes a window's end, the window is emitted and its state can be dropped. Events that arrive later are **late**: depending on the engine and settings they are dropped, sent to a side output, or used to update an already emitted result." },
        { type: "callout", tone: "tip", title: "Batch has late data too", md: "A batch job that runs at 01:00 misses rows that land at 03:00 for the previous day. The batch fix is a rerun of that partition (a backfill), which is why idempotent, partition-scoped loads matter in both models." },
      ],
    },
    {
      heading: "Micro-batch and the middle ground",
      blocks: [
        { type: "prose", md: "Spark Structured Streaming processes a stream as a series of small batches by default (micro-batches with a trigger interval), while Flink and Kafka Streams process record by record. Many teams also run *frequent batch*: an incremental job every few minutes with a watermark column. Choose by the latency the consumer of the data actually needs, not by the newest tool." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "The same order events through a batch path and a streaming path",
        desc: "Order events go two ways. Batch path: events land as daily files in object storage, a scheduled job reads the whole day and writes a daily revenue table. Streaming path: events are published to a Kafka topic, a stream processor keeps windowed state, uses a watermark and writes per-window revenue to a live table continuously.",
        provenance: "conceptual",
        direction: "right",
        groups: [
          { id: "batch", label: "Batch: bounded input, scheduled", tone: "definition" },
          { id: "stream", label: "Streaming: unbounded input, continuous", tone: "advanced" },
        ],
        nodes: [
          { id: "src", label: "order service", sub: "emits events", shape: "service" },
          { id: "files", label: "daily files", sub: "object storage, one folder per day", shape: "doc", group: "batch" },
          { id: "job", label: "scheduled job", sub: "01:00, reads the whole day", shape: "box", group: "batch" },
          { id: "daily", label: "daily_revenue", sub: "complete per day", shape: "db", group: "batch", tone: "result" },
          { id: "topic", label: "orders topic", sub: "Kafka", shape: "queue", group: "stream" },
          { id: "proc", label: "stream processor", sub: "windows + state + watermark", shape: "service", group: "stream" },
          { id: "live", label: "revenue_10min", sub: "updated within seconds", shape: "db", group: "stream", tone: "result" },
        ],
        edges: [
          { from: "src", to: "files", label: "append" },
          { from: "files", to: "job", label: "once a day" },
          { from: "job", to: "daily", label: "overwrite partition" },
          { from: "src", to: "topic", label: "publish" },
          { from: "topic", to: "proc", label: "each record" },
          { from: "proc", to: "live", label: "emit closed windows" },
        ],
        steps: [
          { label: "One source of events", show: ["src"] },
          { label: "Batch: land files, then compute once per period", show: ["files", "job", "daily"] },
          { label: "Streaming: process each record, emit windows when the watermark passes", show: ["topic", "proc", "live"] },
        ],
      },
    },
    {
      type: "diagram",
      spec: {
        kind: "timeline",
        title: "Event time vs arrival: a late event misses its window",
        desc: "Events at minutes 1, 4 and 7 fall in window 0 to 10. An event at minute 14 moves the watermark to 11, so window 0 is emitted with 35. The event from minute 9 arrives at minute 15, after window 0 was emitted, and is dropped. A batch run at minute 30 counts it and reports 50.",
        provenance: "simulated",
        direction: "right",
        nodes: [
          { id: "e1", label: "event t=1, amount 10", tone: "graphite" },
          { id: "e4", label: "event t=4, arrives at 5, amount 20" },
          { id: "e7", label: "event t=7, amount 5" },
          { id: "e14", label: "event t=14 → watermark 11", tone: "definition" },
          { id: "emit0", label: "emit window [0,10) = 35", tone: "result" },
          { id: "late", label: "event t=9 arrives at 15: late, dropped", tone: "warning" },
          { id: "batch", label: "batch at 30: window 0 = 50", tone: "advanced" },
        ],
        edges: [
          { from: "e1", to: "e4" },
          { from: "e4", to: "e7" },
          { from: "e7", to: "e14" },
          { from: "e14", to: "emit0" },
          { from: "emit0", to: "late" },
          { from: "late", to: "batch" },
        ],
        caption: "The values come from the executed simulation below.",
      },
    },
  ],
  interactive: [{ widget: "de-batch-vs-stream", caption: "Send the same events through a batch run and a streaming job; change the allowed lateness and watch which events count." }],
  examples: [
    {
      title: "Simulation: the same events as one batch run and as a stream with a watermark",
      lang: "python",
      code: `from collections import defaultdict

# (event_minute, arrival_minute, amount): event time is when it happened, arrival when the pipeline sees it
events = [(1, 1, 10), (4, 5, 20), (7, 7, 5), (14, 14, 30), (9, 15, 15), (16, 16, 40), (27, 27, 25)]
WINDOW = 10                                   # tumbling event-time windows [0,10), [10,20), [20,30)

def window_of(minute):
    return minute // WINDOW * WINDOW

# Batch: wait until the period has fully landed, then compute once over everything.
batch = defaultdict(int)
for t, _, amount in events:
    batch[window_of(t)] += amount
print("batch run at minute 30:", dict(sorted(batch.items())))

# Stream: handle each record on arrival; emit a window once the watermark passes its end.
ALLOWED_LATENESS = 3
state, emitted, watermark = defaultdict(int), {}, 0
for t, arrival, amount in events:             # records come in arrival order
    w = window_of(t)
    if w in emitted:
        print(f"minute {arrival}: event from minute {t} is late for window {w}, dropped")
        continue
    state[w] += amount
    watermark = max(watermark, t - ALLOWED_LATENESS)
    for open_w in sorted(state):
        if open_w not in emitted and open_w + WINDOW <= watermark:
            emitted[open_w] = state[open_w]
            print(f"minute {arrival}: watermark {watermark}, emit window {open_w} = {state[open_w]}")
print("stream emitted:", emitted)
print("still open:", {w: v for w, v in state.items() if w not in emitted})`,
      run: "cpython",
      output: {
        kind: "text",
        text: `batch run at minute 30: {0: 50, 10: 70, 20: 25}
minute 14: watermark 11, emit window 0 = 35
minute 15: event from minute 9 is late for window 0, dropped
minute 27: watermark 24, emit window 10 = 70
stream emitted: {0: 35, 10: 70}
still open: {20: 25}`,
      },
      walkthrough: [
        { lines: [3, 8], md: "Each event carries its event time and its arrival time. The event from minute 9 arrives at minute 15, out of order. Windows are 10 minutes of event time." },
        { lines: [10, 14], md: "The batch run waits until minute 30 and sees everything, so window 0 is 10 + 20 + 5 + 15 = 50: complete, but only available after the run." },
        { lines: [16, 18], md: "The stream keeps per-window state and a watermark: the largest event time seen minus 3 minutes of allowed lateness." },
        { lines: [19, 23], md: "A record for a window that was already emitted is late. This simulation drops it; real engines can also route it to a side output or update the result." },
        { lines: [24, 29], md: "At minute 14 the watermark becomes 11, past the end of window 0, so window 0 is emitted with 35, before the minute-9 event arrived." },
        { lines: [30, 31], md: "Window 20 is still open: its result waits for the watermark to reach 30. Lower latency cost the stream 15 of revenue in window 0 under this lateness policy." },
      ],
    },
    {
      title: "The same windowed sum in Spark Structured Streaming",
      lang: "python",
      code: `from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("orders-stream").getOrCreate()
orders = (spark.readStream.format("kafka")
          .option("kafka.bootstrap.servers", "localhost:9092")
          .option("subscribe", "orders")
          .load()
          .select(F.from_json(F.col("value").cast("string"),
                              "order_id INT, amount DOUBLE, event_time TIMESTAMP").alias("o"))
          .select("o.*"))

per_window = (orders
              .withWatermark("event_time", "3 minutes")
              .groupBy(F.window("event_time", "10 minutes"))
              .agg(F.sum("amount").alias("revenue")))

query = (per_window.writeStream
         .outputMode("append")
         .format("console")
         .option("checkpointLocation", "/tmp/chk/orders")
         .start())`,
      run: "none",
      walkthrough: [
        { lines: [4, 10], md: "`readStream` from a Kafka topic gives an unbounded DataFrame; the JSON value is parsed into typed columns including the event time." },
        { lines: [12, 15], md: "`withWatermark` allows events up to 3 minutes late; `window` groups by 10-minute tumbling windows of event time." },
        { lines: [17, 21], md: "`append` mode emits each window once, after the watermark passes its end. The checkpoint stores offsets and state so a restart resumes without recomputing." },
      ],
      outputNote: "Illustrative: it needs Spark and a Kafka broker, which the verified runner does not have. The executed simulation above shows the same watermark logic on fixed data.",
    },
  ],
  mistakes: [
    {
      title: "Grouping a stream by processing time",
      wrong: { md: "Counting orders per minute using the time the job received them." },
      right: { md: "Window on the event timestamp stored in the record, with a watermark for out-of-order arrivals." },
      why: "Delays and retries shift processing time, so results change with network conditions instead of reflecting when orders happened.",
    },
    {
      title: "Choosing streaming for a once-a-day report",
      wrong: { md: "A continuously running Kafka and Flink job that feeds a dashboard read each morning." },
      right: { md: "A scheduled, idempotent batch (or incremental) job that runs after the day has landed." },
      why: "Streaming adds state management, late-data policy and 24/7 operations without any benefit for a consumer who reads once a day.",
    },
    {
      title: "Treating the first emitted window as final",
      wrong: { md: "Paying commissions from a streaming result emitted with zero allowed lateness." },
      right: { md: "Set allowed lateness from observed delays, and reconcile with a batch rerun for financial figures." },
      why: "Late events are excluded or arrive as updates; a stream trades completeness for latency.",
    },
  ],
  whenToUse: [
    "Batch: reporting, dashboards refreshed daily or hourly, backfills, heavy joins over full history.",
    "Batch: when correctness over a complete period matters more than seconds of freshness (finance close).",
    "Streaming: alerting, fraud detection, live inventory or personalisation that must react within seconds.",
    "Streaming: continuous change data capture into search indexes, caches and warehouses.",
  ],
  whenNotToUse: [
    "Do not stream when nobody reads the result faster than the batch interval.",
    "Do not rely on batch alone when a late reaction costs money (blocking a fraudulent payment after the fact is too late).",
  ],
  interview: [
    { q: "What is the difference between event time and processing time?", a: "Event time is when the event happened, recorded in the data; processing time is when the pipeline handles it. They differ because of delays and out-of-order delivery. Business aggregations should use event time.", level: "Beginner" },
    { q: "What is a watermark?", a: "A moving threshold that says the processor does not expect events older than a given event time anymore. When it passes a window's end the window is emitted and its state can be released; events behind it are late.", level: "Intermediate" },
    { q: "How do you handle late-arriving data in batch and in streaming?", a: "Batch: rerun the affected partition idempotently (backfill), or run a correction job. Streaming: allowed lateness via the watermark, a side output for very late events, or emitting updates to an earlier result; often reconciled later by batch.", level: "Intermediate" },
    { q: "Is Spark Structured Streaming batch or streaming?", a: "It is a streaming API over unbounded data; by default the engine executes it as micro-batches triggered at intervals, with checkpointed offsets and state.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "note:etl-batch-processing", label: "Theory note: batch processing", href: "/notes/etl-batch-processing" },
    { entryId: "note:etl-streaming-fundamentals", label: "Theory note: streaming fundamentals", href: "/notes/etl-streaming-fundamentals" },
    { entryId: "day:e123", label: "Daily e123: batch processing", href: "/daily/engineer/day/123" },
    { entryId: "day:e128", label: "Daily e128: late data and backfills", href: "/daily/engineer/day/128" },
    { entryId: "note:airflow-backfilling", label: "Theory note: Airflow backfilling", href: "/notes/airflow-backfilling" },
  ],
  practice: [
    { kind: "python-exercise", ref: "watermark-tumbling-windows", href: "/practice/python/watermark-tumbling-windows", label: "Tumbling windows with watermarks" },
    { kind: "python-exercise", ref: "sessionize-events", href: "/practice/python/sessionize-events", label: "Sessionise click events" },
    { kind: "python-exercise", ref: "backfill-partition-planner", href: "/practice/python/backfill-partition-planner", label: "Backfill partition planner" },
    { kind: "daily", ref: "e123", href: "/daily/engineer/day/123", label: "Day 123: Batch processing" },
    { kind: "visual-tool", ref: "etl", href: "/visual/etl", label: "ETL Pipeline Playback" },
  ],
  revision: [
    "Batch = bounded input, scheduled, complete per run; streaming = unbounded input, continuous, results per window.",
    "Use event time for business windows; processing time only for operational metrics.",
    "Watermark = max event time seen − allowed lateness; window emits when the watermark passes its end.",
    "Late data: batch reruns the partition; streams drop, side-output or update.",
    "Pick by the latency the reader needs, not by the tool.",
  ],
  keyTerms: [
    { term: "Bounded data", md: "A dataset with a known end, such as one day's files." },
    { term: "Watermark", md: "Event-time threshold after which a window is considered complete." },
    { term: "Micro-batch", md: "Executing a stream as a sequence of small batches at a trigger interval." },
  ],
  references: [
    "Apache Spark documentation: Structured Streaming Programming Guide (event time, watermarking)",
    "Apache Flink documentation: Timely Stream Processing (event time and watermarks)",
    "Tyler Akidau et al., \"The Dataflow Model\" (VLDB 2015)",
  ],
});
