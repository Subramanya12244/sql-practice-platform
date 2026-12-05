import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Breadcrumbs, type Crumb } from "../../ui";
import { RowCount, SchemaEyebrow } from "../../ledger";

/** Page head: breadcrumbs, mono eyebrow, serif title, intro. Prerendered. */
export function LabHead({ crumbs, eyebrow, title, children }: { crumbs: Crumb[]; eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <header className="pb-6 pt-8 sm:pt-12">
      <Breadcrumbs items={crumbs} className="mb-4" />
      <SchemaEyebrow className="mb-2">{eyebrow}</SchemaEyebrow>
      <h1 className="font-display text-h1 text-ink">{title}</h1>
      {children}
    </header>
  );
}

export function LabSection({ id, eyebrow, title, intro, children, className = "" }: { id: string; eyebrow?: string; title: string; intro?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`rule-heavy mt-12 pt-5 ${className}`}>
      {eyebrow && <SchemaEyebrow className="mb-1">{eyebrow}</SchemaEyebrow>}
      <h2 id={id} className="font-display text-xl font-bold text-ink">{title}</h2>
      {intro && <div className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-muted">{intro}</div>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** Unknown id: the failed lookup, the empty result and the way back. */
export function LabNotFound({ kind, id, back, backLabel }: { kind: string; id: string; back: string; backLabel: string }) {
  return (
    <div className="max-w-2xl py-16" data-testid="lab-not-found">
      <p className="font-mono text-sm text-ink-muted">{`ERROR: ${kind} "${id}" does not exist`}</p>
      <h1 className="mt-3 font-display text-h1 text-ink">Not found</h1>
      <div className="rule-heavy mt-8 pt-4">
        <RowCount count={0} />
        <Link to={back} className="mt-5 inline-block font-medium text-ink underline underline-offset-4">{backLabel}</Link>
      </div>
    </div>
  );
}

export const linkClass = "text-ink underline decoration-[color:var(--color-border-strong)] underline-offset-4 hover:decoration-current";
