import { Swatch, Notice } from "../studio";
import { COLOR_KEYS, COLOR_META, colorLabel, evaluateContrast } from "../../lib/theme/color";
import { resetColor, setColor } from "../../lib/theme/store";
import type { ThemeColorKey, ThemeColors } from "../../lib/theme/types";

const GROUPS = ["Brand", "Surfaces", "Text", "Code editor"] as const;

/** DOM id of the wrapper around a colour control; contrast warnings focus it. */
export const colorControlId = (key: ThemeColorKey) => `theme-color-${key}`;

/** Moves focus to the HEX box of a colour control and brings it into view. */
export function focusColorControl(key: ThemeColorKey) {
  const wrap = document.getElementById(colorControlId(key));
  const input = wrap?.querySelector<HTMLInputElement>('input[type="text"]');
  if (!wrap || !input) return;
  wrap.closest("details")?.setAttribute("open", "");
  input.focus();
  wrap.scrollIntoView({ block: "center" });
}

interface Props {
  /** Colours of the stored theme (what Reset returns to). */
  base: ThemeColors;
  /** Colours currently applied (with live edits). */
  colors: ThemeColors;
  /** The Forged ledger theme keeps its palette; colour controls are read-only there. */
  locked: boolean;
  onCustomize: () => void;
}

export function ColorControls({ base, colors, locked, onCustomize }: Props) {
  const checks = evaluateContrast(colors);
  const checkFor = (key: ThemeColorKey) => checks.find((c) => c.fg === key && (key !== "border" || c.bg === "surface"));
  return (
    <div className="space-y-6">
      {locked && (
        <Notice tone="info" title="Forged ledger keeps its own palette">
          <span>Its colours are shown here but cannot be edited, so it always looks the way it ships. </span>
          <button type="button" onClick={onCustomize} className="font-semibold text-ink underline underline-offset-2">Customize a copy</button>
          <span> to change colours.</span>
        </Notice>
      )}
      {GROUPS.map((group) => (
        <fieldset key={group} className="min-w-0 space-y-4">
          <legend className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">{group}</legend>
          {COLOR_KEYS.filter((k) => COLOR_META[k].group === group).map((key) => {
            const c = checkFor(key);
            return (
              <div key={key} id={colorControlId(key)}>
                <Swatch
                  label={colorLabel(key)}
                  value={colors[key]}
                  defaultValue={base[key]}
                  disabled={locked}
                  description={COLOR_META[key].hint}
                  onChange={(hex) => setColor(key, hex)}
                  onReset={() => resetColor(key)}
                  contrast={c ? { ratio: c.ratio, against: colorLabel(c.bg), min: c.min } : null}
                  data-testid={`swatch-${key}`}
                />
              </div>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}
