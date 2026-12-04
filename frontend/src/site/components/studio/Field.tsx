import { useId, type ReactNode } from "react";

/** Class for native text inputs, selects and textareas in studio forms. Token-driven; focus shows the global ring. */
export const CONTROL_CLASS =
  "w-full rounded-control border border-surface-border bg-surface-overlay px-3 py-2 text-sm text-ink placeholder:text-ink-faint transition-colors duration-fast ease-out hover:border-ink-faint/60 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger";

export interface FieldA11y {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

export interface FieldProps {
  label: ReactNode;
  /** Help text under the control. */
  hint?: ReactNode;
  /** Error text; also sets aria-invalid on the control through the render prop. */
  error?: ReactNode;
  /** Render prop gets the id and aria attributes to spread on the control. A plain node is rendered as is (give it your own id and use `htmlFor`). */
  children: ReactNode | ((a: FieldA11y) => ReactNode);
  htmlFor?: string;
  className?: string;
}

/** Label + control + hint + error, wired with ids. `<Field label="Name">{(a) => <input {...a} className={CONTROL_CLASS} />}</Field>`. */
export function Field({ label, hint, error, children, htmlFor, className = "" }: FieldProps) {
  const uid = useId();
  const id = htmlFor ?? `${uid}-field`;
  const hintId = hint ? `${uid}-hint` : undefined;
  const errId = error ? `${uid}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(" ") || undefined;
  const a11y: FieldA11y = { id, "aria-describedby": describedBy, ...(error ? { "aria-invalid": true as const } : {}) };
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-ink">{label}</label>
      {typeof children === "function" ? children(a11y) : children}
      {hint && <p id={hintId} className="mt-1.5 text-xs text-ink-muted">{hint}</p>}
      {error && <p id={errId} role="alert" className="mt-1.5 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
