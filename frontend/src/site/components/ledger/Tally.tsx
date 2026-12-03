import { tallyGroups } from "./ledgerLogic";

const W = 5; // stroke spacing
const H = 14;

/**
 * Tally strokes for a small count: four strokes and a fifth struck across them make a gate. Above 20 it prints the number
 * ("x 27"), because 28 strokes read worse than a numeral. The count is always in the accessible name.
 */
export function Tally({ count, label, className = "" }: { count: number; label?: string; className?: string }) {
  const n = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  const groups = tallyGroups(n);
  const name = label ? `${label}: ${n}` : String(n);
  if (n === 0 || groups.length === 0) {
    return (
      <span role="img" aria-label={name} data-testid="tally" className={`tally font-mono text-xs tabular-nums ${className}`}>
        {n === 0 ? "∅" : `× ${n}`}
      </span>
    );
  }
  return (
    <span role="img" aria-label={name} data-testid="tally" className={`tally ${className}`}>
      {groups.map((g, gi) => {
        const width = (Math.min(g, 4) - 1) * W + 3;
        return (
          <svg key={gi} width={width + 2} height={H} viewBox={`-1 0 ${width + 2} ${H}`} aria-hidden="true" focusable="false">
            {Array.from({ length: Math.min(g, 4) }, (_, i) => (
              <line key={i} x1={i * W + 1} x2={i * W + 1} y1={1} y2={H - 1} stroke="currentColor" strokeWidth="1.5" />
            ))}
            {g === 5 && <line x1={-1} x2={width + 1} y1={H - 2} y2={2} stroke="currentColor" strokeWidth="1.5" />}
          </svg>
        );
      })}
    </span>
  );
}
