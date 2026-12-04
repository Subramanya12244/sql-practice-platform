import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Shown as the native tooltip and read by screen readers after the label. */
  description?: string;
  disabled?: boolean;
}

export interface SegmentedProps<T extends string> {
  /** Accessible name of the group (required). */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Hide the visible caption; the label stays as aria-label. Default false: a caption is shown. */
  hideLabel?: boolean;
  size?: "sm" | "md";
  className?: string;
  "data-testid"?: string;
}

/**
 * Radio-group semantics: one tab stop (the selected option), arrow keys move AND select, Home/End jump, disabled options skipped.
 * Use for profile, speed, mode, font-size presets. For 2 to 6 short options; use a select beyond that.
 */
export function Segmented<T extends string>({ label, options, value, onChange, hideLabel = false, size = "md", className = "", "data-testid": testId }: SegmentedProps<T>) {
  const labelId = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  const move = (from: number, dir: 1 | -1 | "first" | "last") => {
    if (enabled.length === 0) return;
    const pos = enabled.indexOf(from);
    const next = dir === "first" ? enabled[0] : dir === "last" ? enabled[enabled.length - 1] : enabled[(pos + dir + enabled.length) % enabled.length];
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(i, 1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(i, -1); }
    else if (e.key === "Home") { e.preventDefault(); move(i, "first"); }
    else if (e.key === "End") { e.preventDefault(); move(i, "last"); }
  };
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const pad = size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm";
  return (
    <div className={className} data-testid={testId}>
      {!hideLabel && <p id={labelId} className="mb-1.5 text-xs font-medium text-ink">{label}</p>}
      <div role="radiogroup" aria-label={hideLabel ? label : undefined} aria-labelledby={hideLabel ? undefined : labelId} className="inline-flex max-w-full flex-wrap gap-1 rounded-control border border-surface-border bg-surface-overlay p-1">
        {options.map((o, i) => {
          const checked = o.value === value;
          return (
            <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={checked} aria-label={typeof o.label === "string" && o.description ? `${o.label}: ${o.description}` : undefined} title={o.description} disabled={o.disabled}
              tabIndex={i === selectedIndex ? 0 : -1} onClick={() => onChange(o.value)} onKeyDown={(e) => onKey(e, i)}
              className={`whitespace-nowrap rounded-[calc(var(--radius-control)-3px)] font-medium transition-[background-color,color,box-shadow] duration-fast ease-out disabled:cursor-not-allowed disabled:opacity-40 ${pad} ${checked ? "bg-ink text-surface" : "text-ink-muted hover:bg-hover/5 hover:text-ink"}`}>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
