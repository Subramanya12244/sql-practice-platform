/**
 * Deterministic generator for the original "logistics" dataset (Phase 6 stage 1).
 * One year of parcel and pallet shipments for a fictional regional distribution network: depots, carriers, lanes,
 * shipments with promised and actual delivery dates, and the tracking events behind each delivery outcome.
 * The committed snapshot src/site/content/datasets/logistics/dataset.json must equal generate() (test). To regenerate:
 *   DATASET_WRITE=1 DATASET_ONLY=logistics TZ=UTC npx vitest run src/test/siteLabDataset.test.ts
 * All names (depots, towns, carriers) are invented; no real company, place, person or record is represented.
 */
import type { Cell, DatasetDoc, DatasetTable } from "../../contract";
import { ddlOf } from "../loader";

export const LOGISTICS_SEED = 20261206;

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

const money = (cents: number) => {
  if (!Number.isInteger(cents) || cents < 0) throw new Error(`money(): bad cents ${cents}`);
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
};
const DAY0 = Date.UTC(2025, 0, 1);
const day = (n: number) => new Date(DAY0 + n * 86400000).toISOString().slice(0, 10);
const monthOf = (n: number) => new Date(DAY0 + n * 86400000).getUTCMonth();
const AS_OF = 364; // snapshot taken at the end of 2025-12-31: later events have not happened yet.

// Depots: [name, region, kind, x km, y km]. depot_id = index + 1. Coordinates only drive lane distances (not stored).
const DEPOTS: [string, string, string, number, number][] = [
  ["Corvath Hub", "North", "hub", 300, 900],
  ["Ellamoor Depot", "North", "depot", 80, 760],
  ["Fennick Cross Hub", "Central", "hub", 320, 520],
  ["Glasswater Depot", "East", "depot", 640, 600],
  ["Harrowfen Depot", "East", "depot", 700, 340],
  ["Isleby Port Depot", "South", "depot", 380, 120],
  ["Junewick Depot", "West", "depot", 60, 400],
  ["Quarrystone Hub", "South", "hub", 260, 260],
];
const LANES: [number, number][] = [
  [1, 3], [3, 1], [3, 8], [8, 3], [1, 8], [8, 1], // hub to hub
  [2, 1], [1, 2], [4, 3], [3, 4], [5, 3], [3, 5], [6, 8], [8, 6], [7, 3], [3, 7], // depot to its hub
  [2, 7], [4, 5], [5, 6], [6, 5], [7, 8], [4, 1], [1, 4], [2, 3], // direct
];

interface Carrier {
  name: string;
  mode: "road" | "rail" | "air";
  /** Base probability (per mille) that a delivery runs late, before season and distance effects. */
  lateBase: number;
  reasons: string[];
  weight: number;
  baseCents: number;
  perKm: number;
  perKg: number;
}
const CARRIERS: Carrier[] = [
  { name: "Varrow Freight", mode: "road", lateBase: 80, reasons: ["capacity", "vehicle_breakdown", "weather"], weight: 30, baseCents: 1_200, perKm: 4, perKg: 35 },
  { name: "Quellby Express", mode: "road", lateBase: 140, reasons: ["capacity", "capacity", "weather", "vehicle_breakdown"], weight: 25, baseCents: 1_500, perKm: 5, perKg: 30 },
  { name: "Ostrand Rail Cargo", mode: "rail", lateBase: 170, reasons: ["missed_connection", "missed_connection", "weather"], weight: 20, baseCents: 2_500, perKm: 2, perKg: 18 },
  { name: "Pellam Air Cargo", mode: "air", lateBase: 60, reasons: ["weather", "missed_connection"], weight: 15, baseCents: 4_000, perKm: 9, perKg: 120 },
  { name: "Tinmoor Couriers", mode: "road", lateBase: 220, reasons: ["vehicle_breakdown", "capacity", "weather", "vehicle_breakdown"], weight: 25, baseCents: 900, perKm: 4, perKg: 32 },
];
const SERVICE = { Express: { delta: -1, mult: 140 }, Standard: { delta: 0, mult: 100 }, Economy: { delta: 2, mult: 85 } } as const;
type Service = keyof typeof SERVICE;

