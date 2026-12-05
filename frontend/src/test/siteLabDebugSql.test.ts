// @vitest-environment node
// Phase 6 stage 2: the 15 SQL debugging challenges (content/debug/sql-*.json), executed on PGlite with the real lab datasets
// (loader toSql). For every challenge: the shape is valid; `broken` FAILS runSqlDebugCheck; `fixed` PASSES both phases; a
// plausible partial fix authored here fails (most of them pass the primary data and fail only the regression data, which is
// what regressionSql is for); the symptom's numbers are read from the real broken output; hints and brief do not leak the fix;
// the category is a value classifySqlMistake can return and the topic exists.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEBUG_REF, LAB_REF, LAB_TOPIC_PROPOSALS, type DebugChallengeDoc, type SqlCheckSpec } from "../site/lib/lab/contract";
import { debugIds, loadDebug } from "../site/lib/lab/content";
import { datasetSlugs, loadDataset, toSql } from "../site/lib/lab/datasets/loader";
import { runSqlDebugCheck, sqlExecFor, toCell, type SqlExec, type SqlResult } from "../site/lib/lab/checks/sql";
import { classifySqlMistake } from "../site/lib/mistakes";
import { TOPICS } from "../site/lib/learning/topics";

const DIR = path.resolve(__dirname, "../site/content/debug");
const FILES = readdirSync(DIR).filter((f) => /^sql-.*\.json$/.test(f)).map((f) => f.replace(/\.json$/, "")).sort();
const IDS = debugIds().filter((id) => id.startsWith("sql-"));

// ---------------------------------------------------------------------------------------------
// Per-challenge test data: a plausible partial fix, the phase it must fail, fix fragments the hints must not contain, and the
// facts of the symptom computed from the REAL broken output (each fact must appear verbatim in the symptom text).
// ---------------------------------------------------------------------------------------------

type Facts = (broken: SqlResult, q: (sql: string) => Promise<SqlResult>) => Promise<string[]>;
interface Spec {
  partial: (doc: DebugChallengeDoc) => string;
  /** The phase the partial fix fails. "regression" means it matches the primary data and is caught only by regressionSql. */
  partialFails: "primary" | "regression";
  leaks: string[];
  facts: Facts;
}

const txt = (v: unknown) => String(toCell(v));
const col = (r: SqlResult, name: string) => {
  const i = r.columns.indexOf(name);
  if (i < 0) throw new Error(`no column ${name} in ${r.columns.join(",")}`);
  return i;
};
const vals = (r: SqlResult, name: string) => r.rows.map((row) => txt(row[col(r, name)]));
const sum = (xs: string[]) => String(xs.reduce((a, b) => a + Number(b), 0));
const one = async (q: (sql: string) => Promise<SqlResult>, sql: string) => txt((await q(sql)).rows[0][0]);
const swap = (doc: DebugChallengeDoc, from: string | RegExp, to: string, base: "fixed" | "broken" = "fixed") => {
  const src = doc[base];
  const out = src.replace(from, to);
  if (out === src) throw new Error(`${doc.id}: partial fix pattern not found`);
  return out;
};

