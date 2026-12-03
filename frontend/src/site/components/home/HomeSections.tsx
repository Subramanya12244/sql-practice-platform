import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { ButtonLink, ProgressBar } from "../ui";
import { RowCount, RowGutter, SchemaEyebrow } from "../ledger";
import { DrawRule, HomeHead } from "./HomeParts";
import { CURRICULUM, PATHS, dayHref, isAuthored } from "../../lib/daily";
import { dailyResume } from "../../lib/dailyResume";
import type { DailyView } from "../../lib/useDaily";
import "./home.css";

/** The four areas DataForge teaches. Every link opens a page that exists. */
const DOMAINS: { tag: string; title: string; body: string; to: string; tracks: { label: string; to: string }[] }[] = [
  {
    tag: "SQL", title: "SQL and Databases", to: "/questions",
    body: "Write queries on a real PostgreSQL copy of Northwind, then watch each clause run on real rows.",
    tracks: [{ label: "SQL practice", to: "/questions" }, { label: "Query visualizer", to: "/query-visualizer" }, { label: "SQL notes", to: "/notes" }, { label: "Database design", to: "/schema-designer" }],
  },
  {
    tag: "PYTHON", title: "Python and Analytics", to: "/practice/python",
    body: "Python, NumPy, pandas and statistics, with code that runs in your browser and shows what changed.",
    tracks: [{ label: "Python practice", to: "/practice/python" }, { label: "pandas and NumPy", to: "/visual/data" }, { label: "Statistics lab", to: "/visual/stats" }, { label: "Code time machine", to: "/visual/python" }],
  },
  {
    tag: "PIPELINES", title: "Data Engineering", to: "/data-engineering",
    body: "Pipelines, orchestration, data quality and warehousing, built and run on sample data.",
    tracks: [{ label: "Learning tracks", to: "/data-engineering" }, { label: "ETL builder", to: "/etl-builder" }, { label: "DAG simulator", to: "/dag-simulator" }, { label: "Data quality", to: "/dq-exercises" }],
  },
  {
    tag: "ANALYTICS", title: "Business Intelligence", to: "/scenarios",
    body: "Turn data into answers: business scenarios, charts, spreadsheets and the analyst path of the programme.",
    tracks: [{ label: "Business scenarios", to: "/scenarios" }, { label: "Chart explorer", to: "/visual/charts" }, { label: "Business lab", to: "/visual/business" }, { label: "Excel lab", to: "/visual/excel" }],
  },
];

