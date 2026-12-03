import { HeatGlyph } from "../ledger";
import { difficultyStep } from "./logic";
import "./practiceMotion.css";

/**
 * The solved mark: an ember stamp with one cut corner (the chamfer of the anvil mark) and a tick. Ember because it is earned.
 * It is an image with the name "Solved" (shape and word, never colour alone); pass `decorative` where the word "Solved" is printed beside it. Static unless an ancestor row is `data-fresh`,
 * when the stamp presses in once (practiceMotion.css).
 */
export function SolvedStamp({ className = "", decorative = false }: { className?: string; decorative?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className={`pm-stamp h-4 w-4 ${className}`} data-testid="solved-stamp" {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": "Solved" })} focusable="false">
      <path className="pm-stamp__box" d="M1.5 1.5h9l4 4v9h-13z" />
      <path className="pm-stamp__check" d="M4.6 8.6l2.3 2.3 4.5-5" />
    </svg>
  );
}

/**
 * Difficulty as three ascending bars plus the word, in the neutral ink tone: ember means earned, so the difficulty ramp does not
 * use it here. The number of filled bars and the printed word are the cues; the hue is only a quiet third.
 */
export function DifficultyGlyph({ level }: { level: string }) {
  return (
    <span className="pq-glyph inline-flex">
      <HeatGlyph level={difficultyStep(level)} max={3} label={level} showLabel />
    </span>
  );
}
