// @vitest-environment node
// Phase 6 stage 2: SQL case studies (content/cases/<id>.json, CaseStudyDoc). Every claim is verified by execution on PGlite
// (contract rule 8, Phase 5 rule 6): one PGlite per lab dataset, loaded with toSql(doc); queries run through the app's own
// checks/sql.ts sqlExecFor (the existing sqlRunner.runRaw: BEGIN .. ROLLBACK, default PGlite parsing). Per task:
//   - shape: ids, tables, 3 hints with stages 1-3, known topic, LAB_REF, compare spec consistent with the reference result;
//   - the reference runs and returns rows; compareResults and sqlResultCheck accept it against itself;
//   - a plausible WRONG query (authored here, never in content) runs and is rejected by both, so the spec discriminates;
//   - review I3 (2026-12-06): a task whose dataset lacks the boundary rows its concept needs has a probeSql. Grading
//     (checks/sql.ts runSqlCaseCheck, the panel's own path) compares on the dataset and again after the probe; the reference
//     passes both, every PROBE_WRONG answer passes on the dataset but fails with the probe, and every ALT answer passes both;
//   - no hint leaks the reference (no 10-token run of it, no complete SELECT .. FROM, no third or more of the reference's
//     skeleton in order, no distinctive answer value);
//   - the finding template resolves against the reference result (no "?", no date cells).
// Where a dataset outcome overlaps a task, the reference result is cross-checked against the outcome answer, and the data
// facts stated in explanations are checked by the CLAIMS below.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CASE_REF, LAB_REF, LAB_TOPIC_PROPOSALS, type CaseStudyDoc, type DatasetDoc } from "../site/lib/lab/contract";
import { caseIds, fillFinding, loadCase } from "../site/lib/lab/content";
import { runSqlCaseCheck, sqlExecFor, sqlResultCheck } from "../site/lib/lab/checks/sql";
import { toSql } from "../site/lib/lab/datasets/loader";
import { isTopicId } from "../site/lib/learning/topics";
import { compareResults, normalizeValue } from "../site/lib/resultCompare";

const ROOT = path.resolve(__dirname, "..");
const CASE_DIR = path.join(ROOT, "site/content/cases");
const files = readdirSync(CASE_DIR).filter((f) => f.endsWith(".json")).sort();
const CASES: CaseStudyDoc[] = files.map((f) => JSON.parse(readFileSync(path.join(CASE_DIR, f), "utf8")) as CaseStudyDoc);
const DATASETS = new Map<string, DatasetDoc>();
for (const c of CASES) {
  if (!DATASETS.has(c.dataset)) {
    const file = path.join(ROOT, `site/content/datasets/${c.dataset}/dataset.json`);
    DATASETS.set(c.dataset, JSON.parse(readFileSync(file, "utf8")) as DatasetDoc);
  }
}
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DIFF_RANK = { Easy: 0, Medium: 1, Hard: 2 } as const;
const PROPOSED = new Set<string>(LAB_TOPIC_PROPOSALS.map((t) => t.id));