export function generateLogistics(seed = LOGISTICS_SEED): DatasetDoc {
  const r = prng(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];

  const depots: Cell[][] = DEPOTS.map(([name, region, kind], i) => [i + 1, name, region, kind]);
  const lanes = LANES.map(([o, d], i) => {
    const [, , , ox, oy] = DEPOTS[o - 1];
    const [, , , dx, dy] = DEPOTS[d - 1];
    const km = Math.round(Math.hypot(dx - ox, dy - oy) * 1.25);
    const hubToHub = DEPOTS[o - 1][2] === "hub" && DEPOTS[d - 1][2] === "hub";
    const eligible = CARRIERS.map((c, k) => ({ c, k })).filter(({ c }) => c.mode === "road" || (c.mode === "rail" && hubToHub) || (c.mode === "air" && km >= 450));
    return { id: i + 1, o, d, km, std: 1 + Math.floor(km / 300), eligible };
  });
  const laneRows: Cell[][] = lanes.map((l) => [l.id, l.o, l.d, l.km, l.std]);

  const N = 1200;
  const shipDays = Array.from({ length: N }, () => int(0, AS_OF)).sort((a, b) => a - b);
  const shipments: Cell[][] = [];
  const events: Cell[][] = [];
  const ev = (sid: number, date: number, type: string, depot: number | null, reason: string | null) => {
    if (date <= AS_OF) events.push([events.length + 1, sid, day(date), type, depot, reason]);
  };

  shipDays.forEach((ship, i) => {
    const sid = i + 1;
    const lane = pick(lanes);
    const totalW = lane.eligible.reduce((s, e) => s + e.c.weight, 0);
    let roll = r() * totalW;
    let ck = lane.eligible[lane.eligible.length - 1].k;
    for (const e of lane.eligible) {
      roll -= e.c.weight;
      if (roll < 0) {
        ck = e.k;
        break;
      }
    }
    const carrier = CARRIERS[ck];
    const sv = r();
    const service: Service = carrier.mode === "air" ? "Express" : sv < 0.2 ? "Express" : sv < 0.8 ? "Standard" : "Economy";
    const target = Math.max(1, lane.std + SERVICE[service].delta);
    const promised = ship + target;
    const weight = 1 + Math.floor(r() * r() * 900);
    const cost = Math.round(((carrier.baseCents + lane.km * carrier.perKm + weight * carrier.perKg) * SERVICE[service].mult) / 100);

    // Transit: late with a carrier-, season- and distance-dependent chance; otherwise on time or a day early.
    const m = monthOf(ship);
    const lateChance = carrier.lateBase + (m === 0 || m === 1 || m === 11 ? 70 : 0) + (lane.km > 700 ? 40 : 0);
    const late = r() * 1000 < lateChance;
    const early = !late && target >= 2 && r() < 0.25;
    const delay = late ? 1 + Math.floor(r() * r() * 4) : 0;
    const firstAttempt = promised + delay - (early ? 1 : 0);
    const arrival = firstAttempt - (firstAttempt - ship >= 2 ? 1 : 0);
    const exception = late ? pick(carrier.reasons) : r() < 0.04 ? pick(carrier.reasons) : null; // some exceptions are recovered without delay
    const exDate = ship + Math.floor(r() * (arrival - ship + 1));
    const exDepot = r() < 0.5 ? lane.o : lane.d;
    const lost = ship <= 330 && r() < 0.005;
    const dupScan = carrier.name === "Tinmoor Couriers" && r() < 0.06;

    ev(sid, ship, "picked_up", lane.o, null);
    if (exception) ev(sid, exDate, "exception", exDepot, exception);
    let status: string;
    let delivered: number | null = null;
    if (lost) {
      const declared = promised + 10;
      ev(sid, declared, "declared_lost", null, "not_traced");
      status = declared <= AS_OF ? "lost" : "in_transit";
    } else {
      ev(sid, arrival, "arrived_depot", lane.d, null);
      if (dupScan) ev(sid, arrival, "arrived_depot", lane.d, null); // carrier feed sends the scan twice
      let attempt = firstAttempt;
      let fails = 0;
      while (fails < 3 && r() < (fails === 0 ? 0.07 : 0.35)) {
        ev(sid, attempt, "delivery_failed", null, r() < 0.7 ? "recipient_unavailable" : "address_issue");
        fails++;
        attempt++;
      }
      if (fails === 3) {
        const back = attempt; // dispatched back to the sender the day after the third failed attempt
        ev(sid, back, "returned_to_sender", lane.d, null);
        status = back <= AS_OF ? "returned" : "in_transit";
      } else {
        ev(sid, attempt, "delivered", null, null);
        if (attempt <= AS_OF) delivered = attempt;
        status = delivered === null ? "in_transit" : "delivered";
      }
    }
    shipments.push([sid, lane.id, ck + 1, service, day(ship), day(promised), delivered === null ? null : day(delivered), status, weight, money(cost)]);
  });

  // ---- Expected outcomes; re-checked on PGlite by the dataset test. ----
  const pct1 = (on: number, n: number) => {
    const t = Math.floor((2000 * on + n) / (2 * n)); // ROUND(100.0 * on / n, 1), half away from zero, in tenths
    return `${Math.floor(t / 10)}.${t % 10}`;
  };
  const del = shipments.filter((s) => s[7] === "delivered");
  const onTime = (s: Cell[]) => (s[6] as string) <= (s[5] as string);
  const byCarrier = CARRIERS.map((c, k) => {
    const rows = del.filter((s) => s[2] === k + 1);
    const on = rows.filter(onTime).length;
    return { k, name: c.name, n: rows.length, on, t: Math.floor((2000 * on + rows.length) / (2 * rows.length)) };
  }).filter((x) => x.n > 0);
  byCarrier.sort((a, b) => b.t - a.t || a.k - b.k);
  const byMonth = Array.from({ length: 12 }, (_, mm) => {
    const rows = del.filter((s) => monthOf(Math.round((Date.parse(`${s[4]}T00:00:00Z`) - DAY0) / 86400000)) === mm);
    return [`2025-${String(mm + 1).padStart(2, "0")}`, String(rows.length), String(rows.filter(onTime).length)];
  });
  const byLane = lanes
    .map((l) => {
      const rows = del.filter((s) => s[1] === l.id);
      return { l, late: rows.filter((s) => !onTime(s)).length, n: rows.length };
    })
    .sort((a, b) => b.late - a.late || a.l.id - b.l.id)
    .slice(0, 5);
  const exShip = new Map<string, Set<number>>();
  for (const e of events) if (e[3] === "exception") exShip.set(e[5] as string, (exShip.get(e[5] as string) ?? new Set()).add(e[1] as number));
  const reasons = [...exShip.entries()].map(([k, v]) => [k, v.size] as const).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const statusCount = new Map<string, number>();
  for (const s of shipments) statusCount.set(s[7] as string, (statusCount.get(s[7] as string) ?? 0) + 1);
  const scanKeys = new Map<string, number>();
  for (const e of events) {
    const k = `${e[1]}|${e[2]}|${e[3]}|${e[4]}`;
    scanKeys.set(k, (scanKeys.get(k) ?? 0) + 1);
  }
  const dupGroups = [...scanKeys.values()].filter((n) => n > 1).length;

  const tables: DatasetTable[] = [
    {
      name: "depots",
      description: "Depots and hubs of the distribution network (invented places).",
      columns: [
        { name: "depot_id", type: "int", nullable: false, pk: true, description: "Depot identifier." },
        { name: "name", type: "text", nullable: false, description: "Depot name." },
        { name: "region", type: "text", nullable: false, description: "North, Central, East, South or West." },
        { name: "kind", type: "text", nullable: false, description: "hub (cross-dock between regions) or depot (local delivery base)." },
      ],
      rows: depots,
    },
    {
      name: "carriers",
      description: "Contracted carriers (invented companies).",
      columns: [
        { name: "carrier_id", type: "int", nullable: false, pk: true, description: "Carrier identifier." },
        { name: "name", type: "text", nullable: false, description: "Carrier name." },
        { name: "mode", type: "text", nullable: false, description: "road, rail (hub-to-hub lanes only) or air (lanes of 450 km or more, Express only)." },
      ],
      rows: CARRIERS.map((c, k) => [k + 1, c.name, c.mode]),
    },
    {
      name: "lanes",
      description: "Origin-destination lanes the network serves, with road distance and standard transit time.",
      columns: [
        { name: "lane_id", type: "int", nullable: false, pk: true, description: "Lane identifier." },
        { name: "origin_depot_id", type: "int", nullable: false, ref: { table: "depots", column: "depot_id" }, description: "Depot where shipments on this lane are picked up." },
        { name: "destination_depot_id", type: "int", nullable: false, ref: { table: "depots", column: "depot_id" }, description: "Depot that delivers to the recipient." },
        { name: "distance_km", type: "int", nullable: false, description: "Road distance in kilometres." },
        { name: "standard_days", type: "int", nullable: false, description: "Standard service transit time in days (Express is one day less, minimum 1; Economy two days more)." },
      ],
      rows: laneRows,
    },
    {
      name: "shipments",
      description: "Shipments picked up in 2025, as known at the end of 2025-12-31.",
      columns: [
        { name: "shipment_id", type: "int", nullable: false, pk: true, description: "Shipment identifier, in pick-up date order." },
        { name: "lane_id", type: "int", nullable: false, ref: { table: "lanes", column: "lane_id" }, description: "Lane travelled." },
        { name: "carrier_id", type: "int", nullable: false, ref: { table: "carriers", column: "carrier_id" }, description: "Carrier that moved the shipment." },
        { name: "service_level", type: "text", nullable: false, description: "Express, Standard or Economy." },
        { name: "ship_date", type: "date", nullable: false, description: "Date the carrier picked the shipment up." },
        { name: "promised_date", type: "date", nullable: false, description: "Delivery date promised to the customer: ship_date plus the service transit time." },
        { name: "delivered_date", type: "date", nullable: true, description: "Date delivered to the recipient; NULL unless status is delivered. On time means delivered_date <= promised_date." },
        { name: "status", type: "text", nullable: false, description: "delivered, in_transit (not finished by the snapshot), returned (three failed attempts) or lost." },
        { name: "weight_kg", type: "int", nullable: false, description: "Chargeable weight in kilograms." },
        { name: "freight_cost", type: "money", nullable: false, description: "Amount the carrier charged, in dollars." },
      ],
      rows: shipments,
    },
    {
      name: "tracking_events",
      description: "Carrier tracking scans. event_id increases in time order within a shipment. Some carrier feeds send the same scan twice.",
      columns: [
        { name: "event_id", type: "int", nullable: false, pk: true, description: "Event identifier." },
        { name: "shipment_id", type: "int", nullable: false, ref: { table: "shipments", column: "shipment_id" }, description: "Shipment scanned." },
        { name: "event_date", type: "date", nullable: false, description: "Date of the scan." },
        { name: "event_type", type: "text", nullable: false, description: "picked_up, exception, arrived_depot, delivery_failed, delivered, returned_to_sender or declared_lost." },
        { name: "depot_id", type: "int", nullable: true, ref: { table: "depots", column: "depot_id" }, description: "Depot where the scan happened; NULL for scans at the recipient's address (delivered, delivery_failed) and for declared_lost." },
        { name: "reason", type: "text", nullable: true, description: "Cause for exception (weather, capacity, vehicle_breakdown, missed_connection), delivery_failed (recipient_unavailable, address_issue) and declared_lost (not_traced); NULL otherwise." },
      ],
      rows: events,
    },
  ];

  const depotName = (id: number) => DEPOTS[id - 1][0];
  const onTimeSql = "s.delivered_date <= s.promised_date";
  return {
    id: "logistics",
    version: 1,
    title: "Logistics and delivery performance",
    description: "A year of shipments across a fictional regional distribution network: depots, carriers, lanes, shipments with promised and actual delivery dates, and tracking events.",
    context:
      "You are the operations analyst for a fictional regional distribution network. Customers complain about late deliveries. Management wants on-time performance by carrier and month, the lanes that run late most often, the causes behind delays, and an honest count of shipments still in transit, returned or lost.",
    objectives: [
      "Measure on-time delivery from promised and actual dates (date comparison, FILTER, conditional counts).",
      "Compare carriers and lanes with joins and percentages rounded consistently.",
      "Use tracking events to explain delays and failed deliveries.",
      "Handle NULL delivery dates for shipments that are not finished.",
      "Find duplicated tracking scans before counting events.",
    ],
    licence: { kind: "original", text: "Original synthetic data generated by DataForge from a fixed seed. Depot, town and carrier names are invented; no real company, place, person or record." },
    provenance: { generator: "src/site/lib/lab/datasets/generate/logistics.ts", seed, generatedAt: "deterministic" },
    related: ["sql:161", "sql:162", "sql:194", "py:unmatched-shipments", "case:logistics-delivery-exceptions#exception-reasons", "case:logistics-delivery-exceptions#exception-impact", "case:logistics-delivery-exceptions#duplicate-scans", "case:logistics-delivery-exceptions#first-attempt-rate", "case:logistics-on-time-delivery#status-snapshot", "case:logistics-on-time-delivery#on-time-by-carrier", "case:logistics-on-time-delivery#monthly-on-time", "case:logistics-on-time-delivery#late-lanes", "case:logistics-on-time-delivery#winter-long-haul"],
    ddl: ddlOf(tables),
    sample: Object.fromEntries(tables.map((t) => [t.name, t.rows.slice(0, 3)])),
    tables,
    outcomes: [
      {
        id: "on-time-by-carrier",
        question: "For delivered shipments: deliveries, on-time deliveries and on-time percentage (one decimal) per carrier, best first.",
        sql: `SELECT c.name, COUNT(*) AS delivered, COUNT(*) FILTER (WHERE ${onTimeSql}) AS on_time, ROUND(100.0 * COUNT(*) FILTER (WHERE ${onTimeSql}) / COUNT(*), 1) AS on_time_pct FROM shipments s JOIN carriers c ON c.carrier_id = s.carrier_id WHERE s.status = 'delivered' GROUP BY c.carrier_id, c.name ORDER BY on_time_pct DESC, c.carrier_id`,
        answer: byCarrier.map((x) => [x.name, String(x.n), String(x.on), pct1(x.on, x.n)]),
      },
      {
        id: "monthly-on-time",
        question: "Delivered and on-time shipments by month of pick-up.",
        sql: `SELECT to_char(s.ship_date, 'YYYY-MM') AS month, COUNT(*) AS delivered, COUNT(*) FILTER (WHERE ${onTimeSql}) AS on_time FROM shipments s WHERE s.status = 'delivered' GROUP BY 1 ORDER BY 1`,
        answer: byMonth,
      },
      {
        id: "late-lanes-top5",
        question: "The five lanes with the most late deliveries: origin, destination, late deliveries and all deliveries (ties by lane id).",
        sql: `SELECT o.name AS origin, d.name AS destination, COUNT(*) FILTER (WHERE s.delivered_date > s.promised_date) AS late, COUNT(*) AS delivered FROM shipments s JOIN lanes l ON l.lane_id = s.lane_id JOIN depots o ON o.depot_id = l.origin_depot_id JOIN depots d ON d.depot_id = l.destination_depot_id WHERE s.status = 'delivered' GROUP BY l.lane_id, o.name, d.name ORDER BY late DESC, l.lane_id LIMIT 5`,
        answer: byLane.map((x) => [depotName(x.l.o), depotName(x.l.d), String(x.late), String(x.n)]),
      },
      {
        id: "exception-reasons",
        question: "Number of shipments with at least one exception scan, per exception reason, most common first.",
        sql: "SELECT reason, COUNT(DISTINCT shipment_id) AS shipments FROM tracking_events WHERE event_type = 'exception' GROUP BY reason ORDER BY shipments DESC, reason",
        answer: reasons.map(([k, n]) => [k, String(n)]),
      },
      {
        id: "status-at-snapshot",
        question: "Shipments per status at the end of 2025-12-31.",
        sql: "SELECT status, COUNT(*) AS shipments FROM shipments GROUP BY status ORDER BY status",
        answer: [...statusCount.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, n]) => [k, String(n)]),
      },
      {
        id: "duplicate-scans",
        question: "How many tracking scans were sent more than once (same shipment, date, event type and depot)?",
        sql: "SELECT COUNT(*) AS duplicated_scans FROM (SELECT shipment_id, event_date, event_type, depot_id FROM tracking_events GROUP BY shipment_id, event_date, event_type, depot_id HAVING COUNT(*) > 1) d",
        answer: [[String(dupGroups)]],
      },
    ],
  };
}

/** Registry hook: every generator module exports `generate()` (the dataset test discovers generators by file name). */
export const generate = (): DatasetDoc => generateLogistics();