const SPECS: Record<string, Spec> = {
  "sql-region-order-count": {
    // De-duplicating on a guessed key (customer + date) instead of the order id.
    partial: (d) => swap(d, "COUNT(DISTINCT o.order_id)", "COUNT(DISTINCT o.customer_id::text || '-' || o.order_date::text)"),
    partialFails: "primary",
    leaks: ["DISTINCT"],
    facts: async (b, q) => {
      const orders = vals(b, "orders");
      return [
        b.rows.map((r, i) => `${txt(r[0])} ${orders[i]}`).join(", "),
        `${sum(orders)} in total against ${await one(q, "SELECT COUNT(*) FROM orders WHERE status = 'completed'")} completed orders`,
        `East ${vals(b, "gross_revenue")[0]}`,
      ];
    },
  },
  "sql-net-revenue-discount": {
    // Hard-coding the discount tiers that happen to exist today.
    partial: (d) => swap(d, "(1 - i.discount_pct / 100.0)", "CASE i.discount_pct WHEN 10 THEN 0.9 WHEN 20 THEN 0.8 ELSE 1 END"),
    partialFails: "regression",
    leaks: ["100.0", "::numeric", "NUMERIC"],
    facts: async (b) => {
      const g = vals(b, "gross_revenue");
      const n = vals(b, "net_revenue");
      expect(n).toEqual(g);
      return [`all ${["zero", "one", "two", "three", "four"][b.rows.length]} categories`, `${txt(b.rows[0][0])} ${g[0]} and ${n[0]}`];
    },
  },
  "sql-individual-contributors": {
    // "Managers are level 5": true in today's data only.
    partial: (d) => swap(d, "NOT EXISTS (SELECT 1 FROM employees r WHERE r.manager_id = e.employee_id)", "e.job_level < 5"),
    partialFails: "regression",
    leaks: ["EXISTS", "IS NOT NULL"],
    facts: async (b) => {
      expect(b.rows).toEqual([]);
      return ["returns 0 rows"];
    },
  },
  "sql-current-salary": {
    // "Salaries only go up", so the highest salary is the latest one.
    partial: (d) => swap(d, /WITH latest AS \([\s\S]*?\n\)/, "WITH latest AS (\n  SELECT employee_id, MAX(annual_salary) AS annual_salary, 1 AS rn FROM salary_history GROUP BY employee_id\n)"),
    partialFails: "regression",
    leaks: ["PARTITION"],
    facts: async (b) => {
      expect(b.rows.length).toBe(1);
      return [`${txt(b.rows[0][0])}, employees ${txt(b.rows[0][1])}, avg_current_salary ${txt(b.rows[0][2])}`];
    },
  },
  "sql-referral-leaders": {
    // Turning the join around instead of following the relationship column.
    partial: (d) => swap(d, "r.customer_id = c.referred_by_customer_id", "r.referred_by_customer_id = c.customer_id"),
    partialFails: "primary",
    leaks: ["referred_by_customer_id =", "= c.referred_by_customer_id"],
    facts: async (b) => {
      const ids = vals(b, "referrer_id");
      expect(new Set(vals(b, "referrals"))).toEqual(new Set(["1"]));
      return [`${ids.slice(0, -1).join(", ")} and ${ids[ids.length - 1]}, each with referrals = 1`];
    },
  },
  "sql-running-mrr": {
    // Adding a tie-breaker that is unique today (customer per day) but not in general, and keeping the default frame.
    partial: (d) => swap(d, /OVER \(ORDER BY start_date, subscription_id\s+ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW\)/, "OVER (ORDER BY start_date, customer_id)"),
    partialFails: "regression",
    leaks: ["ROWS BETWEEN", "UNBOUNDED", "CURRENT ROW"],
    facts: async (b) => {
      const day = b.rows.filter((r) => txt(r[1]) === "2025-09-06");
      const before = b.rows.filter((r) => txt(r[1]) < "2025-09-06");
      const running = new Set(day.map((r) => txt(r[3])));
      expect(running.size).toBe(1);
      return [
        `The ${["zero", "one", "two", "three", "four", "five"][day.length]} subscriptions that started on 2025-09-06`,
        `(ids ${txt(day[0][0])} to ${txt(day[day.length - 1][0])}) all show running_mrr ${[...running][0]}`,
        `adds only ${txt(day[0][2])} to the ${txt(before[before.length - 1][3])} booked before`,
      ];
    },
  },
  "sql-mobile-reach": {
    // The classic half fix: also let rows with no session through, which still drops users who only used other devices.
    partial: (d) => swap(d, "WHERE s.device = 'mobile'", "WHERE s.device = 'mobile' OR s.device IS NULL", "broken"),
    partialFails: "primary",
    leaks: ["AND s.device", "ON s.user_id = u.user_id AND"],
    facts: async (b, q) => {
      const users = vals(b, "users");
      return [b.rows.map((r, i) => `${txt(r[0])} ${users[i]}`).join(", "), `${sum(users)} users`, `has ${await one(q, "SELECT COUNT(*) FROM users")}`];
    },
  },
  "sql-coupon-exclusion": {
    // Listing the other coupons that exist today instead of comparing NULL-safely.
    partial: (d) => swap(d, "coupon_code IS DISTINCT FROM 'WELCOME10'", "(coupon_code IS NULL OR coupon_code IN ('SPRING10', 'LOYAL10'))"),
    partialFails: "regression",
    leaks: ["IS DISTINCT", "IS NULL", "COALESCE"],
    facts: async (b, q) => [
      `${sum(vals(b, "orders"))} orders in total`,
      `(${txt(b.rows[0][0])}: ${txt(b.rows[0][1])} orders, revenue ${txt(b.rows[0][2])})`,
      `out of ${await one(q, "SELECT COUNT(*) FROM orders WHERE status <> 'cancelled'")} orders`,
    ],
  },
  "sql-paid-revenue": {
    // DISTINCT on the order count and on the totals: correct only while no two paid orders in a month share a total.
    partial: (d) => swap({ ...d, broken: swap(d, "COUNT(*) AS paid_orders", "COUNT(DISTINCT o.order_id) AS paid_orders", "broken") }, "SUM(o.total)", "SUM(DISTINCT o.total)", "broken"),
    partialFails: "regression",
    leaks: ["EXISTS", "DISTINCT"],
    facts: async (b, q) => [
      `${txt(b.rows[0][0])} reports ${txt(b.rows[0][1])} paid orders and revenue ${txt(b.rows[0][2])}`,
      `only ${await one(q, "SELECT COUNT(DISTINCT o.order_id) FROM orders o JOIN payments p ON p.order_id = o.order_id WHERE p.status = 'captured' AND o.order_date >= '2025-01-01' AND o.order_date < '2025-02-01'")} January orders`,
    ],
  },
  "sql-february-shipments": {
    // Filtering on the month number: right while the data holds a single year.
    partial: (d) => swap(d, "m.movement_date >= '2025-02-01' AND m.movement_date < '2025-03-01'", "EXTRACT(MONTH FROM m.movement_date) = 2"),
    partialFails: "regression",
    leaks: ["< '2025-03-01'", ">= '2025-02-01'", "'2025-02-28'"],
    facts: async (b, q) => {
      const n = await one(q, "SELECT COUNT(*) FROM stock_movements WHERE movement_type = 'shipment' AND movement_date = '2025-03-01'");
      expect(Number(sum(vals(b, "shipment_lines"))) - Number(n)).toBe(Number(await one(q, "SELECT COUNT(*) FROM stock_movements WHERE movement_type = 'shipment' AND movement_date >= '2025-02-01' AND movement_date < '2025-03-01'")));
      return b.rows.map((r, i) => (i === 0 ? `${txt(r[0])} ${txt(r[1])} lines and ${txt(r[2])} units` : `${txt(r[0])} ${txt(r[1])} and ${txt(r[2])}`));
    },
  },
  "sql-supplier-late-rate": {
    // Using the status instead of the received date: drops partly received purchase orders.
    partial: (d) => swap(d, "WHERE po.received_date IS NOT NULL", "WHERE po.status = 'received'"),
    partialFails: "primary",
    leaks: ["IS NOT NULL", "received_date IS"],
    facts: async (b) => {
      expect(new Set(vals(b, "late_pct"))).toEqual(new Set(["100.0"]));
      expect(vals(b, "received_pos")).toEqual(vals(b, "late_pos"));
      return [`${txt(b.rows[0][0])} ${txt(b.rows[0][1])} and ${txt(b.rows[0][2])}`];
    },
  },
  "sql-carrier-delay": {
    // Averaging the signed difference: early deliveries then count as negative lateness.
    partial: (d) => swap(d, /ROUND\(AVG\(CASE[\s\S]*?END\), 2\)/, "ROUND(AVG(s.delivered_date - s.promised_date), 2)", "broken"),
    partialFails: "primary",
    leaks: ["ELSE", "COALESCE", "GREATEST"],
    facts: async (b) => {
      const avg = vals(b, "avg_days_late").map(Number);
      const v = b.rows.find((r) => txt(r[0]) === "Varrow Freight")!;
      return [`between ${Math.min(...avg).toFixed(2)} and ${Math.max(...avg).toFixed(2)} for all five carriers`, `Varrow Freight ${txt(v[2])} over ${txt(v[1])} deliveries`];
    },
  },
  "sql-latest-tracking-event": {
    // "The highest event id is the latest event": breaks on a late-arriving (backfilled) event.
    partial: () => `SELECT e.event_type AS last_event, COUNT(*) AS shipments
FROM tracking_events e
JOIN (SELECT shipment_id, MAX(event_id) AS last_id FROM tracking_events GROUP BY shipment_id) m ON m.last_id = e.event_id
GROUP BY e.event_type
ORDER BY shipments DESC, last_event;`,
    partialFails: "regression",
    leaks: ["ROW_NUMBER", "event_id", "DISTINCT ON", "PARTITION"],
    facts: async (b, q) => {
      const a = b.rows.find((r) => txt(r[0]) === "arrived_depot")!;
      return [`add up to ${sum(vals(b, "shipments"))} for ${await one(q, "SELECT COUNT(*) FROM shipments")} shipments`, `arrived_depot alone shows ${txt(a[1])}`];
    },
  },
  "sql-unmatched-bank": {
    // "Not matched" read as "not in the journal": NOT IN against a nullable column, still no rows.
    partial: (d) => swap(d, "matched_entry_id IS NULL", "matched_entry_id NOT IN (SELECT entry_id FROM journal_entries)"),
    partialFails: "primary",
    leaks: ["IS NULL"],
    facts: async (b) => {
      expect(b.rows).toEqual([]);
      return ["returns 0 rows"];
    },
  },
  "sql-budget-vs-actual": {
    // Pre-aggregating both sides but inner-joining the totals: drops a cost centre with a budget and no spend yet.
    partial: (d) => swap(d, "LEFT JOIN actual x", "JOIN actual x"),
    partialFails: "regression",
    leaks: ["WITH ", "LEFT JOIN", "CTE"],
    facts: async (b) => {
      const e = b.rows.find((r) => txt(r[0]) === "Engineering")!;
      return [`Engineering shows budget ${txt(e[1])} and actual ${txt(e[2])}`];
    },
  },
};

