/**
 * Phase 5: the one hint-stage model. Both help ladders (the workspace `ExplanationPanel` and the legacy `HintLadder` on the SQL
 * question page and the tutor page) render from this file, so a given step means the same thing everywhere.
 *
 * The content ladder keeps its five levels (they are stored: `QuestionProgress.hintLevel`, `SolveSession.hints`, enrichment files).
 * They map onto four learner-facing stages. Rule ids are the constants below; every rule has a test (siteHintStages.test.ts).
 *
 *   level 1  concept            -> stage 1  Concept     which ideas the item needs
 *   level 2  approach           -> stage 2  Approach    where to start, in words
 *   level 3  structure          -> stage 3  Structure   the shape of an answer, with blanks
 *   level 4  detail             -> stage 3  Structure   a more specific nudge or the pitfalls; still not the answer
 *   level 5  reference solution -> stage 4  Solution and explanation: the stored solution plus why it works
 *
 * Reveal rules (HINT.reveal-*): a stage opens only on an explicit action, only the next one that has content, never a skip, and the
 * solution (stage 4) is not in the page until it is requested. Stage 3 holds two levels; they open one at a time too.
 *
 * Usage recording (documented decision): `SolveSession.hints` and `QuestionProgress.hintLevel` both mean "highest ladder LEVEL (1..5)
 * opened". The learner-facing stage is `stageOfLevel(level)`. Attempt events carry the stage (`lvl` = stage 1..4). A solve is
 * "helped" when the highest level opened is >= `HELPED_MIN_LEVEL` (the approach or later), never for the concept alone.
 */
import { HINT_STAGE_NAMES, type AttemptEvent, type HintStage } from "./contract";
import type { ExerciseDef } from "../../workspace/types";

export const HINT_RULES = {
  /** HINT.stage-map: ladder level to stage. */
  stageOfLevel: { 1: 1, 2: 2, 3: 3, 4: 3, 5: 4 } as Record<number, HintStage>,
  /** HINT.helped: highest level opened that makes a solve "helped" (assisted). Level 1 only names the concept. */
  helpedMinLevel: 2,
  /** HINT.solution-level: the level that shows the stored solution. */
  solutionLevel: 5,
} as const;

export const HELPED_MIN_LEVEL = HINT_RULES.helpedMinLevel;
export const SOLUTION_LEVEL = HINT_RULES.solutionLevel;
export const HINT_STAGES: HintStage[] = [1, 2, 3, 4];

/** Existing ladder level (1..5) to learner-facing stage (1..4). Out-of-range input is clamped. */
export function stageOfLevel(level: number): HintStage {
  const l = Math.min(5, Math.max(1, Math.round(Number.isFinite(level) ? level : 1)));
  return HINT_RULES.stageOfLevel[l];
}

/** Ladder levels that belong to a stage, ascending. */
export function levelsOfStage(stage: HintStage): number[] {
  return [1, 2, 3, 4, 5].filter((l) => HINT_RULES.stageOfLevel[l] === stage);
}

/**
 * Rule HINT.event-once: one hint event per item (`ref`) per STAGE, not per level and not per visit. Stage 3 holds levels 3 and 4, and a
 * page that shows hint 1 again on every visit must not append another event, so `hintsUsed` counts distinct stages opened. The check
 * is over the stored log (independent of the 2 s dedupe window of lib/learning/events.ts, which stays as it is).
 */
export const hintStageLogged = (events: readonly AttemptEvent[] | undefined, ref: string, stage: number): boolean =>
  (events ?? []).some((e) => e.t === "hint" && e.ref === ref && e.lvl === stage);

export const stageName = (stage: HintStage): string => HINT_STAGE_NAMES[stage];

/** True when this highest-opened level counts as help (the one rule for assisted/helped everywhere). */
export const isHelpedLevel = (level: number | undefined | null): boolean => (level ?? 0) >= HELPED_MIN_LEVEL;

/** "Stage 2 of 4 · Approach". */
export const stageLabel = (level: number): string => `Stage ${stageOfLevel(level)} of 4 · ${stageName(stageOfLevel(level))}`;

/** The same label for a live region: "Stage 2 of 4, Approach" (no middle dot, so it is not mistaken for the visible heading). */
export const stageSpoken = (level: number): string => `Stage ${stageOfLevel(level)} of 4, ${stageName(stageOfLevel(level))}`;

