/**
 * de-kafka-flow: a producer writes keyed order events to topic `orders` (3 partitions); consumer group `billing` reads them,
 * commits offsets, and rebalances when a consumer joins or crashes.
 * Model facts (Apache Kafka): a key always maps to the same partition (the default partitioner hashes the key bytes with
 * murmur2 modulo the partition count; the key → partition mapping below is fixed for this example, not computed); offsets
 * are per partition and only increase; within a group each partition is read by exactly one consumer; the committed offset
 * is the offset of the NEXT record to read; after a rebalance a partition's new owner starts at the committed offset, so
 * records processed but not committed are delivered again (at-least-once). Assignment follows the range assignor.
 * A conceptual simulation: no broker is involved.
 */
import type { Scenario, WidgetStep } from "./core";

export const TOPIC = "orders";
export const GROUP = "billing";
export const PARTITIONS = 3;
/** Fixed for the example (a real cluster derives it from murmur2(key) % 3). */
export const KEY_PARTITION: Record<string, number> = { ana: 0, ben: 1, chen: 2, dia: 1 };

export interface Msg { id: string; key: string; value: string; partition: number; offset: number }
export interface Processed { consumer: string; msg: string; partition: number; offset: number; again: boolean }
export interface ConsumerState { id: string; status: "active" | "crashed" }

export interface KafkaStep extends WidgetStep {
  logs: Msg[][];
  committed: number[];
  /** Fetch position of the partition's current owner (in memory, lost on crash). */
  position: number[];
  assignment: Record<string, number[]>;
  consumers: ConsumerState[];
  processed: Processed[];
  /** What to emphasise: messages just written/read, a consumer. */
  focus: { msgs?: string[]; consumer?: string; producer?: boolean; rebalance?: boolean };
}
export type KafkaScenario = Scenario<KafkaStep>;

/** Range assignor: consumers sorted by id; partitions split into contiguous ranges, the first consumers get one extra. */
export function rangeAssign(consumers: string[], partitions = PARTITIONS): Record<string, number[]> {
  const cs = [...consumers].sort();
  const per = Math.floor(partitions / cs.length), extra = partitions % cs.length;
  const out: Record<string, number[]> = {};
  let p = 0;
  cs.forEach((c, i) => { const n = per + (i < extra ? 1 : 0); out[c] = Array.from({ length: n }, (_, k) => p + k); p += n; });
  return out;
}

const pl = (ps: number[]) => ps.map((p) => `P${p}`).join(", ") || "nothing";

function builder(consumers: string[]) {
  const logs: Msg[][] = Array.from({ length: PARTITIONS }, () => []);
  const committed = Array(PARTITIONS).fill(0) as number[];
  const position = Array(PARTITIONS).fill(0) as number[];
  let cons: ConsumerState[] = consumers.map((id) => ({ id, status: "active" }));
  let assignment = rangeAssign(consumers);
  const processed: Processed[] = [];
  const steps: KafkaStep[] = [];
  let n = 0;
  const push = (title: string, text: string, focus: KafkaStep["focus"] = {}) => steps.push({
    title, text, focus,
    logs: logs.map((l) => l.map((m) => ({ ...m }))), committed: [...committed], position: [...position],
    assignment: Object.fromEntries(Object.entries(assignment).map(([k, v]) => [k, [...v]])), consumers: cons.map((c) => ({ ...c })), processed: processed.map((p) => ({ ...p })),
  });
  const write = (key: string) => {
    const partition = KEY_PARTITION[key];
    n++;
    const m: Msg = { id: `m${n}`, key, value: `order ${1000 + n}`, partition, offset: logs[partition].length };
    logs[partition].push(m);
    return m;
  };
  return {
    steps, logs, committed, position, processed,
    get assignment() { return assignment; },
    intro(title: string, text: string) { push(title, text); },
    produce(keys: string[], text?: string) {
      const ms = keys.map(write);
      const one = ms.length === 1 ? ms[0] : null;
      push(
        one ? `Producer writes ${one.id} (key ${one.key}) to P${one.partition} at offset ${one.offset}` : `Producer writes ${ms.map((m) => m.id).join(", ")}`,
        text ?? (one
          ? `The key ${one.key} decides the partition: every event for ${one.key} goes to P${one.partition}, so they stay in order. The broker appends it at the end of P${one.partition}'s log as offset ${one.offset}.`
          : `${ms.map((m) => `${m.id} (${m.key}) → P${m.partition} offset ${m.offset}`).join("; ")}. Same key, same partition: ${ms[0].key}'s events stay in order behind its earlier ones.`),
        { msgs: ms.map((m) => m.id), producer: true },
      );
      return ms;
    },
    /** Silently fill logs (for scenario setup). */
    preload(keys: string[]) { keys.forEach(write); },
    poll(consumer: string, text?: string) {
      const got: Msg[] = [];
      for (const p of assignment[consumer] ?? []) {
        for (const m of logs[p].slice(position[p])) {
          got.push(m);
          const again = processed.some((x) => x.msg === m.id);
          processed.push({ consumer, msg: m.id, partition: p, offset: m.offset, again });
        }
        position[p] = logs[p].length;
      }
      const dup = got.filter((m) => processed.filter((x) => x.msg === m.id).length > 1);
      push(
        `${consumer} polls ${pl(assignment[consumer] ?? [])} and processes ${got.length} record${got.length === 1 ? "" : "s"}`,
        text ?? `${consumer} fetches from its own position in each assigned partition: ${got.map((m) => `${m.id} (P${m.partition}@${m.offset})`).join(", ") || "nothing new"}. Its position moves forward in memory, but the group's committed offset does not change until ${consumer} commits.${dup.length ? ` ${dup.map((m) => m.id).join(" and ")} were already processed once: they are delivered again.` : ""}`,
        { msgs: got.map((m) => m.id), consumer },
      );
    },
    commit(consumer: string, text?: string) {
      const ps = assignment[consumer] ?? [];
      for (const p of ps) committed[p] = position[p];
      push(
        `${consumer} commits offsets: ${ps.map((p) => `P${p}=${committed[p]}`).join(", ")}`,
        text ?? `The committed offset is the next offset to read, stored by the group coordinator in the internal __consumer_offsets topic. If ${consumer} stops now, whoever takes over ${pl(ps)} starts exactly there and nothing is read twice.`,
        { consumer },
      );
    },
    crash(consumer: string, text: string) {
      cons = cons.map((c) => (c.id === consumer ? { ...c, status: "crashed" } : c));
      push(`${consumer} crashes before committing`, text, { consumer });
    },
    rebalance(members: string[], title: string, text: string) {
      cons = members.map((id) => cons.find((c) => c.id === id) ?? { id, status: "active" as const });
      assignment = rangeAssign(members);
      for (let p = 0; p < PARTITIONS; p++) position[p] = committed[p];
      push(title, `${text} New assignment: ${Object.entries(assignment).map(([c, ps]) => `${c} ← ${pl(ps)}`).join("; ")}. Each new owner starts at the committed offset (${committed.map((o, p) => `P${p}=${o}`).join(", ")}).`, { rebalance: true });
    },
    summary(title: string, text: string) { push(title, text); },
  };
}

