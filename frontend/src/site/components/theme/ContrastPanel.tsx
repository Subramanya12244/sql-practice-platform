import { Notice } from "../studio";
import { colorLabel, evaluateContrast, type ContrastWarning, type WarningSeverity } from "../../lib/theme/color";
import { formatRatio } from "../../lib/theme/contrast";
import type { ThemeColors, ThemeMode } from "../../lib/theme/types";
import { contrastWarnings } from "../../lib/theme/color";
import { focusColorControl } from "./ColorControls";

const TONE: Record<WarningSeverity, "danger" | "warn" | "info"> = { error: "danger", warning: "warn", info: "info" };
const TITLE: Record<WarningSeverity, string> = { error: "Hard to read", warning: "Below the recommended contrast", info: "Worth a look" };

/** Readability warnings. Each names the pair and ratio and moves focus to the colour to change. Warns only: nothing is altered. */
export function ContrastPanel({ colors, mode, locked }: { colors: ThemeColors; mode: ThemeMode; locked: boolean }) {
  const warnings = contrastWarnings(colors, mode);
  const checked = evaluateContrast(colors).length;
  return (
    <div data-testid="contrast-panel" className="space-y-2.5">
      {warnings.length === 0 ? (
        <Notice tone="success" title="Readable">
          All {checked} checked colour pairs meet the recommended contrast.
        </Notice>
      ) : (
        <>
          <p className="text-xs text-ink-muted" data-testid="contrast-summary">
            {warnings.length} {warnings.length === 1 ? "pair needs" : "pairs need"} attention out of {checked} checked. Your colours are never changed for you.
          </p>
          <ul className="space-y-2" aria-label="Contrast warnings">
            {warnings.map((w: ContrastWarning) => (
              <li key={w.id} data-testid={`warning-${w.id}`} data-severity={w.severity}>
                <Notice tone={TONE[w.severity]} title={`${TITLE[w.severity]}${w.ratio ? `: ${formatRatio(w.ratio)}` : ""}`} role="status">
                  <span className="block">{w.message}</span>
                  {!locked && (
                    <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                      {[...new Set([w.focus, ...w.colors])].map((k) => (
                        <button key={k} type="button" onClick={() => focusColorControl(k)} className="text-xs font-semibold text-ink underline underline-offset-2">
                          Edit {colorLabel(k).toLowerCase()}
                        </button>
                      ))}
                    </span>
                  )}
                </Notice>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
