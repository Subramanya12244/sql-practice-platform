/**
 * "Concept notes" slot (agent E): up to 4 Knowledge Library concept notes related to the current page. The links come from the
 * route's page data (`data.klibRelated`, resolved in loadPage by lib/klib/context.ts), so the server HTML and hydration match.
 * Renders nothing when there are none (no empty boxes). Small and unobtrusive: one labelled line of links, using existing utilities.
 */
import { Link } from "react-router-dom";
import type { RelatedConcept } from "../../lib/klib/context";

export function RelatedConcepts({ links, label = "Concept notes", variant = "line", className = "" }: {
  links: readonly RelatedConcept[] | undefined;
  label?: string;
  /** `line`: label + inline links (inside an existing block); `inline`: links only, for an existing link row. */
  variant?: "line" | "inline";
  className?: string;
}) {
  if (!links?.length) return null;
  const items = links.slice(0, 4).map((l) => (
    <Link key={l.id} to={l.href} className="pq-link" data-klib-related={l.id}>{l.title}</Link>
  ));
  if (variant === "inline") return <span className={`inline-flex flex-wrap gap-x-3 gap-y-1 ${className}`} data-testid="klib-related">{label}: {items}</span>;
  return (
    <div className={`text-sm ${className}`} data-testid="klib-related">
      <span className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{label}</span>
      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1">{items}</p>
    </div>
  );
}
