/**
 * Authored per-question additions to the generated SQL problem notes (Agent C, Visual Notes).
 * Only where they add real value:
 *  - `story`: a conceptual flow + explanations for questions whose idea the clause-by-clause flow does not tell well
 *    (the owner's example, Q6 "customers above average revenue").
 *  - `execution`: the logical evaluation order, written by hand, for reference queries the SQL parser (pgsql-ast-parser)
 *    cannot read (window frames followed by casts, named WINDOW clauses, multi-statement scripts, WITH RECURSIVE,
 *    INTERSECT/EXCEPT inside IN). Each was written from the reference query itself.
 * Checked by src/test/vnotesProblemsSql.test.ts: every snake_case identifier in a label, sub-label or note is a Northwind
 * table/column (schema.json) or appears in that question's reference query (CTE, alias or new column names).
 */
import type { FlowBlock, FlowEdge, FlowNode, Tone } from "../../../lib/vnotes/types";

export interface SqlOverride {
  /** Why this override exists (shown in the notes file and coverage report, not in the note). */
  reason: string;
  story?: { flow: FlowBlock; notes: { title: string; md: string; tone: Tone | "tip" }[] };
  /** Logical order of evaluation, used when buildGraphs cannot read the statement. */
  execution?: FlowBlock;
}

/** A left-to-right chain; extra edges (branches, loops) are appended. */
function chain(nodes: FlowNode[], extra: FlowEdge[] = [], direction: "right" | "down" = "down"): FlowBlock {
  const edges: FlowEdge[] = nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id }));
  return { type: "flow", direction, nodes, edges: [...edges, ...extra] };
}
const LOGICAL = "Logical order of evaluation (how SQL is defined to run), written from the reference query; not the planner's physical plan.";

