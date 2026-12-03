import { useSettled } from "../Motion";
import { heatLevel, percent, type HeatLevel } from "./ledgerLogic";

/**
 * A bar on the heat ramp. The fill's length is the value, four tick marks in the page colour divide it into quarters, the
 * fill steps steel, ember, hot with the quarter, and the number can be printed beside it (showValue). So colour is never the
 * only signal: length, ticks and the number say the same thing. Re-fills animate only after the first paint settles
 * (same rule as ProgressBar), and not at all under reduced motion.
 */
export function HeatBar({ value, max = 100, label, showValue = false, valueText, className = "" }: { value: number; max?: number; label: string; showValue?: boolean; valueText?: string; className?: string }) {
  const pct = percent(value, max);
  const level = heatLevel(value, max);
  const settled = useSettled();
  const text = valueText ?? `${Math.round(pct)}%`;
  return (
    <span className={`inline-flex w-full items-center gap-2 ${className}`}>
      <span
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.max(0, Math.min(max, value))}
        aria-valuetext={`${text}, heat ${level} of 4`}
        data-testid="heat-bar"
        data-level={level}
        data-settled={settled ? "true" : "false"}
        className="heat-bar block flex-1"
      >
        <span className="heat-bar__fill" data-level={level} style={{ width: `${pct}%` }} />
      </span>
      {showValue && <span className="font-mono text-xs tabular-nums text-ink-muted">{text}</span>}
    </span>
  );
}

const BAR_W = 3;
const GAP = 1.5;

/**
 * A small glyph for a heat level: `max` ascending bars, `level` of them filled. Shape (how many bars are solid) is the cue, the
 * hue is a second one, and `label` is the accessible name and, with showLabel, printed text (difficulty is "Easy", not just a
 * colour). Use max 3 for difficulty, 4 for mastery steps.
 */
export function HeatGlyph({ level, max = 4, label, showLabel = false, className = "" }: { level: number; max?: number; label: string; showLabel?: boolean; className?: string }) {
  const steps = Math.max(1, Math.min(6, Math.floor(max)));
  const on = Math.max(0, Math.min(steps, Math.floor(level)));
  // Colour step: the glyph's level on the five-step ramp (0 to 4), scaled when max is not 4.
  const ramp = (on === 0 ? 0 : Math.max(1, Math.min(4, Math.ceil((on / steps) * 4)))) as HeatLevel;
  const width = steps * BAR_W + (steps - 1) * GAP;
  const height = 12;
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <svg
        className="heat-glyph"
        data-testid="heat-glyph"
        data-level={ramp}
        data-on={on}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role={showLabel ? undefined : "img"}
        aria-label={showLabel ? undefined : `${label}, ${on} of ${steps}`}
        aria-hidden={showLabel ? true : undefined}
        focusable="false"
      >
        {Array.from({ length: steps }, (_, i) => {
          const h = 4 + ((height - 4) * (i + 1)) / steps;
          return <rect key={i} data-bar="" data-on={i < on ? "true" : "false"} x={i * (BAR_W + GAP) + 0.5} y={height - h + 0.5} width={BAR_W - 1} height={h - 1} />;
        })}
      </svg>
      {showLabel && <span className="text-xs text-ink-muted">{label}</span>}
    </span>
  );
}