// ---------------------------------------------------------------------------------------------
// Plausible wrong answers, one per task (kept here, never in content).
// ---------------------------------------------------------------------------------------------
const NET = "i.quantity * i.unit_price * (100 - i.discount_pct) / 100";
const WRONG: Record<string, string> = {
  // sales-top-products
  "sales-top-products#revenue-by-category": `SELECT p.category, ROUND(SUM(${NET}), 2) AS revenue FROM order_items i JOIN products p ON p.product_id = i.product_id GROUP BY p.category ORDER BY revenue DESC`, // cancelled orders kept
  "sales-top-products#top-five-products": `SELECT p.product_id, p.name, SUM(i.quantity) AS units, ROUND(SUM(i.quantity * i.unit_price), 2) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN products p ON p.product_id = i.product_id WHERE o.status = 'completed' GROUP BY p.product_id, p.name ORDER BY revenue DESC LIMIT 5`, // discount ignored
  "sales-top-products#share-of-category": `WITH r AS (SELECT p.product_id, p.category, p.name, SUM(${NET}) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN products p ON p.product_id = i.product_id WHERE o.status = 'completed' GROUP BY p.product_id, p.category, p.name) SELECT category, name, ROUND(revenue, 2) AS revenue, ROUND(100 * revenue / SUM(revenue) OVER (), 1) AS pct_of_category FROM r ORDER BY category, pct_of_category DESC`, // share of all revenue
  "sales-top-products#best-product-per-region": `WITH r AS (SELECT g.name AS region, p.product_id, p.name, SUM(${NET}) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN customers c ON c.customer_id = o.customer_id JOIN regions g ON g.region_id = c.region_id JOIN products p ON p.product_id = i.product_id WHERE o.status = 'completed' GROUP BY g.name, p.product_id, p.name), ranked AS (SELECT r.*, ROW_NUMBER() OVER (ORDER BY revenue DESC, product_id) AS rn FROM r) SELECT region, name, ROUND(revenue, 2) AS revenue FROM ranked WHERE rn = 1 ORDER BY region`, // no PARTITION BY
  // sales-monthly-revenue
  "sales-monthly-revenue#orders-per-month": `SELECT to_char(order_date, 'YYYY-MM') AS month, COUNT(*) AS completed_orders, COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled_orders FROM orders GROUP BY 1 ORDER BY 1`, // completed counts every order
  "sales-monthly-revenue#monthly-revenue": `SELECT to_char(o.order_date, 'YYYY-MM') AS month, ROUND(SUM(${NET}), 2) AS revenue FROM orders o JOIN order_items i ON i.order_id = o.order_id GROUP BY 1 ORDER BY 1`, // cancelled kept
  "sales-monthly-revenue#month-over-month": `WITH m AS (SELECT to_char(o.order_date, 'YYYY-MM') AS month, SUM(${NET}) AS revenue FROM orders o JOIN order_items i ON i.order_id = o.order_id WHERE o.status = 'completed' GROUP BY 1) SELECT month, ROUND(revenue, 2) AS revenue, ROUND(LAG(revenue) OVER (ORDER BY month DESC), 2) AS prev_revenue, ROUND(100 * (revenue - LAG(revenue) OVER (ORDER BY month DESC)) / LAG(revenue) OVER (ORDER BY month DESC), 1) AS change_pct FROM m ORDER BY month`, // reads the next month
  "sales-monthly-revenue#year-to-date": `WITH m AS (SELECT to_char(o.order_date, 'YYYY-MM') AS month, SUM(${NET}) AS revenue FROM orders o JOIN order_items i ON i.order_id = o.order_id WHERE o.status = 'completed' GROUP BY 1) SELECT month, ROUND(revenue, 2) AS revenue, ROUND(SUM(revenue) OVER (), 2) AS ytd_revenue, ROUND(100 * revenue / SUM(revenue) OVER (), 1) AS ytd_pct FROM m ORDER BY month`, // no running frame
  // hr-employee-attrition
  "hr-employee-attrition#leavers-by-reason": `SELECT termination_reason, COUNT(*) AS leavers FROM employees GROUP BY termination_reason ORDER BY leavers DESC, termination_reason`, // current staff as a NULL group
  "hr-employee-attrition#leavers-per-year": `SELECT EXTRACT(YEAR FROM hire_date)::int AS year, COUNT(*) AS leavers FROM employees WHERE termination_date IS NOT NULL GROUP BY 1 ORDER BY 1`, // hire year
  "hr-employee-attrition#attrition-2025": `SELECT d.name, COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) AS leavers, COUNT(*) AS employees, ROUND(100.0 * COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) / COUNT(*), 1) AS attrition_pct FROM employees e JOIN departments d ON d.department_id = e.department_id GROUP BY d.department_id, d.name ORDER BY attrition_pct DESC, d.department_id`, // all-time population
  "hr-employee-attrition#first-year-leavers": `SELECT employment_type, COUNT(*) FILTER (WHERE termination_date IS NOT NULL) AS leavers, COUNT(*) FILTER (WHERE termination_date - hire_date < 365) AS first_year_leavers, ROUND(100.0 * COUNT(*) FILTER (WHERE termination_date - hire_date < 365) / COUNT(*), 1) AS first_year_pct FROM employees GROUP BY employment_type ORDER BY employment_type`, // share of all employees
  "hr-employee-attrition#voluntary-by-rating": `SELECT CASE WHEN r.rating >= 4 THEN 'High (4-5)' WHEN r.rating = 3 THEN 'Mid (3)' ELSE 'Low (1-2)' END AS band, COUNT(*) AS employees, COUNT(*) FILTER (WHERE e.termination_reason = 'Voluntary') AS voluntary_leavers, ROUND(100.0 * COUNT(*) FILTER (WHERE e.termination_reason = 'Voluntary') / COUNT(*), 1) AS voluntary_pct FROM performance_reviews r JOIN employees e ON e.employee_id = r.employee_id WHERE r.review_year = 2024 AND (e.termination_date IS NULL OR e.termination_date >= DATE '2025-01-01') GROUP BY band ORDER BY band`, // deferred fall into Low
  // hr-department-performance
  "hr-department-performance#active-headcount": `SELECT d.name, COUNT(*) AS headcount FROM employees e JOIN departments d ON d.department_id = e.department_id GROUP BY d.department_id, d.name ORDER BY headcount DESC`, // leavers counted
  "hr-department-performance#ratings-2024": `SELECT d.name, COUNT(r.rating) AS rated, COUNT(*) - COUNT(r.rating) AS deferred, ROUND(AVG(COALESCE(r.rating, 0)), 2) AS avg_rating FROM performance_reviews r JOIN employees e ON e.employee_id = r.employee_id JOIN departments d ON d.department_id = e.department_id WHERE r.review_year = 2024 GROUP BY d.department_id, d.name ORDER BY avg_rating DESC`, // deferred as 0
  "hr-department-performance#current-salary": `SELECT d.name, COUNT(DISTINCT e.employee_id) AS employees, ROUND(AVG(s.annual_salary), 2) AS avg_salary FROM salary_history s JOIN employees e ON e.employee_id = s.employee_id JOIN departments d ON d.department_id = e.department_id WHERE e.termination_date IS NULL GROUP BY d.department_id, d.name ORDER BY avg_salary DESC`, // all history rows
  "hr-department-performance#promotions-2025": `WITH promoted AS (SELECT DISTINCT employee_id FROM salary_history WHERE change_reason = 'Promotion' AND effective_date BETWEEN DATE '2025-01-01' AND DATE '2025-12-31') SELECT d.name, COUNT(*) AS headcount, COUNT(p.employee_id) AS promoted, ROUND(100.0 * COUNT(p.employee_id) / COUNT(*), 1) AS promoted_pct FROM departments d JOIN employees e ON e.department_id = d.department_id AND e.termination_date IS NULL JOIN promoted p ON p.employee_id = e.employee_id GROUP BY d.department_id, d.name ORDER BY promoted_pct DESC`, // INNER JOIN
  // customer-inactive-accounts
  "customer-inactive-accounts#mrr-by-plan": `SELECT p.name, COUNT(*) AS subscriptions, SUM(s.monthly_amount) AS mrr FROM subscriptions s JOIN plans p ON p.plan_id = s.plan_id WHERE s.status <> 'cancelled' GROUP BY p.plan_id, p.name ORDER BY p.plan_id`, // changed rows kept
  "customer-inactive-accounts#inactive-by-plan": `SELECT p.name, COUNT(*) AS inactive_customers FROM subscriptions s JOIN plans p ON p.plan_id = s.plan_id LEFT JOIN activity_events e ON e.customer_id = s.customer_id WHERE s.status = 'active' AND (e.event_date > DATE '2025-10-02' OR e.event_id IS NULL) AND e.event_id IS NULL GROUP BY p.plan_id, p.name ORDER BY p.plan_id`, // date test in WHERE after the outer join
  "customer-inactive-accounts#risk-by-segment": `SELECT g.name AS segment, COUNT(*) AS inactive_customers, SUM(s.monthly_amount) AS mrr_at_risk FROM subscriptions s JOIN customers c ON c.customer_id = s.customer_id JOIN segments g ON g.segment_id = c.segment_id WHERE s.status = 'active' AND NOT EXISTS (SELECT 1 FROM activity_events e WHERE e.customer_id = s.customer_id AND e.event_date > DATE '2025-10-02') GROUP BY g.segment_id, g.name ORDER BY mrr_at_risk DESC`, // new sign-ups kept
  "customer-inactive-accounts#call-list": `SELECT c.customer_id, c.name, p.name AS plan, s.monthly_amount, MAX(e.event_date) AS last_activity FROM subscriptions s JOIN customers c ON c.customer_id = s.customer_id JOIN plans p ON p.plan_id = s.plan_id JOIN activity_events e ON e.customer_id = s.customer_id WHERE s.status = 'active' AND c.signup_date <= DATE '2025-10-02' GROUP BY c.customer_id, c.name, p.name, s.monthly_amount HAVING MAX(e.event_date) <= DATE '2025-10-02' ORDER BY s.monthly_amount DESC, c.customer_id LIMIT 10`, // INNER JOIN drops never-active
  // customer-churn-drivers
  "customer-churn-drivers#cancel-reasons": `SELECT cancel_reason, COUNT(*) AS cancellations FROM subscriptions WHERE status <> 'active' GROUP BY cancel_reason ORDER BY cancellations DESC, cancel_reason`, // plan changes kept
  "customer-churn-drivers#churn-by-cohort": `SELECT to_char(cu.signup_date, 'YYYY-"Q"Q') AS cohort, COUNT(*) AS customers, COUNT(*) FILTER (WHERE s.status = 'cancelled') AS churned, ROUND(100.0 * COUNT(*) FILTER (WHERE s.status = 'cancelled') / COUNT(*), 1) AS churn_pct FROM customers cu JOIN subscriptions s ON s.customer_id = cu.customer_id GROUP BY 1 ORDER BY 1`, // subscription rows, not customers
  "customer-churn-drivers#churn-by-tickets": `WITH c AS (SELECT cu.customer_id, COUNT(*) AS n, NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = cu.customer_id AND s.status = 'active') AS churned FROM customers cu JOIN support_tickets k ON k.customer_id = cu.customer_id GROUP BY cu.customer_id) SELECT CASE WHEN n = 0 THEN '0 tickets' WHEN n <= 2 THEN '1-2 tickets' ELSE '3+ tickets' END AS tickets, COUNT(*) AS customers, COUNT(*) FILTER (WHERE churned) AS churned, ROUND(100.0 * COUNT(*) FILTER (WHERE churned) / COUNT(*), 1) AS churn_pct FROM c GROUP BY 1 ORDER BY 1`, // INNER JOIN drops zero-ticket customers
  "customer-churn-drivers#satisfaction-gap": `WITH c AS (SELECT cu.customer_id, CASE WHEN EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = cu.customer_id AND s.status = 'active') THEN 'retained' ELSE 'churned' END AS customer_group FROM customers cu) SELECT c.customer_group, COUNT(*) AS customers, COUNT(t.ticket_id) AS tickets, ROUND(AVG(t.satisfaction_score), 2) AS avg_satisfaction FROM c LEFT JOIN support_tickets t ON t.customer_id = c.customer_id GROUP BY c.customer_group ORDER BY c.customer_group`, // fan-out in customers
  // ecommerce-duplicate-payments
  "ecommerce-duplicate-payments#payment-status": `SELECT status, COUNT(DISTINCT order_id) AS payments, SUM(amount) AS amount FROM payments GROUP BY status ORDER BY status`, // orders, not payments
  "ecommerce-duplicate-payments#multi-capture-orders": `SELECT order_id, COUNT(*) AS captured_payments, SUM(amount) AS captured_amount FROM payments GROUP BY order_id HAVING COUNT(*) > 1 ORDER BY order_id`, // retries and voids kept
  "ecommerce-duplicate-payments#true-duplicates": `SELECT order_id, amount, COUNT(*) AS times, (COUNT(*) - 1) * amount AS overcharge FROM payments GROUP BY order_id, paid_date, method, amount HAVING COUNT(*) > 1 ORDER BY order_id`, // failed retries look like duplicates
  "ecommerce-duplicate-payments#refund-summary": `WITH d AS (SELECT order_id, amount, COUNT(*) * amount AS extra FROM payments WHERE status = 'captured' GROUP BY order_id, amount HAVING COUNT(*) > 1) SELECT COUNT(DISTINCT order_id) AS orders, ROUND(COALESCE(SUM(extra), 0), 2) AS overcharged FROM d`, // first capture refunded too
  "ecommerce-duplicate-payments#capture-vs-total": `SELECT o.order_id, o.total AS order_total, SUM(p.amount) AS captured, SUM(p.amount) - o.total AS difference FROM orders o JOIN payments p ON p.order_id = o.order_id WHERE o.status <> 'cancelled' GROUP BY o.order_id, o.total HAVING SUM(p.amount) <> o.total ORDER BY o.order_id`, // every payment status summed
  // ecommerce-purchase-behaviour
  "ecommerce-purchase-behaviour#conversion-by-device": `SELECT device, COUNT(*) AS sessions, COUNT(*) FILTER (WHERE furthest_step = 'purchase') AS purchases, ROUND(100 * COUNT(*) FILTER (WHERE furthest_step = 'purchase') / COUNT(*), 2) AS conversion_pct FROM sessions GROUP BY device ORDER BY device`, // integer division
  "ecommerce-purchase-behaviour#coupon-vs-full-price": `SELECT CASE WHEN coupon_code IS NULL THEN 'no coupon' ELSE 'coupon' END AS coupon, COUNT(*) AS orders, ROUND(AVG(total), 2) AS avg_total, ROUND(AVG(item_count), 2) AS avg_items FROM orders GROUP BY 1 ORDER BY 1`, // cancelled kept
  "ecommerce-purchase-behaviour#repeat-buyers": `WITH b AS (SELECT user_id, COUNT(*) AS orders, SUM(total) AS revenue FROM orders GROUP BY user_id) SELECT CASE WHEN orders = 1 THEN 'one-time' ELSE 'repeat' END AS buyer_type, COUNT(*) AS buyers, SUM(orders) AS orders, SUM(revenue) AS revenue FROM b GROUP BY 1 ORDER BY 1`, // cancelled kept
  "ecommerce-purchase-behaviour#repeat-rate-by-channel": `WITH b AS (SELECT user_id, COUNT(*) AS orders FROM orders WHERE status <> 'cancelled' GROUP BY user_id) SELECT u.acquisition_channel, COUNT(*) AS buyers, COUNT(*) FILTER (WHERE b.orders >= 2) AS repeat_buyers, ROUND(100.0 * COUNT(*) FILTER (WHERE b.orders >= 2) / COUNT(*), 1) AS repeat_pct FROM users u LEFT JOIN b ON b.user_id = u.user_id GROUP BY u.acquisition_channel ORDER BY repeat_pct DESC, u.acquisition_channel`, // all users as buyers
  // inventory-stock-outs
  "inventory-stock-outs#zero-stock-by-warehouse": `SELECT w.name, COUNT(DISTINCT s.product_id) AS zero_snapshots FROM stock_snapshots s JOIN warehouses w ON w.warehouse_id = s.warehouse_id WHERE s.on_hand = 0 GROUP BY w.warehouse_id, w.name ORDER BY w.name`, // products, not rows
  "inventory-stock-outs#stockout-pairs": `SELECT COUNT(DISTINCT product_id) AS pairs, COUNT(*) AS zero_snapshots FROM stock_snapshots WHERE on_hand = 0`, // products, not pairs
  "inventory-stock-outs#worst-active-skus": `SELECT p.sku, p.name, COUNT(*) AS zero_snapshots, COUNT(DISTINCT s.warehouse_id) AS warehouses FROM stock_snapshots s JOIN products p ON p.product_id = s.product_id WHERE s.on_hand = 0 GROUP BY p.product_id, p.sku, p.name ORDER BY zero_snapshots DESC, p.sku LIMIT 5`, // discontinued kept
  "inventory-stock-outs#below-reorder-now": `SELECT w.name, COUNT(x.product_id) AS items FROM warehouses w LEFT JOIN (SELECT s.warehouse_id, s.product_id FROM stock_snapshots s JOIN products p ON p.product_id = s.product_id WHERE s.snapshot_date = (SELECT MAX(snapshot_date) FROM stock_snapshots) AND s.on_hand <= p.reorder_point) x ON x.warehouse_id = w.warehouse_id GROUP BY w.warehouse_id, w.name ORDER BY w.name`, // discontinued kept
  // inventory-supplier-reliability
  "inventory-supplier-reliability#po-status-mix": `SELECT status, COUNT(*) AS purchase_orders, SUM(quantity_received) AS units_ordered FROM purchase_orders GROUP BY status ORDER BY status`, // received, not ordered
  "inventory-supplier-reliability#late-deliveries": `SELECT s.name, COUNT(*) AS received, COUNT(*) FILTER (WHERE po.received_date > po.expected_date) AS late FROM purchase_orders po JOIN suppliers s ON s.supplier_id = po.supplier_id GROUP BY s.supplier_id, s.name ORDER BY late DESC, s.supplier_id`, // open and cancelled counted as received
  "inventory-supplier-reliability#lead-time-vs-promise": `SELECT s.name, s.lead_time_days AS promised_days, ROUND(AVG(po.expected_date - po.order_date), 1) AS avg_actual_days FROM purchase_orders po JOIN suppliers s ON s.supplier_id = po.supplier_id WHERE po.received_date IS NOT NULL GROUP BY s.supplier_id, s.name, s.lead_time_days ORDER BY s.name`, // averages the promise
  "inventory-supplier-reliability#fill-rate": `SELECT s.name, SUM(po.quantity_ordered) AS units_ordered, SUM(po.quantity_received) AS units_received, ROUND(100.0 * SUM(po.quantity_received) / SUM(po.quantity_ordered), 1) AS fill_pct FROM purchase_orders po JOIN suppliers s ON s.supplier_id = po.supplier_id GROUP BY s.supplier_id, s.name ORDER BY fill_pct, s.supplier_id`, // open and cancelled in the denominator
  // finance-bank-reconciliation
  "finance-bank-reconciliation#unmatched-lines": `SELECT bank_txn_id, posted_date, amount, reference FROM bank_transactions WHERE matched_entry_id = NULL ORDER BY bank_txn_id`, // = NULL
  "finance-bank-reconciliation#duplicate-references": `SELECT description AS reference, COUNT(*) AS times FROM bank_transactions GROUP BY description HAVING COUNT(*) > 1 ORDER BY 1`, // by description
  "finance-bank-reconciliation#classify-unmatched": `SELECT CASE WHEN amount > 0 THEN 'duplicate import' ELSE 'not in ledger' END AS category, COUNT(*) AS lines, SUM(amount) AS total FROM bank_transactions WHERE matched_entry_id IS NULL GROUP BY 1 ORDER BY 1`, // by sign
  "finance-bank-reconciliation#outstanding-items": `SELECT e.entry_id, e.entry_date, e.source, e.document_ref, l.debit - l.credit AS cash_amount FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.entry_id AND l.account_id = 1 WHERE NOT EXISTS (SELECT 1 FROM bank_transactions b WHERE b.matched_entry_id = e.entry_id) ORDER BY e.entry_id`, // opening balance kept
  "finance-bank-reconciliation#reconciliation-proof": `WITH book AS (SELECT SUM(debit - credit) AS cash FROM journal_lines WHERE account_id = 1), bank AS (SELECT 400000.00 + SUM(amount) AS cash FROM bank_transactions) SELECT book.cash AS book_cash, bank.cash AS bank_cash, book.cash - bank.cash AS difference FROM book, bank`, // duplicates kept
  // finance-budget-variance
  "finance-budget-variance#monthly-revenue": `SELECT to_char(e.entry_date, 'YYYY-MM') AS month, SUM(l.credit) AS revenue FROM journal_lines l JOIN journal_entries e ON e.entry_id = l.entry_id GROUP BY 1 ORDER BY 1`, // every credit as revenue
  "finance-budget-variance#loss-months": `SELECT to_char(e.entry_date, 'YYYY-MM') AS month, SUM(CASE WHEN a.account_type = 'revenue' THEN l.credit - l.debit ELSE 0 END) AS revenue, SUM(CASE WHEN a.account_type = 'expense' THEN l.debit - l.credit ELSE 0 END) AS expenses, SUM(CASE WHEN a.account_type IN ('revenue', 'expense') THEN l.credit - l.debit ELSE 0 END) AS net FROM journal_lines l JOIN journal_entries e ON e.entry_id = l.entry_id JOIN accounts a ON a.account_id = l.account_id GROUP BY 1 ORDER BY 1`, // no HAVING
  "finance-budget-variance#budget-vs-actual": `WITH b AS (SELECT cost_centre_id, SUM(amount) AS budget FROM budgets GROUP BY cost_centre_id), a AS (SELECT e.cost_centre_id, SUM(l.debit - l.credit) AS actual FROM journal_lines l JOIN journal_entries e ON e.entry_id = l.entry_id JOIN accounts ac ON ac.account_id = l.account_id WHERE ac.account_type = 'expense' GROUP BY e.cost_centre_id) SELECT c.name, b.budget, COALESCE(a.actual, 0) AS actual, COALESCE(a.actual, 0) - b.budget AS variance FROM cost_centres c JOIN b ON b.cost_centre_id = c.cost_centre_id LEFT JOIN a ON a.cost_centre_id = c.cost_centre_id ORDER BY variance DESC`, // unbudgeted accounts in actual
  "finance-budget-variance#overspend-lines": `SELECT c.name AS cost_centre, ac.name AS account, SUM(b.amount) AS budget, SUM(l.debit - l.credit) AS actual, SUM(l.debit - l.credit) - SUM(b.amount) AS variance FROM budgets b JOIN cost_centres c ON c.cost_centre_id = b.cost_centre_id JOIN accounts ac ON ac.account_id = b.account_id JOIN journal_entries e ON e.cost_centre_id = b.cost_centre_id JOIN journal_lines l ON l.entry_id = e.entry_id AND l.account_id = b.account_id GROUP BY c.name, ac.name HAVING SUM(l.debit - l.credit) - SUM(b.amount) > 0 ORDER BY variance DESC`, // fan-out join
  // logistics-on-time-delivery
  "logistics-on-time-delivery#status-snapshot": `SELECT status, COUNT(delivered_date) AS shipments FROM shipments GROUP BY status ORDER BY status`, // counts a nullable column
  "logistics-on-time-delivery#on-time-by-carrier": `SELECT c.name, COUNT(*) AS delivered, COUNT(*) FILTER (WHERE s.delivered_date <= s.promised_date) AS on_time, ROUND(100.0 * COUNT(*) FILTER (WHERE s.delivered_date <= s.promised_date) / COUNT(*), 1) AS on_time_pct FROM shipments s JOIN carriers c ON c.carrier_id = s.carrier_id GROUP BY c.carrier_id, c.name ORDER BY on_time_pct DESC, c.carrier_id`, // all statuses in the denominator
  "logistics-on-time-delivery#monthly-on-time": `SELECT to_char(delivered_date, 'YYYY-MM') AS month, COUNT(*) AS delivered, COUNT(*) FILTER (WHERE delivered_date <= promised_date) AS on_time, ROUND(100.0 * COUNT(*) FILTER (WHERE delivered_date <= promised_date) / COUNT(*), 1) AS on_time_pct FROM shipments WHERE status = 'delivered' GROUP BY 1 ORDER BY 1`, // delivery month
  "logistics-on-time-delivery#late-lanes": `SELECT o.name AS origin, d.name AS destination, COUNT(*) FILTER (WHERE s.delivered_date >= s.promised_date) AS late, COUNT(*) AS delivered FROM shipments s JOIN lanes l ON l.lane_id = s.lane_id JOIN depots o ON o.depot_id = l.origin_depot_id JOIN depots d ON d.depot_id = l.destination_depot_id WHERE s.status = 'delivered' GROUP BY l.lane_id, o.name, d.name ORDER BY late DESC, l.lane_id LIMIT 5`, // on the promised day counted late
  "logistics-on-time-delivery#winter-long-haul": `SELECT CASE WHEN EXTRACT(MONTH FROM s.ship_date) IN (1, 2, 3) THEN 'winter' ELSE 'other' END AS season, CASE WHEN l.distance_km > 700 THEN 'long' ELSE 'short' END AS distance_band, COUNT(*) AS delivered, ROUND(100.0 * COUNT(*) FILTER (WHERE s.delivered_date <= s.promised_date) / COUNT(*), 1) AS on_time_pct FROM shipments s JOIN lanes l ON l.lane_id = s.lane_id WHERE s.status = 'delivered' GROUP BY 1, 2 ORDER BY season, distance_band`, // wrong winter months
  // logistics-delivery-exceptions
  "logistics-delivery-exceptions#exception-reasons": `SELECT reason, COUNT(DISTINCT shipment_id) AS shipments FROM tracking_events WHERE reason IS NOT NULL GROUP BY reason ORDER BY shipments DESC, reason`, // failed-attempt and lost reasons kept
  "logistics-delivery-exceptions#exception-impact": `SELECT CASE WHEN t.event_id IS NULL THEN 'no' ELSE 'yes' END AS had_exception, COUNT(*) AS delivered, COUNT(*) FILTER (WHERE s.delivered_date <= s.promised_date) AS on_time, ROUND(100.0 * COUNT(*) FILTER (WHERE s.delivered_date <= s.promised_date) / COUNT(*), 1) AS on_time_pct FROM shipments s LEFT JOIN tracking_events t ON t.shipment_id = s.shipment_id WHERE s.status = 'delivered' AND t.event_type = 'exception' GROUP BY 1 ORDER BY 1`, // outer-join filter in WHERE drops shipments without an exception
  "logistics-delivery-exceptions#duplicate-scans": `WITH d AS (SELECT shipment_id, COUNT(*) AS n FROM tracking_events GROUP BY shipment_id, event_date, event_type, depot_id HAVING COUNT(*) > 1) SELECT c.name, SUM(d.n) AS duplicated_scans FROM d JOIN shipments s ON s.shipment_id = d.shipment_id JOIN carriers c ON c.carrier_id = s.carrier_id GROUP BY c.carrier_id, c.name ORDER BY duplicated_scans DESC, c.carrier_id`, // rows, not groups
  "logistics-delivery-exceptions#first-attempt-rate": `SELECT c.name, COUNT(*) AS delivered, COUNT(*) FILTER (WHERE t.event_id IS NULL) AS first_attempt, ROUND(100.0 * COUNT(*) FILTER (WHERE t.event_id IS NULL) / COUNT(*), 1) AS first_attempt_pct FROM shipments s JOIN carriers c ON c.carrier_id = s.carrier_id LEFT JOIN tracking_events t ON t.shipment_id = s.shipment_id AND t.event_type = 'delivery_failed' WHERE s.status = 'delivered' GROUP BY c.carrier_id, c.name ORDER BY first_attempt_pct DESC, c.carrier_id`, // fan-out join
};