// Every value classifySqlMistake can return, from the error titles errorHelp.ts produces and every SQL topic.
const TITLES = [null, "Wrong result", "Column not grouped", "Aggregate in WHERE", "Window function in a filter", "Ambiguous column", "Unknown table alias", "Unknown column", "Unknown table", "Division by zero", "Type mismatch", "ROUND on a float", "UNION column count", "Subquery returned many rows", "Syntax error", "Something else"];
const SQL_TOPIC_SLUGS = ["", ...TOPICS.filter((t) => t.domain === "sql").map((t) => t.id.slice(4))];
const CATEGORIES = new Set(TITLES.flatMap((t) => SQL_TOPIC_SLUGS.map((s) => classifySqlMistake(t, s))));
/** Challenges whose category names the failure itself rather than the topic's wrong-result category (both are notebook values). */
const CATEGORY_OVERRIDES = new Set(["sql-net-revenue-discount", "sql-coupon-exclusion", "sql-carrier-delay", "sql-unmatched-bank"]);
const TOPIC_IDS = new Set<string>([...TOPICS.map((t) => t.id), ...LAB_TOPIC_PROPOSALS.map((t) => t.id)]);

const flat = (s: string) => s.replace(/\s+/g, " ").trim();

describe("SQL debugging challenges: catalogue", () => {
  it("15 challenges, each file listed by the loader, each with a test spec", () => {
    expect(FILES.length).toBe(15);
    expect(IDS).toEqual(FILES);
    expect(Object.keys(SPECS).sort()).toEqual(FILES);
  });

  it("CATEGORIES is the vocabulary the Mistake Notebook uses", () => {
    expect([...CATEGORIES].sort()).toEqual(["aggregation", "cte", "group-by", "join", "null", "other", "schema", "set-ops", "subquery", "syntax", "types", "window", "wrong-result"]);
  });
});

