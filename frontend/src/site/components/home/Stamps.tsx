import { Link } from "react-router-dom";
import { HeatBar, RowCount, SchemaEyebrow } from "../ledger";
import { useGamification } from "../../lib/useGamification";
import type { Task } from "../../lib/tasks";
import { DrawRule, HomeHead } from "./HomeParts";
import { STAMP_DESTINATION } from "./homeData";
import { stampDay, stampSheet } from "./stampLogic";
import "./home.css";

/**
 * The stamp sheet: real achievements from the learner's own progress (their account when signed in, this browser otherwise). Earned
 * stamps are inked in ember with the day they were earned and are links to the achievements page. Beside them sits one "next" stamp,
 * unrotated and unfilled, naming the closest locked achievement with its progress as a number and a bar. A new learner therefore sees
 * one invitation, not twelve dotted outlines. Nothing is tilted, nothing is mis-registered, and nothing here depends on hover.
 * The server HTML and first render show the honest empty state (nothing earned); earned stamps appear after mount.
 */
export function Stamps({ projectTasks }: { projectTasks?: { slug: string; tasks: Task[] }[] }) {
  const g = useGamification(projectTasks);
  const { earned, next } = stampSheet(g.achievements);
  const dest = next ? STAMP_DESTINATION[next.counter] ?? { to: "/achievements", verb: "See the achievements" } : null;
  return (
    <section aria-labelledby="home-wall" className="hm-section hm-stamps">
      <div className="hm-wrap">
        <DrawRule />
        <HomeHead
          id="home-wall"
          eyebrow={<SchemaEyebrow table="achievements" column="unlocked_at" type="date" />}
          title="Stamps you earn by doing the work"
          intro={earned.length === 0 ? "Nothing is stamped yet. The first one is a single solved question away." : "Each stamp is a real achievement, earned from your own practice and dated the day you earned it."}
        />
        <div className="hm-grid">
          <div className="hm-margin" />
          <div className="hm-sheet">
            <ul className="hm-sheet__list" aria-label="Earned stamps and the next one">
              {earned.map((a) => (
                <li key={a.id}>
                  <Link to="/achievements" className="hm-stamp" data-state="earned">
                    <span className="hm-stamp__kind">earned</span>
                    <span className="hm-stamp__name">{a.name}</span>
                    <span className="hm-stamp__meta"><time dateTime={stampDay(a.unlockedAt)}>{stampDay(a.unlockedAt)}</time> · +{a.xp} XP</span>
                  </Link>
                </li>
              ))}
              {next && dest && (
                <li>
                  <Link to={dest.to} className="hm-stamp chamfer chamfer-edge" data-state="next">
                    <span className="hm-stamp__kind">next</span>
                    <span className="hm-stamp__name">{next.name}</span>
                    <span className="hm-stamp__meta">{next.description}</span>
                    <HeatBar value={Math.min(next.value, next.target)} max={next.target} label={`${next.name} progress`} showValue valueText={`${Math.min(next.value, next.target)} of ${next.target}`} className="hm-stamp__bar" />
                    <span className="hm-stamp__go">{dest.verb}</span>
                  </Link>
                </li>
              )}
            </ul>
            <div className="hm-sheet__foot">
              <RowCount count={earned.length} noun="stamp" />
              <Link to="/achievements" className="hm-link">See every achievement and mission</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
