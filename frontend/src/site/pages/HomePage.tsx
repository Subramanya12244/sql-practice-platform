import { usePage } from "../SiteApp";
import { HomeHero } from "../components/home/HomeHero";
import { HomeStory } from "../components/home/HomeStory";
import { HomeNext } from "../components/home/HomeNext";
import { ConceptLens } from "../components/home/ConceptLens";
import { Stamps } from "../components/home/Stamps";
import { FeaturedTools, LearningDomains, LearningJourney } from "../components/home/HomeSections";
import { HomeTopics } from "../components/home/HomeTopics";
import { dailyResume } from "../lib/dailyResume";
import { CURRICULUM, dayHref, isAuthored } from "../lib/daily";
import { useDaily } from "../lib/useDaily";
import { SITE_NAME, SITE_URL, Seo } from "../lib/seo";
import { BRAND } from "../../brand";

/**
 * `/`: a full-bleed landing page (the sidebar starts collapsed here, see AppSidebar). The order is the argument: the manifesto and a
 * live result set from real Northwind rows, the five-step story, what to do next from the learner's own progress, the concept Lens,
 * the stamp sheet, then the index of everything the site holds. Components live in components/home/; the design rules are in
 * docs/roadmap/PHASE4B_DESIGN_SYSTEM.md.
 */
export function HomePage() {
  const { data } = usePage();
  const dailyView = useDaily();
  const daily = dailyResume(dailyView);
  const startHref = daily.target && isAuthored(daily.target.id) ? dayHref(daily.target) : "/daily";

  return (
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
        started={daily.started}
        stats={[
          { label: "daily_lessons", value: String(CURRICULUM.days.length), to: "/daily" },
          { label: "sql_questions", value: String(data.index.length), to: "/questions" },
          { label: "python_problems", value: String(data.exercises?.length ?? 0), to: "/practice/python" },
          { label: "guided_projects", value: String(data.projects?.length ?? 0), to: "/projects-lab" },
        ]}
      />
      <HomeStory />
      <HomeNext dailyView={dailyView} started={daily.started} />
      <ConceptLens />
      <Stamps projectTasks={data.projectTasks} />
      <LearningDomains />
      <LearningJourney />
      <FeaturedTools />
      <HomeTopics topics={data.topics} />
    </div>
  );
}
