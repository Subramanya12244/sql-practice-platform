/**
 * sql-join: two small tables joined row by row with a nested-loop picture. INNER, LEFT, RIGHT, FULL and an anti-join
 * (LEFT JOIN ... WHERE o.id IS NULL). Pure TS; each scenario's final rows carry `verify` (the scenario SQL) and
 * src/test/klibWidgetsSql.test.ts checks them against PGlite. The ORDER BY in each query reproduces the nested-loop order
 * shown here (customers in id order with their orders, then unmatched orders), so the comparison is exact.
 */
import type { Cell, Scenario, SimRow, SimTable, WidgetStep } from "./core";

export interface Customer { id: number; name: string; city: string }
export interface Order { id: number; customer_id: number | null; amount: number }

export const CUSTOMERS: Customer[] = [
  { id: 1, name: "Ana", city: "Pune" },
  { id: 2, name: "Ben", city: "Delhi" },
  { id: 3, name: "Chen", city: "Pune" },
  { id: 4, name: "Dia", city: "Goa" },
];
export const ORDERS: Order[] = [
  { id: 101, customer_id: 1, amount: 250 },
  { id: 102, customer_id: 1, amount: 120 },
  { id: 103, customer_id: 3, amount: 300 },
  { id: 104, customer_id: 5, amount: 80 }, // customer 5 does not exist
  { id: 105, customer_id: null, amount: 60 }, // guest checkout, no customer
];

export const JOIN_SETUP = `CREATE TABLE customers (id int PRIMARY KEY, name text NOT NULL, city text NOT NULL);
CREATE TABLE orders (id int PRIMARY KEY, customer_id int, amount int NOT NULL);
INSERT INTO customers VALUES ${CUSTOMERS.map((c) => `(${c.id}, '${c.name}', '${c.city}')`).join(", ")};
INSERT INTO orders VALUES ${ORDERS.map((o) => `(${o.id}, ${o.customer_id ?? "NULL"}, ${o.amount})`).join(", ")};`;

export type JoinKind = "inner" | "left" | "right" | "full" | "anti";

export interface JoinStep extends WidgetStep {
  left: SimTable;
  right: SimTable;
  result: SimTable;
  /** 1-based SQL lines to highlight. */
  lines: number[];
  verify?: { sql: string; rows: Cell[][] };
}
export interface JoinScenario extends Scenario<JoinStep> { kind: JoinKind; sql: string }

const KEYWORD: Record<JoinKind, string> = { inner: "INNER JOIN", left: "LEFT JOIN", right: "RIGHT JOIN", full: "FULL JOIN", anti: "LEFT JOIN" };
export const joinSql = (k: JoinKind) => `SELECT c.id, c.name, o.id AS order_id, o.amount
FROM customers c
${KEYWORD[k]} orders o ON o.customer_id = c.id${k === "anti" ? "\nWHERE o.id IS NULL" : ""}
ORDER BY c.id NULLS LAST, o.id;`;

const RES_COLS = ["c.id", "c.name", "order_id", "o.amount"];
type Pair = { c: Customer | null; o: Order | null };
const pairCells = (p: Pair): Cell[] => [p.c?.id ?? null, p.c?.name ?? null, p.o?.id ?? null, p.o?.amount ?? null];
const matches = (c: Customer, o: Order) => o.customer_id !== null && o.customer_id === c.id;

const keepsLeft = (k: JoinKind) => k === "left" || k === "full" || k === "anti";
const keepsRight = (k: JoinKind) => k === "right" || k === "full";

