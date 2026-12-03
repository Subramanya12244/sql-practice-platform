import type { CSSProperties } from "react";
import { Null, RowCount, RowGutter, SchemaEyebrow } from "../ledger";
import { COUNTRY_TOTALS, DIM_ROWS, FACT_ROWS, OPEN_TOTAL, ORDER_FACTS, RAW_ORDERS, STRIPS } from "./northwindHome";
import { money } from "./homeFormat";
import "./home.css";

const vars = (o: Record<string, string | number>) => o as CSSProperties;

/** Step 1, raw rows: the first eight lines of orders.csv exactly as stored. An empty shipped_date is a gap in the line. */
export function RawTape() {
  return (
    <figure className="hm-art hm-tape" aria-label="The first eight lines of the orders file">
      <figcaption><SchemaEyebrow table="orders.csv" column="lines 1 to 8" type="text" /></figcaption>
      <pre className="hm-tape__pre" tabIndex={0}><code>
        {RAW_ORDERS.map((r, i) => (
          <span key={r.order_id} className="hm-tape__line" data-s="line">
            <RowGutter value={i + 1} width={2} />
            <span>
              {r.order_id},{r.customer_id},{r.employee_id},{r.order_date},
              {r.shipped_date ?? <Null className="hm-tape__gap" />},
              {r.ship_via},{r.freight},{r.ship_country}
            </span>
          </span>
        ))}
      </code></pre>
      <p className="hm-art__note">{ORDER_FACTS.open} of {ORDER_FACTS.orders} lines have a gap where the shipped date should be.</p>
    </figure>
  );
}

/** Step 2, SQL: 22 real orders as strips (length is the order total). WHERE shipped_date IS NULL keeps four and the rest fall away. */
export function RowStrips() {
  const max = Math.max(...STRIPS.map((s) => Number(s.total)));
  const kept = STRIPS.filter((s) => s.open).length;
  return (
    <figure className="hm-art hm-strips" aria-label={`${STRIPS.length} orders, ${kept} of them unshipped`}>
      <figcaption>
        <SchemaEyebrow table="orders" column="total" type="numeric" />
        <code className="hm-strips__where">WHERE shipped_date IS NULL</code>
      </figcaption>
      <ol className="hm-strips__list">
        {STRIPS.map((s) => (
          <li key={s.order_id} className={s.open ? "is-kept" : "is-out"} data-s="strip" style={vars({ "--w": `${((Number(s.total) / max) * 100).toFixed(1)}%` })}>
            <RowGutter value={s.order_id} width={5.5} />
            <span className="hm-strips__bar" />
            <span className="hm-strips__v">{s.total}{s.open && <> <Null /></>}</span>
          </li>
        ))}
      </ol>
      <RowCount count={kept} className="hm-art__foot" />
      <p className="hm-art__note">from {STRIPS.length} rows. The strips that fall away were shipped.</p>
    </figure>
  );
}

const TRACE: { code: string; value: string }[] = [
  { code: 'rows = read_csv("orders.csv")', value: `${ORDER_FACTS.orders} rows` },
  { code: "gaps = [r for r in rows if not r.shipped_date]", value: `${ORDER_FACTS.open} gaps` },
  { code: "ids = {r.order_id for r in rows}", value: `${ORDER_FACTS.distinct_ids} unique` },
  { code: "assert len(ids) == len(rows)", value: "True" },
  { code: "assert min(r.freight for r in rows) >= 0", value: ORDER_FACTS.min_freight },
];

/** Step 3, Python: a trace column. Each line is run once and the value it produced is printed beside it, on the real orders file. */
export function TraceColumn() {
  return (
    <figure className="hm-art hm-trace" aria-label="A Python script run line by line on the orders file">
      <figcaption><SchemaEyebrow table="trace" column="orders.py" type="5 lines" /></figcaption>
      <ol className="hm-trace__list">
        {TRACE.map((t, i) => (
          <li key={t.code} data-s="trace" className={i === TRACE.length - 1 ? "is-now" : undefined}>
            <RowGutter value={i + 1} width={2} />
            <code className="hm-trace__code">{t.code}</code>
            <span className="hm-trace__val">{t.value}</span>
          </li>
        ))}
      </ol>
      <p className="hm-art__note">Every assertion held, so the load may go on.</p>
    </figure>
  );
}