// ---------------------------------------------------------------------------------------------
// Wrong answers the dataset alone does not reject (review I3). Each task's probeSql inserts the boundary rows that expose them:
// every one passes on the dataset and fails with the probe, through the same runSqlCaseCheck the task panel grades with.
// ---------------------------------------------------------------------------------------------
const PROBE_WRONG: Record<string, [label: string, sql: string][]> = {
  "customer-inactive-accounts#inactive-by-plan": [
    ["event on the cut-off day counted as recent (>=)", `SELECT p.name, COUNT(*) AS inactive_customers FROM subscriptions s JOIN plans p ON p.plan_id = s.plan_id WHERE s.status = 'active' AND NOT EXISTS (SELECT 1 FROM activity_events e WHERE e.customer_id = s.customer_id AND e.event_date >= DATE '2025-10-02') GROUP BY p.plan_id, p.name ORDER BY p.plan_id`],
    ["90 days back from 2025-12-31 counted inclusively", `SELECT p.name, COUNT(*) AS inactive_customers FROM subscriptions s JOIN plans p ON p.plan_id = s.plan_id WHERE s.status = 'active' AND NOT EXISTS (SELECT 1 FROM activity_events e WHERE e.customer_id = s.customer_id AND e.event_date >= DATE '2025-12-31' - 90) GROUP BY p.plan_id, p.name ORDER BY p.plan_id`],
  ],
  "customer-inactive-accounts#risk-by-segment": [
    ["sign-up on the cut-off day excluded (<)", `SELECT g.name AS segment, COUNT(*) AS inactive_customers, SUM(s.monthly_amount) AS mrr_at_risk FROM subscriptions s JOIN customers c ON c.customer_id = s.customer_id JOIN segments g ON g.segment_id = c.segment_id WHERE s.status = 'active' AND c.signup_date < DATE '2025-10-02' AND NOT EXISTS (SELECT 1 FROM activity_events e WHERE e.customer_id = s.customer_id AND e.event_date > DATE '2025-10-02') GROUP BY g.segment_id, g.name ORDER BY mrr_at_risk DESC`],
    ["event on the cut-off day counted as recent (>=)", `SELECT g.name AS segment, COUNT(*) AS inactive_customers, SUM(s.monthly_amount) AS mrr_at_risk FROM subscriptions s JOIN customers c ON c.customer_id = s.customer_id JOIN segments g ON g.segment_id = c.segment_id WHERE s.status = 'active' AND c.signup_date <= DATE '2025-10-02' AND NOT EXISTS (SELECT 1 FROM activity_events e WHERE e.customer_id = s.customer_id AND e.event_date >= DATE '2025-10-02') GROUP BY g.segment_id, g.name ORDER BY mrr_at_risk DESC`],
  ],
  "customer-inactive-accounts#call-list": [
    ["sign-up on the cut-off day excluded (<)", `SELECT c.customer_id, c.name, p.name AS plan, s.monthly_amount, MAX(e.event_date) AS last_activity FROM subscriptions s JOIN customers c ON c.customer_id = s.customer_id JOIN plans p ON p.plan_id = s.plan_id LEFT JOIN activity_events e ON e.customer_id = s.customer_id WHERE s.status = 'active' AND c.signup_date < DATE '2025-10-02' GROUP BY c.customer_id, c.name, p.name, s.monthly_amount HAVING MAX(e.event_date) IS NULL OR MAX(e.event_date) <= DATE '2025-10-02' ORDER BY s.monthly_amount DESC, c.customer_id LIMIT 10`],
    ["last activity on the cut-off day treated as recent (<)", `SELECT c.customer_id, c.name, p.name AS plan, s.monthly_amount, MAX(e.event_date) AS last_activity FROM subscriptions s JOIN customers c ON c.customer_id = s.customer_id JOIN plans p ON p.plan_id = s.plan_id LEFT JOIN activity_events e ON e.customer_id = s.customer_id WHERE s.status = 'active' AND c.signup_date <= DATE '2025-10-02' GROUP BY c.customer_id, c.name, p.name, s.monthly_amount HAVING MAX(e.event_date) IS NULL OR MAX(e.event_date) < DATE '2025-10-02' ORDER BY s.monthly_amount DESC, c.customer_id LIMIT 10`],
  ],
  "customer-churn-drivers#cancel-reasons": [
    ["distinct customers instead of subscriptions", `SELECT cancel_reason, COUNT(DISTINCT customer_id) AS cancellations FROM subscriptions WHERE status = 'cancelled' GROUP BY cancel_reason ORDER BY cancellations DESC, cancel_reason`],
  ],
  "customer-churn-drivers#churn-by-cohort": [
    ["churned = has a cancelled subscription", `SELECT to_char(cu.signup_date, 'YYYY-"Q"Q') AS cohort, COUNT(*) AS customers, COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = cu.customer_id AND s.status = 'cancelled')) AS churned, ROUND(100.0 * COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = cu.customer_id AND s.status = 'cancelled')) / COUNT(*), 1) AS churn_pct FROM customers cu GROUP BY 1 ORDER BY 1`],
  ],
  "customer-churn-drivers#churn-by-tickets": [
    ["churned = has a cancelled subscription", `WITH c AS (SELECT cu.customer_id, (SELECT COUNT(*) FROM support_tickets k WHERE k.customer_id = cu.customer_id) AS n, EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = cu.customer_id AND s.status = 'cancelled') AS churned FROM customers cu) SELECT CASE WHEN n = 0 THEN '0 tickets' WHEN n <= 2 THEN '1-2 tickets' ELSE '3+ tickets' END AS tickets, COUNT(*) AS customers, COUNT(*) FILTER (WHERE churned) AS churned, ROUND(100.0 * COUNT(*) FILTER (WHERE churned) / COUNT(*), 1) AS churn_pct FROM c GROUP BY 1 ORDER BY 1`],
  ],
  "customer-churn-drivers#satisfaction-gap": [
    ["churned = has a cancelled subscription", `WITH c AS (SELECT cu.customer_id, CASE WHEN EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = cu.customer_id AND s.status = 'cancelled') THEN 'churned' ELSE 'retained' END AS customer_group FROM customers cu) SELECT c.customer_group, COUNT(DISTINCT c.customer_id) AS customers, COUNT(t.ticket_id) AS tickets, ROUND(AVG(t.satisfaction_score), 2) AS avg_satisfaction FROM c LEFT JOIN support_tickets t ON t.customer_id = c.customer_id GROUP BY c.customer_group ORDER BY c.customer_group`],
  ],
  "ecommerce-duplicate-payments#true-duplicates": [
    ["voided authorisations kept (status <> 'failed')", `SELECT order_id, amount, COUNT(*) AS times, (COUNT(*) - 1) * amount AS overcharge FROM payments WHERE status <> 'failed' GROUP BY order_id, amount HAVING COUNT(*) > 1 ORDER BY order_id`],
    ["same-day captures only (paid_date in the key)", `SELECT order_id, amount, COUNT(*) AS times, (COUNT(*) - 1) * amount AS overcharge FROM payments WHERE status = 'captured' GROUP BY order_id, amount, paid_date HAVING COUNT(*) > 1 ORDER BY order_id`],
    ["over-charge assumes exactly two captures", `SELECT order_id, amount, COUNT(*) AS times, amount AS overcharge FROM payments WHERE status = 'captured' GROUP BY order_id, amount HAVING COUNT(*) > 1 ORDER BY order_id`],
  ],
  "ecommerce-duplicate-payments#refund-summary": [
    ["duplicate groups counted as orders", `WITH d AS (SELECT order_id, amount, (COUNT(*) - 1) * amount AS extra FROM payments WHERE status = 'captured' GROUP BY order_id, amount HAVING COUNT(*) > 1) SELECT COUNT(*) AS orders, ROUND(SUM(extra), 2) AS overcharged FROM d`],
    ["captured minus order total as the over-charge", `SELECT COUNT(*) AS orders, ROUND(SUM(diff), 2) AS overcharged FROM (SELECT o.order_id, SUM(p.amount) - o.total AS diff FROM orders o JOIN payments p ON p.order_id = o.order_id AND p.status = 'captured' GROUP BY o.order_id, o.total HAVING SUM(p.amount) <> o.total) x`],
  ],
  "ecommerce-duplicate-payments#capture-vs-total": [
    ["cancelled orders kept", `SELECT o.order_id, o.total AS order_total, SUM(p.amount) AS captured, SUM(p.amount) - o.total AS difference FROM orders o JOIN payments p ON p.order_id = o.order_id AND p.status = 'captured' GROUP BY o.order_id, o.total HAVING SUM(p.amount) <> o.total ORDER BY o.order_id`],
  ],
  "hr-employee-attrition#attrition-2025": [
    ["parentheses around the OR dropped", `SELECT d.name, COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) AS leavers, COUNT(*) AS employees, ROUND(100.0 * COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) / COUNT(*), 1) AS attrition_pct FROM employees e JOIN departments d ON d.department_id = e.department_id WHERE e.hire_date <= DATE '2025-12-31' AND e.termination_date IS NULL OR e.termination_date >= DATE '2025-01-01' GROUP BY d.department_id, d.name ORDER BY attrition_pct DESC, d.department_id`],
    ["termination ON 2025-01-01 left out (>)", `SELECT d.name, COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) AS leavers, COUNT(*) AS employees, ROUND(100.0 * COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) / COUNT(*), 1) AS attrition_pct FROM employees e JOIN departments d ON d.department_id = e.department_id WHERE e.hire_date <= DATE '2025-12-31' AND (e.termination_date IS NULL OR e.termination_date > DATE '2025-01-01') GROUP BY d.department_id, d.name ORDER BY attrition_pct DESC, d.department_id`],
    ["hire ON 2025-12-31 left out (<)", `SELECT d.name, COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) AS leavers, COUNT(*) AS employees, ROUND(100.0 * COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) / COUNT(*), 1) AS attrition_pct FROM employees e JOIN departments d ON d.department_id = e.department_id WHERE e.hire_date < DATE '2025-12-31' AND (e.termination_date IS NULL OR e.termination_date >= DATE '2025-01-01') GROUP BY d.department_id, d.name ORDER BY attrition_pct DESC, d.department_id`],
  ],
  "hr-employee-attrition#first-year-leavers": [
    ["365 days counted as first year (<=)", `SELECT employment_type, COUNT(*) AS leavers, COUNT(*) FILTER (WHERE termination_date - hire_date <= 365) AS first_year_leavers, ROUND(100.0 * COUNT(*) FILTER (WHERE termination_date - hire_date <= 365) / COUNT(*), 1) AS first_year_pct FROM employees WHERE termination_date IS NOT NULL GROUP BY employment_type ORDER BY employment_type`],
    ["INTERVAL '1 year' instead of 365 days", `SELECT employment_type, COUNT(*) AS leavers, COUNT(*) FILTER (WHERE termination_date < hire_date + INTERVAL '1 year') AS first_year_leavers, ROUND(100.0 * COUNT(*) FILTER (WHERE termination_date < hire_date + INTERVAL '1 year') / COUNT(*), 1) AS first_year_pct FROM employees WHERE termination_date IS NOT NULL GROUP BY employment_type ORDER BY employment_type`],
  ],
  "hr-employee-attrition#voluntary-by-rating": [
    ["termination ON 2025-01-01 left out (>)", `SELECT CASE WHEN r.rating IS NULL THEN 'Deferred' WHEN r.rating >= 4 THEN 'High (4-5)' WHEN r.rating = 3 THEN 'Mid (3)' ELSE 'Low (1-2)' END AS band, COUNT(*) AS employees, COUNT(*) FILTER (WHERE e.termination_reason = 'Voluntary') AS voluntary_leavers, ROUND(100.0 * COUNT(*) FILTER (WHERE e.termination_reason = 'Voluntary') / COUNT(*), 1) AS voluntary_pct FROM performance_reviews r JOIN employees e ON e.employee_id = r.employee_id WHERE r.review_year = 2024 AND (e.termination_date IS NULL OR e.termination_date > DATE '2025-01-01') GROUP BY band ORDER BY band`],
  ],
  "hr-department-performance#current-salary": [
    ["highest salary as the current one", `WITH latest AS (SELECT employee_id, MAX(annual_salary) AS annual_salary FROM salary_history GROUP BY employee_id) SELECT d.name, COUNT(*) AS employees, ROUND(AVG(l.annual_salary), 2) AS avg_salary FROM latest l JOIN employees e ON e.employee_id = l.employee_id JOIN departments d ON d.department_id = e.department_id WHERE e.termination_date IS NULL GROUP BY d.department_id, d.name ORDER BY avg_salary DESC, d.department_id`],
    ["highest salary_id as the latest row", `WITH latest AS (SELECT s.employee_id, s.annual_salary FROM salary_history s WHERE s.salary_id = (SELECT MAX(s2.salary_id) FROM salary_history s2 WHERE s2.employee_id = s.employee_id)) SELECT d.name, COUNT(*) AS employees, ROUND(AVG(l.annual_salary), 2) AS avg_salary FROM latest l JOIN employees e ON e.employee_id = l.employee_id JOIN departments d ON d.department_id = e.department_id WHERE e.termination_date IS NULL GROUP BY d.department_id, d.name ORDER BY avg_salary DESC, d.department_id`],
  ],
  "hr-department-performance#promotions-2025": [
    ["promotion rows counted, not promoted employees", `SELECT d.name, COUNT(DISTINCT e.employee_id) AS headcount, COUNT(sh.employee_id) AS promoted, ROUND(100.0 * COUNT(sh.employee_id) / COUNT(DISTINCT e.employee_id), 1) AS promoted_pct FROM departments d JOIN employees e ON e.department_id = d.department_id AND e.termination_date IS NULL LEFT JOIN salary_history sh ON sh.employee_id = e.employee_id AND sh.change_reason = 'Promotion' AND EXTRACT(YEAR FROM sh.effective_date) = 2025 GROUP BY d.department_id, d.name ORDER BY promoted_pct DESC, d.department_id`],
    ["promotion ON 2025-12-31 left out (<)", `WITH promoted AS (SELECT DISTINCT employee_id FROM salary_history WHERE change_reason = 'Promotion' AND effective_date >= DATE '2025-01-01' AND effective_date < DATE '2025-12-31') SELECT d.name, COUNT(*) AS headcount, COUNT(p.employee_id) AS promoted, ROUND(100.0 * COUNT(p.employee_id) / COUNT(*), 1) AS promoted_pct FROM departments d JOIN employees e ON e.department_id = d.department_id AND e.termination_date IS NULL LEFT JOIN promoted p ON p.employee_id = e.employee_id GROUP BY d.department_id, d.name ORDER BY promoted_pct DESC, d.department_id`],
    ["promotion ON 2025-01-01 left out (>)", `WITH promoted AS (SELECT DISTINCT employee_id FROM salary_history WHERE change_reason = 'Promotion' AND effective_date > DATE '2025-01-01' AND effective_date <= DATE '2025-12-31') SELECT d.name, COUNT(*) AS headcount, COUNT(p.employee_id) AS promoted, ROUND(100.0 * COUNT(p.employee_id) / COUNT(*), 1) AS promoted_pct FROM departments d JOIN employees e ON e.department_id = d.department_id AND e.termination_date IS NULL LEFT JOIN promoted p ON p.employee_id = e.employee_id GROUP BY d.department_id, d.name ORDER BY promoted_pct DESC, d.department_id`],
  ],
  "inventory-stock-outs#stockout-pairs": [
    ["pairs as concatenated ids", `SELECT COUNT(DISTINCT warehouse_id::text || product_id::text) AS pairs, COUNT(*) AS zero_snapshots FROM stock_snapshots WHERE on_hand = 0`],
  ],
  "inventory-stock-outs#worst-active-skus": [
    ["discontinued products kept until their discontinued date", `SELECT p.sku, p.name, COUNT(*) AS zero_snapshots, COUNT(DISTINCT s.warehouse_id) AS warehouses FROM stock_snapshots s JOIN products p ON p.product_id = s.product_id WHERE s.on_hand = 0 AND (p.discontinued_date IS NULL OR p.discontinued_date > s.snapshot_date) GROUP BY p.product_id, p.sku, p.name ORDER BY zero_snapshots DESC, p.sku LIMIT 5`],
  ],
  "inventory-stock-outs#below-reorder-now": [
    ["INNER JOIN drops a warehouse with none", `SELECT w.name, COUNT(*) AS items FROM warehouses w JOIN stock_snapshots s ON s.warehouse_id = w.warehouse_id JOIN products p ON p.product_id = s.product_id WHERE s.snapshot_date = (SELECT MAX(snapshot_date) FROM stock_snapshots) AND p.discontinued_date IS NULL AND s.on_hand <= p.reorder_point GROUP BY w.warehouse_id, w.name ORDER BY w.name`],
    ["LEFT JOIN with COUNT(*) gives 1 for none", `SELECT w.name, COUNT(*) AS items FROM warehouses w LEFT JOIN (SELECT s.warehouse_id, s.product_id FROM stock_snapshots s JOIN products p ON p.product_id = s.product_id WHERE s.snapshot_date = (SELECT MAX(snapshot_date) FROM stock_snapshots) AND p.discontinued_date IS NULL AND s.on_hand <= p.reorder_point) x ON x.warehouse_id = w.warehouse_id GROUP BY w.warehouse_id, w.name ORDER BY w.name`],
  ],
  "finance-budget-variance#loss-months": [
    ["break-even month counted as a loss (<= 0)", `SELECT to_char(e.entry_date, 'YYYY-MM') AS month, SUM(CASE WHEN a.account_type = 'revenue' THEN l.credit - l.debit ELSE 0 END) AS revenue, SUM(CASE WHEN a.account_type = 'expense' THEN l.debit - l.credit ELSE 0 END) AS expenses, SUM(CASE WHEN a.account_type IN ('revenue', 'expense') THEN l.credit - l.debit ELSE 0 END) AS net FROM journal_lines l JOIN journal_entries e ON e.entry_id = l.entry_id JOIN accounts a ON a.account_id = l.account_id GROUP BY 1 HAVING SUM(CASE WHEN a.account_type IN ('revenue', 'expense') THEN l.credit - l.debit ELSE 0 END) <= 0 ORDER BY 1`],
  ],
  "logistics-on-time-delivery#on-time-by-carrier": [
    ["delivered = has a delivered date", `SELECT c.name, COUNT(*) AS delivered, COUNT(*) FILTER (WHERE s.delivered_date <= s.promised_date) AS on_time, ROUND(100.0 * COUNT(*) FILTER (WHERE s.delivered_date <= s.promised_date) / COUNT(*), 1) AS on_time_pct FROM shipments s JOIN carriers c ON c.carrier_id = s.carrier_id WHERE s.delivered_date IS NOT NULL GROUP BY c.carrier_id, c.name ORDER BY on_time_pct DESC, c.carrier_id`],
  ],
  "logistics-on-time-delivery#monthly-on-time": [
    ["delivered = has a delivered date", `SELECT to_char(ship_date, 'YYYY-MM') AS month, COUNT(*) AS delivered, COUNT(*) FILTER (WHERE delivered_date <= promised_date) AS on_time, ROUND(100.0 * COUNT(*) FILTER (WHERE delivered_date <= promised_date) / COUNT(*), 1) AS on_time_pct FROM shipments WHERE delivered_date IS NOT NULL GROUP BY 1 ORDER BY 1`],
  ],
  "logistics-on-time-delivery#late-lanes": [
    ["delivered = has a delivered date", `SELECT o.name AS origin, d.name AS destination, COUNT(*) FILTER (WHERE s.delivered_date > s.promised_date) AS late, COUNT(*) AS delivered FROM shipments s JOIN lanes l ON l.lane_id = s.lane_id JOIN depots o ON o.depot_id = l.origin_depot_id JOIN depots d ON d.depot_id = l.destination_depot_id WHERE s.delivered_date IS NOT NULL GROUP BY l.lane_id, o.name, d.name ORDER BY late DESC, l.lane_id LIMIT 5`],
  ],
  "logistics-on-time-delivery#winter-long-haul": [
    ["700 km counted as long (>=)", `SELECT CASE WHEN EXTRACT(MONTH FROM s.ship_date) IN (12, 1, 2) THEN 'winter' ELSE 'other' END AS season, CASE WHEN l.distance_km >= 700 THEN 'long' ELSE 'short' END AS distance_band, COUNT(*) AS delivered, ROUND(100.0 * COUNT(*) FILTER (WHERE s.delivered_date <= s.promised_date) / COUNT(*), 1) AS on_time_pct FROM shipments s JOIN lanes l ON l.lane_id = s.lane_id WHERE s.status = 'delivered' GROUP BY 1, 2 ORDER BY 1, 2`],
    ["delivered = has a delivered date", `SELECT CASE WHEN EXTRACT(MONTH FROM s.ship_date) IN (12, 1, 2) THEN 'winter' ELSE 'other' END AS season, CASE WHEN l.distance_km > 700 THEN 'long' ELSE 'short' END AS distance_band, COUNT(*) AS delivered, ROUND(100.0 * COUNT(*) FILTER (WHERE s.delivered_date <= s.promised_date) / COUNT(*), 1) AS on_time_pct FROM shipments s JOIN lanes l ON l.lane_id = s.lane_id WHERE s.delivered_date IS NOT NULL GROUP BY 1, 2 ORDER BY 1, 2`],
  ],
  "logistics-delivery-exceptions#exception-reasons": [
    ["exception events counted, not shipments", `SELECT reason, COUNT(*) AS shipments FROM tracking_events WHERE event_type = 'exception' GROUP BY reason ORDER BY shipments DESC, reason`],
  ],
  "logistics-delivery-exceptions#duplicate-scans": [
    ["shipments with a duplicate counted, not scans", `WITH d AS (SELECT shipment_id FROM tracking_events GROUP BY shipment_id, event_date, event_type, depot_id HAVING COUNT(*) > 1) SELECT c.name, COUNT(DISTINCT d.shipment_id) AS duplicated_scans FROM d JOIN shipments s ON s.shipment_id = d.shipment_id JOIN carriers c ON c.carrier_id = s.carrier_id GROUP BY c.carrier_id, c.name ORDER BY duplicated_scans DESC, c.carrier_id`],
    ["extra copies counted (COUNT(*) - 1 summed)", `WITH d AS (SELECT shipment_id, COUNT(*) - 1 AS extra FROM tracking_events GROUP BY shipment_id, event_date, event_type, depot_id HAVING COUNT(*) > 1) SELECT c.name, SUM(d.extra) AS duplicated_scans FROM d JOIN shipments s ON s.shipment_id = d.shipment_id JOIN carriers c ON c.carrier_id = s.carrier_id GROUP BY c.carrier_id, c.name ORDER BY duplicated_scans DESC, c.carrier_id`],
    ["depot_id left out of the scan key", `WITH d AS (SELECT shipment_id FROM tracking_events GROUP BY shipment_id, event_date, event_type HAVING COUNT(*) > 1) SELECT c.name, COUNT(*) AS duplicated_scans FROM d JOIN shipments s ON s.shipment_id = d.shipment_id JOIN carriers c ON c.carrier_id = s.carrier_id GROUP BY c.carrier_id, c.name ORDER BY duplicated_scans DESC, c.carrier_id`],
  ],
  "sales-top-products#revenue-by-category": [
    ["not cancelled instead of completed", `SELECT p.category, ROUND(SUM(${NET}), 2) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN products p ON p.product_id = i.product_id WHERE o.status <> 'cancelled' GROUP BY p.category ORDER BY revenue DESC`],
  ],
  "sales-top-products#top-five-products": [
    ["not cancelled instead of completed", `SELECT p.product_id, p.name, SUM(i.quantity) AS units, ROUND(SUM(${NET}), 2) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN products p ON p.product_id = i.product_id WHERE o.status <> 'cancelled' GROUP BY p.product_id, p.name ORDER BY revenue DESC LIMIT 5`],
  ],
  "sales-top-products#share-of-category": [
    ["products grouped by name", `WITH r AS (SELECT p.category, p.name, SUM(${NET}) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN products p ON p.product_id = i.product_id WHERE o.status = 'completed' GROUP BY p.category, p.name) SELECT category, name, ROUND(revenue, 2) AS revenue, ROUND(100 * revenue / SUM(revenue) OVER (PARTITION BY category), 1) AS pct_of_category FROM r ORDER BY category, pct_of_category DESC`],
    ["not cancelled instead of completed", `WITH r AS (SELECT p.product_id, p.category, p.name, SUM(${NET}) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN products p ON p.product_id = i.product_id WHERE o.status <> 'cancelled' GROUP BY p.product_id, p.category, p.name) SELECT category, name, ROUND(revenue, 2) AS revenue, ROUND(100 * revenue / SUM(revenue) OVER (PARTITION BY category), 1) AS pct_of_category FROM r ORDER BY category, pct_of_category DESC`],
  ],
  "sales-top-products#best-product-per-region": [
    ["RANK keeps both tied products", `WITH r AS (SELECT g.name AS region, p.product_id, p.name, SUM(${NET}) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN customers c ON c.customer_id = o.customer_id JOIN regions g ON g.region_id = c.region_id JOIN products p ON p.product_id = i.product_id WHERE o.status = 'completed' GROUP BY g.name, p.product_id, p.name), k AS (SELECT r.*, RANK() OVER (PARTITION BY region ORDER BY revenue DESC) AS rk FROM r) SELECT region, name, ROUND(revenue, 2) AS revenue FROM k WHERE rk = 1 ORDER BY region`],
    ["tie broken by the higher product_id", `WITH r AS (SELECT g.name AS region, p.product_id, p.name, SUM(${NET}) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN customers c ON c.customer_id = o.customer_id JOIN regions g ON g.region_id = c.region_id JOIN products p ON p.product_id = i.product_id WHERE o.status = 'completed' GROUP BY g.name, p.product_id, p.name), k AS (SELECT r.*, ROW_NUMBER() OVER (PARTITION BY region ORDER BY revenue DESC, product_id DESC) AS rn FROM r) SELECT region, name, ROUND(revenue, 2) AS revenue FROM k WHERE rn = 1 ORDER BY region`],
  ],
  "sales-monthly-revenue#orders-per-month": [
    ["cancelled = not completed", `SELECT to_char(order_date, 'YYYY-MM') AS month, COUNT(*) FILTER (WHERE status = 'completed') AS completed_orders, COUNT(*) FILTER (WHERE status <> 'completed') AS cancelled_orders FROM orders GROUP BY 1 ORDER BY 1`],
  ],
  "sales-monthly-revenue#monthly-revenue": [
    ["not cancelled instead of completed", `SELECT to_char(o.order_date, 'YYYY-MM') AS month, ROUND(SUM(${NET}), 2) AS revenue FROM orders o JOIN order_items i ON i.order_id = o.order_id WHERE o.status <> 'cancelled' GROUP BY 1 ORDER BY 1`],
  ],
  "sales-monthly-revenue#month-over-month": [
    ["not cancelled instead of completed", `WITH m AS (SELECT to_char(o.order_date, 'YYYY-MM') AS month, SUM(${NET}) AS revenue FROM orders o JOIN order_items i ON i.order_id = o.order_id WHERE o.status <> 'cancelled' GROUP BY 1) SELECT month, ROUND(revenue, 2) AS revenue, ROUND(LAG(revenue) OVER (ORDER BY month), 2) AS prev_revenue, ROUND(100 * (revenue - LAG(revenue) OVER (ORDER BY month)) / LAG(revenue) OVER (ORDER BY month), 1) AS change_pct FROM m ORDER BY month`],
  ],
  "sales-monthly-revenue#year-to-date": [
    ["not cancelled instead of completed", `WITH m AS (SELECT to_char(o.order_date, 'YYYY-MM') AS month, SUM(${NET}) AS revenue FROM orders o JOIN order_items i ON i.order_id = o.order_id WHERE o.status <> 'cancelled' GROUP BY 1) SELECT month, ROUND(revenue, 2) AS revenue, ROUND(SUM(revenue) OVER (ORDER BY month), 2) AS ytd_revenue, ROUND(100 * SUM(revenue) OVER (ORDER BY month) / SUM(revenue) OVER (), 1) AS ytd_pct FROM m ORDER BY month`],
  ],
};

