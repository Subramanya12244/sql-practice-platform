import { useId, type ReactNode } from "react";

export interface SwitchProps {
  /** Visible label; it is also the accessible name. */
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** "On"/"Off" text beside the track so state is never colour-only. Default true. */
  showState?: boolean;
  className?: string;
  "data-testid"?: string;
}

/** role="switch" row: label left, track right. Space and Enter toggle (native button). Labelled and described by ids. */
export function Switch({ label, description, checked, onChange, disabled = false, showState = true, className = "", "data-testid": testId }: SwitchProps) {
  const uid = useId();
  const labelId = `${uid}-l`;
  const descId = description ? `${uid}-d` : undefined;
  return (
    <div className={`flex items-center justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <p id={labelId} className={`text-sm font-medium ${disabled ? "text-ink-muted" : "text-ink"}`}>{label}</p>
        {description && <p id={descId} className="mt-0.5 text-xs text-ink-muted">{description}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {showState && <span aria-hidden className="w-6 text-right text-[11px] font-medium uppercase tracking-wide text-ink-faint">{checked ? "On" : "Off"}</span>}
        <button type="button" role="switch" aria-checked={checked} aria-labelledby={labelId} aria-describedby={descId} disabled={disabled} data-testid={testId} onClick={() => onChange(!checked)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-sm border transition-colors duration-fast ease-out disabled:cursor-not-allowed disabled:opacity-50 ${checked ? "border-ink bg-ink" : "border-ink-faint bg-surface-soft"}`}>
          <span aria-hidden className={`inline-block h-4 w-4 rounded-sm transition-transform duration-base ease-out ${checked ? "translate-x-[1.375rem] bg-surface" : "translate-x-1 bg-ink-muted"}`} />
        </button>
      </div>
    </div>
  );
}