const DOCS: DebugChallengeDoc[] = await Promise.all(FILES.map((id) => loadDebug(id)));
const byDataset = new Map<string, DebugChallengeDoc[]>();
for (const d of DOCS) byDataset.set(d.dataset ?? "", [...(byDataset.get(d.dataset ?? "") ?? []), d]);

describe.each(DOCS.map((d) => [d.id, d] as const))("%s: shape", (id, doc) => {
  const check = doc.check as SqlCheckSpec;
  it("is a well-formed SQL DebugChallengeDoc", () => {
    expect(doc.id).toBe(id);
    expect(LAB_REF.test(DEBUG_REF(id))).toBe(true);
    expect(doc.version).toBe(1);
    expect(doc.lang).toBe("sql");
    expect(datasetSlugs()).toContain(doc.dataset);
    for (const k of ["title", "brief", "broken", "fixed", "symptom", "rootCause"] as const) expect(doc[k].length, k).toBeGreaterThan(10);
    expect(flat(doc.broken)).not.toBe(flat(doc.fixed));
    expect(["Easy", "Medium", "Hard"]).toContain(doc.difficulty);
    expect(doc.hints.map((h) => h.stage)).toEqual([1, 2, 3]);
    expect(doc.hints.every((h) => h.text.length > 30)).toBe(true);
    expect(typeof check.regressionSql).toBe("string");
    expect(check.regressionSql.trim().length).toBeGreaterThan(0);
    if (check.compare.ordered) expect(/ORDER BY/i.test(doc.fixed)).toBe(true);
  });

  it("category is a Mistake Notebook value; topic exists", () => {
    expect(CATEGORIES.has(doc.category), doc.category).toBe(true);
    expect(TOPIC_IDS.has(doc.topic), doc.topic).toBe(true);
    if (!CATEGORY_OVERRIDES.has(id)) expect(doc.category).toBe(classifySqlMistake("Wrong result", doc.topic.replace(/^sql:/, "")));
  });

  it("hints (stages 1 to 3) and the brief do not contain the fix", () => {
    const spec = SPECS[id];
    const brokenLines = new Set(doc.broken.split("\n").map(flat));
    const fixLines = doc.fixed.split("\n").map(flat).filter((l) => l.length >= 8 && !brokenLines.has(l));
    expect(fixLines.length).toBeGreaterThan(0);
    for (const text of [...doc.hints.map((h) => h.text), doc.brief]) {
      for (const l of fixLines) expect(flat(text).includes(l), `${id} leaks "${l}"`).toBe(false);
      for (const leak of spec.leaks) expect(text.includes(leak), `${id} leaks "${leak}" in: ${text}`).toBe(false);
    }
  });
});

