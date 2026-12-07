import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { RowCount, RowGutter, SchemaEyebrow } from "../ledger";
import { DrawRule, HomeHead } from "./HomeParts";
import "./home.css";

/** Every SQL topic as one ruled index: the number of questions is the key in the margin, the topic is the link. */
export function HomeTopics({ topics }: { topics: { slug: string; label: string; questions: unknown[] }[] }) {
  return (
    <section aria-labelledby="home-topics" className="hm-section hm-section--tight hm-topics">
      <div className="hm-wrap">
        <DrawRule />
        <HomeHead id="home-topics" eyebrow={<SchemaEyebrow table="topics" column="questions" type="count" />} title="SQL questions by topic" intro="Questions build from simple aggregation up to multi-step analytics." />
        <div className="hm-grid">
          <div className="hm-margin" />
          <div className="hm-topics__body">
            <ul className="hm-topics__list">
              {topics.map((t, i) => (
                <li key={t.slug} className={i >= 6 ? "hm-topics__more" : undefined}>
                  <Link to={`/topics/${t.slug}`}><RowGutter value={t.questions.length} width={3} /><span>{t.label}</span></Link>
                </li>
              ))}
            </ul>
            <div className="hm-topics__foot">
              <RowCount count={topics.length} noun="topic" />
              <Link to="/questions" className="hm-link">All {topics.length} topics <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