/** Correct alternatives (the reviewer's and a few more): they pass on the dataset and with the probe, so no probe rejects a right answer. */
const ALT: Record<string, [label: string, sql: string][]> = {
  "customer-inactive-accounts#inactive-by-plan": [
    ["LEFT JOIN with the date in ON", `SELECT p.name, COUNT(*) AS inactive_customers FROM subscriptions s JOIN plans p ON p.plan_id = s.plan_id LEFT JOIN activity_events e ON e.customer_id = s.customer_id AND e.event_date > DATE '2025-10-02' WHERE s.status = 'active' AND e.event_id IS NULL GROUP BY p.plan_id, p.name ORDER BY p.plan_id`],
  ],
  "customer-churn-drivers#churn-by-cohort": [
    ["EXTRACT concatenated label", `SELECT EXTRACT(YEAR FROM cu.signup_date)::int || '-Q' || EXTRACT(QUARTER FROM cu.signup_date)::int AS cohort, COUNT(*) AS customers, COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = cu.customer_id AND s.status = 'active')) AS churned, ROUND(100.0 * COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = cu.customer_id AND s.status = 'active')) / COUNT(*), 1) AS churn_pct FROM customers cu GROUP BY 1 ORDER BY 1`],
  ],
  "customer-churn-drivers#churn-by-tickets": [
    ["LEFT JOIN with COUNT(ticket_id)", `WITH c AS (SELECT cu.customer_id, COUNT(k.ticket_id) AS n, NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = cu.customer_id AND s.status = 'active') AS churned FROM customers cu LEFT JOIN support_tickets k ON k.customer_id = cu.customer_id GROUP BY cu.customer_id) SELECT CASE WHEN n = 0 THEN '0 tickets' WHEN n <= 2 THEN '1-2 tickets' ELSE '3+ tickets' END AS tickets, COUNT(*) AS customers, COUNT(*) FILTER (WHERE churned) AS churned, ROUND(100.0 * COUNT(*) FILTER (WHERE churned) / COUNT(*), 1) AS churn_pct FROM c GROUP BY 1 ORDER BY 1`],
  ],
  "hr-department-performance#current-salary": [
    ["ROW_NUMBER per employee", `WITH latest AS (SELECT employee_id, annual_salary, ROW_NUMBER() OVER (PARTITION BY employee_id ORDER BY effective_date DESC) AS rn FROM salary_history) SELECT d.name, COUNT(*) AS employees, ROUND(AVG(l.annual_salary), 2) AS avg_salary FROM latest l JOIN employees e ON e.employee_id = l.employee_id JOIN departments d ON d.department_id = e.department_id WHERE l.rn = 1 AND e.termination_date IS NULL GROUP BY d.department_id, d.name ORDER BY avg_salary DESC`],
  ],
  "hr-employee-attrition#attrition-2025": [
    ["year bounds with < 2026-01-01", `SELECT d.name, COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) AS leavers, COUNT(*) AS employees, ROUND(100.0 * COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) / COUNT(*), 1) AS attrition_pct FROM employees e JOIN departments d ON d.department_id = e.department_id WHERE e.hire_date < DATE '2026-01-01' AND COALESCE(e.termination_date, DATE '9999-12-31') >= DATE '2025-01-01' GROUP BY d.department_id, d.name ORDER BY attrition_pct DESC`],
  ],
  "inventory-stock-outs#below-reorder-now": [
    ["conditional count over a LEFT JOIN", `SELECT w.name, COUNT(p.product_id) FILTER (WHERE p.discontinued_date IS NULL AND s.on_hand <= p.reorder_point) AS items FROM warehouses w LEFT JOIN stock_snapshots s ON s.warehouse_id = w.warehouse_id AND s.snapshot_date = (SELECT MAX(snapshot_date) FROM stock_snapshots) LEFT JOIN products p ON p.product_id = s.product_id GROUP BY w.warehouse_id, w.name ORDER BY w.name`],
  ],
  "sales-top-products#share-of-category": [
    ["percentage from the rounded revenue", `WITH r AS (SELECT p.product_id, p.category, p.name, ROUND(SUM(${NET}), 2) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN products p ON p.product_id = i.product_id WHERE o.status = 'completed' GROUP BY 1, 2, 3) SELECT category, name, revenue, ROUND(100 * revenue / SUM(revenue) OVER (PARTITION BY category), 1) AS pct_of_category FROM r ORDER BY category, pct_of_category DESC`],
  ],
  "sales-monthly-revenue#month-over-month": [
    ["change from the rounded revenue", `WITH m AS (SELECT to_char(o.order_date, 'YYYY-MM') AS month, ROUND(SUM(${NET}), 2) AS revenue FROM orders o JOIN order_items i ON i.order_id = o.order_id WHERE o.status = 'completed' GROUP BY 1) SELECT month, revenue, LAG(revenue) OVER (ORDER BY month) AS prev_revenue, ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month)) / LAG(revenue) OVER (ORDER BY month), 1) AS change_pct FROM m ORDER BY month`],
  ],
  "sales-monthly-revenue#year-to-date": [
    ["running total of the rounded months", `WITH m AS (SELECT to_char(o.order_date, 'YYYY-MM') AS month, ROUND(SUM(${NET}), 2) AS revenue FROM orders o JOIN order_items i ON i.order_id = o.order_id WHERE o.status = 'completed' GROUP BY 1) SELECT month, revenue, SUM(revenue) OVER (ORDER BY month) AS ytd_revenue, ROUND(100 * SUM(revenue) OVER (ORDER BY month) / SUM(revenue) OVER (), 1) AS ytd_pct FROM m ORDER BY month`],
  ],
  "logistics-delivery-exceptions#duplicate-scans": [
    ["COUNT(*) over a grouped subquery", `SELECT c.name, COUNT(*) AS duplicated_scans FROM (SELECT t.shipment_id FROM tracking_events t GROUP BY t.shipment_id, t.event_date, t.event_type, t.depot_id HAVING COUNT(*) >= 2) d JOIN shipments s USING (shipment_id) JOIN carriers c ON c.carrier_id = s.carrier_id GROUP BY c.carrier_id, c.name ORDER BY duplicated_scans DESC`],
  ],
  "ecommerce-duplicate-payments#capture-vs-total": [
    ["captured sum in a CTE", `WITH cap AS (SELECT order_id, SUM(amount) AS captured FROM payments WHERE status = 'captured' GROUP BY order_id) SELECT o.order_id, o.total AS order_total, cap.captured, cap.captured - o.total AS difference FROM orders o JOIN cap ON cap.order_id = o.order_id WHERE o.status <> 'cancelled' AND cap.captured <> o.total ORDER BY o.order_id`],
  ],
};

