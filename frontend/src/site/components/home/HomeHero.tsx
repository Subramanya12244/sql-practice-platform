import { Link } from "react-router-dom";
import { ButtonLink } from "../ui";
import { RowCount } from "../ledger";
import { SchemaEyebrow } from "../ledger";
import { DrawRule } from "./HomeParts";
import { ResultSet } from "./ResultSet";
import { DAILY_PLAN_LINE } from "../../lib/contentRegistry";
import "./home.css";

export type HeroStat = { label: string; value: string; to: string };

/**
 * The home opening. A heavy rule, a serif headline across the page, then an asymmetric row: the manifesto and the two ways in on the
 * left, a live result set built from real Northwind rows on the right. No picture, no pill, no stat cards: the inventory is a `\dt`-style
 * listing of what the site holds, each line a link. Server HTML is the finished layout.
 */
export function HomeHero({ startHref, started, stats, resume }: { startHref: string; started: boolean; stats: HeroStat[]; resume?: { label: string; title: string } | null }) {
  return (
    <section aria-labelledby="home-title" className="hm-hero">
      <div className="hm-wrap">
        <DrawRule />
        <div className="hm-grid hm-hero__top">
          <div className="hm-margin hm-hero__eyebrow"><SchemaEyebrow>DataForge</SchemaEyebrow></div>
          <h1 id="home-title" className="hm-display">Become a Data Professional.</h1>
        </div>
        <div className="hm-grid hm-hero__row">
          <div className="hm-hero__copy">
            <p className="hm-manifesto">Every skill here starts as rows. You filter them, join them, clean them and model them, until a number you can defend comes out.</p>
            <p className="hm-lead">Learn SQL, Python, analytics and data engineering through interactive lessons, real-world projects and hands-on practice. For beginners aiming at data analyst or data engineer roles, and anyone preparing for SQL interviews. PostgreSQL and Python run in your browser; sign-up is optional.</p>
            <div className="hm-cta">
              <ButtonLink to={startHref} size="lg">{started ? "Continue learning" : "Start Learning"}</ButtonLink>
              <ButtonLink to="/questions" variant="secondary" size="lg">Explore Practice</ButtonLink>
            </div>
            {started && resume ? <p className="hm-resume"><span>{resume.label}</span> {resume.title}</p> : null}
          </div>
          <div className="hm-hero__set"><ResultSet /></div>
          <div className="hm-inventory">
            <SchemaEyebrow as="p" table="dataforge" column={"\\dt"} type="what is inside" />
            <ul>
              {stats.map((s) => (
                <li key={s.label}>
                  <Link to={s.to} className="hm-inventory__row"><span>{s.label}</span><span className="hm-inventory__fill" aria-hidden /><span className="hm-inventory__n">{s.value}</span></Link>
                </li>
              ))}
            </ul>
            <RowCount count={stats.length} noun="table" />
            {/* A-01 (D1): 270 lessons exist; one learner follows 180 of them. Said once, beside the figure. */}
            <p className="hm-inventory__note">{DAILY_PLAN_LINE}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
