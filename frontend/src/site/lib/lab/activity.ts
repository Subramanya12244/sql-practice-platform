/**
 * Phase 6 activity for the dashboard (stage 5): how many lab items the learner has passed, read from the same two records the lab
 * pages read, never a second tracker:
 *   case tasks, debugging challenges, pipeline stages  the attempt event log, through the lab's own `itemStatus` (a pass is a passing
 *                                                       graded attempt; "with help" is a stage 2+ hint or the reference opened before it)
 *   capstones                                          the project status (`projectStatus` Completed: every automated check passes and
 *                                                       every checklist box is ticked), as the Projects ledger shows it
 * Totals come from the lab catalogue (lib/lab/items.ts), so they follow the content. Pure; no storage, no clock.
 */
import type { AttemptEvent } from "../learning/contract";
import { itemStatus } from "../../components/lab6/shared/evidence";

export type LabLineKey = "cases" | "debug" | "pipeline" | "capstones";

export interface LabLine {
  key: LabLineKey;
  /** Ledger key, e.g. "lab.cases". */
  label: string;
  title: string;
  to: string;
  /** Items passed (capstones: projects completed). */
  done: number;
  total: number;
  /** Passed only after help (stage 2+ hint or the reference); part of `done`. Capstones: 0. */
  assisted: number;
  /** Attempted but not passed yet (capstones: projects in progress). */
  open: number;
}

const KINDS: { key: Exclude<LabLineKey, "capstones">; prefix: string; title: string; to: string }[] = [
  { key: "cases", prefix: "case:", title: "SQL case studies", to: "/lab/cases" },
  { key: "debug", prefix: "debug:", title: "Debugging challenges", to: "/lab/debug" },
  { key: "pipeline", prefix: "pipe:", title: "Pipeline stages you write", to: "/lab/pipeline" },
];

export function labActivity(
  events: readonly AttemptEvent[] | undefined,
  items: readonly { ref: string }[],
  capstones: { completed: number; inProgress: number },
): LabLine[] {
  const ev = events ?? [];
  const byRef = new Map<string, AttemptEvent[]>();
  for (const e of ev) {
    const l = byRef.get(e.ref);
    if (l) l.push(e); else byRef.set(e.ref, [e]);
  }
  const lines: LabLine[] = KINDS.map((k) => {
    const refs = items.filter((i) => i.ref.startsWith(k.prefix)).map((i) => i.ref);
    let done = 0, assisted = 0, open = 0;
    for (const ref of refs) {
      const s = itemStatus(byRef.get(ref), ref);
      if (s.passed) { done++; if (s.assisted) assisted++; } else if (s.attempts > 0) open++;
    }
    return { key: k.key, label: `lab.${k.key}`, title: k.title, to: k.to, done, total: refs.length, assisted, open };
  });
  const capTotal = new Set(items.filter((i) => i.ref.startsWith("cap:")).map((i) => i.ref.slice(4).split("#")[0])).size;
  lines.push({ key: "capstones", label: "lab.capstones", title: "Capstone projects", to: "/projects-lab", done: capstones.completed, total: capTotal, assisted: 0, open: capstones.inProgress });
  return lines;
}