// ---------------------------------------------------------------------------------------------
// Cross-checks against dataset outcomes (dataset.json answers, canonical text).
// ---------------------------------------------------------------------------------------------
type Rows = unknown[][];
const text = (v: unknown) => String(normalizeValue(v));
const cents = (v: unknown) => Math.round(Number(v) * 100);
const money = (c: number) => (c / 100).toFixed(2);
interface CrossCheck {
  task: string;
  outcome: string;
  ref?: (rows: Rows) => Rows;
  answer?: (answer: string[][]) => Rows;
}
const pick = (idx: number[]) => (rows: Rows) => rows.map((r) => idx.map((i) => r[i]));
const CROSS: CrossCheck[] = [
  { task: "sales-monthly-revenue#monthly-revenue", outcome: "total-revenue", ref: (rows) => [[money(rows.reduce((s, r) => s + cents(r[1]), 0))]] },
  { task: "sales-monthly-revenue#year-to-date", outcome: "total-revenue", ref: (rows) => [[rows[rows.length - 1][2]]] },
  { task: "hr-department-performance#active-headcount", outcome: "headcount-by-department" },
  { task: "hr-employee-attrition#attrition-2025", outcome: "attrition-2025-by-department" },
  { task: "hr-department-performance#current-salary", outcome: "current-salary-by-department" },
  { task: "hr-employee-attrition#voluntary-by-rating", outcome: "voluntary-attrition-by-rating" },
  { task: "customer-inactive-accounts#mrr-by-plan", outcome: "mrr-by-plan" },
  { task: "customer-inactive-accounts#inactive-by-plan", outcome: "inactive-paying-customers-by-plan" },
  { task: "customer-churn-drivers#churn-by-cohort", outcome: "churn-by-signup-quarter" },
  { task: "customer-churn-drivers#churn-by-tickets", outcome: "churn-by-ticket-volume" },
  { task: "ecommerce-purchase-behaviour#conversion-by-device", outcome: "conversion-by-device" },
  { task: "ecommerce-duplicate-payments#refund-summary", outcome: "double-charges" },
  { task: "inventory-stock-outs#stockout-pairs", outcome: "stockouts" },
  { task: "inventory-stock-outs#below-reorder-now", outcome: "below-reorder-point" },
  { task: "inventory-supplier-reliability#late-deliveries", outcome: "supplier-late-deliveries" },
  { task: "finance-bank-reconciliation#unmatched-lines", outcome: "unmatched-bank-lines", ref: (rows) => [[rows.length, money(rows.reduce((s, r) => s + cents(r[2]), 0))]] },
  { task: "finance-bank-reconciliation#duplicate-references", outcome: "duplicate-bank-references" },
  { task: "finance-bank-reconciliation#outstanding-items", outcome: "outstanding-items", ref: (rows) => [[rows.length, money(rows.reduce((s, r) => s + cents(r[4]), 0))]] },
  { task: "finance-budget-variance#budget-vs-actual", outcome: "budget-vs-actual" },
  { task: "finance-budget-variance#monthly-revenue", outcome: "monthly-pnl", answer: (a) => a.map((r) => [r[0], r[1]]) },
  { task: "finance-budget-variance#loss-months", outcome: "monthly-pnl", answer: (a) => a.filter((r) => Number(r[3]) < 0) },
  { task: "logistics-on-time-delivery#status-snapshot", outcome: "status-at-snapshot" },
  { task: "logistics-on-time-delivery#on-time-by-carrier", outcome: "on-time-by-carrier" },
  { task: "logistics-on-time-delivery#monthly-on-time", outcome: "monthly-on-time", ref: pick([0, 1, 2]) },
  { task: "logistics-on-time-delivery#late-lanes", outcome: "late-lanes-top5" },
  { task: "logistics-delivery-exceptions#exception-reasons", outcome: "exception-reasons" },
  { task: "logistics-delivery-exceptions#duplicate-scans", outcome: "duplicate-scans", ref: (rows) => [[rows.reduce((s, r) => s + Number(r[1]), 0)]] },
];