export const SQL_OVERRIDES: Record<string, SqlOverride> = {
  "q06-customers-above-average-revenue": {
    reason: "Owner's example: the clause flow (CTE → WHERE → SELECT) hides the idea of two passes (per-customer totals, then their average).",
    story: {
      flow: {
        type: "flow",
        direction: "right",
        caption: "Two passes: build one total per customer, average those totals, then keep the customers above that single number.",
        nodes: [
          { id: "orders", label: "Customer orders", sub: "customers → orders → order_details (inner joins)", shape: "db" },
          { id: "rev", label: "Calculate customer revenue", sub: "SUM(unit_price × quantity × (1 − discount)) per customer → CTE customer_revenue", tone: "definition" },
          { id: "avg", label: "Calculate average revenue", sub: "AVG(total_revenue) over every customer_revenue row (scalar subquery)", tone: "advanced" },
          { id: "cmp", label: "Compare", sub: "total_revenue > average", shape: "diamond" },
          { id: "out", label: "Return customers", sub: "customer_id, company_name, total_revenue, highest first", shape: "pill", tone: "result" },
        ],
        edges: [
          { from: "orders", to: "rev", label: "group by customer" },
          { from: "rev", to: "avg", label: "all totals" },
          { from: "rev", to: "cmp", label: "each customer" },
          { from: "avg", to: "cmp", label: "one number", dashed: true },
          { from: "cmp", to: "out", label: "true" },
        ],
      },
      notes: [
        { title: "What customer revenue is", tone: "definition", md: "The money a customer brought in after discounts. Every order line in **order_details** is worth `unit_price * quantity * (1 - discount)`; a customer's revenue is the sum of that over every line of every one of their orders." },
        { title: "How it is computed", tone: "tip", md: "**customers** joins **orders** on `customer_id`, and **orders** joins **order_details** on `order_id`, so each joined row is one order line labelled with its customer. The CTE `customer_revenue` adds those lines up as `total_revenue`." },
        { title: "Why GROUP BY customer", tone: "definition", md: "The question compares customers, so the grain must be one row per customer. `GROUP BY cu.customer_id, cu.company_name` collapses all of a customer's lines into one row; without it `SUM` would add every line into one company-wide total. `company_name` is grouped too so it can be selected." },
        { title: "How the average is computed", tone: "definition", md: "`(SELECT AVG(total_revenue) FROM customer_revenue)` averages the per-customer totals: one value per customer, not per order line. Because the joins are inner joins, customers who never ordered are not in `customer_revenue`, so they do not pull the average down." },
        { title: "Why a subquery is needed", tone: "advanced", md: "`WHERE` looks at one row at a time and `HAVING` at one group at a time, so neither can see the average of all customers. The scalar subquery computes that single number over the whole CTE first; it does not depend on the outer row, so PostgreSQL evaluates it once." },
        { title: "How the outer query compares", tone: "result", md: "The outer query reads `customer_revenue` again and keeps a row only when `total_revenue > (average)`. The test is strictly greater, so a customer exactly at the average is left out. `ORDER BY total_revenue DESC` lists the biggest accounts first." },
      ],
    },
  },

  "q150-running-total-of-monthly-revenue": {
    reason: "Parser cannot read a window call followed by a ::numeric cast; execution order written by hand.",
    execution: { ...chain([
      { id: "src", label: "orders ⋈ order_details", sub: "JOIN on order_id: one row per order line", shape: "db" },
      { id: "grp", label: "GROUP BY month", sub: "DATE_TRUNC('month', order_date); SUM of line revenue", tone: "definition" },
      { id: "cte", label: "CTE monthly", sub: "one row per month: order_month, revenue", tone: "advanced" },
      { id: "win", label: "Window: running SUM", sub: "SUM(revenue) OVER (ORDER BY order_month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)", tone: "advanced" },
      { id: "sel", label: "SELECT", sub: "order_month, monthly_revenue, running_revenue (ROUND …::numeric, 2)" },
      { id: "ord", label: "ORDER BY order_month" },
      { id: "res", label: "Result", shape: "pill", tone: "result" },
    ]), caption: LOGICAL },
  },

  "q151-three-month-moving-average-revenue": {
    reason: "Parser cannot read the named WINDOW clause; execution order written by hand.",
    execution: { ...chain([
      { id: "src", label: "orders ⋈ order_details", sub: "JOIN on order_id", shape: "db" },
      { id: "grp", label: "GROUP BY month", sub: "DATE_TRUNC('month', order_date); SUM of line revenue", tone: "definition" },
      { id: "cte", label: "CTE monthly", sub: "order_month, revenue", tone: "advanced" },
      { id: "win", label: "WINDOW w", sub: "ORDER BY order_month ROWS BETWEEN 2 PRECEDING AND CURRENT ROW", tone: "advanced" },
      { id: "fn", label: "COUNT(*) OVER w, AVG(revenue) OVER w", sub: "months_in_window and moving_avg_3m for each month", tone: "advanced" },
      { id: "sel", label: "SELECT", sub: "order_month, monthly_revenue, months_in_window, moving_avg_3m" },
      { id: "ord", label: "ORDER BY order_month" },
      { id: "res", label: "Result", shape: "pill", tone: "result" },
    ]), caption: LOGICAL },
  },

  "q153-days-until-next-customer-order": {
    reason: "Parser cannot read the named WINDOW clause; execution order written by hand.",
    execution: { ...chain([
      { id: "src", label: "orders", sub: "one row per order", shape: "db" },
      { id: "win", label: "WINDOW w", sub: "PARTITION BY customer_id ORDER BY order_date, order_id", tone: "advanced" },
      { id: "fn", label: "LEAD(…) OVER w", sub: "next_order_id, next_order_date from the customer's next order (NULL for the last one)", tone: "advanced" },
      { id: "sel", label: "SELECT", sub: "days_until_next_order = next order_date − order_date (days)" },
      { id: "ord", label: "ORDER BY customer_id, order_date, order_id" },
      { id: "res", label: "Result", shape: "pill", tone: "result" },
    ]), caption: LOGICAL },
  },

  "q156-first-and-latest-product-per-customer": {
    reason: "Parser cannot read the named WINDOW clause; execution order written by hand.",
    execution: { ...chain([
      { id: "src", label: "orders ⋈ order_details ⋈ products", sub: "one row per order line with its product_name", shape: "db" },
      { id: "win", label: "WINDOW w", sub: "PARTITION BY customer_id ORDER BY order_date, order_id, product_id; frame UNBOUNDED PRECEDING … UNBOUNDED FOLLOWING", tone: "advanced" },
      { id: "fn", label: "FIRST_VALUE / LAST_VALUE", sub: "first_product and latest_product, repeated on every line of the customer", tone: "advanced" },
      { id: "cte", label: "CTE customer_lines", tone: "advanced" },
      { id: "join", label: "JOIN customers", sub: "ON customer_id: adds company_name" },
      { id: "dist", label: "SELECT DISTINCT", sub: "one row per customer", tone: "definition" },
      { id: "ord", label: "ORDER BY customer_id" },
      { id: "res", label: "Result", shape: "pill", tone: "result" },
    ]), caption: LOGICAL },
  },

  "q190-create-customer-revenue-summary-table-as-select": {
    reason: "Three statements (CREATE TABLE AS, ALTER TABLE, SELECT); the parser diagrams one SELECT. Statement order written by hand.",
    execution: { ...chain([
      { id: "src", label: "orders ⋈ order_details", sub: "JOIN on order_id", shape: "db" },
      { id: "grp", label: "GROUP BY customer_id", sub: "COUNT(DISTINCT order_id) AS order_count, ROUND(SUM(…)::numeric, 2) AS revenue", tone: "definition" },
      { id: "ctas", label: "CREATE TABLE customer_revenue_summary AS", sub: "statement 1: stores the grouped rows", tone: "advanced" },
      { id: "pk", label: "ALTER TABLE … ADD PRIMARY KEY (customer_id)", sub: "statement 2", tone: "advanced" },
      { id: "sel", label: "SELECT from customer_revenue_summary", sub: "statement 3: ORDER BY revenue DESC, customer_id LIMIT 10" },
      { id: "res", label: "Result", sub: "top 10 rows of the new table", shape: "pill", tone: "result" },
    ]), caption: "Statement order of the script (each statement runs after the previous one), written from the reference query." },
  },

  "q191-add-column-and-check-constraint-to-products": {
    reason: "Four statements (ALTER, UPDATE, ALTER, SELECT); the parser diagrams one SELECT. Statement order written by hand.",
    execution: { ...chain([
      { id: "add", label: "ALTER TABLE products ADD COLUMN price_band", sub: "statement 1: VARCHAR(10), NULL for every row", tone: "advanced" },
      { id: "upd", label: "UPDATE products SET price_band = CASE …", sub: "statement 2: unit_price < 20 Budget, < 50 Mid-range, else Premium", tone: "definition" },
      { id: "con", label: "ALTER TABLE products", sub: "statement 3: price_band SET NOT NULL, CHECK price_band IN (…), CHECK unit_price >= 0", tone: "advanced" },
      { id: "sel", label: "SELECT … GROUP BY price_band", sub: "statement 4: product_count, min_price; ORDER BY min_price" },
      { id: "res", label: "Result", shape: "pill", tone: "result" },
    ]), caption: "Statement order of the script, written from the reference query. On the site it runs in a rolled-back transaction." },
  },

  "q197-employee-reporting-chain-with-a-recursive-cte": {
    reason: "Parser cannot read this WITH RECURSIVE; anchor/recursive loop written by hand.",
    execution: {
      type: "flow",
      direction: "down",
      caption: LOGICAL,
      nodes: [
        { id: "anc", label: "Anchor: employees WHERE reports_to IS NULL", sub: "the top of the hierarchy, depth 0, path = own name", shape: "db" },
        { id: "rec", label: "Recursive member", sub: "employees e JOIN chain ch ON e.reports_to = ch.employee_id: depth + 1, path || ' > ' || name", tone: "advanced" },
        { id: "uni", label: "UNION ALL into chain", sub: "repeats until a round adds no rows", tone: "advanced" },
        { id: "sel", label: "SELECT employee_id, first_name, last_name, depth, path" },
        { id: "ord", label: "ORDER BY path" },
        { id: "res", label: "Result", shape: "pill", tone: "result" },
      ],
      edges: [
        { from: "anc", to: "uni", label: "first rows" },
        { from: "uni", to: "rec", label: "rows of the last round" },
        { from: "rec", to: "uni", label: "new rows", dashed: true },
        { from: "uni", to: "sel", label: "all rounds" },
        { from: "sel", to: "ord" },
        { from: "ord", to: "res" },
      ],
    },
  },

  "q199-customers-making-up-80-of-revenue-pareto": {
    reason: "Parser cannot read the window frame in ORDER BY … ROWS; execution order written by hand.",
    execution: { ...chain([
      { id: "src", label: "orders ⋈ order_details", sub: "JOIN on order_id", shape: "db" },
      { id: "rev", label: "CTE revenue", sub: "GROUP BY customer_id: rev = SUM(line revenue)", tone: "definition" },
      { id: "rank", label: "CTE ranked", sub: "running = SUM(rev) OVER (ORDER BY rev DESC, customer_id ROWS … CURRENT ROW); total = SUM(rev) OVER ()", tone: "advanced" },
      { id: "wh", label: "WHERE running − rev < 0.8 × total", sub: "keep a customer while the revenue before it is under 80%", tone: "definition" },
      { id: "sel", label: "SELECT", sub: "customer_id, revenue, cumulative_pct" },
      { id: "ord", label: "ORDER BY rev DESC, customer_id" },
      { id: "res", label: "Result", shape: "pill", tone: "result" },
    ]), caption: LOGICAL },
  },

  "q204-products-shipped-to-germany-and-the-usa-but-not-france": {
    reason: "Parser cannot read INTERSECT/EXCEPT inside IN (…); execution order written by hand.",
    execution: {
      type: "flow",
      direction: "down",
      caption: `${LOGICAL} INTERSECT runs before EXCEPT (higher precedence).`,
      nodes: [
        { id: "de", label: "product_id shipped to Germany", sub: "order_details ⋈ orders WHERE ship_country = 'Germany'", shape: "db" },
        { id: "us", label: "product_id shipped to the USA", sub: "order_details ⋈ orders WHERE ship_country = 'USA'", shape: "db" },
        { id: "fr", label: "product_id shipped to France", sub: "order_details ⋈ orders WHERE ship_country = 'France'", shape: "db" },
        { id: "int", label: "INTERSECT", sub: "in both lists", tone: "advanced" },
        { id: "exc", label: "EXCEPT", sub: "remove the France list", tone: "warning" },
        { id: "in", label: "products WHERE product_id IN (…)", tone: "definition" },
        { id: "sel", label: "SELECT product_id, product_name" },
        { id: "ord", label: "ORDER BY product_id" },
        { id: "res", label: "Result", shape: "pill", tone: "result" },
      ],
      edges: [
        { from: "de", to: "int" }, { from: "us", to: "int" }, { from: "int", to: "exc" }, { from: "fr", to: "exc" },
        { from: "exc", to: "in", label: "id list" }, { from: "in", to: "sel" }, { from: "sel", to: "ord" }, { from: "ord", to: "res" },
      ],
    },
  },
};
