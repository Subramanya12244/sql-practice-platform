import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Container } from "../components/ui";
import { Seo } from "../lib/seo";

export function NotFoundPage() {
  // The static 404 page is prerendered without knowing the address, so the Daily wording is applied after mount to keep hydration identical.
  const { pathname } = useLocation();
  const [inDaily, setInDaily] = useState(false);
  useEffect(() => setInDaily(/^\/daily(\/|$)/.test(pathname)), [pathname]);
  return (
    <Container className="py-24 text-center">
      <Seo title="Page not found" description="This page does not exist." path="/404" noindex />
      <p className="font-mono text-sm text-accent">ERROR: relation "this_page" does not exist</p>
      <h1 className="mt-3 font-display text-3xl font-bold text-ink">Page not found</h1>
      <p className="mt-3 text-ink-muted">{inDaily ? "There is no lesson at this address. Days 1–90 are the common core; days 91–180 live under your path (Data Analyst or Data Engineer)." : "The page may have moved. Try the question list instead."}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {inDaily && <Link to="/daily" className="inline-block rounded-xl bg-accent px-5 py-3 font-semibold text-white">Daily Learning roadmap</Link>}
        <Link to="/questions" className={inDaily ? "inline-block rounded-xl border border-surface-border px-5 py-3 font-semibold text-ink" : "inline-block rounded-xl bg-accent px-5 py-3 font-semibold text-white"}>Browse questions</Link>
      </div>
    </Container>
  );
}
