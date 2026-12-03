import { Link } from "react-router-dom";
import { MARK_ROWS, MARK_VIEWBOX } from "../../../brandGeometry.js";
import { SITE_NAME } from "../../lib/seo";
import "./home.css";

const REPO_URL = "https://github.com/Subramanya12244/northwind-sql-practice";

/**
 * The home footer: one plain line. The anvil mark at its start is a link back to the top; on hover or keyboard focus its three rows
 * spread apart (a row of a table pulled open), then settle. The mark is the only logo the footer shows (it is hidden from assistive
 * technology: the link is named "Back to the top"). Every other page keeps the full site footer.
 */
export function HomeFooter() {
  return (
    <footer className="hm-foot">
      <div className="hm-wrap">
        <div aria-hidden="true" className="rule-heavy" />
        <div className="hm-foot__line">
          <a href="#main" className="hm-foot__mark" aria-label="Back to the top">
            <svg viewBox={MARK_VIEWBOX} width="36" height="36" focusable="false" aria-hidden>
              {MARK_ROWS.map((d, i) => <path key={d} d={d} data-row={i} />)}
            </svg>
          </a>
          <p className="hm-foot__text"><span>{SITE_NAME}.</span> SQL, Python and data engineering on real PostgreSQL and Python in your browser. Free to use; sign-up is optional.</p>
          <nav aria-label="Footer" className="hm-foot__nav">
            <Link to="/daily">Daily Learning</Link>
            <Link to="/questions">Questions</Link>
            <Link to="/projects-lab">Projects</Link>
            <Link to="/career/planner">Career</Link>
            <Link to="/settings">Settings</Link>
            <a href={REPO_URL} rel="noopener">GitHub</a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
