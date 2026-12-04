import { useEffect, useId, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { AA_TEXT, formatRatio, normalizeHex } from "../../lib/theme/contrast";

export interface SwatchContrast {
  /** Contrast ratio of this colour against the thing it sits on (compute with `contrastHex`). */
  ratio: number;
  /** What it was measured against, e.g. "Background". */
  against: string;
  /** Minimum to pass. Default 4.5 (AA text); use 3 for UI parts. */
  min?: number;
}

export interface SwatchProps {
  /** Visible label and accessible name, e.g. "Accent". */
  label: string;
  /** Committed value, "#rrggbb". */
  value: string;
  /** Called with a normalised "#rrggbb" only when the typed or picked text is a valid colour. */
  onChange: (hex: string) => void;
  /** When set and different from `value`, a "Reset" button appears and calls `onReset` (or onChange(defaultValue)). */
  defaultValue?: string;
  onReset?: () => void;
  description?: ReactNode;
  contrast?: SwatchContrast | null;
  disabled?: boolean;
  "data-testid"?: string;
}

/**
 * Colour picker plus editable HEX. Typing is free-form while focused; the value is committed on every valid keystroke
 * ("#rgb", "rgb", "#rrggbb" accepted, normalised to lower case). An invalid draft shows an error and leaves the colour alone;
 * on blur it snaps back to the committed colour. Contrast is shown as text ("4.62:1 AA") so state is never colour-only.
 */
export function Swatch({ label, value, onChange, defaultValue, onReset, description, contrast, disabled = false, "data-testid": testId }: SwatchProps) {
  const uid = useId();
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setDraft(value); }, [value, focused]);
  const parsed = normalizeHex(draft);
  const invalid = draft.trim() !== "" && parsed === null;
  const changed = defaultValue !== undefined && normalizeHex(defaultValue) !== normalizeHex(value);
  // theme-exempt: the native colour input needs a 6-digit hex; this is only the fallback for an invalid stored value
  const pickerValue = normalizeHex(value) ?? "#000000";
  const commit = (text: string) => {
    setDraft(text);
    const hex = normalizeHex(text);
    if (hex && hex !== normalizeHex(value)) onChange(hex);
  };
  const min = contrast?.min ?? AA_TEXT;
  return (
    <div data-testid={testId}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={`${uid}-hex`} className="text-xs font-medium text-ink">{label}</label>
        {changed && (
          <button type="button" disabled={disabled} onClick={() => (onReset ? onReset() : onChange(defaultValue as string))}
            className="inline-flex items-center gap-1 rounded text-xs font-medium text-ink-muted transition-colors duration-fast ease-out hover:text-ink">
            <RotateCcw aria-hidden className="h-3 w-3" />Reset<span className="sr-only"> {label}</span>
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`${label} colour picker`} value={pickerValue} disabled={disabled} onChange={(e) => commit(e.currentTarget.value)}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-control border border-surface-border bg-surface-overlay p-1 disabled:cursor-not-allowed disabled:opacity-50" />
        <input id={`${uid}-hex`} type="text" inputMode="text" spellCheck={false} autoComplete="off" maxLength={7} disabled={disabled}
          value={draft} aria-invalid={invalid ? true : undefined} aria-describedby={[invalid ? `${uid}-err` : "", contrast ? `${uid}-c` : "", description ? `${uid}-d` : ""].filter(Boolean).join(" ") || undefined}
          onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); setDraft(value); }} onChange={(e) => commit(e.currentTarget.value)}
          className="min-w-0 flex-1 rounded-control border border-surface-border bg-surface-overlay px-3 py-2 font-mono text-sm uppercase text-ink transition-colors duration-fast ease-out hover:border-ink-faint/60 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger" />
        {contrast && (
          <span id={`${uid}-c`} className={`shrink-0 text-[11px] font-medium tabular-nums ${contrast.ratio >= min ? "text-success" : "text-warn"}`}>
            {formatRatio(contrast.ratio)} {contrast.ratio >= min ? "OK" : "Low"}<span className="sr-only"> against {contrast.against}</span>
          </span>
        )}
      </div>
      {invalid && <p id={`${uid}-err`} role="alert" className="mt-1.5 text-xs font-medium text-danger">{/* theme-exempt: example text, not a colour in use */}
      Enter a colour like #247d91 (3 or 6 hex digits).</p>}
      {description && <p id={`${uid}-d`} className="mt-1.5 text-xs text-ink-muted">{description}</p>}
    </div>
  );
}
