import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../SiteApp";
import { Container, PageHeader } from "../components/ui";
import { QuestionRows } from "../components/Figure";
import { Seo, breadcrumbs } from "../lib/seo";
import { today, useProgress } from "../lib/progress";
import { NextQuestionLink } from "../components/learn/WorkspacePractice";
import { useLearnerModel } from "../lib/learning/index";
import { SQL_PREREQUISITES } from "../lib/learning/topics";
import { visualNoteHref } from "../lib/visualNoteHref";

export function TopicPage() {
  const { data, params } = usePage();
  const progress = useProgress();
  const topic = data.topics.find((t) => t.slug === params.slug)!;
  const questions = data.index.filter((q) => q.topic === topic.slug);
  const concepts = [...new Set(questions.flatMap((q) => q.concepts))].slice(0, 12);
  const i = data.topics.indexOf(topic);
  const next = data.topics[i + 1];
  // Audit C-04: the topic page is part of the learning loop. Prerequisites and links render on the server; the mastery state
  // depends on saved progress and appears once the learner model is ready (after mount).
  const learner = useLearnerModel();
  // The labels live with the mastery model, which the learner model loads lazily; this import shares that chunk.
  const [labels, setLabels] = useState<Record<string, string> | null>(null);
  useEffect(() => { void import("../lib/learning/masteryModel").then((m) => setLabels(m.MASTERY_STATE_LABEL), () => {}); }, []);
  const stateOf = (slug: string) => {
    const m = learner.ready && labels ? learner.models.find((x) => x.topic === `sql:${slug}`) : undefined;
    return m ? labels![m.state] : null;
  };
  const prereqs = (SQL_PREREQUISITES[topic.slug] ?? []).flatMap((slug) => data.topics.find((t) => t.slug === slug) ?? []);
  const mine = stateOf(topic.slug);
  const day = today();
  const status = (q: { number: number }) => {
    const p = progress.questions[q.number];
    if (p?.solvedAt) return undefined;
    const r = progress.revision?.[`sql:${q.number}`];
    if (r && r.due <= day) return "due" as const;
    return p?.attempts ? ("tried" as const) : undefined;
  };

  return (
    <Container>
      <Seo
        title={`${topic.label} SQL Practice Questions`}
        description={`${questions.length} ${topic.label} SQL interview questions on the Northwind database, with explanations, common traps and graded solutions. Practice free in your browser.`}
        path={`/topics/${topic.slug}`}
        jsonLd={[
          breadcrumbs([
            { name: "Home", path: "/" },
            { name: "Questions", path: "/questions" },
            { name: topic.label, path: `/topics/${topic.slug}` },
          ]),
        ]}
      />
      <PageHeader
        eyebrow={`Topic ${i + 1} of ${data.topics.length}`}
        title={`${topic.label} practice questions`}
        intro={`${questions.length} questions. Concepts covered: ${concepts.join(", ")}.`}
      />
      <NextQuestionLink questions={questions} className="-mt-4 mb-4" />
      <section aria-label="Topic progress" className="mb-6 flex flex-col gap-2 border-y border-[color:var(--color-border)] py-3 text-sm text-ink-muted">
        <p>
          <span className="font-semibold text-ink">Your state:</span>{" "}
          <span data-testid="topic-mastery">{mine ?? (learner.ready && labels ? labels["not-started"] : "…")}</span>
          {prereqs.length > 0 && (
            <>
              {" · "}<span className="font-semibold text-ink">Learn first:</span>{" "}
              {prereqs.map((t, k) => (
                <span key={t.slug}>
                  {k > 0 && ", "}
                  <Link to={`/topics/${t.slug}`} className="text-ink underline underline-offset-2">{t.label}</Link>
                  {stateOf(t.slug) && <span className="font-mono text-xs text-ink-faint"> ({stateOf(t.slug)})</span>}
                </span>
              ))}
            </>
          )}
        </p>
        <p className="flex flex-wrap gap-x-5 gap-y-1">
          <Link to={`/review?topic=${encodeURIComponent(`sql:${topic.slug}`)}`} className="text-ink underline underline-offset-2">Review this topic</Link>
          <Link to={`/assessment/practice?topics=${encodeURIComponent(`sql:${topic.slug}`)}`} className="text-ink underline underline-offset-2">Assess this topic</Link>
          <Link to={`/questions?topic=${topic.slug}`} className="text-ink underline underline-offset-2">Filter the question list</Link>
          <Link to="/visual-notes" className="text-ink underline underline-offset-2">Visual notes</Link>
        </p>
      </section>
      <div data-help="topic-questions">
        <QuestionRows
          questions={questions}
          solved={(q) => !!progress.questions[q.number]?.solvedAt}
          status={status}
          noteHref={(q) => visualNoteHref(`/questions/${q.slug}`)}
        />
      </div>
      {next && (
        <p className="mt-10 text-sm text-ink-muted">
          Next topic: <Link to={`/topics/${next.slug}`} className="font-medium text-ink hover:underline">{next.label}</Link>
        </p>
      )}
    </Container>
  );
}
