/**
 * Evidence for case tasks and debugging challenges. Attempts go through lib/lab/record.ts (recordItem, which builds the event with
 * stageEvent and writes it with appendEvent); hints go through the Phase 5 helper emitHintEvent (one event per item per stage).
 * Status is read back from the same event log, so nothing new is persisted (records under LAB_KEYS are the integration owner's).
 */
import type { LabItemRef, StageError, StageResult } from "../../../lib/lab/contract";
import type { AttemptEvent } from "../../../lib/learning/contract";
import { recordItem } from "../../../lib/lab/record";
import { emitHintEvent } from "../../../lib/learning/hintRecord";
import { isHelpedLevel } from "../../../lib/learning/hintStages";

/**
 * A graded item run as the StageResult shape record.ts takes. `stage` is required by the type but not used by stageEvent; items are
 * not pipeline stages, so it is fixed to "analyse".
 */
export function itemResult(ok: boolean, durationMs: number, rows: number | null, error: StageError | null): StageResult {
  return { stage: "analyse", status: ok ? "passed" : "failed", output: null, error: ok ? null : error, durationMs, rows, report: null };
}

/** Record one graded run. Returns true when an event was stored (false for a runtime failure or a duplicate). */
export const recordRun = (ref: LabItemRef, r: StageResult): boolean => recordItem(ref, r);

/** Stage 1..4 of the lab ladder to the Phase 5 ladder level (stage 4 is level 5, the reference). */
export const levelOfStage = (stage: 1 | 2 | 3 | 4): number => (stage === 4 ? 5 : stage);

export const recordHintStage = (ref: LabItemRef, stage: 1 | 2 | 3 | 4) => emitHintEvent(ref, levelOfStage(stage));

export interface ItemStatus {
  attempts: number;
  passed: boolean;
  /** Stage 4 (the reference) was opened. */
  revealed: boolean;
  /** A helped hint (stage 2+) or the reference was opened before the first pass (Phase 5 rule S5). */
  assisted: boolean;
}

/** Status of one item from the event log. */
export function itemStatus(events: readonly AttemptEvent[] | undefined, ref: string): ItemStatus {
  const ev = (events ?? []).filter((e) => e.ref === ref);
  const attempts = ev.filter((e) => e.t === "attempt");
  const firstPass = attempts.find((e) => e.ok);
  const passMs = firstPass ? Date.parse(firstPass.at) : Infinity;
  const help = ev.filter((e) => (e.t === "hint" && isHelpedLevel(e.lvl)) || e.t === "reveal");
  return {
    attempts: attempts.length,
    passed: Boolean(firstPass),
    revealed: ev.some((e) => (e.t === "hint" && e.lvl === 4) || e.t === "reveal"),
    assisted: help.some((e) => Date.parse(e.at) <= passMs),
  };
}
