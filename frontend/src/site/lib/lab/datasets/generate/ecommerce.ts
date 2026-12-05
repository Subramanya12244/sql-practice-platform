/**
 * Deterministic generator for the original "ecommerce" dataset (Phase 6 stage 1).
 * A consumer web shop over January to June 2025: users, sessions (with the furthest funnel step reached), carts, orders,
 * payment attempts and returns. Distinct from `sales` (B2B orders by region with product lines): this dataset is about the
 * visitor funnel, checkout payments and post-purchase returns.
 * The committed snapshot src/site/content/datasets/ecommerce/dataset.json must equal generate() (test). To regenerate:
 *   DATASET_WRITE=1 DATASET_ONLY=ecommerce TZ=UTC npx vitest run src/test/siteLabDataset.test.ts
 * All identifiers are synthetic; no real company, brand, person or record is represented.
 *
 * Invariants the generator keeps (and later case studies may rely on):
 *  - furthest_step = 'purchase' exactly when the session has a cart with an order; 'checkout' or 'cart' exactly when the
 *    session has a cart without an order (checkout_started = 1 for 'checkout'); 'landing'/'product' sessions have no cart.
 *  - Anonymous sessions (user_id NULL) never go past 'cart'; their carts have user_id NULL; every order has a user.
 *  - orders.total = subtotal - discount + shipping; captured payments of an order sum to its total, except for the
 *    deliberately double-charged orders, which carry one extra captured payment of the full total (same date, method and
 *    amount; distinct payment_id and provider_ref).
 *  - Retried payments: a 'failed' attempt followed by a 'captured' one of the same amount (not a double charge).
 *  - Split payments: a gift-card part and a card part of different amounts.
 */
import type { Cell, DatasetDoc, DatasetTable } from "../../contract";
import { ddlOf } from "../loader";

export const ECOMMERCE_SEED = 20261205;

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

const money = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
/** Day n counted from 2025-01-01 (n may be negative). */
const day = (n: number) => new Date(Date.UTC(2025, 0, 1 + n)).toISOString().slice(0, 10);
/** ROUND(100.0 * num / den, 2) as integer hundredths, half away from zero (PostgreSQL numeric rounding; values >= 0). */
const pctHundredths = (num: number, den: number) => Math.floor((20000 * num + den) / (2 * den));

const PERIOD_DAYS = 181; // 2025-01-01 .. 2025-06-30
const USERS = 520;
const SESSIONS = 3000;

const STEPS = ["landing", "product", "cart", "checkout", "purchase"] as const;
type Step = (typeof STEPS)[number];
const CHANNELS = ["organic", "paid_search", "social", "email", "referral"];
const USER_REGIONS = ["North", "South", "East", "West", "Central"];
const SOURCES = ["direct", "organic", "paid_search", "social", "email"];
const METHODS = ["card", "card", "card", "wallet", "wallet", "bank_transfer"];
const REASONS = ["damaged", "wrong_size", "not_as_described", "changed_mind", "late_delivery"];
const COUPONS = ["WELCOME10", "SPRING10", "LOYAL10"];

/** Per-device probabilities of moving on from one step to the next (product, cart, checkout, purchase). */
const ADVANCE: Record<string, [number, number, number, number]> = {
  desktop: [0.76, 0.46, 0.72, 0.84],
  mobile: [0.7, 0.4, 0.62, 0.7],
  tablet: [0.72, 0.42, 0.66, 0.77],
};

