/**
 * Deterministic generator for the original "inventory" dataset (Phase 6 stage 1).
 * Three distribution centres stocking 36 SKUs from six suppliers over 2025-01-01 to 2025-03-31: an opening balance, daily
 * shipments, receipts against purchase orders, cycle-count adjustments, and weekly stock snapshots.
 * The committed snapshot src/site/content/datasets/inventory/dataset.json must equal generate() (test). To regenerate:
 *   DATASET_WRITE=1 DATASET_ONLY=inventory TZ=UTC npx vitest run src/test/siteLabDataset.test.ts
 * All names are synthetic; no real company, brand, person or record is represented.
 *
 * Invariants the generator keeps (and later case studies may rely on):
 *  - Stock on hand of a (warehouse, product) at the end of a day = SUM(stock_movements.quantity) up to that day; it never
 *    goes below 0 (a shipment ships at most what is on hand; unmet demand is lost and not recorded).
 *  - stock_snapshots (every Sunday, end of day) equal that running sum; on_order = quantity ordered on open, not yet
 *    received, non-cancelled purchase orders at that date.
 *  - Every 'receipt' movement points to its purchase order (po_id) and carries quantity_received; other movements have
 *    po_id NULL. A cancelled order and an order still open on 2025-03-31 have received_date and quantity_received NULL.
 *  - Reordering is a daily (s, Q) policy per warehouse: when on hand + on order <= reorder_point, order reorder_qty.
 *    Discontinued products are never reordered after their discontinued_date. Some reorder points are deliberately too
 *    low for demand during the lead time, so those items run out.
 */
import type { Cell, DatasetDoc, DatasetTable } from "../../contract";
import { ddlOf } from "../loader";

export const INVENTORY_SEED = 20261206;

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
const day = (n: number) => new Date(Date.UTC(2025, 0, 1 + n)).toISOString().slice(0, 10);

const DAYS = 90; // 2025-01-01 .. 2025-03-31
const SNAPSHOT_DAYS = Array.from({ length: 13 }, (_, i) => 4 + 7 * i); // Sundays 2025-01-05 .. 2025-03-30

const WAREHOUSES: [string, string, number, number][] = [
  // name, region, capacity in units, demand multiplier
  ["Harbourside DC", "North", 2400, 1.0],
  ["Midvale DC", "Central", 2200, 0.8],
  ["Southmoor DC", "South", 2600, 1.25],
];
const SUPPLIERS: [string, string, number][] = [
  // name, region, quoted lead time in days
  ["Varnell Goods", "North", 5],
  ["Quillmere Trading", "Central", 7],
  ["Brackenfold Supply", "South", 4],
  ["Tessaline Components", "Overseas", 14],
  ["Orrinwood Packaging", "Central", 6],
  ["Halvecrest Hardware", "North", 9],
];
const CATEGORIES: [string, string, string[]][] = [
  ["HW", "Hardware", ["Hex bolt M8, box of 100", "Wood screw 4x40, box of 200", "Wall plug 8mm, bag of 50", "Hinge 75mm, pair", "Cabinet handle, brushed", "Steel bracket 100mm"]],
  ["PK", "Packaging", ["Carton 30x20x15", "Carton 40x30x30", "Packing tape 48mm", "Bubble wrap roll 10m", "Mailer bag A4, pack of 100", "Pallet stretch film"]],
  ["CL", "Cleaning", ["Floor cleaner 5L", "Microfibre cloth, pack of 10", "Hand soap refill 1L", "Bin liner 60L, roll of 50", "Glass cleaner 750ml", "Disinfectant wipes, tub"]],
  ["SF", "Safety", ["Nitrile gloves M, box of 100", "Safety glasses, clear", "Hi-vis vest L", "Ear plugs, box of 200", "First aid refill kit", "Dust mask FFP2, pack of 10"]],
  ["EL", "Electrical", ["LED bulb E27 9W", "Extension lead 4-way", "Cable ties 200mm, bag of 100", "Battery AA, pack of 8", "Fuse 13A, pack of 10", "Torch, rechargeable"]],
  ["OF", "Office", ["Copy paper A4, ream", "Ballpoint pen, box of 50", "Label roll 100x50", "Lever arch file", "Stapler, desk", "Whiteboard marker, pack of 4"]],
];

interface Po {
  id: number;
  wh: number;
  product: number;
  orderDay: number;
  qty: number;
  receivedDay: number | null;
  received: number | null;
  status: "received" | "partial" | "open" | "cancelled";
}

