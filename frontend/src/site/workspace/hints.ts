/**
 * Pure rules for the help ladder, over the shared stage model (lib/learning/hintStages.ts). Levels 1 to 4 come from `ExerciseDef.hints`;
 * level 5 is the solution and exists only when `ExerciseDef.solution` does. Levels map onto four learner-facing stages. Nothing here
 * opens a level: the session hook does that, one level at a time, on request.
 */
import { HINT_STAGE_NAMES } from "../lib/learning/contract";
import { levelsAvailable, mayReveal, nextLevelAfter, openedHints, stageOfLevel } from "../lib/learning/hintStages";
import type { ExerciseDef, Hint, HintLevel } from "./types";

export const HINT_LEVELS: { level: HintLevel; label: string; desc: string; stage: 1 | 2 | 3 | 4 }[] = [
  { level: 1, label: "Concept", desc: "Which ideas this exercise needs", stage: 1 },
  { level: 2, label: "Approach", desc: "Where to start", stage: 2 },
  { level: 3, label: "Partial structure", desc: "The shape of an answer, with blanks", stage: 3 },
  { level: 4, label: "Detailed hint", desc: "A more specific nudge or the pitfalls; still not the answer (stage 3)", stage: 3 },
  { level: 5, label: HINT_STAGE_NAMES[4], desc: "The reference answer and why it works, only when you ask", stage: 4 },
];

/** Levels that have content for this exercise, ascending. */
export function availableLevels(ex: Pick<ExerciseDef, "hints" | "solution">): HintLevel[] {
  return levelsAvailable(ex) as HintLevel[];
}

/** The next level to offer after `current` (0 = none opened), or null when the ladder is finished. Skips levels with no content. */
export function nextLevel(ex: Pick<ExerciseDef, "hints" | "solution">, current: number): HintLevel | null {
  return nextLevelAfter(availableLevels(ex), current) as HintLevel | null;
}

/** May `level` be opened now? Only the next available level, never a skip ahead. */
export const canOpen = (ex: Pick<ExerciseDef, "hints" | "solution">, current: number, level: number): boolean => mayReveal(availableLevels(ex), current, level);

/** Hints visible at `current`: levels 1 to 4 up to and including it. The solution is never in this list. */
export function visibleHints(ex: Pick<ExerciseDef, "hints" | "solution">, current: number): Hint[] {
  return openedHints(ex, current).map((h) => ({ level: h.level as HintLevel, title: h.title, body: h.text }));
}

export const levelInfo = (level: number) => HINT_LEVELS.find((l) => l.level === level);
export { stageOfLevel };
