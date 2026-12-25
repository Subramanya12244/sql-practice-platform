import { Suspense, lazy, useEffect, useState } from "react";
import { Container, PageHeader, Skeleton } from "../components/ui";
import { Seo, breadcrumbs } from "../lib/seo";

/**
 * /daily/placement: a short placement check for Daily Learning. This file is the shell: the server and the first client render
 * show the same header and placeholder, and the check itself loads after mount, so nothing that depends on progress, storage or
 * the clock is prerendered and the engine stays out of the entry chunk (same pattern as /assessment/practice).
 */
const PlacementCheck = lazy(() => import("../components/placement/PlacementCheck"));

export function PlacementPage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <Container>
      <Seo
        title="Placement check: where to start Daily Learning"
        description="Seven short questions, graded in your browser, suggest your starting day in the 180-day Daily Learning programme and which parts you can skip. Free, no account needed."
        path="/daily/placement"
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Daily Learning", path: "/daily" }, { name: "Placement check", path: "/daily/placement" }])]}
      />
      {mounted ? (
        <Suspense fallback={<Placeholder />}>
          <PlacementCheck />
        </Suspense>
      ) : <Placeholder />}
    </Container>
  );
}

function Placeholder() {
  return (
    <>
      <PageHeader eyebrow="Daily Learning" title="Placement check" intro="Seven short questions suggest where to start the programme. Free, graded in your browser." />
      <Skeleton className="h-64" />
    </>
  );
}
