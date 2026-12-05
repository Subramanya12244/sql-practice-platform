/**
 * Deterministic generator for the original "customer" dataset (Phase 6 stage 1).
 * The committed snapshot src/site/content/datasets/customer/dataset.json must equal generateCustomer() (test). To regenerate:
 *   DATASET_WRITE=1 DATASET_ONLY=customer TZ=UTC npx vitest run src/test/siteLabDataset.test.ts
 * All names are synthetic random combinations; no real company, person or record is represented.
 *
 * Model: a subscription software product, customers signing up from 2024-01-01 to 2025-12-31 (the "as of" date).
 * Pass 1 builds each customer's subscription timeline in 30-day steps (churn hazard by segment, channel, early tenure
 * and dormancy; occasional plan upgrades and downgrades). Pass 2 adds product activity and support tickets with churn
 * signals: activity fades and tickets (with lower satisfaction) rise in the weeks before a cancellation, and some
 * customers go dormant while still paying (the "inactive customer" case).
 */
import type { Cell, DatasetDoc, DatasetTable } from "../../contract";
import { ddlOf } from "../loader";

export const CUSTOMER_SEED = 20261206;

/** mulberry32: small seeded PRNG, stable across engines (same as sales.ts). */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY_MS = 86_400_000;
const BASE = Date.UTC(2024, 0, 1);
const dayOf = (y: number, m: number, d: number) => Math.round((Date.UTC(y, m - 1, d) - BASE) / DAY_MS);
const iso = (n: number) => new Date(BASE + n * DAY_MS).toISOString().slice(0, 10);
const money = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
/** round(100 * part / whole, 1) with half-up ties, as PostgreSQL numeric round does for positive values; returns tenths. */
const pctTenths = (part: number, whole: number) => Math.floor((2000 * part + whole) / (2 * whole));
const pctText = (tenths: number) => `${Math.floor(tenths / 10)}.${tenths % 10}`;

const AS_OF = dayOf(2025, 12, 31);
const INACTIVE_DAYS = 90;

const SEGMENTS: [string, string][] = [
  ["Consumer", "Individuals paying for themselves, usually one seat."],
  ["Small business", "Teams of 2 to 20 people, self-serve purchase."],
  ["Mid-market", "Organisations buying 15 or more seats, often through a sales conversation."],
];
/** [name, price per seat in cents, max seats or null for unlimited] */
const PLANS: [string, number, number | null][] = [
  ["Personal", 900, 1],
  ["Starter", 1500, 5],
  ["Team", 3200, 50],
  ["Business", 5500, null],
];
const SEG_HAZARD = [0.05, 0.032, 0.016];
const SEG_MAX_PLAN = [2, 3, 4];
const REGIONS = ["North America", "Europe", "Asia Pacific", "Latin America"];
const CHANNELS: [string, number, number][] = [
  // [channel, cumulative weight, churn multiplier]
  ["Organic search", 0.3, 1],
  ["Paid social", 0.55, 1.35],
  ["Referral", 0.7, 0.7],
  ["Partner", 0.85, 0.85],
  ["Outbound sales", 1, 1],
];
const CANCEL: [string, number][] = [
  ["Price", 0.28],
  ["Missing features", 0.48],
  ["Switched to competitor", 0.66],
  ["No longer needed", 0.88],
  ["Poor support experience", 1],
];
const EVENTS: [string, number][] = [
  ["login", 0.6],
  ["report_export", 0.8],
  ["invite_sent", 0.93],
  ["integration_added", 1],
];
const CATEGORIES: [string, number][] = [
  ["How-to", 0.3],
  ["Bug", 0.55],
  ["Billing", 0.75],
  ["Account access", 0.88],
  ["Feature request", 1],
];
/** [priority, cumulative weight, min resolution days, resolution day span] */
const PRIORITIES: [string, number, number, number][] = [
  ["Low", 0.25, 2, 13],
  ["Normal", 0.75, 1, 7],
  ["High", 0.93, 0, 5],
  ["Urgent", 1, 0, 3],
];
const CSAT_NORMAL = [0.05, 0.13, 0.3, 0.65, 1];
const CSAT_PRE_CHURN = [0.25, 0.5, 0.75, 0.9, 1];

