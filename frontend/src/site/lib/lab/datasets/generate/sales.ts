/**
 * Deterministic generator for the original "sales" dataset (Phase 6 stage 0 spike).
 * The committed snapshot src/site/content/datasets/sales/dataset.json must equal generateSales() (test). To regenerate:
 *   DATASET_WRITE=1 TZ=UTC npx vitest run src/test/siteLabDataset.test.ts
 * All names are synthetic; no real company, person or record is represented.
 */
import type { Cell, DatasetDoc, DatasetTable } from "../../contract";
import { ddlOf } from "../loader";

export const SALES_SEED = 20261204;

/** mulberry32: small seeded PRNG, stable across engines. */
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
const day = (n: number) => new Date(Date.UTC(2025, 0, 1 + n)).toISOString().slice(0, 10);

const REGIONS = ["North", "South", "East", "West"];
const FIRST = ["Ari", "Bela", "Cato", "Dara", "Emil", "Fenn", "Gia", "Hale", "Ines", "Joss", "Kemi", "Lior", "Mara", "Nico", "Oren", "Pia"];
const LAST = ["Ashby", "Brook", "Corran", "Dell", "Ember", "Frost", "Garrow", "Holt", "Ivers", "Juno", "Kestrel", "Lark"];
const SEGMENTS = ["Retail", "Business", "Education"];
const PRODUCTS: [string, string, number][] = [
  ["Ledger Notebook A5", "Stationery", 650],
  ["Ledger Notebook A4", "Stationery", 890],
  ["Gel Pen Set", "Stationery", 420],
  ["Desk Planner", "Stationery", 1250],
  ["Sticky Notes, 12 pack", "Stationery", 380],
  ["Cable, braided 2m", "Electronics", 1490],
  ["USB-C Hub", "Electronics", 3990],
  ["Wireless Mouse", "Electronics", 2450],
  ["Laptop Stand", "Electronics", 3200],
  ["Desk Lamp", "Electronics", 2890],
  ["Office Chair Cushion", "Furniture", 2100],
  ["Monitor Riser", "Furniture", 2750],
  ["Filing Box", "Furniture", 1180],
  ["Footrest", "Furniture", 1990],
  ["Coffee Beans 1kg", "Pantry", 1790],
  ["Green Tea 100 bags", "Pantry", 690],
  ["Water Bottle", "Pantry", 1150],
  ["Snack Box", "Pantry", 2400],
];
const DISCOUNTS = [0, 0, 0, 10, 20];

