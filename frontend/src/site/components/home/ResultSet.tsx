import type { CSSProperties } from "react";
import { ChamferBox, Null, RowCount, RowGutter, SchemaEyebrow } from "../ledger";
import { HERO_QUERY, HERO_ROWS, ORDER_FACTS } from "./northwindHome";
import { money, tokenizeSql } from "./homeFormat";
import "./home.css";

/** A column's type marker: # for numbers, Aa for text (the typed column header). */
const Type = ({ t }: { t: "#" | "Aa" }) => <i className="hm-rs__type" aria-hidden>{t}</i>;

const QUESTION = "-- Which unshipped orders are worth the most?\n";

/**
 * The hero: a query and its result, both real. The five rows are what PostgreSQL (PGlite, the engine the site practises on) returns for
 * this query on the shipped Northwind data; src/test/siteHomeData.test.ts re-runs it. The rows enter one after another and the first is
 * struck (pressed into the ledger). The strike is also stated in text under the table, so colour is never the only cue. The margin
 * gutter carries each row's real key, its order id. With motion off, or no CSS animation, the table is simply there, finished.
 */
export function ResultSet() {
  const struck = HERO_ROWS[0];
  return (
    <div className="hm-set">
      <ChamferBox as="figure" size="lg" className="hm-set__panel">
        <figcaption className="hm-set__cap">
          <SchemaEyebrow table="orders" column="shipped_date" type="date" as="p" />
          <p className="hm-set__nulls"><Null /> in {ORDER_FACTS.open} of {ORDER_FACTS.orders} rows</p>
        </figcaption>
        <p className="sr-only">A SQL query and the five rows it returns from the Northwind orders</p>
        <pre className="hm-sql" aria-label="The query" tabIndex={0}><code>
          {[...tokenizeSql(QUESTION + HERO_QUERY)].map((t, i) => (t.kind === "plain" ? t.text : <span key={i} className={`hm-sql__${t.kind}`}>{t.text}</span>))}
        </code></pre>
        <table className="hm-rs">
          <caption className="sr-only">First five unshipped orders by value</caption>
          <thead>
            <tr>
              <th scope="col" className="hm-rs__key">order_id <Type t="#" /></th>
              <th scope="col">customer_id <Type t="Aa" /></th>
              <th scope="col">ship_country <Type t="Aa" /></th>
              <th scope="col" className="hm-rs__num">total <Type t="#" /></th>
            </tr>
          </thead>
          <tbody>
            {HERO_ROWS.map((r, i) => (
              <tr key={r.order_id} className={i === 0 ? "is-struck" : undefined} style={{ "--i": i } as CSSProperties}>
                <th scope="row" className="hm-rs__key"><RowGutter value={r.order_id} width={6} /></th>
                <td>{r.customer_id}</td>
                <td>{r.ship_country}</td>
                <td className="hm-rs__num">{money(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="hm-set__foot">
          <RowCount count={HERO_ROWS.length} />
          <p className="hm-set__struck"><span aria-hidden>[</span>{struck.order_id} struck<span aria-hidden>]</span> the largest unshipped order</p>
        </div>
      </ChamferBox>
    </div>
  );
}
