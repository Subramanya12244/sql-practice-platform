import { usePage } from "../SiteApp";
import { HomeHero } from "../components/home/HomeHero";
import { HomeStory } from "../components/home/HomeStory";
import { HomeNext } from "../components/home/HomeNext";
import { ConceptLens } from "../components/home/ConceptLens";
import { Stamps } from "../components/home/Stamps";
import { HomePaths, HomeShowcase } from "../components/home/HomeSections";
import { HomeTopics } from "../components/home/HomeTopics";
import { SchemaLabels } from "../components/ledger";
import { dailyResume } from "../lib/dailyResume";
import { dayHref, isAuthored } from "../lib/daily";
import { CONTENT_COUNTS } from "../lib/contentRegistry";
import { useDaily } from "../lib/useDaily";
import { useEffect, useState } from "react";
import { continueTarget } from "../lib/continueTarget";
import { firstStep, useLearnerGoal } from "../lib/learnerGoal";
import { SITE_NAME, SITE_URL, Seo } from "../lib/seo";
import { BRAND } from "../../brand";

/**
 * `/`: a full-bleed landing page (the sidebar starts collapsed here, see AppSidebar). The order: the manifesto and a live result set
 * from real Northwind rows; what to do next (resume, or pick a goal and start); the five-step story; the four paths and the skills
 * they build; the concept Lens; the library (Visual Notes, lab datasets, projects); the stamp sheet; the SQL topics.
 * Components live in components/home/; the design rules are in docs/roadmap/PHASE4B_DESIGN_SYSTEM.md.
 */
export function HomePage() {
  const { data } = usePage();
  const dailyView = useDaily();
  const daily = dailyResume(dailyView);
  const [goal, setGoal] = useLearnerGoal();
  // Progress lives in this browser: read after mount, so the prerendered page (and the first client render) is the new-learner page.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const cont = mounted ? continueTarget(dailyView.progress, { sql: data.index, python: data.exercises, projects: data.projects }) : null;
  // One first step everywhere (Home, dashboard, welcome card): the resume target for a returning learner, else the goal's first lesson.
  const dailyHref = daily.target && isAuthored(daily.target.id) ? dayHref(daily.target) : "/daily";
  const started = daily.started || !!cont;
  const startHref = cont?.href ?? (daily.started ? dailyHref : firstStep(goal).href);

  return (
    // The home page keeps the schema-notation column labels (part of its data-themed art); other pages do not show them.
    <SchemaLabels>
    <div className="hm">
      <Seo
        title={`${SITE_NAME} | Learn SQL & Data Engineering`}
        description={`${SITE_NAME} is an interactive SQL and data engineering learning platform: ${data.index.length} graded SQL questions on real PostgreSQL in your browser, Python, ETL, warehousing, Spark, Airflow and dbt tracks, and projects.`}
        path="/"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: SITE_NAME,
            alternateName: "SQL Practice Lab",
            description: BRAND.description,
            url: `${SITE_URL}/`,
          },
        ]}
      />

      <HomeHero
        startHref={startHref}
        started={started}
        resume={cont ? { label: cont.label, title: cont.title } : null}
        stats={[
          // Counts from the content registry (A-04/A-11): the same figures the nav and the hubs show.
          { label: "daily_lessons", value: String(CONTENT_COUNTS.dailyLessons), to: "/daily" },
          { label: "sql_questions", value: String(CONTENT_COUNTS.sqlQuestions), to: "/questions" },
          { label: "python_problems", value: String(CONTENT_COUNTS.pythonExercises), to: "/practice/python" },
          { label: "guided_projects", value: String(CONTENT_COUNTS.projects), to: "/projects-lab" },
        ]}
      />
      {/* B-05: what to do next sits right under the hero, so a returning learner resumes without scrolling five screens. */}
      <HomeNext dailyView={dailyView} started={daily.started} cont={cont} goal={goal} onGoal={setGoal} />
      <HomeStory />
      <HomePaths />
      <ConceptLens />
      <HomeShowcase projects={data.projects ?? []} />
      <Stamps projectTasks={data.projectTasks} />
      <HomeTopics topics={data.topics} />
    </div>
    </SchemaLabels>
  );
}