export function generateEcommerce(seed = ECOMMERCE_SEED): DatasetDoc {
  const r = prng(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const refs = new Set<string>();
  const providerRef = () => {
    for (;;) {
      const s = `PX-${Math.floor(r() * 0xffffffff).toString(16).toUpperCase().padStart(8, "0")}`;
      if (!refs.has(s)) {
        refs.add(s);
        return s;
      }
    }
  };

  // Users: signed up from 2024-01-01 (day -366) to 2025-06-20, so some users have no session in the period.
  const users: Cell[][] = [];
  const signupDay: number[] = [0];
  const signups = Array.from({ length: USERS }, () => int(-366, PERIOD_DAYS - 11)).sort((a, b) => a - b);
  for (let id = 1; id <= USERS; id++) {
    const d = signups[id - 1];
    signupDay.push(d);
    users.push([id, day(d), pick(CHANNELS), pick(USER_REGIONS), r() < 0.58 ? 1 : 0]);
  }

  // Sessions in date order. About a fifth are anonymous (not signed in).
  const sessionDays = Array.from({ length: SESSIONS }, () => int(0, PERIOD_DAYS - 1)).sort((a, b) => a - b);
  const sessions: Cell[][] = [];
  const carts: Cell[][] = [];
  const orders: Cell[][] = [];
  const payments: Cell[][] = [];
  const returns: Cell[][] = [];
  const stepCount = new Map<Step, number>();
  const deviceStats = new Map<string, { sessions: number; purchases: number }>();

  for (let sid = 1; sid <= SESSIONS; sid++) {
    const d = sessionDays[sid - 1];
    let user: number | null = null;
    if (r() >= 0.18) {
      // Signed-in session: a user who had already signed up on that day (users are sorted by signup date).
      let eligible = 0;
      while (eligible < USERS && signupDay[eligible + 1] <= d) eligible++;
      if (eligible > 0) user = 1 + Math.floor(r() * eligible);
    }
    const u = r();
    const device = u < 0.56 ? "mobile" : u < 0.9 ? "desktop" : "tablet";
    const source = pick(SOURCES);
    const adv = ADVANCE[device];
    let rank = 0;
    while (rank < 4 && r() < adv[rank]) rank++;
    if (user === null && rank > 2) rank = 2; // checkout requires signing in
    const step = STEPS[rank];
    const pages = rank === 0 ? 1 : rank + 1 + int(0, 8);
    sessions.push([sid, user, day(d), device, source, pages, step]);
    stepCount.set(step, (stepCount.get(step) ?? 0) + 1);
    const ds = deviceStats.get(device) ?? { sessions: 0, purchases: 0 };
    ds.sessions++;
    if (step === "purchase") ds.purchases++;
    deviceStats.set(device, ds);

    if (rank < 2) continue;
    const items = int(1, 6);
    let subtotal = 0;
    for (let i = 0; i < items; i++) subtotal += int(6, 95) * 100 + pick([0, 0, 49, 95, 99]);
    const cartId = carts.length + 1;
    carts.push([cartId, sid, user, day(d), items, money(subtotal), rank >= 3 ? 1 : 0]);
    if (rank < 4 || user === null) continue;

    // Order. Shipping is free from 50.00; a coupon takes 10% (floored to the cent) off the subtotal.
    const orderId = orders.length + 1;
    const coupon = r() < 0.2 ? pick(COUPONS) : null;
    const discount = coupon ? Math.floor(subtotal / 10) : 0;
    const shipping = subtotal >= 5000 ? 0 : 499;
    const total = subtotal - discount + shipping;
    const status = r() < 0.05 ? "cancelled" : d >= PERIOD_DAYS - 8 ? "shipped" : "delivered";
    orders.push([orderId, user, cartId, day(d), items, money(subtotal), money(discount), money(shipping), money(total), coupon, status]);

    // Payments.
    const pay = (method: string, cents: number, st: string) => payments.push([payments.length + 1, orderId, day(d), method, money(cents), st, providerRef()]);
    const method = pick(METHODS);
    if (status === "cancelled") {
      pay(method, total, "voided");
      continue;
    }
    const roll = r();
    const split = roll < 0.06 && total > 3000;
    if (split) {
      // Split: a gift card covers a round part, a card the rest (amounts differ by construction).
      const part = total > 6000 ? 2500 : 1000;
      pay("gift_card", part, "captured");
      pay("card", total - part, "captured");
    } else if (roll < 0.15) {
      // Retry: the first attempt failed, the second was captured.
      pay(method, total, "failed");
      pay(method, total, "captured");
    } else {
      pay(method, total, "captured");
    }
    if (status === "delivered" && !split && r() < 0.025) pay(method, total, "captured"); // double charge (a real duplicate to find)

    // Returns on delivered orders. refund_amount is NULL until a refund is issued.
    if (status === "delivered" && r() < 0.13) {
      const st = r() < 0.7 ? "refunded" : r() < 0.5 ? "pending" : "rejected";
      const goods = subtotal - discount;
      const refund = st === "refunded" ? (r() < 0.25 ? Math.floor(goods / 2) : goods) : null;
      returns.push([returns.length + 1, orderId, day(d + int(2, 24)), pick(REASONS), st, refund === null ? null : money(refund)]);
    }
  }

  // ---- Expected outcomes, computed here (integer cents) and re-checked on PGlite by the dataset test. ----
  let reach = SESSIONS;
  const funnelRows = STEPS.map((s) => {
    const row = [s, String(reach)];
    reach -= stepCount.get(s) ?? 0;
    return row;
  });
  const deviceRows = [...deviceStats.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dev, s]) => [dev, String(s.sessions), String(s.purchases), money(pctHundredths(s.purchases, s.sessions))]);

  const captured = new Map<string, number>();
  for (const p of payments) {
    if (p[5] !== "captured") continue;
    const k = `${p[1]}|${p[4]}`;
    captured.set(k, (captured.get(k) ?? 0) + 1);
  }
  let dupOrders = 0;
  let dupCents = 0;
  for (const [k, n] of captured) {
    if (n < 2) continue;
    dupOrders++;
    dupCents += (n - 1) * Math.round(Number(k.split("|")[1]) * 100);
  }

  const byReason = new Map<string, { n: number; cents: number }>();
  for (const rt of returns) {
    const e = byReason.get(String(rt[3])) ?? { n: 0, cents: 0 };
    e.n++;
    if (rt[5] !== null) e.cents += Math.round(Number(rt[5]) * 100);
    byReason.set(String(rt[3]), e);
  }
  const reasonRows = [...byReason.entries()]
    .sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))
    .map(([reason, e]) => [reason, String(e.n), money(e.cents)]);

  const tables: DatasetTable[] = [
    {
      name: "users",
      description: "Registered shop accounts. Some signed up before 2025 and some never visit in the period.",
      columns: [
        { name: "user_id", type: "int", nullable: false, pk: true, description: "Account identifier." },
        { name: "signup_date", type: "date", nullable: false, description: "Date the account was created (2024-01-01 to 2025-06-20)." },
        { name: "acquisition_channel", type: "text", nullable: false, description: "How the user first found the shop: organic, paid_search, social, email or referral." },
        { name: "region", type: "text", nullable: false, description: "Home delivery region: North, South, East, West or Central." },
        { name: "marketing_opt_in", type: "int", nullable: false, description: "1 if the user agreed to marketing email, else 0." },
      ],
      rows: users,
    },
    {
      name: "sessions",
      description: "One row per website visit from 2025-01-01 to 2025-06-30, with the furthest funnel step the visit reached.",
      columns: [
        { name: "session_id", type: "int", nullable: false, pk: true, description: "Visit identifier, in date order." },
        { name: "user_id", type: "int", nullable: true, ref: { table: "users", column: "user_id" }, description: "Signed-in user; NULL for an anonymous visit (anonymous visits cannot check out)." },
        { name: "session_date", type: "date", nullable: false, description: "Date of the visit." },
        { name: "device", type: "text", nullable: false, description: "mobile, desktop or tablet." },
        { name: "traffic_source", type: "text", nullable: false, description: "Where this visit came from: direct, organic, paid_search, social or email." },
        { name: "pages_viewed", type: "int", nullable: false, description: "Pages viewed in the visit; 1 means the visitor bounced from the landing page." },
        { name: "furthest_step", type: "text", nullable: false, description: "Funnel step reached, in order: landing, product, cart, checkout, purchase. A visit that reached a step also passed every earlier step." },
      ],
      rows: sessions,
    },
    {
      name: "carts",
      description: "Shopping carts. A cart exists for every session that reached the cart step; it either became an order or was abandoned.",
      columns: [
        { name: "cart_id", type: "int", nullable: false, pk: true, description: "Cart identifier." },
        { name: "session_id", type: "int", nullable: false, ref: { table: "sessions", column: "session_id" }, description: "Visit in which the cart was built (one cart per session)." },
        { name: "user_id", type: "int", nullable: true, ref: { table: "users", column: "user_id" }, description: "Owner of the cart; NULL for an anonymous cart." },
        { name: "created_date", type: "date", nullable: false, description: "Date the cart was created (same as the session date)." },
        { name: "item_count", type: "int", nullable: false, description: "Number of items in the cart, 1 to 6." },
        { name: "cart_value", type: "money", nullable: false, description: "Value of the items in the cart before discount and shipping." },
        { name: "checkout_started", type: "int", nullable: false, description: "1 if the visitor started checkout with this cart, else 0." },
      ],
      rows: carts,
    },
    {
      name: "orders",
      description: "Orders placed from carts. total = subtotal - discount + shipping; cancelled orders were never charged.",
      columns: [
        { name: "order_id", type: "int", nullable: false, pk: true, description: "Order identifier, in date order." },
        { name: "user_id", type: "int", nullable: false, ref: { table: "users", column: "user_id" }, description: "Customer who placed the order." },
        { name: "cart_id", type: "int", nullable: false, ref: { table: "carts", column: "cart_id" }, description: "Cart the order was placed from (one order per cart at most)." },
        { name: "order_date", type: "date", nullable: false, description: "Date the order was placed." },
        { name: "item_count", type: "int", nullable: false, description: "Number of items ordered." },
        { name: "subtotal", type: "money", nullable: false, description: "Value of the items before discount and shipping." },
        { name: "discount", type: "money", nullable: false, description: "Coupon discount: 10% of the subtotal, rounded down to the cent; 0.00 without a coupon." },
        { name: "shipping", type: "money", nullable: false, description: "Shipping fee: 4.99 below a 50.00 subtotal, otherwise 0.00." },
        { name: "total", type: "money", nullable: false, description: "Amount the customer owes: subtotal - discount + shipping." },
        { name: "coupon_code", type: "text", nullable: true, description: "Coupon used, or NULL when no coupon was applied." },
        { name: "status", type: "text", nullable: false, description: "delivered, shipped (still in transit at the end of June) or cancelled." },
      ],
      rows: orders,
    },
    {
      name: "payments",
      description:
        "Payment attempts. A failed attempt may be followed by a captured retry; a split payment has a gift-card part and a card part; a cancelled order has one voided authorisation. A few orders were charged twice by mistake.",
      columns: [
        { name: "payment_id", type: "int", nullable: false, pk: true, description: "Payment attempt identifier." },
        { name: "order_id", type: "int", nullable: false, ref: { table: "orders", column: "order_id" }, description: "Order being paid." },
        { name: "paid_date", type: "date", nullable: false, description: "Date of the attempt." },
        { name: "method", type: "text", nullable: false, description: "card, wallet, bank_transfer or gift_card." },
        { name: "amount", type: "money", nullable: false, description: "Amount of the attempt." },
        { name: "status", type: "text", nullable: false, description: "captured (money taken), failed (declined, no money taken) or voided (authorisation released)." },
        { name: "provider_ref", type: "text", nullable: false, description: "Payment processor reference; unique per attempt, even for an accidental second charge." },
      ],
      rows: payments,
    },
    {
      name: "returns",
      description: "Return requests on delivered orders. Refunds cover goods only (subtotal - discount), sometimes half of it for a partial return.",
      columns: [
        { name: "return_id", type: "int", nullable: false, pk: true, description: "Return request identifier." },
        { name: "order_id", type: "int", nullable: false, ref: { table: "orders", column: "order_id" }, description: "Order being returned." },
        { name: "requested_date", type: "date", nullable: false, description: "Date the return was requested (2 to 24 days after the order)." },
        { name: "reason", type: "text", nullable: false, description: "damaged, wrong_size, not_as_described, changed_mind or late_delivery." },
        { name: "status", type: "text", nullable: false, description: "refunded, pending or rejected." },
        { name: "refund_amount", type: "money", nullable: true, description: "Amount refunded; NULL while pending and for rejected returns." },
      ],
      rows: returns,
    },
  ];

  const stepRank = "CASE s.furthest_step WHEN 'landing' THEN 1 WHEN 'product' THEN 2 WHEN 'cart' THEN 3 WHEN 'checkout' THEN 4 WHEN 'purchase' THEN 5 END";
  return {
    id: "ecommerce",
    version: 1,
    title: "E-commerce funnel and payments",
    description:
      "Six months of a consumer web shop: users, website sessions with their furthest funnel step, carts, orders, payment attempts and returns.",
    context:
      "You are the analyst for a small online shop selling home and lifestyle goods to consumers. The product team wants to know where visitors drop out of the funnel and whether mobile converts worse than desktop; finance suspects some customers were charged twice; operations wants to understand returns and refunds.",
    objectives: [
      "Measure a conversion funnel from session-level data and compare conversion by device.",
      "Tell genuine duplicate charges apart from retries and split payments that only look like duplicates.",
      "Handle NULLs that carry meaning (anonymous visits, pending refunds, orders without a coupon).",
      "Reconcile order totals with captured payments and refunds.",
    ],
    licence: { kind: "original", text: "Original synthetic data generated by DataForge from a fixed seed. No real records, people, brands or companies." },
    provenance: { generator: "src/site/lib/lab/datasets/generate/ecommerce.ts", seed, generatedAt: "deterministic" },
    related: ["py:cart-line-total", "py:validate-transactions", "py:sessionize-events", "case:ecommerce-duplicate-payments#payment-status", "case:ecommerce-duplicate-payments#multi-capture-orders", "case:ecommerce-duplicate-payments#true-duplicates", "case:ecommerce-duplicate-payments#refund-summary", "case:ecommerce-duplicate-payments#capture-vs-total", "case:ecommerce-purchase-behaviour#conversion-by-device", "case:ecommerce-purchase-behaviour#coupon-vs-full-price", "case:ecommerce-purchase-behaviour#repeat-buyers", "case:ecommerce-purchase-behaviour#repeat-rate-by-channel"],
    ddl: ddlOf(tables),
    sample: Object.fromEntries(tables.map((t) => [t.name, t.rows.slice(0, 3)])),
    tables,
    outcomes: [
      {
        id: "funnel-reach",
        question: "How many sessions reached each funnel step (a session that reached a later step also counts for every earlier step)?",
        sql: `SELECT v.step, COUNT(s.session_id) AS sessions FROM (VALUES (1, 'landing'), (2, 'product'), (3, 'cart'), (4, 'checkout'), (5, 'purchase')) AS v(rank, step) LEFT JOIN sessions s ON ${stepRank} >= v.rank GROUP BY v.rank, v.step ORDER BY v.rank`,
        answer: funnelRows,
      },
      {
        id: "conversion-by-device",
        question: "Sessions, purchasing sessions and session conversion rate (percent, 2 decimals) by device.",
        sql: "SELECT device, COUNT(*) AS sessions, COUNT(*) FILTER (WHERE furthest_step = 'purchase') AS purchases, ROUND(100.0 * COUNT(*) FILTER (WHERE furthest_step = 'purchase') / COUNT(*), 2) AS conversion_pct FROM sessions GROUP BY device ORDER BY device",
        answer: deviceRows,
      },
      {
        id: "double-charges",
        question: "How many orders were captured more than once for the same amount, and how much was overcharged in total?",
        sql: "SELECT COUNT(*) AS orders, COALESCE(SUM(extra), 0)::numeric(12,2) AS overcharged FROM (SELECT order_id, amount, (COUNT(*) - 1) * amount AS extra FROM payments WHERE status = 'captured' GROUP BY order_id, amount HAVING COUNT(*) > 1) d",
        answer: [[String(dupOrders), money(dupCents)]],
      },
      {
        id: "returns-by-reason",
        question: "Return requests and amount refunded so far by reason, most requests first.",
        sql: "SELECT reason, COUNT(*) AS requests, COALESCE(SUM(refund_amount), 0)::numeric(12,2) AS refunded FROM returns GROUP BY reason ORDER BY requests DESC, reason",
        answer: reasonRows,
      },
    ],
  };
}

/** Registry hook: every generator module exports `generate()` (the dataset test discovers generators by file name). */
export const generate = (): DatasetDoc => generateEcommerce();
