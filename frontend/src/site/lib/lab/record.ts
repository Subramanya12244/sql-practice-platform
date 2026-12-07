/**
 * Phase 6 evidence recording (contract: lib/lab/contract.ts). Writes ONLY through lib/learning/events.ts appendEvent.
 * Rules: an idle (blocked or never run) stage records nothing; a runtime failure (engine did not start) records nothing,
 * so it never counts as an attempt; a passed or failed stage records one "attempt" event with ok, rows (n) and seconds.
 * Since the master audit (E-07, E-11): Projects Lab tasks of every project, and the older guided labs, record here too. The older
 * labs also mark a pass with the existing `completeExercise` lesson key (see "Older lab tools" below).
 */
import type { LabItemRef, StageResult } from "./contract";
import { LAB_REF } from "./contract";
import { appendEvent, type NewEvent } from "../learning/events";
import { completeExercise } from "../progress";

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
 * The learner-model ref of a Projects Lab task. Phase 6 capstones keep `cap:<slug>#<task>` (a lab item, signal S13); the older
 * projects use `project:<slug>#<task>`, the ref the learning contract already names (lib/learning/contract.ts). E-07.
 */
export const projectTaskRef = (slug: string, taskId: string, capstone: boolean): string => `${capstone ? "cap" : "project"}:${slug}#${taskId}`;
const PROJECT_REF = /^project:[a-z0-9-]+#[a-z0-9-]+$/;
const validProjectRef = (ref: string) => LAB_REF.test(ref) || PROJECT_REF.test(ref);

/**
 * A task check in the Projects Lab (pages/ProjectsPages.tsx): one attempt event for the task's ref, beside the project's own
 * progress, which is unchanged. A result with `phase` (Python did not start, or the learner pressed Stop) is not an attempt, as
 * in `withTaskResult`. `capstone` defaults to true (the Phase 6 call sites); older projects pass false. Returns true when stored.
 */
export function recordProjectCheck(slug: string, taskId: string, r: { ok: boolean; message: string; phase?: string; ms?: number; kind?: string }, capstone = true): boolean {
  const ref = projectTaskRef(slug, taskId, capstone);
  if (r.phase || !validProjectRef(ref)) return false;
  if (capstone) {
    return recordItem(ref as LabItemRef, {
      stage: "analyse", status: r.ok ? "passed" : "failed", output: null, error: r.ok ? null : { phase: "check", message: r.message },
      durationMs: r.ms ?? 0, rows: null, report: null,
    });
  }
  return Boolean(appendEvent({ ref, t: "attempt", ok: r.ok, ...(r.ok ? {} : { kind: r.kind ?? "check" }), sec: Math.max(0, Math.round((r.ms ?? 0) / 1000)) }));
}

/**
 * The learner opened a task's reference solution (Phase 6 review I1, extended to every project by E-07): one `reveal` event,
 * so a later pass is assisted (Phase 5 rule "a revealed solution makes a later pass assisted"). Returns true when stored.
 */
export function recordProjectReveal(slug: string, taskId: string, capstone = true): boolean {
  const ref = projectTaskRef(slug, taskId, capstone);
  if (!validProjectRef(ref)) return false;
  return Boolean(appendEvent({ ref, t: "reveal" }));
}

/**
 * Whether a stored pass was assisted: a `reveal` event for the task came before the pass, or (decision tasks) a failed attempt did,
 * so the right option was found by retrying. Read from the event log only; a pass with no events (older records) is not assisted.
 */
export function projectPassAssisted(events: readonly { ref: string; t: string; ok?: boolean; kind?: string; at: string }[] | undefined, ref: string, passedAt: string | undefined): boolean {
  if (!passedAt) return false;
  return (events ?? []).some((e) => e.ref === ref && e.at <= passedAt && (e.t === "reveal" || (e.t === "attempt" && e.ok === false && e.kind === "decision")));
}

// ── Older lab tools (E-11 / D12): /dq-exercises, /de-scenarios and /schema-designer ─────────────────────────────────────
/**
 * The older guided labs write their passes through the existing stores, not a new tracking system: a pass is a lesson key
 * `guided:<lab>:<id>` in the progress record (synced with the rest of progress), and every check is an `attempt` event for the
 * same ref (a shown solution is a `reveal`). The lab's own old localStorage key (`sqlp.guided.dq`, `sqlp.guided.de`) is still read
 * and never deleted: passes saved there before this change keep showing as done. They are not copied into the progress record,
 * because that would stamp today's date on old work (completeExercise counts the day as active); readers take the union instead.
 */
export type OlderLab = "dq" | "de" | "schema";
export const OLDER_LAB_LEGACY_KEY: Partial<Record<OlderLab, string>> = { dq: "sqlp.guided.dq", de: "sqlp.guided.de" };
export const OLDER_LAB_TITLE: Record<OlderLab, string> = { dq: "Data quality exercises", de: "Data engineering scenarios", schema: "Schema design exercises" };
export const olderLabRef = (lab: OlderLab, id: string) => `guided:${lab}:${id}`;
const OLDER_REF = /^guided:(dq|de|schema):[a-z0-9-]+$/;

/** One check in an older lab: an attempt event, and on a pass the lesson key. Returns true when the event was stored. */
export function recordOlderLabCheck(lab: OlderLab, id: string, r: { ok: boolean; ms?: number; phase?: string }): boolean {
  const ref = olderLabRef(lab, id);
  if (r.phase || !OLDER_REF.test(ref)) return false;
  const stored = Boolean(appendEvent({ ref, t: "attempt", ok: r.ok, ...(r.ok ? {} : { kind: "check" }), sec: Math.max(0, Math.round((r.ms ?? 0) / 1000)) }));
  if (r.ok) completeExercise(ref);
  return stored;
}
export function recordOlderLabReveal(lab: OlderLab, id: string): boolean {
  const ref = olderLabRef(lab, id);
  return OLDER_REF.test(ref) && Boolean(appendEvent({ ref, t: "reveal" }));
}

/** Ids passed in an older lab: lesson keys in the progress record, plus the lab's legacy localStorage record (read only). */
export function olderLabPassed(lab: OlderLab, lessons: Record<string, string> | undefined): Set<string> {
  const prefix = `guided:${lab}:`;
  const ids = new Set(Object.keys(lessons ?? {}).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)));
  const legacy = OLDER_LAB_LEGACY_KEY[lab];
  if (legacy && typeof localStorage !== "undefined") {
    try { for (const id of Object.keys(JSON.parse(localStorage.getItem(legacy) ?? "{}") as Record<string, unknown>)) ids.add(id); } catch { /* unreadable legacy record: ignore */ }
  }
  return ids;
}
