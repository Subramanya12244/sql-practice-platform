import { useId, type ReactNode } from "react";

export interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Text for the current value, shown at the right and used as aria-valuetext. Default: the number. */
  format?: (value: number) => string;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
  "data-testid"?: string;
}

/** Native range input with a visible label and value. Arrow keys, Home, End, PageUp and PageDown work out of the box. */
export function Slider({ label, value, min, max, step = 1, onChange, format, description, disabled = false, className = "", "data-testid": testId }: SliderProps) {
  const uid = useId();
  const text = format ? format(value) : String(value);
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={`${uid}-r`} className="text-xs font-medium text-ink">{label}</label>
        <output htmlFor={`${uid}-r`} className="text-xs font-medium tabular-nums text-ink-muted">{text}</output>
      </div>
      <input id={`${uid}-r`} type="range" className="df-range" min={min} max={max} step={step} value={value} disabled={disabled} data-testid={testId}
        aria-valuetext={text} aria-describedby={description ? `${uid}-d` : undefined} style={{ ["--df-range-pct" as string]: `${pct}%` }}
        onChange={(e) => onChange(Number(e.currentTarget.value))} />
      {description && <p id={`${uid}-d`} className="mt-1.5 text-xs text-ink-muted">{description}</p>}
    </div>
  );
}