/** Hint markdown as plain text for a live region: fences, backticks, bold and heading marks removed; underscores (identifiers, blanks) kept. */
export const spokenText = (md: string): string =>
  md.replace(/^```\w*\s*$/gm, " ").replace(/`/g, "").replace(/\*\*?/g, "").replace(/^\s{0,3}(#{1,6}|>)\s+/gm, "").replace(/\s+/g, " ").trim();

export interface StagedHint {
  stage: HintStage;
  /** Hint text (markdown), or the solution code when kind is "solution". */
  text: string;
  kind: "text" | "solution";
  /** The ladder level this entry is stored at (1..4 for text, 5 for the solution). */
  level: number;
  title: string;
  /** Solution entry only: why it works, from the item's own explanation (approach/why/takeaway/explanation). May be empty. */
  explanation?: string;
}

/** The staged ladder of one exercise, in reveal order: levels 1..4 that have text, then the solution when it exists. */
export function stagedHints(ex: Pick<ExerciseDef, "hints" | "solution">): StagedHint[] {
  const out: StagedHint[] = [];
  const seen = new Set<number>();
  for (const h of [...ex.hints].sort((a, b) => a.level - b.level)) {
    if (h.level < 1 || h.level > 4 || !h.body.trim() || seen.has(h.level)) continue;
    seen.add(h.level);
    out.push({ stage: stageOfLevel(h.level), text: h.body, kind: "text", level: h.level, title: h.title });
  }
  if (ex.solution?.code?.trim()) {
    out.push({ stage: 4, text: ex.solution.code, kind: "solution", level: SOLUTION_LEVEL, title: HINT_STAGE_NAMES[4], explanation: ex.solution.explanation?.trim() || "" });
  }
  return out;
}

/** Levels that have content, ascending (the solution is level 5). */
export const levelsAvailable = (ex: Pick<ExerciseDef, "hints" | "solution">): number[] => stagedHints(ex).map((h) => h.level);

/** HINT.reveal-next: the next level to offer after `current` (0 = nothing opened), or null at the end. */
export const nextLevelAfter = (available: readonly number[], current: number): number | null => [...available].sort((a, b) => a - b).find((l) => l > current) ?? null;

/** HINT.reveal-no-skip: may `level` open now? Only the next available level. */
export const mayReveal = (available: readonly number[], current: number, level: number): boolean => nextLevelAfter(available, current) === level;

/** The hints opened at `current`: text levels up to it. The solution is never part of this list (it needs level 5 and its own render). */
export const openedHints = (ex: Pick<ExerciseDef, "hints" | "solution">, current: number): StagedHint[] =>
  stagedHints(ex).filter((h) => h.kind === "text" && h.level <= Math.min(current, 4));

/** Stages for which this exercise has any content (stage 3 counts when level 3 or level 4 exists). */
export function stagesPresent(ex: Pick<ExerciseDef, "hints" | "solution">): HintStage[] {
  const s = new Set(stagedHints(ex).map((h) => h.stage));
  return HINT_STAGES.filter((x) => s.has(x));
}

// ── by ref (contract signature) ──────────────────────────────────────────────────────────────────────────────────────
const registry = new Map<string, StagedHint[]>();

/** Remember the staged ladder of a converted exercise so `hintsFor(ref)` can answer synchronously. Idempotent. */
export function registerHints(ex: Pick<ExerciseDef, "id" | "hints" | "solution">): StagedHint[] {
  const list = stagedHints(ex);
  registry.set(ex.id, list);
  return list;
}

/**
 * Staged hints of an item by workspace id (`sql:<slug>`, `py:<slug>`, `daily:<day>#<ex>`). Synchronous, so it answers from the exercises
 * registered so far (`registerHints`, `loadHintsFor`); an unknown ref gives []. Use `loadHintsFor` to load by id first.
 */
export function hintsFor(ref: string): { stage: HintStage; text: string; kind: "text" | "solution" }[] {
  return registry.get(ref) ?? [];
}

/** Load the exercise through the shared sources (including enrichment), register and return its staged hints. [] when unknown. */
export async function loadHintsFor(ref: string): Promise<StagedHint[]> {
  const { loadExerciseById } = await import("../../workspace/sources");
  const ex = await loadExerciseById(ref);
  return ex ? registerHints(ex) : [];
}
