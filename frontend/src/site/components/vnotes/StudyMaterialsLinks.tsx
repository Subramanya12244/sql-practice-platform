/**
 * One line that cross-links the study-material hubs (master audit D-07, decision D7). Tiny on purpose: the pages that show it
 * (`/visual-notes`, `/study-notes`, `/notes`, `/shortcuts`, `/mindmaps`) import nothing else from Visual Notes.
 */
import { Link } from "react-router-dom";

export const STUDY_MATERIALS: { to: string; label: string }[] = [
  { to: "/knowledge-library", label: "Knowledge Library" },
  { to: "/visual-notes", label: "Visual Notes" },
  { to: "/notes", label: "Theory notes" },
  { to: "/shortcuts", label: "Shortcuts & cheat sheets" },
  { to: "/mindmaps", label: "Mind maps" },
  { to: "/study-notes", label: "My solved-problem PDFs" },
];

export function StudyMaterialsLinks({ current, className = "" }: { current?: string; className?: string }) {
  const links = STUDY_MATERIALS.filter((l) => l.to !== current);
  return (
    <nav aria-label="More study materials" className={`text-sm text-ink-muted ${className}`} data-testid="study-materials">
      <span>More study materials: </span>
      {links.map((l, i) => (
        <span key={l.to}>
          <Link to={l.to} className="text-ink underline underline-offset-2 hover:text-accent">{l.label}</Link>
          {i < links.length - 1 ? <span aria-hidden> · </span> : null}
        </span>
      ))}
    </nav>
  );
}