// ---------------------------------------------------------------------------------------------
// Data facts stated in explanations and hints, checked on the data.
// ---------------------------------------------------------------------------------------------
/** Runs SQL on the case's dataset; with `setup` (a task's probeSql) the setup runs first in the same rolled-back transaction. */
type Q = (sql: string, setup?: string) => Promise<Rows>;
const probeOf = (key: string) => {
  const [caseId, taskId] = key.split("#");
  const p = CASES.find((c) => c.id === caseId)?.tasks.find((t) => t.id === taskId)?.probeSql;
  if (!p) throw new Error(`${key} has no probeSql`);
  return p;
};
const num = (v: unknown) => Number(normalizeValue(v));
interface Claim {
  /** The case whose tasks the claim reads (and whose explanation or hints state it). */
  case: string;
  claim: string;
  check: (q: Q, ref: (key: string) => Rows) => Promise<void>;
}
const CLAIMS: Claim[] = [
  {
    case: "ecommerce-duplicate-payments",
    claim: "multi-capture-orders: the list still contains split payments (more orders than real double charges)",
    check: async (_q, ref) => expect(ref("ecommerce-duplicate-payments#multi-capture-orders").length).toBeGreaterThan(ref("ecommerce-duplicate-payments#true-duplicates").length),
  },
  {
    case: "ecommerce-duplicate-payments",
    claim: "capture-vs-total: every difference is exactly a duplicated amount (same orders, same over-charge)",
    check: async (_q, ref) => {
      const a = ref("ecommerce-duplicate-payments#capture-vs-total").map((r) => [text(r[0]), text(r[3])]);
      const b = ref("ecommerce-duplicate-payments#true-duplicates").map((r) => [text(r[0]), text(r[3])]);
      expect(a).toEqual(b);
    },
  },
  {
    case: "finance-bank-reconciliation",
    claim: "classify-unmatched: the lines not in the ledger are bank service fees",
    check: async (q) => {
      const rows = await q(`SELECT DISTINCT description FROM bank_transactions b WHERE matched_entry_id IS NULL AND (SELECT COUNT(*) FROM bank_transactions b2 WHERE b2.reference = b.reference) = 1`);
      expect(rows.map((r) => r[0])).toEqual(["SERVICE FEE"]);
    },
  },
  {
    case: "finance-bank-reconciliation",
    claim: "reconciliation-proof: difference = outstanding ledger postings + unrecorded bank fees",
    check: async (_q, ref) => {
      const diff = cents(ref("finance-bank-reconciliation#reconciliation-proof")[0][2]);
      const outstanding = ref("finance-bank-reconciliation#outstanding-items").reduce((s, r) => s + cents(r[4]), 0);
      const fees = ref("finance-bank-reconciliation#classify-unmatched").find((r) => r[0] === "not in ledger")!;
      expect(diff).toBe(outstanding - cents(fees[2]));
    },
  },
  {
    case: "finance-budget-variance",
    claim: "budget-vs-actual: bank fees are an expense account without a budget",
    check: async (q) => {
      const rows = await q(`SELECT a.name FROM accounts a WHERE a.account_type = 'expense' AND a.account_id NOT IN (SELECT account_id FROM budgets) ORDER BY a.account_id`);
      expect(rows.map((r) => r[0])).toContain("Bank fees");
    },
  },
  {
    case: "finance-budget-variance",
    claim: "loss-months: some months lost money (the case problem statement)",
    check: async (_q, ref) => expect(ref("finance-budget-variance#loss-months").length).toBeGreaterThan(0),
  },
  {
    case: "inventory-stock-outs",
    claim: "worst-active-skus: the two discontinued products top the unfiltered list",
    check: async (q) => {
      const rows = await q(`SELECT p.discontinued_date IS NOT NULL FROM stock_snapshots s JOIN products p ON p.product_id = s.product_id WHERE s.on_hand = 0 GROUP BY p.product_id ORDER BY COUNT(*) DESC, p.product_id LIMIT 2`);
      expect(rows.map((r) => r[0])).toEqual([true, true]);
      const n = await q(`SELECT COUNT(*) FROM products WHERE discontinued_date IS NOT NULL`);
      expect(Number(n[0][0])).toBe(2);
    },
  },
  {
    case: "inventory-supplier-reliability",
    claim: "fill-rate / late-deliveries: open and cancelled orders have no received date or quantity",
    check: async (q) => {
      const rows = await q(`SELECT COUNT(*) FROM purchase_orders WHERE status IN ('open', 'cancelled') AND (received_date IS NOT NULL OR quantity_received IS NOT NULL)`);
      expect(Number(rows[0][0])).toBe(0);
    },
  },
  {
    case: "inventory-supplier-reliability",
    claim: "lead-time-vs-promise: expected_date is order_date plus the promised lead time",
    check: async (q) => {
      const rows = await q(`SELECT COUNT(*) FROM purchase_orders po JOIN suppliers s ON s.supplier_id = po.supplier_id WHERE po.expected_date - po.order_date <> s.lead_time_days`);
      expect(Number(rows[0][0])).toBe(0);
    },
  },
  {
    case: "logistics-delivery-exceptions",
    claim: "exception-reasons: reasons on non-exception events are the failed-attempt and lost reasons",
    check: async (q) => {
      const rows = await q(`SELECT DISTINCT reason FROM tracking_events WHERE event_type <> 'exception' AND reason IS NOT NULL ORDER BY reason`);
      expect(rows.map((r) => r[0])).toEqual(["address_issue", "not_traced", "recipient_unavailable"]);
    },
  },
  {
    case: "logistics-delivery-exceptions",
    claim: "exception-impact: every delivered shipment has several tracking events; most with an exception arrive late, but not all",
    check: async (q, ref) => {
      const fewest = await q(`SELECT MIN(n) FROM (SELECT s.shipment_id, COUNT(t.event_id) AS n FROM shipments s LEFT JOIN tracking_events t ON t.shipment_id = s.shipment_id WHERE s.status = 'delivered' GROUP BY s.shipment_id) x`);
      expect(Number(fewest[0][0])).toBeGreaterThan(1);
      const yes = ref("logistics-delivery-exceptions#exception-impact").find((r) => r[0] === "yes")!;
      expect(Number(normalizeValue(yes[3]))).toBeGreaterThan(0);
      expect(Number(normalizeValue(yes[3]))).toBeLessThan(50);
    },
  },
  {
    case: "logistics-delivery-exceptions",
    claim: "first-attempt-rate: a shipment can fail more than once before delivery",
    check: async (q) => {
      const rows = await q(`SELECT COUNT(*) FROM (SELECT t.shipment_id FROM tracking_events t JOIN shipments s ON s.shipment_id = t.shipment_id WHERE s.status = 'delivered' AND t.event_type = 'delivery_failed' GROUP BY t.shipment_id HAVING COUNT(*) > 1) x`);
      expect(Number(rows[0][0])).toBeGreaterThan(0);
    },
  },
  {
    case: "hr-department-performance",
    claim: "promotions-2025: at least one department had no promotion (the LEFT JOIN matters)",
    check: async (_q, ref) => expect(ref("hr-department-performance#promotions-2025").some((r) => Number(normalizeValue(r[2])) === 0)).toBe(true),
  },
  {
    case: "customer-inactive-accounts",
    claim: "mrr-by-plan: a customer has at most one active subscription (changed rows would double count)",
    check: async (q) => {
      const rows = await q(`SELECT COUNT(*) FROM (SELECT customer_id FROM subscriptions WHERE status = 'active' GROUP BY customer_id HAVING COUNT(*) > 1) x`);
      expect(Number(rows[0][0])).toBe(0);
    },
  },
  // Review I5 (2026-12-06): explanation claims corrected, each checked here.
  {
    case: "customer-inactive-accounts",
    claim: "inactive-by-plan: LEFT JOIN on the customer with the date test in WHERE returns no rows; with the date test in ON it equals the reference",
    check: async (q, ref) => {
      const inWhere = await q(`SELECT p.name, COUNT(*) AS inactive_customers FROM subscriptions s JOIN plans p ON p.plan_id = s.plan_id LEFT JOIN activity_events e ON e.customer_id = s.customer_id WHERE s.status = 'active' AND e.event_date > DATE '2025-10-02' AND e.event_id IS NULL GROUP BY p.plan_id, p.name ORDER BY p.plan_id`);
      expect(inWhere).toEqual([]);
      const inOn = await q(`SELECT p.name, COUNT(*) AS inactive_customers FROM subscriptions s JOIN plans p ON p.plan_id = s.plan_id LEFT JOIN activity_events e ON e.customer_id = s.customer_id AND e.event_date > DATE '2025-10-02' WHERE s.status = 'active' AND e.event_id IS NULL GROUP BY p.plan_id, p.name ORDER BY p.plan_id`);
      expect(inOn.map((r) => r.map(text))).toEqual(ref("customer-inactive-accounts#inactive-by-plan").map((r) => r.map(text)));
    },
  },
  {
    case: "ecommerce-purchase-behaviour",
    claim: "conversion-by-device: with the integer 100 every rate is a whole number rounded down; dividing before multiplying gives 0 for every device",
    check: async (q, ref) => {
      const rows = await q(`SELECT device, 100 * COUNT(*) FILTER (WHERE furthest_step = 'purchase') / COUNT(*), COUNT(*) FILTER (WHERE furthest_step = 'purchase') / COUNT(*) * 100 FROM sessions GROUP BY device ORDER BY device`);
      const exact = ref("ecommerce-purchase-behaviour#conversion-by-device");
      expect(rows.map((r) => r[0])).toEqual(exact.map((r) => r[0]));
      rows.forEach((r, i) => {
        expect(Number.isInteger(num(r[1]))).toBe(true);
        expect(num(r[1])).toBe(Math.floor(num(exact[i][3])));
        expect(num(r[1])).toBeLessThan(num(exact[i][3]));
        expect(num(r[2])).toBe(0);
      });
    },
  },
  {
    case: "hr-employee-attrition",
    claim: "attrition-2025: with the integer 100 every rate is a whole percent rounded down; dividing before multiplying gives 0",
    check: async (q, ref) => {
      const rows = await q(`SELECT d.name, 100 * COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) / COUNT(*), COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) / COUNT(*) * 100 FROM employees e JOIN departments d ON d.department_id = e.department_id WHERE e.hire_date <= DATE '2025-12-31' AND (e.termination_date IS NULL OR e.termination_date >= DATE '2025-01-01') GROUP BY d.department_id, d.name`);
      const exact = new Map(ref("hr-employee-attrition#attrition-2025").map((r) => [r[0], num(r[3])]));
      expect(rows.length).toBe(exact.size);
      for (const r of rows) {
        expect(num(r[1])).toBe(Math.floor(exact.get(r[0])!));
        expect(num(r[2])).toBe(0);
      }
      expect(rows.some((r) => num(r[1]) < exact.get(r[0])!)).toBe(true);
    },
  },
  {
    case: "hr-employee-attrition",
    claim: "attrition-2025 / voluntary-by-rating: every termination date in the 2025 population is in 2025",
    check: async (q) => {
      const rows = await q(`SELECT MIN(termination_date)::text, MAX(termination_date)::text FROM employees WHERE hire_date <= DATE '2025-12-31' AND termination_date >= DATE '2025-01-01'`);
      expect(String(rows[0][0]) >= "2025-01-01" && String(rows[0][1]) <= "2025-12-31").toBe(true);
    },
  },
  {
    case: "hr-employee-attrition",
    claim: "attrition-2025: without the parentheses the filter lets in a later leaver whatever the hire date (the probe's 2026 contractor)",
    check: async (q) => {
      const extra = await q(
        `SELECT employee_id FROM employees e WHERE e.hire_date <= DATE '2025-12-31' AND e.termination_date IS NULL OR e.termination_date >= DATE '2025-01-01' EXCEPT SELECT employee_id FROM employees e WHERE e.hire_date <= DATE '2025-12-31' AND (e.termination_date IS NULL OR e.termination_date >= DATE '2025-01-01')`,
        probeOf("hr-employee-attrition#attrition-2025"),
      );
      expect(extra.map((r) => num(r[0]))).toEqual([436]);
    },
  },
  {
    case: "customer-inactive-accounts",
    claim: "call-list: some silent accounts never had any activity",
    check: async (_q, ref) => expect(ref("customer-inactive-accounts#call-list").some((r) => r[4] === null)).toBe(true),
  },
];

