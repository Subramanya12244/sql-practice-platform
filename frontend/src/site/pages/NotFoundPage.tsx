import { Link } from "react-router-dom";
import { Container, buttonClass } from "../components/ui";
import { RowCount } from "../components/ledger";
import { Seo } from "../lib/seo";

/** The 404 reads as the failed query it is: the error line, the heading, then the empty result set. */
export function NotFoundPage() {
  return (
    <Container className="max-w-2xl py-20">
      <Seo title="Page not found" description="This page does not exist." path="/404" noindex />
      <p className="font-mono text-sm text-ink-muted">ERROR: relation "this_page" does not exist</p>
      <h1 className="mt-3 font-display text-h1 text-ink">Page not found</h1>
      <p className="mt-3 text-ink-muted">The page may have moved. Try the question list instead.</p>
      <div className="rule-heavy mt-8 pt-4">
        <RowCount count={0} />
        <Link to="/questions" className={buttonClass("primary", "md", "mt-5")}>Browse questions</Link>
      </div>
    </Container>
  );
}