for (const [dataset, docs] of byDataset) {
  describe(`${dataset}: challenges executed on PGlite`, () => {
    let pg: PGlite;
    let exec: SqlExec;
    let tables: string[] = [];
    beforeAll(async () => {
      pg = new PGlite();
      const ds = await loadDataset(dataset);
      tables = ds.tables.map((t) => t.name);
      await pg.exec(toSql(ds));
      exec = sqlExecFor(pg);
    }, 60_000);
    afterAll(async () => pg?.close());

    describe.each(docs.map((d) => [d.id, d] as const))("%s", (id, doc) => {
      const spec = SPECS[id];

      it("fixed passes both the primary and the regression phase", async () => {
        const r = await runSqlDebugCheck(doc, doc.fixed, exec);
        expect(r.checks.map((c) => [c.id, c.ok])).toEqual([["primary", true], ["regression", true]]);
        expect(r.ok).toBe(true);
        expect((await exec(doc.fixed)).rows.length).toBeGreaterThan(0);
      });

      it("broken fails, on the primary data, with a named check", async () => {
        const r = await runSqlDebugCheck(doc, doc.broken, exec);
        expect(r.ok).toBe(false);
        expect(r.checks.find((c) => c.id === "primary")!.ok).toBe(false);
        expect(r.errors).toEqual({});
        expect(r.details.primary!.checks.some((c) => !c.ok)).toBe(true);
      });

      it(`the partial fix fails the ${spec.partialFails} phase`, async () => {
        const r = await runSqlDebugCheck(doc, spec.partial(doc), exec);
        expect(r.errors).toEqual({});
        const failed = r.checks.filter((c) => !c.ok).map((c) => c.id);
        if (spec.partialFails === "regression") expect(failed).toEqual(["regression"]);
        else expect(failed).toContain("primary");
      });

      it("regressionSql changes the data inside a transaction that is rolled back", async () => {
        const count = async () => (await pg.query<{ n: string }>(`SELECT (${tables.map((t) => `(SELECT COUNT(*) FROM ${t})`).join(" + ")})::text AS n`)).rows[0].n;
        const before = await count();
        await pg.exec("BEGIN");
        try {
          const res = await pg.exec((doc.check as SqlCheckSpec).regressionSql);
          expect(res.reduce((a, x) => a + (x.affectedRows ?? 0), 0)).toBeGreaterThan(0);
        } finally {
          await pg.exec("ROLLBACK");
        }
        expect(await count()).toBe(before);
      });

      it("the symptom states the real broken output", async () => {
        const broken = await exec(doc.broken);
        const facts = await spec.facts(broken, (sql) => exec(sql));
        expect(facts.length).toBeGreaterThan(0);
        for (const f of facts) expect(doc.symptom, `fact "${f}"`).toContain(f);
      });
    });
  });
}