function build(kind: JoinKind): JoinScenario {
  const sql = joinSql(kind);
  const onLine = 3;
  const result: { p: Pair; why: string }[] = [];
  const leftState = new Map<number, Partial<SimRow>>();
  const rightMatched = new Set<number>();
  const steps: JoinStep[] = [];
  const custRow = (c: Customer, extra: Partial<SimRow> = {}): SimRow => ({ cells: [c.id, c.name, c.city], ...leftState.get(c.id), ...extra });
  const ordRow = (o: Order, extra: Partial<SimRow> = {}): SimRow => ({ cells: [o.id, o.customer_id, o.amount], ...extra });
  const tables = (opts: { cur?: number; hit?: Set<number>; checkedRight?: boolean; newFrom?: number }): Pick<JoinStep, "left" | "right" | "result"> => ({
    left: { caption: "customers c", columns: ["id", "name", "city"], rows: CUSTOMERS.map((c) => custRow(c, c.id === opts.cur ? { active: true } : {})) },
    right: {
      caption: "orders o", columns: ["id", "customer_id", "amount"],
      rows: ORDERS.map((o) => {
        if (opts.hit) return ordRow(o, opts.hit.has(o.id) ? { tone: "ok", status: `o.customer_id = ${opts.cur}: match` } : { dim: true, status: o.customer_id === null ? "NULL = c.id is unknown: no match" : "no match" });
        if (opts.checkedRight) return ordRow(o, rightMatched.has(o.id) ? { status: "matched earlier" , dim: true } : { tone: keepsRight(kind) ? "warn" : "bad", status: keepsRight(kind) ? "unmatched: kept, customer columns NULL" : "unmatched: dropped" });
        return ordRow(o, rightMatched.has(o.id) ? { status: "matched" } : {});
      }),
    },
    result: { caption: `Result so far (${result.length} ${result.length === 1 ? "row" : "rows"})`, columns: [...RES_COLS], rows: result.map((r, i) => ({ cells: pairCells(r.p), status: r.why, active: opts.newFrom !== undefined && i >= opts.newFrom })) },
  });

  steps.push({
    title: `${KEYWORD[kind]}${kind === "anti" ? " … WHERE o.id IS NULL" : ""}: the rule`,
    text: {
      inner: "INNER JOIN returns only pairs of rows where ON is true. A customer without orders, or an order without a known customer, disappears.",
      left: "LEFT JOIN returns every inner-join pair plus each customer that matched nothing, with NULL in the order columns.",
      right: "RIGHT JOIN returns every inner-join pair plus each order that matched no customer, with NULL in the customer columns.",
      full: "FULL JOIN returns the inner-join pairs plus unmatched rows from both sides, padded with NULLs.",
      anti: "An anti-join finds customers with no orders: LEFT JOIN keeps unmatched customers with NULL order columns, then WHERE o.id IS NULL keeps only those.",
    }[kind] + " Think of it as comparing each customer with each order using ON o.customer_id = c.id.",
    lines: [onLine], ...tables({}),
  });

  for (const c of CUSTOMERS) {
    const hit = ORDERS.filter((o) => matches(c, o));
    const from = result.length;
    for (const o of hit) { result.push({ p: { c, o }, why: "matched pair" }); rightMatched.add(o.id); }
    if (hit.length) {
      leftState.set(c.id, { tone: "ok", status: `${hit.length} ${hit.length === 1 ? "match" : "matches"}` });
      steps.push({
        title: `${c.name} (id ${c.id}) matches ${hit.length} ${hit.length === 1 ? "order" : "orders"}`,
        text: `ON o.customer_id = ${c.id} is true for order${hit.length > 1 ? "s" : ""} ${hit.map((o) => o.id).join(" and ")}, so ${hit.length === 1 ? "one row is" : `${hit.length} rows are`} added: a customer appears once per matching order.`,
        lines: [onLine], ...tables({ cur: c.id, hit: new Set(hit.map((o) => o.id)), newFrom: from }),
      });
    } else if (keepsLeft(kind)) {
      result.push({ p: { c, o: null }, why: "unmatched customer: order columns NULL" });
      leftState.set(c.id, { tone: "warn", status: "no match: kept with NULLs" });
      steps.push({
        title: `${c.name} (id ${c.id}) matches nothing: kept with NULLs`,
        text: `No order has customer_id ${c.id}. ${KEYWORD[kind]} keeps every customer, so ${c.name} is added once with NULL in order_id and amount.`,
        lines: [onLine], ...tables({ cur: c.id, hit: new Set(), newFrom: from }),
      });
    } else {
      leftState.set(c.id, { tone: "bad", status: "no match: dropped" });
      steps.push({
        title: `${c.name} (id ${c.id}) matches nothing: dropped`,
        text: `No order has customer_id ${c.id}. ${kind === "inner" ? "INNER JOIN" : "RIGHT JOIN"} does not keep unmatched customers, so ${c.name} is not in the result.`,
        lines: [onLine], ...tables({ cur: c.id, hit: new Set() }),
      });
    }
  }

  const orphans = ORDERS.filter((o) => !rightMatched.has(o.id));
  const from = result.length;
  if (keepsRight(kind)) for (const o of orphans) result.push({ p: { c: null, o }, why: "unmatched order: customer columns NULL" });
  steps.push({
    title: keepsRight(kind) ? `${orphans.length} unmatched orders are kept with NULLs` : `${orphans.length} unmatched orders are dropped`,
    text: `Order 104 points at customer 5, which does not exist, and order 105 has customer_id NULL; NULL = anything is unknown, never true, so neither matched. ${keepsRight(kind) ? `${KEYWORD[kind]} keeps every order, so both are added with NULL in c.id and c.name.` : `${KEYWORD[kind]} does not keep unmatched orders.`}`,
    lines: [onLine], ...tables({ checkedRight: true, newFrom: keepsRight(kind) ? from : undefined }),
  });

  let final = result.map((r) => r.p);
  if (kind === "anti") {
    final = final.filter((p) => p.o === null);
    steps.push({
      title: `WHERE o.id IS NULL keeps ${final.length} customers`,
      text: `WHERE runs after the join. Only the padded rows have o.id NULL, so the result is the customers with no orders: ${final.map((p) => p.c!.name).join(" and ")}. (NOT EXISTS expresses the same anti-join.)`,
      lines: [4],
      left: tables({}).left, right: tables({}).right,
      result: { caption: `Rows tested by WHERE o.id IS NULL`, columns: [...RES_COLS], rows: result.map((r) => ({ cells: pairCells(r.p), tone: r.p.o === null ? "ok" : "bad", status: r.p.o === null ? "kept" : "removed: o.id is not NULL" })) },
    });
  }
  const sorted = final; // already in "c.id NULLS LAST, o.id" order
  const counts = `${CUSTOMERS.length} customers × ${ORDERS.length} orders compared; ${sorted.length} result rows`;
  steps.push({
    title: `Result: ${sorted.length} rows`,
    text: `${counts}. ${{
      inner: "Only matched pairs: Ben, Dia and orders 104 and 105 are missing.",
      left: "Every customer appears at least once; Ben and Dia have NULL order columns. Orders 104 and 105 are missing.",
      right: "Every order appears once; orders 104 and 105 have NULL customer columns. Ben and Dia are missing.",
      full: "Everything appears: matched pairs, Ben and Dia with NULL order columns, orders 104 and 105 with NULL customer columns.",
      anti: "Customers without any order.",
    }[kind]}`,
    lines: [1, 2, 3, 4, 5].slice(0, sql.split("\n").length),
    left: tables({}).left, right: tables({}).right,
    result: { caption: `Final result (${sorted.length} rows)`, columns: [...RES_COLS], rows: sorted.map((p) => ({ cells: pairCells(p), tone: "ok" as const, status: p.c && p.o ? "matched pair" : p.c ? "customer only" : "order only" })) },
    verify: { sql, rows: sorted.map(pairCells) },
  });

  const label = { inner: "INNER", left: "LEFT", right: "RIGHT", full: "FULL", anti: "Anti-join" }[kind];
  const blurb = {
    inner: "Only rows that match on both sides.",
    left: "All customers; NULLs where a customer has no order.",
    right: "All orders; NULLs where an order has no customer.",
    full: "All rows from both sides, matched where possible.",
    anti: "Customers with no orders (LEFT JOIN + IS NULL).",
  }[kind];
  return { id: kind, kind, label, blurb, sql, steps };
}

export const JOIN_SCENARIOS: JoinScenario[] = (["inner", "left", "right", "full", "anti"] as JoinKind[]).map(build);