// ---------------------------------------------------------------------------------------------
// Leak check helpers.
// ---------------------------------------------------------------------------------------------
const LEAK_WINDOW = 10;
const tokens = (s: string) => s.toLowerCase().match(/'[^']*'|[a-z_][a-z0-9_]*|\d+(?:\.\d+)?|[^\s\w]/g) ?? [];
function hintLeak(hint: string, reference: string): string | null {
  const h = ` ${tokens(hint).join(" ")} `;
  const r = tokens(reference);
  for (let i = 0; i + LEAK_WINDOW <= r.length; i++) {
    const w = ` ${r.slice(i, i + LEAK_WINDOW).join(" ")} `;
    if (h.includes(w)) return `reference fragment "${w.trim()}"`;
  }
  // A complete statement: SELECT <list without a placeholder> FROM <name>.
  for (const m of hint.matchAll(/\bSELECT\b([\s\S]*?)\bFROM\b\s+[a-z_]+/g)) {
    if (!/\.\.\.|…/.test(m[1])) return `full statement "${m[0]}"`;
  }
  // Too much of the query's skeleton (clause words, functions, tables and columns, output aliases dropped) in the reference's order.
  const share = skeletonShare(hint, reference);
  if (share >= SKELETON_SHARE) return `${Math.round(share * 100)}% of the reference skeleton, in order`;
  return null;
}
/** Review M3 (2026-12-06): a hint may not reproduce a third or more of the reference's skeleton in order. */
const SKELETON_SHARE = 1 / 3;
const identParts = (s: string) => (s.match(/[a-z_][a-z0-9_]*/g) ?? []).flatMap((t) => t.split("_").filter(Boolean));
/** The reference as words: literals, alias prefixes, output aliases and one-letter table aliases dropped; snake_case split. */
function skeleton(sql: string): string[] {
  const s = sql.toLowerCase().replace(/'[^']*'/g, " ").replace(/\b[a-z_][a-z0-9_]*\./g, "").replace(/\bas\s+[a-z_][a-z0-9_]*/g, " ");
  return (s.match(/[a-z_][a-z0-9_]*/g) ?? []).filter((t) => t.length > 1).flatMap((t) => t.split("_").filter(Boolean));
}
function lcs(a: string[], b: string[]): number {
  let prev = new Array<number>(b.length + 1).fill(0);
  for (const x of a) {
    const cur = [0];
    b.forEach((y, j) => cur.push(x === y ? prev[j] + 1 : Math.max(prev[j + 1], cur[j])));
    prev = cur;
  }
  return prev[b.length];
}
/** Share of the reference skeleton that the hint's words contain as an ordered subsequence. */
function skeletonShare(hint: string, reference: string): number {
  const sk = skeleton(reference);
  return sk.length ? lcs(sk, identParts(hint.toLowerCase())) / sk.length : 0;
}
/** Result cells that would give the answer away: at least 4 characters with a digit, not quoted in the prompt. */
const answerValues = (rows: Rows, prompt: string) =>
  [...new Set(rows.flat().filter((v) => v !== null && !(v instanceof Date)).map((v) => String(v)))].filter((s) => s.length >= 4 && /\d/.test(s) && !prompt.includes(s));