function steady(): KafkaScenario {
  const b = builder(["C1", "C2"]);
  b.intro(`Topic ${TOPIC}: 3 partitions, group ${GROUP}: 2 consumers`, `A partition is an append-only log; each record gets the next offset in its partition. Within group ${GROUP} every partition has exactly one reader: the range assignor gives C1 ← P0, P1 and C2 ← P2.`);
  b.produce(["ana"]);
  b.produce(["ben"]);
  b.produce(["chen"]);
  b.produce(["ana", "dia", "chen"]);
  b.poll("C1");
  b.commit("C1");
  b.poll("C2");
  b.commit("C2");
  b.summary("Caught up: lag 0 on every partition", "Lag is the log end offset minus the committed offset; it is 0 everywhere. Order is guaranteed only inside a partition: ana's two orders (P0@0, P0@1) are processed in order, but nothing orders P0 against P2.");
  return { id: "steady", label: "Steady state", blurb: "Keyed writes, per-partition offsets, poll then commit.", steps: b.steps };
}

function join(): KafkaScenario {
  const b = builder(["C1", "C2"]);
  b.preload(["ana", "ben", "chen", "ana", "dia", "chen"]);
  for (let p = 0; p < PARTITIONS; p++) { b.position[p] = b.logs[p].length; b.committed[p] = b.logs[p].length; }
  for (const m of b.logs.flat()) b.processed.push({ consumer: m.partition < 2 ? "C1" : "C2", msg: m.id, partition: m.partition, offset: m.offset, again: false });
  b.intro("Start: six orders already processed and committed", "C1 owns P0 and P1, C2 owns P2, and every committed offset equals the log end (2), so lag is 0.");
  b.rebalance(["C1", "C2", "C3"], "C3 joins the group: rebalance", "A new member makes the group coordinator rebalance. Consumers stop fetching and give up their partitions (with the cooperative protocol only the moved partitions pause), then partitions are reassigned.");
  b.produce(["ana", "ben", "chen"]);
  b.poll("C3", "C3 now owns P2 and starts at P2's committed offset 2, so it reads only the new record m9; nothing is skipped and nothing is repeated, because C2 had committed before the rebalance.");
  b.poll("C1");
  b.poll("C2");
  b.commit("C1"); b.commit("C2"); b.commit("C3");
  b.summary("More consumers, more parallelism, up to the partition count", "With three partitions at most three consumers in a group do work; a fourth would sit idle. To scale further the topic needs more partitions, which also changes which partition a key maps to.");
  return { id: "join", label: "Consumer joins", blurb: "A third consumer triggers a rebalance; work resumes from committed offsets.", steps: b.steps };
}

function crash(): KafkaScenario {
  const b = builder(["C1", "C2"]);
  b.preload(["ana", "ben", "chen", "ana", "dia", "chen"]);
  b.intro("Start: six orders waiting, nothing committed yet", "C1 owns P0 and P1, C2 owns P2. All committed offsets are 0.");
  b.poll("C1");
  b.commit("C1");
  b.poll("C2", "C2 fetches m3 and m6 from P2 and processes them (say it sends two invoices). Its in-memory position is now 2, but the committed offset for P2 is still 0.");
  b.crash("C2", "C2 dies before it commits. Its in-memory position is lost. It stops sending heartbeats, and after session.timeout.ms the coordinator removes it from the group.");
  b.rebalance(["C1"], "Rebalance: C1 takes over P2", "Only C1 is left, so it receives every partition.");
  b.poll("C1", "C1 reads P2 from the committed offset 0, so m3 and m6 are delivered and processed again: two duplicate invoices. This is at-least-once delivery: nothing is lost, but work can repeat.");
  b.commit("C1");
  b.summary("Fix: make processing idempotent", "Committing after processing means a crash can repeat work but never loses it. Make the processing idempotent (for example skip an order id already invoiced) or use Kafka transactions for exactly-once read-process-write. Committing before processing would instead lose records on a crash (at-most-once).");
  return { id: "crash", label: "Crash before commit", blurb: "A consumer dies after processing but before committing: records are redelivered.", steps: b.steps };
}

export const KAFKA_SCENARIOS: KafkaScenario[] = [steady(), join(), crash()];