/** Four areas as a ruled index: the name in the serif, what it is, and its tracks as ruled link rows. No card, no icon, no chip. */
export function LearningDomains() {
  return (
    <section aria-labelledby="domains" className="hm-section hm-domains">
      <div className="hm-wrap">
        <DrawRule />
        <HomeHead id="domains" eyebrow={<SchemaEyebrow>what you can learn</SchemaEyebrow>} title="Four areas, one connected path" />
        <ul className="hm-domains__list">
          {DOMAINS.map((d) => (
            <li key={d.title} className="hm-domain hm-grid">
              <div className="hm-margin"><SchemaEyebrow>{d.tag}</SchemaEyebrow></div>
              <div className="hm-domain__main">
                <h3 className="hm-domain__title"><Link to={d.to}>{d.title}</Link></h3>
                <p className="hm-domain__body">{d.body}</p>
              </div>
              <ul className="hm-domain__tracks" aria-label={`${d.title} tracks`}>
                {d.tracks.map((t) => (
                  <li key={t.to}><Link to={t.to}><span>{t.label}</span><ArrowRight className="h-4 w-4" aria-hidden /></Link></li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <RowCount count={DOMAINS.length} className="hm-domains__foot" />
      </div>
    </section>
  );
}

const JOURNEY: { step: string; body: string; links: { label: string; to: string }[] }[] = [
  { step: "Learn", body: "One guided lesson a day, plus notes, mind maps and cheat sheets.", links: [{ label: "Daily Learning", to: "/daily" }, { label: "Notes", to: "/notes" }] },
  { step: "Practice", body: "Graded SQL and Python on real data, with hints that do not give the answer away.", links: [{ label: "SQL", to: "/questions" }, { label: "Python", to: "/practice/python" }] },
  { step: "Build", body: "Guided projects and labs: pipelines, schemas and data quality checks.", links: [{ label: "Projects", to: "/projects-lab" }, { label: "ETL builder", to: "/etl-builder" }] },
  { step: "Prove", body: "Timed assessments and mock interviews, with an evidence-based readiness view.", links: [{ label: "Assessments", to: "/assessments" }, { label: "Readiness", to: "/readiness" }] },
  { step: "Grow", body: "A study plan by role, answer practice and a portfolio of verified work.", links: [{ label: "Study planner", to: "/career/planner" }, { label: "Portfolio", to: "/portfolio" }] },
];

/** The learning journey as a table: stage, what happens there, where to go. */
export function LearningJourney() {
  return (
    <section aria-labelledby="journey" className="hm-section hm-section--tight hm-journey">
      <div className="hm-wrap">
        <DrawRule />
        <HomeHead id="journey" eyebrow={<SchemaEyebrow table="journey" column="stage" type="5 values" />} title="Learn, practise, build, prove, grow" />
        <div className="hm-grid">
          <div className="hm-margin" />
          <ol className="hm-journey__list" aria-label="Learning journey">
            {JOURNEY.map(({ step, body, links }) => (
              <li key={step}>
                <h3 className="hm-journey__step">{step}</h3>
                <p className="hm-journey__body">{body}</p>
                <ul className="hm-journey__links">
                  {links.map((l) => <li key={l.to}><Link to={l.to} className="hm-link">{l.label}</Link></li>)}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

const TOOLS: { title: string; body: string; to: string }[] = [
  { title: "SQL Query Visualizer", body: "Watch a query run clause by clause on real rows: joins match, filters drop rows, groups form.", to: "/query-visualizer" },
  { title: "Python workspace", body: "Write Python in an editor with tests, hints and output, all running in your browser.", to: "/practice/python" },
  { title: "ETL Pipeline Builder", body: "Wire a source, transformations, validation and a destination, then run it and read the log.", to: "/etl-builder" },
  { title: "DAG Simulator", body: "See task dependencies, retries and failures play out, the way an orchestrator runs them.", to: "/dag-simulator" },
  { title: "Data Quality Exercises", body: "Find nulls, duplicates and bad types, fix them and see the quality score change.", to: "/dq-exercises" },
  { title: "Schema Designer", body: "Design tables, keys and relationships and generate the DDL.", to: "/schema-designer" },
];

/** Six tools as a dense two-column ruled index. */
export function FeaturedTools() {
  return (
    <section aria-labelledby="tools" className="hm-section hm-section--tight hm-tools">
      <div className="hm-wrap">
        <DrawRule />
        <HomeHead id="tools" eyebrow={<SchemaEyebrow table="tools" column="name" type="text" />} title="Learn by doing, not just reading" />
        <div className="hm-grid">
          <div className="hm-margin" />
          <div className="hm-tools__body">
            <ul className="hm-tools__list">
              {TOOLS.map(({ title, body, to }) => (
                <li key={to}>
                  <Link to={to} className="hm-tool"><span className="hm-tool__t">{title}</span><span className="hm-tool__b">{body}</span></Link>
                </li>
              ))}
            </ul>
            <div className="hm-tools__foot">
              <RowCount count={TOOLS.length} />
              <Link to="/visual" className="hm-link">All visual tools <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The daily programme, as the first line of the queue: where to start, or which lesson to resume. */
export function DailyResume({ view }: { view: DailyView }) {
  const r = dailyResume(view);
  const pathTitle = view.path ? PATHS.find((p) => p.id === view.path)?.title : undefined;
  const href = r.target && isAuthored(r.target.id) ? dayHref(r.target) : "/daily";
  if (!r.started) {
    return (
      <section className="hm-q hm-q--daily" aria-label="Start Daily Learning">
        <RowGutter value="day 1" width={6} className="hm-q__key" />
        <div className="hm-q__body">
          <SchemaEyebrow as="p" table="next" column="daily" type="start here" />
          <h3 className="hm-q__title">Day 1 of {CURRICULUM.programme.totalDays}: {r.next?.title ?? "Install Python and write your first script"}</h3>
          <p className="hm-q__text">A guided lesson a day, about two hours: understand, learn by example, practise, check, review. No sign-up needed; your progress stays in this browser.</p>
        </div>
        <div className="hm-q__act">
          <ButtonLink to={href}>Start Day 1 <ArrowRight className="h-4 w-4" aria-hidden /></ButtonLink>
          <Link to="/daily" className="hm-link">See the whole programme</Link>
        </div>
      </section>
    );
  }
  return (
    <section className="hm-q hm-q--daily" aria-label="Continue Daily Learning">
      <RowGutter value={r.target ? `day ${r.target.day}` : "done"} width={6} className="hm-q__key" />
      <div className="hm-q__body">
        <SchemaEyebrow as="p" table="next" column="daily" type={pathTitle ? `${pathTitle} path` : "common core"} />
        {r.last && <p className="hm-q__meta">Last opened: <span>Day {r.last.day}: {r.last.title}</span>{r.lastDone ? " (completed)" : ""}</p>}
        <h3 className="hm-q__title">{r.target ? `${r.last && !r.lastDone ? "Resume" : "Next"}: Day ${r.target.day}, ${r.target.title}` : "You have completed the programme"}</h3>
        <div className="hm-q__progress">
          <p className="hm-q__meta">Programme progress <span>{r.stats.completed} of {r.stats.total} days · {r.stats.percent}%</span></p>
          <ProgressBar value={r.stats.completed} max={r.stats.total || 1} label="Daily Learning progress" tone="accent" />
        </div>
      </div>
      <div className="hm-q__act">
        {r.target && <ButtonLink to={href}>{r.last && !r.lastDone ? "Resume lesson" : "Start next lesson"}</ButtonLink>}
        <Link to="/daily" className="hm-link">Programme dashboard</Link>
      </div>
    </section>
  );
}