// ---------------------------------------------------------------------------------------------
// Tests.
// ---------------------------------------------------------------------------------------------
describe("case studies: catalogue", () => {
  it("14 cases, exactly 2 per lab dataset, listed and loadable through the content loader", async () => {
    expect(CASES.length).toBe(14);
    const per = new Map<string, number>();
    for (const c of CASES) per.set(c.dataset, (per.get(c.dataset) ?? 0) + 1);
    expect([...per.keys()].sort()).toEqual(["customer", "ecommerce", "finance", "hr", "inventory", "logistics", "sales"]);
    expect([...per.values()].every((n) => n === 2)).toBe(true);
    expect(caseIds()).toEqual(CASES.map((c) => c.id).sort());
    for (const c of CASES) expect(await loadCase(c.id)).toEqual(c);
  });

  it("every task has exactly one wrong example and every wrong example has a task", () => {
    const keys = CASES.flatMap((c) => c.tasks.map((t) => `${c.id}#${t.id}`)).sort();
    expect(Object.keys(WRONG).sort()).toEqual(keys);
  });

  it("the leak check flags a pasted reference and a complete statement, and passes a skeleton", () => {
    const t = CASES[0].tasks[0];
    expect(hintLeak(`Try this: ${t.reference}`, t.reference)).not.toBeNull();
    expect(hintLeak("Run SELECT category, revenue FROM sales_summary and sort it.", t.reference)).not.toBeNull();
    expect(hintLeak("Shape: SELECT …, SUM(…) FROM the lines JOIN … GROUP BY …", t.reference)).toBeNull();
    // Two stage-3 hints the review found too close to the full query (M3), before they were rewritten.
    const task = (key: string) => CASES.find((c) => c.id === key.split("#")[0])!.tasks.find((x) => x.id === key.split("#")[1])!;
    expect(hintLeak("Shape: GROUP BY status with COUNT(*) and SUM(amount), ORDER BY status.", task("ecommerce-duplicate-payments#payment-status").reference)).toMatch(/skeleton/);
    expect(
      hintLeak(
        "Shape: warehouses LEFT JOIN (snapshots JOIN products, WHERE snapshot date = (MAX of snapshot dates) AND active AND on hand ≤ reorder point); GROUP BY warehouse; COUNT of a column from the joined side (not COUNT(*)), ORDER BY name.",
        task("inventory-stock-outs#below-reorder-now").reference,
      ),
    ).toMatch(/skeleton/);
    expect(answerValues([["Furniture", "10546.78", 2025]], "in 2025")).toEqual(["10546.78"]);
  });

  it("probes: every probed task has a wrong answer it exists for, every such answer has a probe, and a probe only inserts rows", () => {
    const tasks = new Map<string, CaseStudyDoc["tasks"][number]>(CASES.flatMap((c) => c.tasks.map((t) => [`${c.id}#${t.id}`, t] as const)));
    const probed = [...tasks].filter(([, t]) => t.probeSql).map(([k]) => k).sort();
    expect(Object.keys(PROBE_WRONG).sort()).toEqual(probed);
    for (const k of Object.keys(ALT)) expect(tasks.has(k), k).toBe(true);
    for (const k of probed) {
      const statements = tasks.get(k)!.probeSql!.replace(/--.*$/gm, "").split(";").map((x) => x.trim()).filter(Boolean);
      expect(statements.length, k).toBeGreaterThan(0);
      for (const st of statements) expect(st, k).toMatch(/^INSERT INTO /);
    }
    // Review I3: the tasks the reviewer named are all probed.
    for (const k of [
      "hr-employee-attrition#attrition-2025",
      "logistics-delivery-exceptions#duplicate-scans",
      "logistics-delivery-exceptions#exception-reasons",
      "inventory-stock-outs#below-reorder-now",
      "ecommerce-duplicate-payments#capture-vs-total",
      "ecommerce-duplicate-payments#true-duplicates",
      "hr-department-performance#current-salary",
      "customer-churn-drivers#churn-by-cohort",
      "customer-churn-drivers#satisfaction-gap",
    ]) expect(probed, k).toContain(k);
  });

  it("every claim and cross-check names an existing case and task", () => {
    const ids = new Set(CASES.map((c) => c.id));
    for (const c of CLAIMS) expect(ids.has(c.case), c.case).toBe(true);
    const keys = new Set(CASES.flatMap((c) => c.tasks.map((t) => `${c.id}#${t.id}`)));
    for (const x of CROSS) expect(keys.has(x.task), x.task).toBe(true);
  });
});

for (const doc of CASES) {
  const ds = DATASETS.get(doc.dataset)!;
  describe(`case ${doc.id}: shape`, () => {
    it("ids, dataset, tables, objectives", () => {
      expect(files).toContain(`${doc.id}.json`);
      expect(doc.id).toMatch(KEBAB);
      expect(doc.version).toBe(1);
      expect(ds, doc.dataset).toBeTruthy();
      expect(doc.title.length).toBeGreaterThan(5);
      expect(doc.problem.length).toBeGreaterThan(80);
      expect(doc.objectives.length).toBeGreaterThan(0);
      const tableNames = new Set(ds.tables.map((t) => t.name));
      expect(doc.tables.length).toBeGreaterThan(0);
      for (const t of doc.tables) expect(tableNames.has(t), t).toBe(true);
      expect(new Set(doc.tables).size).toBe(doc.tables.length);
    });

    it("3 to 5 tasks, unique ids, Easy to Hard progression, known topics, valid item refs, three staged hints", () => {
      expect(doc.tasks.length).toBeGreaterThanOrEqual(3);
      expect(doc.tasks.length).toBeLessThanOrEqual(5);
      expect(new Set(doc.tasks.map((t) => t.id)).size).toBe(doc.tasks.length);
      const ranks = doc.tasks.map((t) => DIFF_RANK[t.difficulty]);
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
      expect(ranks[0]).toBe(0);
      expect(ranks[ranks.length - 1]).toBe(2);
      for (const t of doc.tasks) {
        expect(t.id).toMatch(KEBAB);
        expect(LAB_REF.test(CASE_REF(doc.id, t.id)), t.id).toBe(true);
        expect(isTopicId(t.topic) || PROPOSED.has(t.topic), `${t.id}: ${t.topic}`).toBe(true);
        expect(t.hints.map((h) => h.stage)).toEqual([1, 2, 3]);
        for (const h of t.hints) expect(h.text.length).toBeGreaterThan(20);
        expect(t.explanation.length).toBeGreaterThan(60);
        expect(t.prompt.length).toBeGreaterThan(40);
        expect(t.compare.columnNames).toBe(true);
        if (!t.compare.ordered) expect(t.compare.orderBy).toBeUndefined();
        // Every table a reference reads belongs to the case's table list.
        for (const name of ds.tables.map((x) => x.name)) {
          if (new RegExp(`\\b(FROM|JOIN)\\s+${name}\\b`, "i").test(t.reference)) expect(doc.tables, `${t.id} reads ${name}`).toContain(name);
        }
      }
    });
  });

  describe(`case ${doc.id}: executed on PGlite (${doc.dataset})`, () => {
    let pg: PGlite;
    let exec: ReturnType<typeof sqlExecFor>;
    const results = new Map<string, { columns: string[]; rows: Rows }>();
    const run = (sql: string) => exec(sql);
    beforeAll(async () => {
      pg = new PGlite();
      await pg.waitReady;
      await pg.exec(toSql(ds));
      exec = sqlExecFor(pg);
      for (const t of doc.tasks) results.set(t.id, await run(t.reference));
    }, 120_000);
    afterAll(async () => pg?.close());

    for (const t of doc.tasks) {
      describe(`task ${t.id}`, () => {
        it("reference returns rows; columns match the prompt; spec is consistent", () => {
          const r = results.get(t.id)!;
          expect(r.rows.length, t.id).toBeGreaterThan(0);
          for (const c of r.columns) expect(t.prompt, `${t.id}: column ${c} named in prompt`).toContain(`\`${c}\``);
          if (t.compare.ordered) {
            expect(t.reference.replace(/OVER\s*\([^)]*\)/gi, ""), `${t.id}: ordered task needs a top-level ORDER BY`).toMatch(/ORDER BY/i);
            for (const k of t.compare.orderBy ?? []) expect(r.columns.map((c) => c.toLowerCase()), `${t.id}: orderBy ${k.column}`).toContain(k.column.toLowerCase());
          }
        });

        it("compareResults and sqlResultCheck accept the reference against itself", () => {
          const r = results.get(t.id)!;
          expect(compareResults(r.columns, r.rows, r.columns, r.rows, t.compare.ordered, t.compare.orderBy ?? null).match).toBe(true);
          const report = sqlResultCheck(CASE_REF(doc.id, t.id), t.compare, r).check(r);
          expect(report.ok, JSON.stringify(report.checks.filter((c) => !c.ok))).toBe(true);
        });

        it("a plausible wrong query runs and is rejected", async () => {
          const r = results.get(t.id)!;
          const w = await run(WRONG[`${doc.id}#${t.id}`]);
          expect(compareResults(w.columns, w.rows, r.columns, r.rows, t.compare.ordered, t.compare.orderBy ?? null).match, `${t.id}: wrong matched`).toBe(false);
          const report = sqlResultCheck(CASE_REF(doc.id, t.id), t.compare, r).check(w);
          expect(report.ok).toBe(false);
        });

        it("graded as the panel grades it (runSqlCaseCheck): the reference passes on the dataset and with its probe; the wrong query fails", async () => {
          const self = await runSqlCaseCheck(CASE_REF(doc.id, t.id), t, t.reference, exec);
          expect(self.ok, JSON.stringify(self.checks)).toBe(true);
          expect(self.checks.map((c) => c.id)).toEqual(t.probeSql ? ["primary", "probe"] : ["primary"]);
          const wrong = await runSqlCaseCheck(CASE_REF(doc.id, t.id), t, WRONG[`${doc.id}#${t.id}`], exec);
          expect(wrong.ok).toBe(false);
          expect(wrong.details.primary?.ok).toBe(false);
        });

        it.runIf(Boolean(t.probeSql))("the probe inserts rows the reference sees", async () => {
          const withProbe = await exec(t.reference, t.probeSql);
          expect(withProbe.rows.length).toBeGreaterThan(0);
          const counts = (setup?: string) => exec(`SELECT ${doc.tables.map((n) => `(SELECT COUNT(*) FROM ${n})`).join(" + ")} AS n`, setup);
          expect(num((await counts(t.probeSql)).rows[0][0])).toBeGreaterThan(num((await counts()).rows[0][0]));
        });

        for (const [label, sql] of PROBE_WRONG[`${doc.id}#${t.id}`] ?? []) {
          it(`probe rejects a wrong answer the dataset accepts: ${label}`, async () => {
            const r = await runSqlCaseCheck(CASE_REF(doc.id, t.id), t, sql, exec);
            expect(r.details.primary?.ok, "passes on the dataset").toBe(true);
            expect(r.details.probe?.ok, "fails with the probe").toBe(false);
            expect(r.ok).toBe(false);
            expect(r.checks.find((c) => c.id === "probe")?.ok).toBe(false);
          });
        }

        for (const [label, sql] of ALT[`${doc.id}#${t.id}`] ?? []) {
          it(`a correct alternative passes on the dataset and with the probe: ${label}`, async () => {
            const r = await runSqlCaseCheck(CASE_REF(doc.id, t.id), t, sql, exec);
            expect(r.ok, JSON.stringify(r.checks.filter((c) => !c.ok))).toBe(true);
          });
        }

        it("hints do not leak the reference or the answer", () => {
          const r = results.get(t.id)!;
          const values = answerValues(r.rows, t.prompt);
          for (const h of t.hints) {
            expect(hintLeak(h.text, t.reference), `${t.id} hint ${h.stage}`).toBeNull();
            for (const v of values) expect(h.text.includes(v), `${t.id} hint ${h.stage} contains answer value ${v}`).toBe(false);
          }
        });

        it.runIf(Boolean(t.finding))("finding resolves against the result", () => {
          const r = results.get(t.id)!;
          const filled = fillFinding(t.finding!, r.rows);
          expect(filled, filled).not.toContain("?");
          expect(filled).not.toMatch(/\{r\d+c\d+\}|\{rows\}/);
          for (const m of t.finding!.matchAll(/\{r(\d+)c(\d+)\}/g)) {
            expect(r.rows[Number(m[1])][Number(m[2])] instanceof Date, `${t.id}: finding uses a date cell`).toBe(false);
          }
          console.info(`[case] ${doc.id}#${t.id}: ${filled}`);
        });
      });
    }

    for (const x of CROSS.filter((c) => c.task.startsWith(`${doc.id}#`))) {
      it(`cross-check: ${x.task} agrees with outcome ${x.outcome}`, () => {
        const o = ds.outcomes.find((y) => y.id === x.outcome);
        expect(o, x.outcome).toBeTruthy();
        const rows = (x.ref ?? ((v: Rows) => v))(results.get(x.task.split("#")[1])!.rows);
        const answer = (x.answer ?? ((v: string[][]) => v))(o!.answer);
        const cols = rows[0]?.map((_, i) => `c${i}`) ?? [];
        expect(compareResults(cols, rows, cols, answer, false).match, `${JSON.stringify(rows)} vs ${JSON.stringify(answer)}`).toBe(true);
      });
    }

    for (const c of CLAIMS.filter((y) => y.case === doc.id)) {
      it(`claim: ${c.claim}`, async () => {
        await c.check(
          async (sql, setup) => (await exec(sql, setup)).rows,
          (k) => {
            expect(k.split("#")[0], k).toBe(doc.id);
            return results.get(k.split("#")[1])!.rows;
          },
        );
      });
    }
  });
}