const ROW_H = 36;

/** Step 4, warehouse: four fact rows (one order's lines) find their dimension rows by product_id. The dimension has rows nobody asked for. */
export function JoinDiagram() {
  const dim = DIM_ROWS;
  const total = dim.length;
  const lines = FACT_ROWS.map((f, i) => ({ f, i, j: dim.findIndex((d) => d.product_id === f.product_id) }));
  return (
    <figure className="hm-art hm-join" aria-label={`Order ${FACT_ROWS[0].order_id} has ${FACT_ROWS.length} fact rows; each joins one product row`}>
      <div className="hm-join__grid" style={vars({ "--rh": `${ROW_H}px`, "--n": total })}>
        <div className="hm-join__side">
          <SchemaEyebrow table="order_details" column="order_id" type={`= ${FACT_ROWS[0].order_id}`} />
          <ul>
            {FACT_ROWS.map((f) => (
              <li key={f.product_id} data-s="fact">
                <RowGutter value={f.product_id} width={2.5} />
                <span>{f.quantity} × {f.unit_price}</span>
              </li>
            ))}
          </ul>
        </div>
        <svg className="hm-join__wires" viewBox={`0 0 100 ${total * ROW_H}`} preserveAspectRatio="none" aria-hidden focusable="false">
          {lines.map(({ f, i, j }) => (
            <path key={f.product_id} data-s="wire" vectorEffect="non-scaling-stroke" d={`M0 ${i * ROW_H + ROW_H / 2} C 50 ${i * ROW_H + ROW_H / 2}, 50 ${j * ROW_H + ROW_H / 2}, 100 ${j * ROW_H + ROW_H / 2}`} />
          ))}
        </svg>
        <div className="hm-join__side hm-join__side--dim">
          <SchemaEyebrow table="products" column="product_id" type="key" />
          <ul>
            {dim.map((d) => {
              const used = FACT_ROWS.some((f) => f.product_id === d.product_id);
              return (
                <li key={d.product_id} className={used ? "is-hit" : "is-miss"} data-s="dim">
                  <RowGutter value={d.product_id} width={2.5} />
                  <span>{d.product_name}<small>{d.category_name}</small></span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <RowCount count={FACT_ROWS.length} className="hm-art__foot" />
      <p className="hm-art__note">{FACT_ROWS.length} fact rows joined to {FACT_ROWS.length} of {dim.length} dimension rows shown.</p>
    </figure>
  );
}

/** Step 5, insight: the unshipped orders grouped by country. The same rows as step 2, now a chart with every value printed on it. */
export function CountryChart() {
  const max = Number(COUNTRY_TOTALS[0].total);
  return (
    <figure className="hm-art hm-chart" aria-label="Unshipped order value by country">
      <figcaption><SchemaEyebrow table="orders" column="ship_country" type="GROUP BY" /></figcaption>
      <p className="hm-chart__figure"><span className="hm-chart__n">{money(OPEN_TOTAL.total)}</span><span className="hm-chart__unit">waiting to ship, {OPEN_TOTAL.orders} orders</span></p>
      <ol className="hm-chart__bars">
        {COUNTRY_TOTALS.map((c, i) => (
          <li key={c.ship_country} data-s="bar" className={i === 0 ? "is-top" : undefined} style={vars({ "--w": `${((Number(c.total) / max) * 100).toFixed(1)}%` })}>
            <span className="hm-chart__k">{c.ship_country}</span>
            <span className="hm-chart__bar" />
            <span className="hm-chart__v">{money(c.total)}<small>{c.orders} {c.orders === 1 ? "order" : "orders"}</small></span>
          </li>
        ))}
      </ol>
      <RowCount count={COUNTRY_TOTALS.length} className="hm-art__foot" />
    </figure>
  );
}
