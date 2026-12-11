/**
 * de-airflow-dag: one run of a six-task DAG on a virtual clock (minutes after the run starts), modelled on Apache Airflow:
 * trigger rule all_success, retries with retry_delay, task-instance states. The attempt timeline comes from the existing
 * Pipeline Lab simulator (lib/lab/dag.ts executeRun); this module turns it into per-moment task states and narration.
 * A conceptual simulation: no Airflow scheduler or executor is involved and the durations are invented example values.
 */
import { executeRun, type Behavior, type Dag, type DagRun, type DagTask } from "../../lab/dag";
import type { Scenario, WidgetStep } from "./core";

export type TiState = "no status" | "queued" | "running" | "up_for_retry" | "success" | "failed" | "upstream_failed";

export const TASK_IDS = ["extract_orders", "extract_customers", "transform", "quality_check", "load", "notify"] as const;
export type TaskId = (typeof TASK_IDS)[number];

const BASE: Omit<DagTask, "behavior">[] = [
  { id: "extract_orders", name: "extract_orders", deps: [], retries: 2, retryDelayMin: 5, durationMin: 4 },
  { id: "extract_customers", name: "extract_customers", deps: [], retries: 2, retryDelayMin: 5, durationMin: 3 },
  { id: "transform", name: "transform", deps: ["extract_orders", "extract_customers"], retries: 2, retryDelayMin: 5, durationMin: 6 },
  { id: "quality_check", name: "quality_check", deps: ["transform"], retries: 2, retryDelayMin: 5, durationMin: 2 },
  { id: "load", name: "load", deps: ["quality_check"], retries: 2, retryDelayMin: 5, durationMin: 5 },
  { id: "notify", name: "notify", deps: ["load"], retries: 2, retryDelayMin: 5, durationMin: 1 },
];

export function buildDag(behaviors: Partial<Record<TaskId, Behavior>> = {}): Dag {
  return { id: "daily_orders", name: "daily_orders", schedule: "@daily", startDate: "2026-03-01", catchup: false, tasks: BASE.map((t) => ({ ...t, behavior: behaviors[t.id as TaskId] ?? { kind: "succeed" } })) };
}

