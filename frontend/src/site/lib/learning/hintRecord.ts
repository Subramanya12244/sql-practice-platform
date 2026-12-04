/**
 * Phase 5: the event half of hint recording. SQL hints are recorded by `progress.recordHint(num, level, stage)`, which also writes the
 * hint event (and the reveal event at level 5), so SQL callers pass the stage there and do not call `emitHintEvent`. Python hints (a
 * solve-session note only) and Daily hints (no store at all) call `emitHintEvent`, which writes `{ t: "hint", ref, lvl: stage }` through
 * `appendEvent` (lib/learning/events.ts, the only writer). Nothing here marks anything solved.
 */
import type { AttemptEvent } from "./contract";
import { allEvents, appendEvent } from "./events";
import { hintStageLogged, stageOfLevel } from "./hintStages";
import type { ExerciseDef } from "../../workspace/types";

/** The event ref of an exercise: "sql:<number>" (the progress key, not the slug), "py:<slug>", "daily:<day>#<ex>". Null for authored ones. */
export function eventRefOf(ex: Pick<ExerciseDef, "source">): string | null {
  const s = ex.source;
  if (s.kind === "sql-question") return `sql:${s.number}`;
  if (s.kind === "python-exercise") return `py:${s.slug}`;
  if (s.kind === "daily") return `daily:${s.dayId}#${s.exerciseId}`;
  return null;
}

/**
 * Record that ladder `level` of `ref` was revealed. The event carries the stage (1..4). One event per item per stage (rule
 * HINT.event-once in hintStages.ts): opening the same hint again on a later visit, or level 4 after level 3, returns null.
 * Never throws. Returns the event, or null.
 */
export function emitHintEvent(ref: string | null, level: number): AttemptEvent | null {
  if (!ref) return null;
  try {
    const stage = stageOfLevel(level);
    if (hintStageLogged(allEvents(), ref, stage)) return null;
    return appendEvent({ t: "hint", ref, lvl: stage });
  } catch {
    return null;
  }
}

/** Same, from an exercise. */
export const emitHintEventFor = (ex: Pick<ExerciseDef, "source">, level: number): AttemptEvent | null => emitHintEvent(eventRefOf(ex), level);
