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

// ---------------------------------------------------------------------------------------------
// Review fixes (PHASE6_REVIEW.md I4/I5). WRONG_FIXES: plausible fixes that are wrong and must fail (the reference passes in the same
// test). ALT_FIXES: other correct fixes that must pass both phases. CLAIMS: data statements in a brief, root cause or hint, each
// executed on the dataset; the text must appear verbatim in the named field, so editing either side breaks the test.
// ---------------------------------------------------------------------------------------------

type Q = (sql: string, setup?: string) => Promise<SqlResult>;
const WRONG_FIXES: Record<string, { label: string; sql: (doc: DebugChallengeDoc) => string; fails: "primary" | "regression" }[]> = {
  "sql-current-salary": [
    {
      // Review I4: "the highest salary_id is the latest row" passed both phases. The regression data now has a backfilled row
      // (higher id, older effective_date).
      label: "join on MAX(salary_id) per employee",
      sql: () => `SELECT d.name AS department, COUNT(*) AS employees, ROUND(AVG(s.annual_salary), 2) AS avg_current_salary
FROM salary_history s
JOIN (SELECT employee_id, MAX(salary_id) AS last_id FROM salary_history GROUP BY employee_id) m ON m.last_id = s.salary_id
JOIN employees e ON e.employee_id = s.employee_id
JOIN departments d ON d.department_id = e.department_id
WHERE e.termination_date IS NULL
GROUP BY d.name
ORDER BY d.name;`,
      fails: "regression",
    },
  ],
  "sql-running-mrr": [
    // A ROWS frame with ties still in the ordering: the order of tied rows, and so the running total, is arbitrary.
    { label: "ROWS frame without a tie-breaker", sql: (d) => swap(d, "ORDER BY start_date, subscription_id\n", "ORDER BY start_date\n"), fails: "primary" },
  ],
  "sql-budget-vs-actual": [
    // Review I4: the brief now states that a cost centre with no spend shows 0.
    { label: "actual left NULL for a cost centre with no spend", sql: (d) => swap(d, "COALESCE(x.actual, 0) AS actual", "x.actual AS actual"), fails: "regression" },
  ],
};

const ALT_FIXES: Record<string, { label: string; sql: (doc: DebugChallengeDoc) => string }[]> = {
  "sql-running-mrr": [
    // Review I5: the root cause no longer says a ROWS frame is required; a unique ordering with the default frame is correct.
    { label: "unique ordering, default frame", sql: (d) => swap(d, /\n\s+ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW/, "") },
  ],
  "sql-current-salary": [
    {
      label: "join on MAX(effective_date) per employee",
      sql: () => `SELECT d.name AS department, COUNT(*) AS employees, ROUND(AVG(s.annual_salary), 2) AS avg_current_salary
FROM salary_history s
JOIN (SELECT employee_id, MAX(effective_date) AS last_date FROM salary_history GROUP BY employee_id) m
  ON m.employee_id = s.employee_id AND m.last_date = s.effective_date
JOIN employees e ON e.employee_id = s.employee_id
JOIN departments d ON d.department_id = e.department_id
WHERE e.termination_date IS NULL
GROUP BY d.name
ORDER BY d.name;`,
    },
  ],
  "sql-budget-vs-actual": [
    {
      label: "scalar subqueries per cost centre",
      sql: () => `SELECT cc.name AS cost_centre,
  (SELECT SUM(amount) FROM budgets b WHERE b.cost_centre_id = cc.cost_centre_id) AS budget,
  COALESCE((SELECT SUM(jl.debit - jl.credit) FROM journal_entries je JOIN journal_lines jl ON jl.entry_id = je.entry_id
            JOIN accounts a ON a.account_id = jl.account_id WHERE a.account_type = 'expense' AND je.cost_centre_id = cc.cost_centre_id), 0) AS actual
FROM cost_centres cc
ORDER BY cc.name;`,
    },
  ],
};

const num = async (q: Q, sql: string, setup?: string) => Number(txt((await q(sql, setup)).rows[0][0]));
const byKey = (r: SqlResult, key: string, value: string) => new Map(r.rows.map((row) => [txt(row[col(r, key)]), Number(txt(row[col(r, value)]))]));

