import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { ButtonLink, ProgressBar } from "../ui";
import { RowCount, RowGutter, SchemaEyebrow } from "../ledger";
import { DrawRule, HomeHead } from "./HomeParts";
import { CURRICULUM, PATHS, dayHref, isAuthored } from "../../lib/daily";
import { LEARN_PATHS } from "../../lib/learnPaths";
import { datasetSlugs } from "../../lib/lab/datasets/loader";
import type { ProjectMeta } from "../../lib/projects";
import subjectMeta from "../../lib/vnotes/subjects/subject-meta.json";
import { dailyResume } from "../../lib/dailyResume";
import type { DailyView } from "../../lib/useDaily";
import "./home.css";

/** The Visual Notes subject maps (generated registry metadata, a 2 kB JSON): title, one-line summary and their real page. */
const SUBJECT_MAPS = (subjectMeta as { title: string; summary: string; href: string }[]).map(({ title, summary, href }) => ({ title, summary, href }));

/**
 * B-07: one index of what you learn, replacing the three overlapping sections (areas, journey, tools). The four learning paths that
 * exist (lib/learnPaths.ts) as ruled rows: who it is for, the skills it builds in order, where it starts, and its own practice.
 * Everything is read from the path definitions, so the home page never says something the path page does not.
 */
export function HomePaths() {
  return (
    <section aria-labelledby="home-paths" className="hm-section hm-domains">
      <div className="hm-wrap">
        <DrawRule />
        <HomeHead
          id="home-paths"
          eyebrow={<SchemaEyebrow table="paths" column="skills" type="in order" />}
          title="Four paths, the skills each one builds"
          intro="For beginners aiming at data analyst or data engineer roles, and anyone sharpening SQL or Python for interviews. Pick one; every page stays open to you."
        />
        <ul className="hm-domains__list">
          {LEARN_PATHS.map((p) => (
            <li key={p.id} className="hm-domain hm-grid">
              <div className="hm-margin"><SchemaEyebrow>{p.subject.toUpperCase()}</SchemaEyebrow></div>
              <div className="hm-domain__main">
                <h3 className="hm-domain__title"><Link to={`/learn/path/${p.id}`}>{p.title}</Link></h3>
                <p className="hm-domain__body">{p.tagline}</p>
                <ol className="hm-skills" aria-label={`Skills in ${p.title}`}>
                  {p.objectives.slice(0, 3).map((o) => <li key={o}>{o}</li>)}
                </ol>
                <p className="hm-domain__start">{p.prerequisites[0]}</p>
              </div>
              <ul className="hm-domain__tracks" aria-label={`${p.title}: where to go`}>
                <li><Link to={`/learn/path/${p.id}`}><span>Open the {p.title} path</span><ArrowRight className="h-4 w-4" aria-hidden /></Link></li>
                {p.practice.slice(0, 3).map((t) => (
                  <li key={t.to}><Link to={t.to}><span>{t.label}</span><ArrowRight className="h-4 w-4" aria-hidden /></Link></li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <RowCount count={LEARN_PATHS.length} noun="path" className="hm-domains__foot" />
      </div>
    </section>
  );
}

/** Up to three projects that show the range: the first of each level, with a capstone in place of the last when there is one. */
function showcaseProjects(projects: ProjectMeta[]): ProjectMeta[] {
  const pick = (f: (p: ProjectMeta) => boolean) => projects.find(f);
  const out = [pick((p) => p.level === "Beginner"), pick((p) => p.level === "Intermediate"), pick((p) => /^capstone/i.test(p.title)) ?? pick((p) => p.level === "Advanced")];
  return out.filter((p, i): p is ProjectMeta => !!p && out.indexOf(p) === i);
}

/**
 * B-07: what you work with, as three ruled ledgers side by side: the Visual Notes subject maps, the lab datasets and a few guided
 * projects. Real records only (the subject-map registry, the dataset folders, the project index); each list ends with its row count
 * and a link to the whole collection.
 */
export function HomeShowcase({ projects }: { projects: ProjectMeta[] }) {
  const datasets = datasetSlugs();
  const picks = showcaseProjects(projects);
  return (
    <section aria-labelledby="home-showcase" className="hm-section hm-section--tight hm-show">
      <div className="hm-wrap">
        <DrawRule />
        <HomeHead id="home-showcase" eyebrow={<SchemaEyebrow table="library" column="kind" type="text" />} title="Notes to study, data to query, projects to ship" />
        <div className="hm-grid">
          <div className="hm-margin" />
          <div className="hm-show__cols">
            <section aria-labelledby="show-vnotes" className="hm-show__col">
              <SchemaEyebrow as="p" table="visual_notes" column="subject" type="map" />
              <h3 id="show-vnotes" className="hm-show__h">Visual Notes</h3>
              <ul className="hm-show__list">
                {SUBJECT_MAPS.map((n) => (
                  <li key={n.href}><Link to={n.href}><b>{n.title}</b><span>{n.summary}</span></Link></li>
                ))}
              </ul>
              <div className="hm-show__foot"><RowCount count={SUBJECT_MAPS.length} noun="map" /><Link to="/visual-notes" className="hm-link">All Visual Notes</Link></div>
            </section>
            <section aria-labelledby="show-datasets" className="hm-show__col">
              <SchemaEyebrow as="p" table="lab" column="dataset" type="table" />
              <h3 id="show-datasets" className="hm-show__h">Lab datasets</h3>
              <ul className="hm-show__list hm-show__list--mono">
                {datasets.map((d) => (
                  <li key={d}><Link to={`/datasets/${d}`}><b>lab.{d}</b><span>dictionary, preview, CSV</span></Link></li>
                ))}
              </ul>
              <div className="hm-show__foot"><RowCount count={datasets.length} noun="dataset" /><Link to="/lab" className="hm-link">All labs</Link></div>
            </section>
            <section aria-labelledby="show-projects" className="hm-show__col">
              <SchemaEyebrow as="p" table="projects" column="level" type="text" />
              <h3 id="show-projects" className="hm-show__h">Guided projects</h3>
              <ul className="hm-show__list">
                {picks.map((p) => (
                  <li key={p.slug}><Link to={`/projects-lab/${p.slug}`}><b>{p.title}</b><span>{p.level} · {p.technologies.slice(0, 3).join(", ")}</span></Link></li>
                ))}
              </ul>
              <div className="hm-show__foot"><RowCount count={picks.length} noun="project" /><Link to="/projects-lab" className="hm-link">All {projects.length} projects</Link></div>
            </section>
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
