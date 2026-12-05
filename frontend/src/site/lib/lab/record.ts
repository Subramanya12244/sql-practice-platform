/**
 * Phase 6 evidence recording (contract: lib/lab/contract.ts). Writes ONLY through lib/learning/events.ts appendEvent.
 * Rules: an idle (blocked or never run) stage records nothing; a runtime failure (engine did not start) records nothing,
 * so it never counts as an attempt; a passed or failed stage records one "attempt" event with ok, rows (n) and seconds.
 */
import type { LabItemRef, StageResult } from "./contract";
import { LAB_REF } from "./contract";
import { appendEvent, type NewEvent } from "../learning/events";

export const pipeRef = (pipelineId: string, stage: StageResult["stage"]): LabItemRef => `pipe:${pipelineId}#${stage}`;

/** The event a stage result produces, or null when it must not count. Pure. */
export function stageEvent(ref: string, r: StageResult, sid?: string): NewEvent | null {
  if (!LAB_REF.test(ref)) throw new Error(`Not a lab item ref: ${ref}`);
  if (r.status !== "passed" && r.status !== "failed") return null;
  if (r.error?.phase === "runtime") return null;
  return {
    ref,
    t: "attempt",
    ok: r.status === "passed",
    ...(r.error?.kind ? { kind: r.error.kind } : {}),
    ...(r.rows !== null ? { n: r.rows } : {}),
    sec: Math.max(0, Math.round(r.durationMs / 1000)),
    ...(sid ? { sid } : {}),
  };
}

export function recordStages(pipelineId: string, results: StageResult[], sid?: string): number {
  let n = 0;
  for (const r of results) {
    const e = stageEvent(pipeRef(pipelineId, r.stage), r, sid);
    if (e && appendEvent(e)) n++;
  }
  return n;
}

/** One graded item outside a pipeline (case task, debugging challenge), same rules as stageEvent (hook added by the stage 3 UI agent). */
export const recordItem = (ref: LabItemRef, r: StageResult, sid?: string): boolean => { const e = stageEvent(ref, r, sid); return Boolean(e && appendEvent(e)); };

/**
 * A capstone task check in the Projects Lab (stage 5 hook in pages/ProjectsPages.tsx): one attempt event for `cap:<slug>#<task>`,
 * beside the project's own progress, which is unchanged. A result with `phase` (Python did not start, or the learner pressed Stop)
 * is not an attempt, as in `withTaskResult`. Returns true when an event was stored.
 */
export function recordProjectCheck(slug: string, taskId: string, r: { ok: boolean; message: string; phase?: string; ms?: number }): boolean {
  const ref = `cap:${slug}#${taskId}` as LabItemRef;
  if (r.phase || !LAB_REF.test(ref)) return false;
  return recordItem(ref, {
    stage: "analyse", status: r.ok ? "passed" : "failed", output: null, error: r.ok ? null : { phase: "check", message: r.message },
    durationMs: r.ms ?? 0, rows: null, report: null,
  });
}

/**
 * The learner opened a capstone task's reference solution (Phase 6 review I1): one `reveal` event for `cap:<slug>#<task>`, so a
 * later pass is assisted (signals S5/S13, Phase 5 rule "a revealed solution makes a later pass assisted"). Returns true when stored.
 */
export function recordProjectReveal(slug: string, taskId: string): boolean {
  const ref = `cap:${slug}#${taskId}`;
  if (!LAB_REF.test(ref)) return false;
  return Boolean(appendEvent({ ref, t: "reveal" }));
}
