import { Suspense, lazy, useEffect, useState } from "react";
import { Container, PageHeader, Skeleton } from "../components/ui";
import { Seo, breadcrumbs } from "../lib/seo";

/**
 * /assessment/practice: a topic-level assessment across SQL, Python, Pandas and NumPy (Phase 5). This file is the shell: it renders
 * the same markup on the server and on the first client render (a header and a placeholder), and loads the assessment itself
 * after mount, so nothing that depends on the learner's progress, the clock or storage is prerendered and the engine modules
 * stay out of the entry chunk. Method: docs/DATAFORGE_MASTERY_MODEL.md section 5.
 */
const PracticeAssessment = lazy(() => import("../components/assess/PracticeAssessment"));

export function AssessmentPracticePage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <Container>
      <Seo
        title="Practice assessment: SQL, Python, Pandas and NumPy"
        description="Answer real SQL and Python tasks by topic, with optional timer and adaptive difficulty, graded in your browser. See what you got right, why you missed the rest and what to practise next."
        path="/assessment/practice"
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Practice assessment", path: "/assessment/practice" }])]}
      />
      {mounted ? (
        <Suspense fallback={<Placeholder />}>
          <PracticeAssessment />
        </Suspense>
      ) : <Placeholder />}
    </Container>
  );
}

function Placeholder() {
  return (
    <>
      <PageHeader eyebrow="Assessment" title="Practice assessment" intro="Pick SQL, Python, Pandas or NumPy topics and answer real tasks, graded in your browser." />
      <Skeleton className="h-64" />
    </>
  );
}