export function generateSales(seed = SALES_SEED): DatasetDoc {
  const r = prng(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];

  const regions: Cell[][] = REGIONS.map((name, i) => [i + 1, name]);
  const customers: Cell[][] = [];
  for (let id = 1; id <= 120; id++) {
    const signup = Math.floor(r() * 300);
    customers.push([id, `${pick(FIRST)} ${pick(LAST)}`, pick(SEGMENTS), 1 + Math.floor(r() * REGIONS.length), day(signup - 200)]);
  }
  const products: Cell[][] = PRODUCTS.map(([name, cat, cents], i) => [i + 1, name, cat, money(cents)]);

  const orders: Cell[][] = [];
  const items: Cell[][] = [];
  let itemId = 1;
  for (let id = 1; id <= 800; id++) {
    const cust = customers[Math.floor(r() * customers.length)];
    const status = r() < 0.06 ? "cancelled" : "completed";
    orders.push([id, cust[0], day(Math.floor(r() * 365)), status]);
    const lines = 1 + Math.floor(r() * 4);
    for (let l = 0; l < lines; l++) {
      const p = Math.floor(r() * PRODUCTS.length);
      items.push([itemId++, id, p + 1, 1 + Math.floor(r() * 5), money(PRODUCTS[p][2]), pick(DISCOUNTS)]);
    }
  }

  // Expected outcomes, computed here in integer cents and re-checked on PGlite by the dataset test.
  const completed = new Set(orders.filter((o) => o[3] === "completed").map((o) => o[0]));
  const regionOf = new Map(customers.map((c) => [c[0], c[3]]));
  const orderCust = new Map(orders.map((o) => [o[0], o[1]]));
  const byRegion = new Map<number, number>();
  let total = 0;
  for (const it of items) {
    if (!completed.has(it[1])) continue;
    const cents = Math.round(Number(it[4]) * 100);
    const line = (cents * Number(it[3]) * (100 - Number(it[5]))) / 100; // exact: prices are multiples of 10 cents
    total += line;
    const reg = Number(regionOf.get(orderCust.get(it[1]) ?? -1));
    byRegion.set(reg, (byRegion.get(reg) ?? 0) + line);
  }
  const regionRows = [...byRegion.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([reg, c]) => [REGIONS[reg - 1], money(c)]);

  const tables: DatasetTable[] = [
    {
      name: "regions",
      description: "Sales regions.",
      columns: [
        { name: "region_id", type: "int", nullable: false, pk: true, description: "Region identifier." },
        { name: "name", type: "text", nullable: false, description: "Region name." },
      ],
      rows: regions,
    },
    {
      name: "customers",
      description: "Customers who placed at least one order or signed up.",
      columns: [
        { name: "customer_id", type: "int", nullable: false, pk: true, description: "Customer identifier." },
        { name: "name", type: "text", nullable: false, description: "Synthetic customer name (not a real person)." },
        { name: "segment", type: "text", nullable: false, description: "Retail, Business or Education." },
        { name: "region_id", type: "int", nullable: false, ref: { table: "regions", column: "region_id" }, description: "Home region." },
        { name: "signup_date", type: "date", nullable: false, description: "Date the customer account was created." },
      ],
      rows: customers,
    },
    {
      name: "products",
      description: "Catalogue of products with list price.",
      columns: [
        { name: "product_id", type: "int", nullable: false, pk: true, description: "Product identifier." },
        { name: "name", type: "text", nullable: false, description: "Product name." },
        { name: "category", type: "text", nullable: false, description: "Stationery, Electronics, Furniture or Pantry." },
        { name: "list_price", type: "money", nullable: false, description: "Current list price in dollars." },
      ],
      rows: products,
    },
    {
      name: "orders",
      description: "One row per order in calendar year 2025.",
      columns: [
        { name: "order_id", type: "int", nullable: false, pk: true, description: "Order identifier." },
        { name: "customer_id", type: "int", nullable: false, ref: { table: "customers", column: "customer_id" }, description: "Customer who placed the order." },
        { name: "order_date", type: "date", nullable: false, description: "Date the order was placed." },
        { name: "status", type: "text", nullable: false, description: "completed or cancelled; cancelled orders earn no revenue." },
      ],
      rows: orders,
    },
    {
      name: "order_items",
      description: "Order lines. Revenue of a line = quantity * unit_price * (100 - discount_pct) / 100.",
      columns: [
        { name: "item_id", type: "int", nullable: false, pk: true, description: "Order line identifier." },
        { name: "order_id", type: "int", nullable: false, ref: { table: "orders", column: "order_id" }, description: "Order this line belongs to." },
        { name: "product_id", type: "int", nullable: false, ref: { table: "products", column: "product_id" }, description: "Product sold." },
        { name: "quantity", type: "int", nullable: false, description: "Units sold, 1 to 5." },
        { name: "unit_price", type: "money", nullable: false, description: "Price per unit at the time of the order." },
        { name: "discount_pct", type: "int", nullable: false, description: "Discount in percent: 0, 10 or 20." },
      ],
      rows: items,
    },
  ];

  const revenueExpr = "SUM(i.quantity * i.unit_price * (100 - i.discount_pct) / 100)";
  return {
    id: "sales",
    version: 1,
    title: "Sales analytics",
    description: "A year of orders for a small office-supplies seller: regions, customers, products, orders and order lines.",
    context:
      "You are the analyst for a small office-supplies seller. Leadership wants to know where revenue comes from, which products sell, and how much revenue cancellations remove.",
    objectives: [
      "Join a star-like schema (orders, lines, products, customers, regions).",
      "Compute revenue with discounts and exclude cancelled orders.",
      "Aggregate by region, category and month.",
    ],
    licence: { kind: "original", text: "Original synthetic data generated by DataForge from a fixed seed. No real records." },
    provenance: { generator: "src/site/lib/lab/datasets/generate/sales.ts", seed, generatedAt: "deterministic" },
    related: ["case:sales-monthly-revenue#orders-per-month", "case:sales-monthly-revenue#monthly-revenue", "case:sales-monthly-revenue#month-over-month", "case:sales-monthly-revenue#year-to-date", "case:sales-top-products#revenue-by-category", "case:sales-top-products#top-five-products", "case:sales-top-products#share-of-category", "case:sales-top-products#best-product-per-region"],
    ddl: ddlOf(tables),
    sample: Object.fromEntries(tables.map((t) => [t.name, t.rows.slice(0, 3)])),
    tables,
    outcomes: [
      {
        id: "total-revenue",
        question: "Total revenue from completed orders.",
        sql: `SELECT ${revenueExpr}::numeric(12,2) FROM order_items i JOIN orders o ON o.order_id = i.order_id WHERE o.status = 'completed'`,
        answer: [[money(total)]],
      },
      {
        id: "revenue-by-region",
        question: "Revenue from completed orders by region, highest first.",
        sql: `SELECT g.name, ${revenueExpr}::numeric(12,2) AS revenue FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN customers c ON c.customer_id = o.customer_id JOIN regions g ON g.region_id = c.region_id WHERE o.status = 'completed' GROUP BY g.region_id, g.name ORDER BY revenue DESC, g.region_id`,
        answer: regionRows,
      },
    ],
  };
}

/** Registry hook: every generator module exports `generate()` (the dataset test discovers generators by file name). */
export const generate = (): DatasetDoc => generateSales();