export function generateInventory(seed = INVENTORY_SEED): DatasetDoc {
  const r = prng(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

  const warehouses: Cell[][] = WAREHOUSES.map(([name, region, cap], i) => [i + 1, name, region, cap]);
  const suppliers: Cell[][] = SUPPLIERS.map(([name, region, lead], i) => [i + 1, name, region, lead]);

  // Products: demand per warehouse-day is "occurs with probability p, then 1..(2m-1) units" (mean m).
  interface Prod { id: number; supplier: number; cost: number; rop: number; qty: number; disc: number | null; p: number; m: number }
  const prods: Prod[] = [];
  const products: Cell[][] = [];
  CATEGORIES.forEach(([code, category, names], ci) => {
    names.forEach((name, ni) => {
      const id = prods.length + 1;
      const supplier = 1 + ((ci + ni * 5) % SUPPLIERS.length);
      const lead = SUPPLIERS[supplier - 1][2];
      const p = 0.2 + r() * 0.25;
      const m = int(2, 9);
      const daily = p * m * 1.25; // sized for the busiest warehouse
      const factor = id % 7 === 3 ? 0.45 : 0.9 + r() * 0.7; // every seventh SKU from the 3rd is under-provisioned
      const rop = Math.max(4, Math.round(daily * (lead + 2) * factor));
      const qty = Math.max(10, Math.round((daily * int(14, 28)) / 5) * 5);
      const cost = int(40, 2400) * 5;
      const disc = id === 11 ? 38 : id === 29 ? 57 : null;
      prods.push({ id, supplier, cost, rop, qty, disc, p, m });
      products.push([id, `${code}-${String(1000 + id * 7)}`, name, category, supplier, money(cost), rop, qty, disc === null ? null : day(disc)]);
    });
  });

  // Simulation, day by day, pair by pair, so movement ids are in date order.
  const W = WAREHOUSES.length;
  const P = prods.length;
  const onHand: number[][] = Array.from({ length: W }, () => new Array<number>(P).fill(0));
  const pos: Po[] = [];
  const arrivals = new Map<string, Po[]>();
  const openPos: Po[][][] = Array.from({ length: W }, () => Array.from({ length: P }, () => [] as Po[]));
  const movements: Cell[][] = [];
  const snapshots: Cell[][] = [];
  const move = (d: number, w: number, p: number, type: string, q: number, po: number | null) =>
    movements.push([movements.length + 1, day(d), w + 1, p + 1, type, q, po]);
  const onOrder = (w: number, p: number) => openPos[w][p].reduce((s, po) => s + po.qty, 0);

  for (let d = 0; d < DAYS; d++) {
    for (let w = 0; w < W; w++) {
      for (let p = 0; p < P; p++) {
        const pr = prods[p];
        if (d === 0) {
          onHand[w][p] = pr.rop + int(0, pr.qty);
          move(d, w, p, "opening", onHand[w][p], null);
        }
        for (const po of arrivals.get(`${d}|${w}|${p}`) ?? []) {
          onHand[w][p] += po.received ?? 0;
          move(d, w, p, "receipt", po.received ?? 0, po.id);
          openPos[w][p] = openPos[w][p].filter((x) => x !== po);
        }
        if (r() < pr.p * WAREHOUSES[w][3]) {
          const ship = Math.min(int(1, 2 * pr.m - 1), onHand[w][p]);
          if (ship > 0) {
            onHand[w][p] -= ship;
            move(d, w, p, "shipment", -ship, null);
          }
        }
        if (d > 0 && r() < 0.008) {
          const adj = r() < 0.75 ? -int(1, 3) : 1; // cycle count: mostly shrinkage, sometimes a found unit
          if (onHand[w][p] + adj >= 0) {
            onHand[w][p] += adj;
            move(d, w, p, "adjustment", adj, null);
          }
        }
        const active = pr.disc === null || d < pr.disc;
        if (active && onHand[w][p] + onOrder(w, p) <= pr.rop) {
          const lead = SUPPLIERS[pr.supplier - 1][2];
          const po: Po = { id: pos.length + 1, wh: w, product: p, orderDay: d, qty: pr.qty, receivedDay: null, received: null, status: "open" };
          pos.push(po);
          if (r() < 0.06) {
            po.status = "cancelled"; // rejected by the supplier the same day; the policy reorders the next day
          } else {
            const arrive = d + lead + (r() < 0.3 ? int(1, 5) : int(-1, 0));
            if (arrive < DAYS) {
              const partial = r() < 0.12;
              po.receivedDay = arrive;
              po.received = partial ? Math.max(1, Math.floor((pr.qty * 3) / 4)) : pr.qty;
              po.status = partial ? "partial" : "received";
              const k = `${arrive}|${w}|${p}`;
              arrivals.set(k, [...(arrivals.get(k) ?? []), po]);
            }
            openPos[w][p].push(po);
          }
        }
      }
    }
    if (SNAPSHOT_DAYS.includes(d)) {
      for (let w = 0; w < W; w++) for (let p = 0; p < P; p++) snapshots.push([snapshots.length + 1, day(d), w + 1, p + 1, onHand[w][p], onOrder(w, p)]);
    }
  }

  const purchaseOrders: Cell[][] = pos.map((po) => {
    const pr = prods[po.product];
    const lead = SUPPLIERS[pr.supplier - 1][2];
    return [
      po.id,
      pr.supplier,
      po.wh + 1,
      po.product + 1,
      day(po.orderDay),
      day(po.orderDay + lead),
      po.receivedDay === null ? null : day(po.receivedDay),
      po.qty,
      po.received,
      money(pr.cost),
      po.status,
    ];
  });

  // ---- Expected outcomes, computed here (integer cents) and re-checked on PGlite by the dataset test. ----
  const endByWh = WAREHOUSES.map(([name], w) => [name, String(onHand[w].reduce((s, v) => s + v, 0))]);

  const zeroPairs = new Set<string>();
  let zeroSnaps = 0;
  for (const s of snapshots) {
    if (s[4] !== 0) continue;
    zeroSnaps++;
    zeroPairs.add(`${s[2]}|${s[3]}`);
  }

  const lastDay = day(SNAPSHOT_DAYS[SNAPSHOT_DAYS.length - 1]);
  const latest = snapshots.filter((s) => s[1] === lastDay);
  const belowRop = WAREHOUSES.map(([name], w) => {
    const n = latest.filter((s) => s[2] === w + 1 && prods[Number(s[3]) - 1].disc === null && Number(s[4]) <= prods[Number(s[3]) - 1].rop).length;
    return [name, String(n)];
  });
  const valueCents = latest.reduce((sum, s) => sum + Number(s[4]) * prods[Number(s[3]) - 1].cost, 0);

  const supplierRows = SUPPLIERS.map(([name], i) => {
    const got = pos.filter((po) => po.receivedDay !== null && prods[po.product].supplier === i + 1);
    const lead = SUPPLIERS[i][2];
    return { name, received: got.length, late: got.filter((po) => (po.receivedDay ?? 0) > po.orderDay + lead).length };
  })
    .filter((s) => s.received > 0)
    .map((s) => [s.name, String(s.received), String(s.late)]);

  const tables: DatasetTable[] = [
    {
      name: "warehouses",
      description: "Distribution centres that hold stock.",
      columns: [
        { name: "warehouse_id", type: "int", nullable: false, pk: true, description: "Warehouse identifier." },
        { name: "name", type: "text", nullable: false, description: "Synthetic distribution centre name." },
        { name: "region", type: "text", nullable: false, description: "Region the warehouse serves: North, Central or South." },
        { name: "capacity_units", type: "int", nullable: false, description: "Nominal storage capacity in units, across all products." },
      ],
      rows: warehouses,
    },
    {
      name: "suppliers",
      description: "Suppliers that fill purchase orders. Each product has exactly one supplier.",
      columns: [
        { name: "supplier_id", type: "int", nullable: false, pk: true, description: "Supplier identifier." },
        { name: "name", type: "text", nullable: false, description: "Synthetic supplier name (not a real company)." },
        { name: "region", type: "text", nullable: false, description: "Where the supplier ships from: North, Central, South or Overseas." },
        { name: "lead_time_days", type: "int", nullable: false, description: "Quoted lead time in days from order to delivery; expected_date = order_date + lead_time_days." },
      ],
      rows: suppliers,
    },
    {
      name: "products",
      description: "Stock-keeping units (SKUs) with their replenishment settings, which apply to each warehouse separately.",
      columns: [
        { name: "product_id", type: "int", nullable: false, pk: true, description: "Product identifier." },
        { name: "sku", type: "text", nullable: false, description: "Stock-keeping unit code: category prefix and number, e.g. HW-1007." },
        { name: "name", type: "text", nullable: false, description: "Product description (generic, no brand)." },
        { name: "category", type: "text", nullable: false, description: "Hardware, Packaging, Cleaning, Safety, Electrical or Office." },
        { name: "supplier_id", type: "int", nullable: false, ref: { table: "suppliers", column: "supplier_id" }, description: "The product's only supplier." },
        { name: "unit_cost", type: "money", nullable: false, description: "Purchase cost per unit; used to value stock." },
        { name: "reorder_point", type: "int", nullable: false, description: "Reorder when on hand plus on order falls to this level or below (per warehouse)." },
        { name: "reorder_qty", type: "int", nullable: false, description: "Units ordered on each purchase order (per warehouse)." },
        { name: "discontinued_date", type: "date", nullable: true, description: "Date the product stopped being reordered; NULL for an active product." },
      ],
      rows: products,
    },
    {
      name: "purchase_orders",
      description: "Replenishment orders, one product and one warehouse per order. Open and cancelled orders have no receipt.",
      columns: [
        { name: "po_id", type: "int", nullable: false, pk: true, description: "Purchase order identifier, in order-date order." },
        { name: "supplier_id", type: "int", nullable: false, ref: { table: "suppliers", column: "supplier_id" }, description: "Supplier the order was sent to." },
        { name: "warehouse_id", type: "int", nullable: false, ref: { table: "warehouses", column: "warehouse_id" }, description: "Warehouse the goods are delivered to." },
        { name: "product_id", type: "int", nullable: false, ref: { table: "products", column: "product_id" }, description: "Product ordered." },
        { name: "order_date", type: "date", nullable: false, description: "Date the order was raised." },
        { name: "expected_date", type: "date", nullable: false, description: "Promised delivery date (order_date + the supplier's lead time)." },
        { name: "received_date", type: "date", nullable: true, description: "Date the goods arrived; NULL if still open on 2025-03-31 or cancelled." },
        { name: "quantity_ordered", type: "int", nullable: false, description: "Units ordered." },
        { name: "quantity_received", type: "int", nullable: true, description: "Units received; less than ordered for a partial delivery; NULL when nothing was received." },
        { name: "unit_cost", type: "money", nullable: false, description: "Agreed cost per unit." },
        { name: "status", type: "text", nullable: false, description: "received, partial (short delivery, the rest will not come), open or cancelled." },
      ],
      rows: purchaseOrders,
    },
    {
      name: "stock_movements",
      description: "Every change to stock on hand: opening balance, receipts, shipments to customers and cycle-count adjustments. Quantity is signed (+ in, - out).",
      columns: [
        { name: "movement_id", type: "int", nullable: false, pk: true, description: "Movement identifier, in date order." },
        { name: "movement_date", type: "date", nullable: false, description: "Date of the movement." },
        { name: "warehouse_id", type: "int", nullable: false, ref: { table: "warehouses", column: "warehouse_id" }, description: "Warehouse whose stock changed." },
        { name: "product_id", type: "int", nullable: false, ref: { table: "products", column: "product_id" }, description: "Product whose stock changed." },
        { name: "movement_type", type: "text", nullable: false, description: "opening (balance on 2025-01-01), receipt, shipment or adjustment." },
        { name: "quantity", type: "int", nullable: false, description: "Signed units: positive for opening and receipts, negative for shipments, either sign for adjustments." },
        { name: "po_id", type: "int", nullable: true, ref: { table: "purchase_orders", column: "po_id" }, description: "Purchase order a receipt belongs to; NULL for every other movement type." },
      ],
      rows: movements,
    },
    {
      name: "stock_snapshots",
      description: "Weekly end-of-day stock position per warehouse and product, every Sunday from 2025-01-05 to 2025-03-30.",
      columns: [
        { name: "snapshot_id", type: "int", nullable: false, pk: true, description: "Snapshot row identifier." },
        { name: "snapshot_date", type: "date", nullable: false, description: "Sunday the position was recorded (end of day)." },
        { name: "warehouse_id", type: "int", nullable: false, ref: { table: "warehouses", column: "warehouse_id" }, description: "Warehouse." },
        { name: "product_id", type: "int", nullable: false, ref: { table: "products", column: "product_id" }, description: "Product." },
        { name: "on_hand", type: "int", nullable: false, description: "Units on the shelf; equals the sum of movements up to and including snapshot_date. 0 means out of stock." },
        { name: "on_order", type: "int", nullable: false, description: "Units on open (not yet received, not cancelled) purchase orders at that date." },
      ],
      rows: snapshots,
    },
  ];

  const latestSnap = "(SELECT MAX(snapshot_date) FROM stock_snapshots)";
  return {
    id: "inventory",
    version: 1,
    title: "Inventory and replenishment",
    description:
      "One quarter of stock at three distribution centres: warehouses, suppliers, SKUs with reorder settings, purchase orders, every stock movement and weekly snapshots.",
    context:
      "You are the inventory analyst for a distributor of workplace supplies with three distribution centres. Operations wants to know which items ran out and why, which items need reordering now, how reliable each supplier is against its quoted lead time, and how much money is tied up in stock.",
    objectives: [
      "Rebuild stock on hand from a signed movement ledger and reconcile it with snapshots.",
      "Find stock-outs and items at or below their reorder point, excluding discontinued products.",
      "Measure supplier lead-time performance from purchase orders, handling open, partial and cancelled orders (NULL dates).",
      "Value inventory at cost.",
    ],
    licence: { kind: "original", text: "Original synthetic data generated by DataForge from a fixed seed. No real records, people, brands or companies." },
    provenance: { generator: "src/site/lib/lab/datasets/generate/inventory.ts", seed, generatedAt: "deterministic" },
    related: ["py:inventory-reorder", "py:lowest-stock-items", "py:fifo-stock-allocation", "case:inventory-stock-outs#zero-stock-by-warehouse", "case:inventory-stock-outs#stockout-pairs", "case:inventory-stock-outs#worst-active-skus", "case:inventory-stock-outs#below-reorder-now", "case:inventory-supplier-reliability#po-status-mix", "case:inventory-supplier-reliability#late-deliveries", "case:inventory-supplier-reliability#lead-time-vs-promise", "case:inventory-supplier-reliability#fill-rate"],
    ddl: ddlOf(tables),
    sample: Object.fromEntries(tables.map((t) => [t.name, t.rows.slice(0, 3)])),
    tables,
    outcomes: [
      {
        id: "on-hand-by-warehouse",
        question: "Units on hand per warehouse at the end of 2025-03-31, rebuilt from the movement ledger.",
        sql: "SELECT w.name, SUM(m.quantity) AS on_hand FROM stock_movements m JOIN warehouses w ON w.warehouse_id = m.warehouse_id GROUP BY w.warehouse_id, w.name ORDER BY w.warehouse_id",
        answer: endByWh,
      },
      {
        id: "stockouts",
        question: "How many warehouse-product pairs were out of stock on at least one weekly snapshot, and how many snapshot rows show zero stock?",
        sql: "SELECT (SELECT COUNT(*) FROM (SELECT DISTINCT warehouse_id, product_id FROM stock_snapshots WHERE on_hand = 0) d) AS pairs, COUNT(*) AS zero_snapshots FROM stock_snapshots WHERE on_hand = 0",
        answer: [[String(zeroPairs.size), String(zeroSnaps)]],
      },
      {
        id: "below-reorder-point",
        question: "Active products at or below their reorder point on the latest snapshot, per warehouse.",
        sql: `SELECT w.name, COUNT(x.product_id) AS items FROM warehouses w LEFT JOIN (SELECT s.warehouse_id, s.product_id FROM stock_snapshots s JOIN products p ON p.product_id = s.product_id WHERE s.snapshot_date = ${latestSnap} AND p.discontinued_date IS NULL AND s.on_hand <= p.reorder_point) x ON x.warehouse_id = w.warehouse_id GROUP BY w.warehouse_id, w.name ORDER BY w.warehouse_id`,
        answer: belowRop,
      },
      {
        id: "supplier-late-deliveries",
        question: "Per supplier: purchase orders received and how many arrived after the expected date.",
        sql: "SELECT s.name, COUNT(*) AS received, COUNT(*) FILTER (WHERE po.received_date > po.expected_date) AS late FROM purchase_orders po JOIN suppliers s ON s.supplier_id = po.supplier_id WHERE po.received_date IS NOT NULL GROUP BY s.supplier_id, s.name ORDER BY s.supplier_id",
        answer: supplierRows,
      },
      {
        id: "stock-value",
        question: "Value of stock on hand at unit cost on the latest snapshot.",
        sql: `SELECT SUM(s.on_hand * p.unit_cost)::numeric(12,2) AS stock_value FROM stock_snapshots s JOIN products p ON p.product_id = s.product_id WHERE s.snapshot_date = ${latestSnap}`,
        answer: [[money(valueCents)]],
      },
    ],
  };
}

/** Registry hook: every generator module exports `generate()` (the dataset test discovers generators by file name). */
export const generate = (): DatasetDoc => generateInventory();
