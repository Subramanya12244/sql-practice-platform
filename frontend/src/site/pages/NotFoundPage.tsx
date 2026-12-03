import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Container, buttonClass } from "../components/ui";
import { RowCount } from "../components/ledger";
import { Seo } from "../lib/seo";

/** The 404 reads as the failed query it is: the error line, the heading, then the empty result set. */
export function NotFoundPage() {
  // The static 404 page is prerendered without knowing the address, so the Daily wording is applied after mount to keep hydration identical.
  const { pathname } = useLocation();
  const [inDaily, setInDaily] = useState(false);
  useEffect(() => setInDaily(/^\/daily(\/|$)/.test(pathname)), [pathname]);
  return (
    <Container className="max-w-2xl py-20">
      <Seo title="Page not found" description="This page does not exist." path="/404" noindex />
      <p className="font-mono text-sm text-ink-muted">ERROR: relation "this_page" does not exist</p>
      <h1 className="mt-3 font-display text-h1 text-ink">Page not found</h1>
      <p className="mt-3 text-ink-muted">{inDaily ? "There is no lesson at this address. Days 1–90 are the common core; days 91–180 live under your path (Data Analyst or Data Engineer)." : "The page may have moved. Try the question list instead."}</p>
      <div className="rule-heavy mt-8 pt-4">
        <RowCount count={0} />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {inDaily && <Link to="/daily" className={buttonClass("primary", "md")}>Daily Learning roadmap</Link>}
          <Link to="/questions" className={buttonClass(inDaily ? "secondary" : "primary", "md")}>Browse questions</Link>
        </div>
      </div>
    </Container>
  );
}
