import { Link } from "react-router-dom";

/**
 * The three assessment flows, side by side (audit C-09, decision D6: keep all three, say what differs, link them). One sentence
 * each, from what each page does today. The current one is named, not linked.
 */
const FLOWS = [
  { to: "/assessment/practice", name: "Practice assessment", what: "SQL, Python, Pandas and NumPy by topic, graded in your browser; results feed your mastery, mistakes and review queue." },
  { to: "/practice/python/assessment", name: "Timed Python assessment", what: "three Python problems (Easy, Medium, Hard) against one clock; history stays on this device." },
  { to: "/assessments", name: "Account assessments", what: "timed SQL and Python sets checked by the server; needs sign-in and records attempts in your account." },
] as const;

export function AssessFlows({ current, className = "" }: { current: (typeof FLOWS)[number]["to"]; className?: string }) {
  return (
    <details className={`mb-6 text-sm text-ink-muted ${className}`}>
      <summary className="cursor-pointer font-semibold text-ink">Which assessment is this? (3 kinds)</summary>
      <ul aria-label="Assessment kinds" className="mt-2 space-y-1">
        {FLOWS.map((f) => (
          <li key={f.to}>
            {f.to === current
              ? <span className="font-semibold text-ink" aria-current="page">{f.name} (this page)</span>
              : <Link to={f.to} className="font-semibold text-ink underline underline-offset-2">{f.name}</Link>}
            : {f.what}
          </li>
        ))}
      </ul>
    </details>
  );
}
