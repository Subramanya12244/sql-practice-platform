import { useId, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export interface ControlGroupProps {
  title: string;
  description?: ReactNode;
  /** Small control at the right of the title row (a Reset button). */
  action?: ReactNode;
  children: ReactNode;
  /** Renders as a native disclosure (details/summary). */
  collapsible?: boolean;
  defaultOpen?: boolean;
  className?: string;
  "data-testid"?: string;
}

/** A titled group of related controls. Heading level is h2; the region is labelled by it. */
export function ControlGroup({ title, description, action, children, collapsible = false, defaultOpen = true, className = "", "data-testid": testId }: ControlGroupProps) {
  const id = useId();
  const head = (
    <>
      <div className="min-w-0">
        <h2 id={id} className="text-sm font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </>
  );
  if (collapsible) {
    return (
      <details open={defaultOpen} data-testid={testId} className={`group border-t border-surface-border pt-4 ${className}`}>
        <summary className="flex cursor-pointer list-none items-start justify-between gap-3 rounded-control marker:hidden [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-1 items-start justify-between gap-3">{head}</span>
          <ChevronDown aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint transition-transform duration-base ease-out group-open:rotate-180" />
        </summary>
        <div className="mt-4 space-y-4">{children}</div>
      </details>
    );
  }
  return (
    <section aria-labelledby={id} data-testid={testId} className={`border-t border-surface-border pt-4 ${className}`}>
      <div className="flex items-start justify-between gap-3">{head}</div>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}