const FIRST = ["Alba", "Bram", "Cora", "Dex", "Edda", "Florin", "Gwen", "Hugo", "Iris", "Jarek", "Kira", "Lucan", "Mina", "Nils", "Oona", "Piet", "Rhea", "Soren", "Tamsin", "Ulric", "Vida", "Wim", "Xenia", "Yusuf", "Zora", "Anouk", "Bodhi", "Cyra"];
const LAST = ["Allerton", "Birchall", "Coldwell", "Draycott", "Eastham", "Fenwick", "Gorrell", "Halloran", "Iveson", "Jessop", "Kinsella", "Lowther", "Mallory", "Nettleton", "Oakhurst", "Prideaux", "Rookwood", "Stavely", "Trelawn", "Upcott", "Venning", "Whitlow", "Yeardley", "Zabel"];

interface Cust {
  signup: number;
  name: string;
  seg: number;
  region: string;
  channel: string;
  churnMult: number;
  engagement: number;
  dormantFrom: number | null;
  churnDay: number | null;
}

export function generateCustomer(seed = CUSTOMER_SEED): DatasetDoc {
  const r = prng(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const weighted = <T extends [string, number, ...unknown[]]>(xs: readonly T[]): T => {
    const u = r();
    return xs.find((x) => u < x[1]) ?? xs[xs.length - 1];
  };

  // Customers: monthly sign-ups grow from about 14 to 30; ids follow sign-up order.
  const custs: Cust[] = [];
  for (let m = 0; m < 24; m++) {
    const ms = dayOf(2024 + Math.floor(m / 12), (m % 12) + 1, 1);
    const len = dayOf(2024 + Math.floor((m + 1) / 12), ((m + 1) % 12) + 1, 1) - ms;
    const n = Math.round(14 + (14 * m) / 23) + Math.floor(r() * 5);
    for (let k = 0; k < n; k++) {
      const u = r();
      const seg = u < 0.45 ? 0 : u < 0.85 ? 1 : 2;
      const ch = weighted(CHANNELS);
      const signup = ms + Math.floor(r() * len);
      const dormant = r() < 0.14 ? signup + 60 + Math.floor(r() * 400) : null;
      custs.push({ signup, name: `${pick(FIRST)} ${pick(LAST)}`, seg, region: pick(REGIONS), channel: ch[0], churnMult: ch[2], engagement: 0.4 + 1.2 * r(), dormantFrom: dormant !== null && dormant < AS_OF ? dormant : null, churnDay: null });
    }
  }
  custs.sort((a, b) => a.signup - b.signup);
  const customers: Cell[][] = custs.map((c, i) => {
    let referrer: number | null = null;
    if (c.channel === "Referral") {
      if (i === 0) c.channel = "Organic search";
      else referrer = 1 + Math.floor(r() * i);
    }
    return [i + 1, c.name, c.seg + 1, c.region, c.channel, referrer, iso(c.signup)];
  });

  // Pass 1: subscription timelines.
  const subs: Cell[][] = [];
  const addSub = (cid: number, plan: number, seats: number, start: number) => {
    subs.push([subs.length + 1, cid, plan + 1, seats, money(PLANS[plan][1] * seats), iso(start), null, "active", null]);
    return subs[subs.length - 1];
  };
  custs.forEach((c, i) => {
    const cid = i + 1;
    let plan: number;
    let seats: number;
    if (c.seg === 0) [plan, seats] = r() < 0.85 ? [0, 1] : [1, 1 + Math.floor(r() * 2)];
    else if (c.seg === 1) [plan, seats] = r() < 0.55 ? [1, 2 + Math.floor(r() * 4)] : [2, 3 + Math.floor(r() * 13)];
    else [plan, seats] = r() < 0.6 ? [2, 15 + Math.floor(r() * 36)] : [3, 20 + Math.floor(r() * 131)];
    let cur = addSub(cid, plan, seats, c.signup);
    for (let k = 1; c.signup + 30 * k <= AS_OF; k++) {
      const t = c.signup + 30 * k;
      const hazard = SEG_HAZARD[c.seg] * c.churnMult * (k <= 3 ? 1.4 : 1) * (c.dormantFrom !== null && t >= c.dormantFrom ? 2 : 1);
      if (r() < hazard) {
        cur[6] = iso(t);
        cur[7] = "cancelled";
        cur[8] = c.dormantFrom !== null && t >= c.dormantFrom && r() < 0.5 ? "No longer needed" : weighted(CANCEL)[0];
        c.churnDay = t;
        break;
      }
      const v = r();
      if (v < 0.025 && plan + 1 < SEG_MAX_PLAN[c.seg]) {
        plan += 1;
        seats = plan === 1 ? seats : plan === 2 ? Math.max(seats, 3) + Math.floor(r() * 4) : Math.max(seats, 20) + Math.floor(r() * 20);
        seats = Math.min(seats, PLANS[plan][2] ?? seats);
      } else if (v > 0.994 && plan > 0) {
        plan -= 1;
        seats = Math.min(seats, PLANS[plan][2] ?? seats);
      } else continue;
      cur[6] = iso(t);
      cur[7] = "changed";
      cur = addSub(cid, plan, seats, t);
    }
  });

  // Pass 2: activity events and support tickets, each only while the customer is subscribed.
  const rawEvents: [number, number, string][] = [];
  const rawTickets: [number, number, string, string, number | null, number | null][] = [];
  custs.forEach((c, i) => {
    const cid = i + 1;
    const end = c.churnDay ?? AS_OF + 1;
    for (let ps = c.signup; ps < end; ps += 30) {
      const pe = Math.min(ps + 30, end);
      const preChurn60 = c.churnDay !== null && ps >= c.churnDay - 60;
      const preChurn90 = c.churnDay !== null && ps >= c.churnDay - 90;
      const dormantStart = c.dormantFrom ?? Infinity;
      // Activity: none once dormant; fades before a cancellation.
      const ae = Math.min(pe, dormantStart);
      if (ae > ps) {
        const n = Math.floor(r() * 2.6 * c.engagement * (preChurn60 ? 0.35 : 1));
        for (let k = 0; k < n; k++) rawEvents.push([ps + Math.floor(r() * (ae - ps)), cid, weighted(EVENTS)[0]]);
      }
      // Tickets: more for bigger customers and in the 90 days before a cancellation; few from dormant customers.
      const p = 0.07 * [1, 1.3, 2][c.seg] * (preChurn90 ? 3.5 : 1) * (ps >= dormantStart ? 0.3 : 1);
      if (r() < p) {
        const count = r() < 0.15 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const opened = ps + Math.floor(r() * (pe - ps));
          const [prio, , minDays, span] = weighted(PRIORITIES);
          const closed = opened + minDays + Math.floor(r() * (span + 1));
          let score: number | null = null;
          if (closed <= AS_OF && r() < 0.6) {
            const u = r();
            score = 1 + (preChurn90 ? CSAT_PRE_CHURN : CSAT_NORMAL).findIndex((x) => u < x);
          }
          rawTickets.push([opened, cid, weighted(CATEGORIES)[0], prio, closed <= AS_OF ? closed : null, score]);
        }
      }
    }
  });
  rawEvents.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  rawTickets.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const events: Cell[][] = rawEvents.map(([d, cid, type], i) => [i + 1, cid, iso(d), type]);
  const tickets: Cell[][] = rawTickets.map(([o, cid, cat, prio, cl, score], i) => [i + 1, cid, iso(o), cl === null ? null : iso(cl), cat, prio, score]);

  // Expected outcomes, computed here in integers and re-checked on PGlite by the dataset test.
  const active = subs.filter((s) => s[7] === "active");
  const mrr = PLANS.map((p, pi) => {
    const rows = active.filter((s) => s[2] === pi + 1);
    return { name: p[0], n: rows.length, cents: rows.reduce((acc, s) => acc + Math.round(Number(s[4]) * 100), 0) };
  })
    .filter((x) => x.n > 0)
    .map((x) => [x.name, String(x.n), money(x.cents)]);

  const churned = (i: number) => custs[i].churnDay !== null;
  const cohorts = new Map<string, { n: number; churned: number }>();
  custs.forEach((c, i) => {
    const d = iso(c.signup);
    const key = `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
    const b = cohorts.get(key) ?? { n: 0, churned: 0 };
    b.n += 1;
    if (churned(i)) b.churned += 1;
    cohorts.set(key, b);
  });
  const cohortRows = [...cohorts.keys()].sort().map((k) => {
    const b = cohorts.get(k)!;
    return [k, String(b.n), String(b.churned), pctText(pctTenths(b.churned, b.n))];
  });

  const lastEvent = new Map<number, number>();
  for (const [d, cid] of rawEvents) lastEvent.set(cid, Math.max(lastEvent.get(cid) ?? -1, d));
  const inactive = PLANS.map((p, pi) => ({
    name: p[0],
    n: active.filter((s) => s[2] === pi + 1 && (lastEvent.get(s[1] as number) ?? -1) <= AS_OF - INACTIVE_DAYS).length,
  }))
    .filter((x) => x.n > 0)
    .map((x) => [x.name, String(x.n)]);

  const ticketCount = new Map<number, number>();
  for (const t of rawTickets) ticketCount.set(t[1], (ticketCount.get(t[1]) ?? 0) + 1);
  const buckets = new Map<string, { n: number; churned: number }>();
  custs.forEach((_, i) => {
    const n = ticketCount.get(i + 1) ?? 0;
    const key = n === 0 ? "0 tickets" : n <= 2 ? "1-2 tickets" : "3+ tickets";
    const b = buckets.get(key) ?? { n: 0, churned: 0 };
    b.n += 1;
    if (churned(i)) b.churned += 1;
    buckets.set(key, b);
  });
  const bucketRows = ["0 tickets", "1-2 tickets", "3+ tickets"]
    .filter((k) => buckets.has(k))
    .map((k) => {
      const b = buckets.get(k)!;
      return [k, String(b.n), String(b.churned), pctText(pctTenths(b.churned, b.n))];
    });

  const tables: DatasetTable[] = [
    {
      name: "segments",
      description: "Customer segments used for pricing and reporting.",
      columns: [
        { name: "segment_id", type: "int", nullable: false, pk: true, description: "Segment identifier." },
        { name: "name", type: "text", nullable: false, description: "Segment name: Consumer, Small business or Mid-market." },
        { name: "description", type: "text", nullable: false, description: "Who belongs to the segment." },
      ],
      rows: SEGMENTS.map(([name, desc], i) => [i + 1, name, desc]),
    },
    {
      name: "plans",
      description: "Price plans. A subscription's monthly amount is price_per_seat times seats.",
      columns: [
        { name: "plan_id", type: "int", nullable: false, pk: true, description: "Plan identifier, cheapest first." },
        { name: "name", type: "text", nullable: false, description: "Plan name: Personal, Starter, Team or Business." },
        { name: "price_per_seat", type: "money", nullable: false, description: "Monthly list price per seat in dollars." },
        { name: "max_seats", type: "int", nullable: true, description: "Most seats the plan allows; NULL means unlimited." },
      ],
      rows: PLANS.map(([name, cents, max], i) => [i + 1, name, money(cents), max]),
    },
    {
      name: "customers",
      description: "Every customer account that signed up between 2024-01-01 and 2025-12-31, in sign-up order.",
      columns: [
        { name: "customer_id", type: "int", nullable: false, pk: true, description: "Customer identifier, assigned in sign-up order." },
        { name: "name", type: "text", nullable: false, description: "Synthetic account contact name (not a real person)." },
        { name: "segment_id", type: "int", nullable: false, ref: { table: "segments", column: "segment_id" }, description: "Customer segment." },
        { name: "region", type: "text", nullable: false, description: "Billing region: North America, Europe, Asia Pacific or Latin America." },
        { name: "acquisition_channel", type: "text", nullable: false, description: "How the customer found the product: Organic search, Paid social, Referral, Partner or Outbound sales." },
        { name: "referred_by_customer_id", type: "int", nullable: true, ref: { table: "customers", column: "customer_id" }, description: "Existing customer who referred this one; NULL unless the channel is Referral." },
        { name: "signup_date", type: "date", nullable: false, description: "Date the account was created; the first subscription starts the same day." },
      ],
      rows: customers,
    },
    {
      name: "subscriptions",
      description:
        "Subscription periods. A plan change closes one row (status changed) and opens the next on the same date. A customer is active when they have a row with status active; a churned customer's last row is cancelled.",
      columns: [
        { name: "subscription_id", type: "int", nullable: false, pk: true, description: "Subscription identifier." },
        { name: "customer_id", type: "int", nullable: false, ref: { table: "customers", column: "customer_id" }, description: "Customer who holds the subscription." },
        { name: "plan_id", type: "int", nullable: false, ref: { table: "plans", column: "plan_id" }, description: "Plan subscribed to." },
        { name: "seats", type: "int", nullable: false, description: "Number of paid seats." },
        { name: "monthly_amount", type: "money", nullable: false, description: "Monthly recurring revenue of this subscription in dollars (price_per_seat * seats)." },
        { name: "start_date", type: "date", nullable: false, description: "First day of the subscription period." },
        { name: "end_date", type: "date", nullable: true, description: "Date the period ended (not billed from this day); NULL while active." },
        { name: "status", type: "text", nullable: false, description: "active, changed (replaced by a plan change) or cancelled (customer churned)." },
        { name: "cancel_reason", type: "text", nullable: true, description: "Reason the customer gave for cancelling; NULL unless status is cancelled." },
      ],
      rows: subs,
    },
    {
      name: "activity_events",
      description: "Key product actions, in date order. Activity only happens while the customer is subscribed; some paying customers stop using the product.",
      columns: [
        { name: "event_id", type: "int", nullable: false, pk: true, description: "Event identifier, in date order." },
        { name: "customer_id", type: "int", nullable: false, ref: { table: "customers", column: "customer_id" }, description: "Customer whose user performed the action." },
        { name: "event_date", type: "date", nullable: false, description: "Date of the action." },
        { name: "event_type", type: "text", nullable: false, description: "login, report_export, invite_sent or integration_added." },
      ],
      rows: events,
    },
    {
      name: "support_tickets",
      description: "Support tickets, in the order they were opened.",
      columns: [
        { name: "ticket_id", type: "int", nullable: false, pk: true, description: "Ticket identifier, in opening order." },
        { name: "customer_id", type: "int", nullable: false, ref: { table: "customers", column: "customer_id" }, description: "Customer who opened the ticket." },
        { name: "opened_date", type: "date", nullable: false, description: "Date the ticket was opened." },
        { name: "closed_date", type: "date", nullable: true, description: "Date the ticket was resolved; NULL while still open on 2025-12-31." },
        { name: "category", type: "text", nullable: false, description: "How-to, Bug, Billing, Account access or Feature request." },
        { name: "priority", type: "text", nullable: false, description: "Low, Normal, High or Urgent." },
        { name: "satisfaction_score", type: "int", nullable: true, description: "Post-resolution survey score 1 (very unhappy) to 5 (very happy); NULL when the ticket is open or the survey was not answered." },
      ],
      rows: tickets,
    },
  ];

  const churnedExpr = "NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = cu.customer_id AND s.status = 'active')";
  return {
    id: "customer",
    version: 1,
    title: "Customer analytics",
    description: "Two years of customers for a subscription software product: segments, plans, subscriptions, product activity and support tickets.",
    context:
      "You are the customer analyst for a subscription software product sold per seat. The company acquired customers steadily through 2024 and 2025, but the customer success team believes churn is rising and that some paying customers have quietly stopped using the product. They want churn by sign-up cohort, the monthly recurring revenue at risk, and early warning signals from activity and support tickets. All figures are as of 2025-12-31.",
    objectives: [
      "Define an active and a churned customer from a subscription history with plan changes.",
      "Build sign-up cohorts and compare churn rates between them.",
      "Find paying customers with no activity in the last 90 days (anti-join with NOT EXISTS or LEFT JOIN ... IS NULL).",
      "Relate support ticket volume and satisfaction to churn, handling NULL scores and open tickets.",
      "Compute monthly recurring revenue by plan from active subscriptions.",
    ],
    licence: { kind: "original", text: "Original synthetic data generated by DataForge from a fixed seed. Names are random combinations of invented first and last names. No real company, person or record." },
    provenance: { generator: "src/site/lib/lab/datasets/generate/customer.ts", seed, generatedAt: "deterministic" },
    related: ["case:customer-churn-drivers#cancel-reasons", "case:customer-churn-drivers#churn-by-cohort", "case:customer-churn-drivers#churn-by-tickets", "case:customer-churn-drivers#satisfaction-gap", "case:customer-inactive-accounts#mrr-by-plan", "case:customer-inactive-accounts#inactive-by-plan", "case:customer-inactive-accounts#risk-by-segment", "case:customer-inactive-accounts#call-list"],
    ddl: ddlOf(tables),
    sample: Object.fromEntries(tables.map((t) => [t.name, t.rows.slice(0, 3)])),
    tables,
    outcomes: [
      {
        id: "mrr-by-plan",
        question: "Monthly recurring revenue on 2025-12-31 by plan: number of active subscriptions and the sum of their monthly amounts.",
        sql: "SELECT p.name, COUNT(*) AS subscriptions, SUM(s.monthly_amount) AS mrr FROM subscriptions s JOIN plans p ON p.plan_id = s.plan_id WHERE s.status = 'active' GROUP BY p.plan_id, p.name ORDER BY p.plan_id",
        answer: mrr,
      },
      {
        id: "churn-by-signup-quarter",
        question: "For each sign-up quarter, how many customers signed up, how many have churned (no active subscription on 2025-12-31), and the churn percentage with one decimal.",
        sql: `WITH c AS (SELECT to_char(cu.signup_date, 'YYYY-"Q"Q') AS cohort, ${churnedExpr} AS churned FROM customers cu) SELECT cohort, COUNT(*) AS customers, COUNT(*) FILTER (WHERE churned) AS churned, ROUND(100.0 * COUNT(*) FILTER (WHERE churned) / COUNT(*), 1) AS churn_pct FROM c GROUP BY cohort ORDER BY cohort`,
        answer: cohortRows,
      },
      {
        id: "inactive-paying-customers-by-plan",
        question: `Customers with an active subscription but no activity event in the ${INACTIVE_DAYS} days ending 2025-12-31 (event_date after 2025-10-02), by plan.`,
        sql: `SELECT p.name, COUNT(*) AS inactive_customers FROM subscriptions s JOIN plans p ON p.plan_id = s.plan_id WHERE s.status = 'active' AND NOT EXISTS (SELECT 1 FROM activity_events e WHERE e.customer_id = s.customer_id AND e.event_date > DATE '2025-12-31' - ${INACTIVE_DAYS}) GROUP BY p.plan_id, p.name ORDER BY p.plan_id`,
        answer: inactive,
      },
      {
        id: "churn-by-ticket-volume",
        question: "Churn percentage by lifetime support ticket volume (0, 1-2, 3 or more tickets).",
        sql: `WITH c AS (SELECT (SELECT COUNT(*) FROM support_tickets k WHERE k.customer_id = cu.customer_id) AS n, ${churnedExpr} AS churned FROM customers cu) SELECT CASE WHEN n = 0 THEN '0 tickets' WHEN n <= 2 THEN '1-2 tickets' ELSE '3+ tickets' END AS tickets, COUNT(*) AS customers, COUNT(*) FILTER (WHERE churned) AS churned, ROUND(100.0 * COUNT(*) FILTER (WHERE churned) / COUNT(*), 1) AS churn_pct FROM c GROUP BY 1 ORDER BY 1`,
        answer: bucketRows,
      },
    ],
  };
}

/** Registry hook: every generator module exports `generate()` (the dataset test discovers generators by file name). */
export const generate = (): DatasetDoc => generateCustomer();