export const clock = (m: number) => `+${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** The state of every task at minute `t`, after everything that happens at `t`. */
export function statesAt(dag: Dag, run: DagRun, t: number): Record<string, TiState> {
  const out: Record<string, TiState> = {};
  const failTime = (id: string): number => {
    const ti = run.tasks[id];
    if (ti.state === "failed") return ti.attempts.at(-1)!.endMin;
    if (ti.state === "upstream_failed") return Math.min(...dag.tasks.find((x) => x.id === id)!.deps.filter((d) => run.tasks[d].state !== "success").map(failTime));
    return Infinity;
  };
  for (const task of dag.tasks) {
    const ti = run.tasks[task.id];
    const a = ti.attempts;
    if (ti.state === "upstream_failed") { out[task.id] = t >= failTime(task.id) ? "upstream_failed" : "no status"; continue; }
    if (!a.length || t < a[0].startMin) { out[task.id] = "no status"; continue; }
    const now = a.find((x) => x.startMin <= t && t < x.endMin);
    if (now) { out[task.id] = "running"; continue; }
    const last = [...a].reverse().find((x) => x.endMin <= t)!;
    out[task.id] = last.ok ? "success" : a.some((x) => x.startMin > t) ? "up_for_retry" : "failed";
  }
  return out;
}

export interface AttemptRow { task: string; attempt: number; of: number; start: number; end: number; ok: boolean }
export interface DagStep extends WidgetStep { t: number; states: Record<string, TiState>; attempts: AttemptRow[]; changed: string[] }
export interface DagScenario extends Scenario<DagStep> { dag: Dag; run: DagRun }

export function simulateRun(dag: Dag): { run: DagRun; steps: DagStep[] } {
  const run = executeRun(dag, 0, "2026-03-01");
  const all: AttemptRow[] = dag.tasks.flatMap((task) => run.tasks[task.id].attempts.map((x, i) => ({ task: task.id, attempt: i + 1, of: task.retries + 1, start: x.startMin, end: x.endMin, ok: x.ok })));
  const times = [...new Set(all.flatMap((a) => [a.start, a.end]))].sort((a, b) => a - b);
  const startedBy = (t: number) => all.filter((a) => a.start <= t).map((a) => ({ ...a }));
  const roots = dag.tasks.filter((x) => !x.deps.length).map((x) => x.id);
  const steps: DagStep[] = [{
    t: 0, changed: roots, attempts: [],
    states: Object.fromEntries(dag.tasks.map((x) => [x.id, roots.includes(x.id) ? "queued" : "no status"])) as Record<string, TiState>,
    title: `${clock(0)}: the scheduler creates the DAG run`,
    text: `The run for logical date 2026-03-01 starts. ${roots.join(" and ")} have no upstream tasks, so the scheduler queues them for the executor at once. Every other task has no status yet: it waits until all of its upstream tasks succeed (trigger rule all_success).`,
  }];
  let prev = steps[0].states;
  for (const t of times) {
    const states = statesAt(dag, run, t);
    const changed = dag.tasks.map((x) => x.id).filter((id) => states[id] !== prev[id]);
    if (!changed.length) continue;
    const say = changed.map((id) => {
      const s = states[id];
      const task = dag.tasks.find((x) => x.id === id)!;
      const atts = all.filter((a) => a.task === id);
      const cur = atts.filter((a) => a.start <= t).at(-1);
      switch (s) {
        case "running": return cur && cur.attempt > 1 ? `${id} starts retry attempt ${cur.attempt} of ${cur.of}.` : `${id}${task.deps.length ? ": all upstream tasks succeeded, so it is queued and" : ""} starts running (attempt 1 of ${task.retries + 1}).`;
        case "success": return `${id} succeeds${cur && cur.attempt > 1 ? ` on attempt ${cur.attempt}` : ""}.`;
        case "up_for_retry": { const next = atts.find((a) => a.start > t)!; return `${id} fails on attempt ${cur!.attempt} and is up_for_retry: retries are left, so it waits retry_delay (${task.retryDelayMin} min) and tries again at ${clock(next.start)}.`; }
        case "failed": return `${id} fails on attempt ${cur!.attempt} of ${cur!.of}: no retries are left, so it is failed.`;
        case "upstream_failed": return `${id} becomes upstream_failed: an upstream task failed, so with all_success it will never run.`;
        default: return `${id}: ${s}.`;
      }
    });
    const done = Object.values(states).every((s) => s === "success" || s === "failed" || s === "upstream_failed");
    steps.push({
      t, states, changed, attempts: startedBy(t),
      title: `${clock(t)}: ${changed.map((id) => `${id} ${states[id]}`).join(", ")}`,
      text: `${say.join(" ")}${done ? ` The DAG run is ${run.state === "success" ? "successful" : "failed"} after ${t} virtual minutes.${run.state === "failed" ? " Fix the cause, then clear the failed task: Airflow re-runs it and its downstream tasks." : ""}` : ""}`,
    });
    prev = states;
  }
  return { run, steps };
}

function scenario(id: string, label: string, blurb: string, behaviors: Partial<Record<TaskId, Behavior>>): DagScenario {
  const dag = buildDag(behaviors);
  const { run, steps } = simulateRun(dag);
  return { id, label, blurb, dag, run, steps };
}

export const DAG_SCENARIOS: DagScenario[] = [
  scenario("ok", "All succeed", "Tasks start as soon as every upstream task has succeeded; independent extracts run in parallel.", {}),
  scenario("retry", "Flaky task retries", "extract_customers fails once (a flaky API), waits retry_delay and succeeds; transform waits for it.", { extract_customers: { kind: "fail-times", times: 1 } }),
  scenario("fail", "Permanent failure", "quality_check fails on every attempt; load and notify become upstream_failed.", { quality_check: { kind: "always-fail" } }),
];
