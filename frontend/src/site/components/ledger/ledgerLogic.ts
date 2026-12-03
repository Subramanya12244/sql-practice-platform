// Pure logic for the ledger primitives (no React), so it is unit-tested directly.

/** The heat ramp has five levels: 0 nothing yet, 1 steel-dim, 2 steel, 3 ember, 4 hot. */
export type HeatLevel = 0 | 1 | 2 | 3 | 4;

/**
 * Map a value to a heat level. 0 (or less) is level 0; anything above it is at least 1; the full value is 4.
 * Levels are the quarters of the range, so a bar's colour step always agrees with its quartile ticks.
 */
export function heatLevel(value: number, max = 100): HeatLevel {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0 || value <= 0) return 0;
  const ratio = Math.min(1, value / max);
  return Math.max(1, Math.min(4, Math.ceil(ratio * 4))) as HeatLevel;
}

/** Percent 0 to 100, clamped. */
export function percent(value: number, max = 100): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(100, (value / max) * 100));
}

/** psql prints (0 rows), (1 row), (23 rows). */
export function rowCountLabel(count: number, noun = "row"): string {
  const n = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  return `(${n.toLocaleString("en-US")} ${n === 1 ? noun : `${noun}s`})`;
}

/** Tally strokes in gates of five: 7 -> [5, 2]. Counts above TALLY_MAX are shown as a number, not strokes. */
export const TALLY_MAX = 20;
export function tallyGroups(count: number): number[] {
  const n = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  if (n === 0 || n > TALLY_MAX) return [];
  const groups: number[] = [];
  for (let left = n; left > 0; left -= 5) groups.push(Math.min(5, left));
  return groups;
}