const CLAIMS: { id: string; field: "brief" | "rootCause" | "hints"; text: string; verify: (q: Q, doc: DebugChallengeDoc) => Promise<void> }[] = [
  {
    id: "sql-referral-leaders", field: "brief", text: "eight customers who each brought in two",
    verify: async (q) => {
      const r = await q("SELECT n, COUNT(*) AS referrers FROM (SELECT COUNT(*) AS n FROM customers WHERE referred_by_customer_id IS NOT NULL GROUP BY referred_by_customer_id) x GROUP BY n ORDER BY n DESC");
      expect([txt(r.rows[0][0]), txt(r.rows[0][1])]).toEqual(["2", "8"]);
    },
  },
  {
    id: "sql-running-mrr", field: "rootCause", text: "a ROWS frame alone is not enough",
    verify: async (q, d) => expect((await runSqlDebugCheck(d, swap(d, "ORDER BY start_date, subscription_id\n", "ORDER BY start_date\n"), q)).ok).toBe(false),
  },
  {
    id: "sql-budget-vs-actual", field: "brief", text: "2025 budget",
    verify: async (q) => {
      expect(await num(q, "SELECT COUNT(*) FROM budgets WHERE budget_month < '2025-01-01' OR budget_month >= '2026-01-01'")).toBe(0);
      expect(await num(q, "SELECT COUNT(*) FROM journal_entries WHERE entry_date < '2025-01-01' OR entry_date >= '2026-01-01'")).toBe(0);
    },
  },
  {
    id: "sql-budget-vs-actual", field: "brief", text: "Both columns are many times larger",
    verify: async (q, d) => {
      const b = await q(d.broken);
      const f = await q(d.fixed);
      for (const c of ["budget", "actual"]) {
        const fixed = byKey(f, "cost_centre", c);
        for (const [k, v] of byKey(b, "cost_centre", c)) expect(v / fixed.get(k)!, `${k} ${c}`).toBeGreaterThan(10);
      }
    },
  },
  {
    id: "sql-budget-vs-actual", field: "brief", text: "must show an actual of 0",
    verify: async (q, d) => {
      const r = await q(d.fixed, (d.check as SqlCheckSpec).regressionSql);
      expect(byKey(r, "cost_centre", "actual").get("Regression Lab")).toBe(0);
      expect(txt(r.rows.find((row) => txt(row[0]) === "Regression Lab")![2])).toBe("0");
    },
  },
  {
    id: "sql-latest-tracking-event", field: "rootCause", text: "many shipments have two or more events on their last day",
    verify: async (q) => {
      const tied = await num(q, "WITH m AS (SELECT shipment_id, MAX(event_date) AS d FROM tracking_events GROUP BY 1) SELECT COUNT(*) FROM (SELECT e.shipment_id FROM tracking_events e JOIN m ON m.shipment_id = e.shipment_id AND m.d = e.event_date GROUP BY 1 HAVING COUNT(*) > 1) x");
      expect(tied / (await num(q, "SELECT COUNT(*) FROM shipments"))).toBeGreaterThan(0.2);
    },
  },
  {
    id: "sql-latest-tracking-event", field: "rootCause", text: "most often the arrival at the delivery depot and the delivery itself",
    verify: async (q) => {
      const r = await q("WITH m AS (SELECT shipment_id, MAX(event_date) AS d FROM tracking_events GROUP BY 1), t AS (SELECT e.shipment_id, string_agg(DISTINCT e.event_type, ',' ORDER BY e.event_type) AS types FROM tracking_events e JOIN m ON m.shipment_id = e.shipment_id AND m.d = e.event_date GROUP BY 1 HAVING COUNT(*) > 1) SELECT types, COUNT(*) AS n, SUM(COUNT(*)) OVER () AS total FROM t GROUP BY types ORDER BY n DESC");
      expect(txt(r.rows[0][0])).toBe("arrived_depot,delivered");
      expect(Number(txt(r.rows[0][1])) / Number(txt(r.rows[0][2]))).toBeGreaterThan(0.5);
      expect(r.rows.some((row) => txt(row[0]).includes("delivery_failed"))).toBe(false);
    },
  },
  { id: "sql-coupon-exclusion", field: "brief", text: "only 26 orders used that coupon", verify: async (q) => expect(await num(q, "SELECT COUNT(*) FROM orders WHERE coupon_code = 'WELCOME10'")).toBe(26) },
  {
    id: "sql-individual-contributors", field: "brief", text: "almost everyone in the company is an individual contributor",
    verify: async (q) => {
      const active = await num(q, "SELECT COUNT(*) FROM employees WHERE termination_date IS NULL");
      const ic = await num(q, "SELECT COUNT(*) FROM employees e WHERE termination_date IS NULL AND NOT EXISTS (SELECT 1 FROM employees r WHERE r.manager_id = e.employee_id)");
      expect(ic / active).toBeGreaterThan(0.9);
    },
  },
  { id: "sql-individual-contributors", field: "hints", text: "One employee has no manager", verify: async (q) => expect(await num(q, "SELECT COUNT(*) FROM employees WHERE manager_id IS NULL")).toBe(1) },
  {
    id: "sql-carrier-delay", field: "brief", text: "several times higher",
    verify: async (q, d) => {
      const fixed = byKey(await q(d.fixed), "carrier", "avg_days_late");
      for (const [k, v] of byKey(await q(d.broken), "carrier", "avg_days_late")) expect(v / fixed.get(k)!, k).toBeGreaterThan(3);
    },
  },
  {
    id: "sql-february-shipments", field: "brief", text: "Each warehouse's figure is higher than the sum of its daily February shipment logs",
    verify: async (q, d) => {
      const n = (await q(d.broken)).rows.length;
      expect(await num(q, "SELECT COUNT(DISTINCT warehouse_id) FROM stock_movements WHERE movement_type = 'shipment' AND movement_date = '2025-03-01'")).toBe(n);
    },
  },
  { id: "sql-unmatched-bank", field: "brief", text: "lists several unmatched transactions", verify: async (q) => expect(await num(q, "SELECT COUNT(*) FROM bank_transactions WHERE matched_entry_id IS NULL")).toBeGreaterThanOrEqual(3) },
  {
    id: "sql-paid-revenue", field: "rootCause", text: "Some orders are paid in two captured payments",
    verify: async (q) => {
      const r = await q("SELECT MAX(n), COUNT(*) FILTER (WHERE n = 2) FROM (SELECT COUNT(*) AS n FROM payments WHERE status = 'captured' GROUP BY order_id) x");
      expect([txt(r.rows[0][0]), Number(txt(r.rows[0][1])) > 0]).toEqual(["2", true]);
    },
  },
  {
    id: "sql-paid-revenue", field: "brief", text: "In some months it reports more paid orders",
    verify: async (q, d) => {
      const fixed = byKey(await q(d.fixed), "month", "paid_orders");
      expect([...byKey(await q(d.broken), "month", "paid_orders")].some(([m, v]) => v > fixed.get(m)!)).toBe(true);
    },
  },
  {
    id: "sql-net-revenue-discount", field: "rootCause", text: "10 / 100 and 20 / 100 are both 0",
    verify: async (q) => expect(vals(await q("SELECT DISTINCT discount_pct FROM order_items WHERE discount_pct <> 0 ORDER BY 1"), "discount_pct")).toEqual(["10", "20"]),
  },
  {
    id: "sql-region-order-count", field: "brief", text: "completed 744 orders in 2025",
    verify: async (q) => {
      expect(await num(q, "SELECT COUNT(*) FROM orders WHERE status = 'completed' AND order_date >= '2025-01-01' AND order_date < '2026-01-01'")).toBe(744);
      expect(await num(q, "SELECT COUNT(*) FROM orders WHERE status = 'completed'")).toBe(744);
    },
  },
  {
    id: "sql-mobile-reach", field: "rootCause", text: "nor for users whose sessions are all on other devices",
    verify: async (q) => expect(await num(q, "SELECT COUNT(*) FROM users u WHERE EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.user_id) AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.user_id AND s.device = 'mobile')")).toBeGreaterThan(0),
  },
  {
    id: "sql-supplier-late-rate", field: "brief", text: "(fully or partly)",
    verify: async (q) => expect(await num(q, "SELECT COUNT(*) FROM purchase_orders WHERE status = 'partial' AND received_date IS NOT NULL")).toBeGreaterThan(0),
  },
];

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
    for (const id of [...Object.keys(WRONG_FIXES), ...Object.keys(ALT_FIXES), ...CLAIMS.map((c) => c.id)]) expect(FILES, id).toContain(id);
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

      for (const w of WRONG_FIXES[id] ?? []) {
        it(`wrong fix "${w.label}" fails the ${w.fails} phase, while the reference passes`, async () => {
          expect((await runSqlDebugCheck(doc, doc.fixed, exec)).ok).toBe(true);
          const r = await runSqlDebugCheck(doc, w.sql(doc), exec);
          expect(r.errors).toEqual({});
          expect(r.ok).toBe(false);
          const failed = r.checks.filter((c) => !c.ok).map((c) => c.id);
          if (w.fails === "regression") expect(failed).toEqual(["regression"]);
          else expect(failed).toContain("primary");
        });
      }

      for (const a of ALT_FIXES[id] ?? []) {
        it(`another correct fix, "${a.label}", passes both phases`, async () => {
          const r = await runSqlDebugCheck(doc, a.sql(doc), exec);
          expect(r.checks.map((c) => [c.id, c.ok])).toEqual([["primary", true], ["regression", true]]);
        });
      }

      for (const c of CLAIMS.filter((x) => x.id === id)) {
        it(`claim in the ${c.field} holds on the data: "${c.text}"`, async () => {
          const text = c.field === "hints" ? doc.hints.map((h) => h.text).join("\n") : doc[c.field];
          expect(text).toContain(c.text);
          await c.verify(exec, doc);
        });
      }

      it("the symptom states the real broken output", async () => {
        const broken = await exec(doc.broken);
        const facts = await spec.facts(broken, (sql) => exec(sql));
        expect(facts.length).toBeGreaterThan(0);
        for (const f of facts) expect(doc.symptom, `fact "${f}"`).toContain(f);
      });
    });
  });
}
