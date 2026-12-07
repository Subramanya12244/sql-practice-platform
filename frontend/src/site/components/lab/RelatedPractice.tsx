import { Link } from "react-router-dom";
import { LAB_GROUPS, relatedLabLinks, type LabGroup } from "../../lib/labLinks";

/** One "Related practice" strip linking a lab page to its counterparts in other lab generations (E-12). Every route stays. */
export function RelatedPractice({ group, current, className = "" }: { group: LabGroup; current: string; className?: string }) {
  const links = relatedLabLinks(group, current);
  if (!links.length) return null;
  return (
    <nav aria-label={`Related: ${LAB_GROUPS[group].title}`} data-testid="related-practice" className={`border-y border-surface-border py-2 text-sm ${className}`}>
      <span className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">Related practice</span>
      <ul className="mt-1 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-x-5">
        {links.map((l) => (
          <li key={l.to}><Link to={l.to} className="font-medium text-ink underline underline-offset-2 hover:decoration-2">{l.title}</Link> <span className="text-ink-muted">· {l.how}</span></li>
        ))}
      </ul>
    </nav>
  );
}
