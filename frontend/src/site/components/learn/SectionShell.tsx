import type { ReactNode } from "react";
import { Rule, SchemaEyebrow } from "../ledger";
import "./learn.css";

/**
 * A section of the editorial index. A heavy rule opens it; the index margin (11 rem on wide screens) holds the schema eyebrow
 * (the real table and column the section is about) and the body hangs to its right. On a phone the margin sits above.
 */
export function SectionShell({ id, title, eyebrow, note, aside, help, children, className = "" }: {
  id: string; title: string; eyebrow?: { table: string; column: string; type: string }; note?: ReactNode; aside?: ReactNode; help?: string; children: ReactNode; className?: string;
}) {
  return (
    <section id={id.replace(/-heading$/, "")} aria-labelledby={id} data-help={help} className={`ln-section ${className}`}>
      <Rule weight="heavy" />
      <div className="ln-head">
        {eyebrow ? <SchemaEyebrow table={eyebrow.table} column={eyebrow.column} type={eyebrow.type} className="!flex-col !gap-0 pt-1" /> : <span />}
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <div className="min-w-0">
            <h2 id={id} className="ln-head__title">{title}</h2>
            {note && <p className="ln-head__note">{note}</p>}
          </div>
          {aside}
        </div>
      </div>
      <div className="ln-body">{children}</div>
    </section>
  );
}
