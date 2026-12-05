/**
 * Deterministic generator for the original "finance" dataset (Phase 6 stage 1).
 * A double-entry general ledger for one calendar year of a small, fictional software and consulting studio, with the
 * bank feed it reconciles against and a monthly budget per cost centre.
 * The committed snapshot src/site/content/datasets/finance/dataset.json must equal generate() (test). To regenerate:
 *   DATASET_WRITE=1 DATASET_ONLY=finance TZ=UTC npx vitest run src/test/siteLabDataset.test.ts
 * All names (clients, suppliers, merchants) are invented; no real company, bank, person or record is represented.
 */
import type { Cell, DatasetDoc, DatasetTable } from "../../contract";
import { ddlOf } from "../loader";

export const FINANCE_SEED = 20261205;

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

/** Integer cents to canonical money text; negative amounts keep a leading "-" (same as PostgreSQL numeric::text). */
const money = (cents: number) => {
  if (!Number.isInteger(cents)) throw new Error(`money(): not integer cents: ${cents}`);
  const abs = Math.abs(cents);
  return `${cents < 0 ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
};
const DAY0 = Date.UTC(2025, 0, 1);
const day = (n: number) => new Date(DAY0 + n * 86400000).toISOString().slice(0, 10);
const monthStart = (m: number) => Math.round((Date.UTC(2025, m, 1) - DAY0) / 86400000);
const daysIn = (m: number) => monthStart(m + 1) - monthStart(m);
const YEAR_END = 364; // 2025-12-31: the books and the bank feed both close here.
const pad = (n: number, w: number) => String(n).padStart(w, "0");

// Chart of accounts: [code, name, type, normal balance]. account_id = index + 1.
const ACCOUNTS: [string, string, string, string][] = [
  ["1000", "Cash at bank", "asset", "debit"],
  ["1100", "Accounts receivable", "asset", "debit"],
  ["2000", "Accounts payable", "liability", "credit"],
  ["3000", "Owner equity", "equity", "credit"],
  ["4000", "Subscription revenue", "revenue", "credit"],
  ["4100", "Consulting revenue", "revenue", "credit"],
  ["5000", "Salaries", "expense", "debit"],
  ["5100", "Rent", "expense", "debit"],
  ["5200", "Software and hosting", "expense", "debit"],
  ["5300", "Travel", "expense", "debit"],
  ["5400", "Marketing", "expense", "debit"],
  ["5500", "Office supplies", "expense", "debit"],
  ["5600", "Bank fees", "expense", "debit"],
];
const A = { cash: 1, ar: 2, ap: 3, equity: 4, subs: 5, consult: 6, salaries: 7, rent: 8, software: 9, travel: 10, marketing: 11, supplies: 12, fees: 13 } as const;
const isRevenue = (acc: number) => ACCOUNTS[acc - 1][2] === "revenue";
const isExpense = (acc: number) => ACCOUNTS[acc - 1][2] === "expense";

// Cost centres: [name, division]. cost_centre_id = index + 1.
const CENTRES: [string, string][] = [
  ["Sales", "Commercial"],
  ["Marketing", "Commercial"],
  ["Engineering", "Delivery"],
  ["Customer Success", "Delivery"],
  ["Operations", "Corporate"],
  ["Finance and Admin", "Corporate"],
];
const C = { sales: 1, marketing: 2, eng: 3, cs: 4, ops: 5, fin: 6 } as const;
/** Monthly payroll per cost centre, in cents (varies +-2% month to month). */
const PAYROLL = [4_200_000, 1_850_000, 9_600_000, 3_100_000, 2_200_000, 1_650_000];

const CLIENTS = [
  "Quillon Works", "Tessaly Labs", "Vantrel Studio", "Orvik Partners", "Maplestride Co", "Corvane Group", "Lumora Health",
  "Brackenfield Trust", "Dunwell Outfitters", "Ellisande Foods", "Farrowgate Media", "Gildmoor Retail", "Hollin Analytics",
  "Ivaro Systems", "Jastrow Mills", "Kelderby Freight", "Linnet Clinics", "Morrow Bay Hotels", "Nettlecombe Farms",
  "Oakhaven Schools", "Pellory Insurance", "Quarrow Energy", "Rillstone Homes", "Selwick Motors", "Thistledown Books",
  "Umberlay Travel", "Varnell Legal", "Wrenfield Gyms", "Yarrowby Water", "Zelling Robotics",
];
/** Subscription clients: [client index, monthly fee cents, first month, last month]. */
const SUBSCRIPTIONS: [number, number, number, number][] = [
  [0, 480_000, 0, 11], [1, 960_000, 0, 11], [2, 1_440_000, 0, 11], [3, 480_000, 0, 7], [4, 2_400_000, 0, 11],
  [5, 960_000, 2, 11], [6, 480_000, 0, 11], [7, 1_440_000, 4, 11], [8, 960_000, 0, 5], [9, 480_000, 6, 11],
  [10, 2_400_000, 0, 11], [11, 960_000, 0, 9], [12, 480_000, 3, 11], [13, 1_440_000, 8, 11],
];

interface Spec {
  cc: number;
  account: number;
  via: "bill" | "card";
  count: [number, number];
  cents: [number, number];
  parties: string[];
  /** Optional second expense line on some bills (a supplier invoice covering two expense accounts). */
  split?: number;
}
const SOFTWARE_SEATS = [C.sales, C.marketing, C.eng, C.cs, C.ops, C.fin].map(
  (cc): Spec => ({ cc, account: A.software, via: "bill", count: [1, 1], cents: [30_000, 120_000], parties: ["Tallyform Licences"] }),
);
const SPECS: Spec[] = [
  { cc: C.ops, account: A.rent, via: "bill", count: [1, 1], cents: [1_850_000, 1_850_000], parties: ["Orchard Row Properties"] },
  { cc: C.eng, account: A.software, via: "bill", count: [1, 1], cents: [600_000, 900_000], parties: ["Cloudnest Hosting"] },
  ...SOFTWARE_SEATS,
  { cc: C.marketing, account: A.marketing, via: "bill", count: [2, 4], cents: [150_000, 900_000], parties: ["Brightwick Media", "Paperlantern Print", "Sondra Events"] },
  { cc: C.sales, account: A.marketing, via: "bill", count: [0, 1], cents: [100_000, 400_000], parties: ["Sondra Events"] },
  { cc: C.ops, account: A.supplies, via: "bill", count: [1, 2], cents: [20_000, 90_000], parties: ["Quillstock Supplies"], split: A.software },
  { cc: C.sales, account: A.travel, via: "card", count: [2, 5], cents: [8_000, 120_000], parties: ["Railhop Tickets", "Skylark Air", "Harbourline Hotels", "Cityride Cabs"] },
  { cc: C.cs, account: A.travel, via: "card", count: [1, 4], cents: [8_000, 90_000], parties: ["Railhop Tickets", "Harbourline Hotels", "Cityride Cabs"] },
  { cc: C.eng, account: A.travel, via: "card", count: [0, 2], cents: [8_000, 60_000], parties: ["Railhop Tickets", "Skylark Air"] },
  { cc: C.eng, account: A.software, via: "card", count: [1, 3], cents: [900, 9_900], parties: ["Devcrate", "Pixelbarn Fonts"] },
  { cc: C.marketing, account: A.supplies, via: "card", count: [0, 2], cents: [1_500, 15_000], parties: ["Cornerstone Stationers"] },
  { cc: C.ops, account: A.supplies, via: "card", count: [1, 3], cents: [1_500, 15_000], parties: ["Cornerstone Stationers", "Brewbox Pantry"] },
];

type Line = [number, number, number]; // account, debit cents, credit cents
interface Entry {
  date: number;
  source: string;
  cc: number | null;
  party: string | null;
  ref: string | null;
  lines: Line[];
  /** Bank feed line this entry produces (cash movements only): lag in days and signed amount in cents. */
  bank?: { lag: number; cents: number; text: string };
  id?: number;
}

export function generateFinance(seed = FINANCE_SEED): DatasetDoc {
  const r = prng(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const up = (s: string) => s.toUpperCase();

  const entries: Entry[] = [];
  entries.push({ date: 0, source: "opening", cc: null, party: null, ref: "OPENING-2025", lines: [[A.cash, 40_000_000, 0], [A.equity, 0, 40_000_000]] });

  // Invoices (revenue earned, Dr receivable / Cr revenue), numbered in date order.
  const invoices: { date: number; client: string; cents: number; account: number; cc: number }[] = [];
  SUBSCRIPTIONS.forEach(([ci, cents, from, to], k) => {
    for (let m = from; m <= to; m++) invoices.push({ date: monthStart(m) + (k % 5), client: CLIENTS[ci], cents, account: A.subs, cc: C.sales });
  });
  for (let m = 0; m < 12; m++) {
    const n = int(8, 12);
    for (let i = 0; i < n; i++) {
      invoices.push({ date: monthStart(m) + int(0, daysIn(m) - 1), client: pick(CLIENTS), cents: 600_000 + int(0, 47) * 50_000, account: A.consult, cc: C.cs });
    }
  }
  invoices.sort((a, b) => a.date - b.date);
  invoices.forEach((inv, i) => {
    const ref = `INV-${pad(i + 1, 4)}`;
    entries.push({ date: inv.date, source: "invoice", cc: inv.cc, party: inv.client, ref, lines: [[A.ar, inv.cents, 0], [inv.account, 0, inv.cents]] });
    if (r() < 0.04) return; // never paid (still open at year end)
    const paid = inv.date + int(7, 55);
    const lag = int(0, 3);
    if (paid > YEAR_END) return; // open receivable
    entries.push({ date: paid, source: "receipt", cc: null, party: inv.client, ref, lines: [[A.cash, inv.cents, 0], [A.ar, 0, inv.cents]], bank: { lag, cents: inv.cents, text: `DEPOSIT ${up(inv.client)}` } });
  });

  // Supplier bills (Dr expense / Cr payable) and card spend (Dr expense / Cr cash).
  const bills: { date: number; spec: Spec; party: string; lines: Line[]; total: number }[] = [];
  for (let m = 0; m < 12; m++) {
    for (const spec of SPECS) {
      const n = int(spec.count[0], spec.count[1]);
      for (let i = 0; i < n; i++) {
        const date = spec.account === A.rent ? monthStart(m) : monthStart(m) + int(0, daysIn(m) - 1);
        const cents = int(spec.cents[0], spec.cents[1]);
        const party = pick(spec.parties);
        if (spec.via === "card") {
          entries.push({ date, source: "card", cc: spec.cc, party, ref: null, lines: [[spec.account, cents, 0], [A.cash, 0, cents]], bank: { lag: int(1, 4), cents: -cents, text: `CARD ${up(party)}` } });
          continue;
        }
        const lines: Line[] = [];
        if (spec.split && r() < 0.3) {
          const part = Math.floor((cents * int(20, 40)) / 100);
          lines.push([spec.account, cents - part, 0], [spec.split, part, 0]);
        } else lines.push([spec.account, cents, 0]);
        lines.push([A.ap, 0, cents]);
        bills.push({ date, spec, party, lines, total: cents });
      }
    }
  }
  bills.sort((a, b) => a.date - b.date);
  bills.forEach((b, i) => {
    const ref = `BILL-${pad(i + 1, 4)}`;
    entries.push({ date: b.date, source: "bill", cc: b.spec.cc, party: b.party, ref, lines: b.lines });
    const paid = b.date + int(10, 40);
    const lag = int(2, 5);
    if (paid > YEAR_END) return; // open payable
    entries.push({ date: paid, source: "payment", cc: null, party: b.party, ref, lines: [[A.ap, b.total, 0], [A.cash, 0, b.total]], bank: { lag, cents: -b.total, text: `TRANSFER ${up(b.party)}` } });
  });

  // Payroll, paid on the last day of each month per cost centre.
  for (let m = 0; m < 12; m++) {
    const end = monthStart(m + 1) - 1;
    CENTRES.forEach(([name], k) => {
      const cents = Math.round((PAYROLL[k] * int(980, 1020)) / 1000);
      entries.push({ date: end, source: "payroll", cc: k + 1, party: null, ref: `PAYROLL-2025-${pad(m + 1, 2)}`, lines: [[A.salaries, cents, 0], [A.cash, 0, cents]], bank: { lag: 0, cents: -cents, text: `PAYROLL ${up(name)}` } });
    });
  }

  // Monthly bank service fee. The bookkeeper forgot to record three of them: bank feed lines with no ledger entry.
  const unrecorded = new Set<number>();
  while (unrecorded.size < 3) unrecorded.add(int(0, 11));
  const unrecordedFees: { date: number; cents: number }[] = [];
  for (let m = 0; m < 12; m++) {
    const end = monthStart(m + 1) - 1;
    const cents = int(1_800, 4_200);
    if (unrecorded.has(m)) unrecordedFees.push({ date: end, cents });
    else entries.push({ date: end, source: "bank_fee", cc: C.fin, party: null, ref: null, lines: [[A.fees, cents, 0], [A.cash, 0, cents]], bank: { lag: 0, cents: -cents, text: "SERVICE FEE" } });
  }

  // Chronological ids (stable sort keeps generation order within a day).
  entries.sort((a, b) => a.date - b.date);
  entries.forEach((e, i) => (e.id = i + 1));

  const entryRows: Cell[][] = entries.map((e) => [e.id!, day(e.date), e.source, e.ref, e.party, e.cc]);
  const lineRows: Cell[][] = [];
  for (const e of entries) {
    let dr = 0;
    let cr = 0;
    for (const [acc, d, c] of e.lines) {
      lineRows.push([lineRows.length + 1, e.id!, acc, money(d), money(c)]);
      dr += d;
      cr += c;
    }
    if (dr !== cr) throw new Error(`finance: entry ${e.id} does not balance`);
  }

  // Bank feed: one line per cash movement that cleared by year end, plus unrecorded fees, plus six lines the feed import duplicated.
  type BankLine = { date: number; cents: number; text: string; matched: number | null; dupOf?: number };
  const feed: BankLine[] = [];
  for (const e of entries) {
    if (!e.bank || e.date + e.bank.lag > YEAR_END) continue; // not cleared yet: an outstanding item in the reconciliation
    feed.push({ date: e.date + e.bank.lag, cents: e.bank.cents, text: e.bank.text, matched: e.id! });
  }
  for (const f of unrecordedFees) feed.push({ date: f.date, cents: -f.cents, text: "SERVICE FEE", matched: null });
  feed.sort((a, b) => a.date - b.date);
  const dupIdx = new Set<number>();
  while (dupIdx.size < 6) {
    const i = int(0, feed.length - 1);
    if (feed[i].matched !== null && !feed[i].text.startsWith("PAYROLL")) dupIdx.add(i);
  }
  const bankRows: Cell[][] = [];
  let refNo = 0;
  feed.forEach((f, i) => {
    const ref = `BK-${pad(++refNo, 5)}`;
    bankRows.push([bankRows.length + 1, day(f.date), money(f.cents), f.text, ref, f.matched]);
    if (dupIdx.has(i)) bankRows.push([bankRows.length + 1, day(f.date), money(f.cents), f.text, ref, null]);
  });

  // Budgets: one flat monthly amount per (cost centre, expense account) the plan expects spend on.
  const plan = new Map<string, number>(); // "cc:acc" -> expected monthly cents
  const add = (cc: number, acc: number, cents: number) => plan.set(`${cc}:${acc}`, (plan.get(`${cc}:${acc}`) ?? 0) + cents);
  PAYROLL.forEach((cents, k) => add(k + 1, A.salaries, cents));
  for (const s of SPECS) {
    const exp = ((s.count[0] + s.count[1]) / 2) * ((s.cents[0] + s.cents[1]) / 2);
    add(s.cc, s.account, s.split ? exp * 0.91 : exp);
    if (s.split) add(s.cc, s.split, exp * 0.09);
  }
  const keys = [...plan.keys()].map((k) => k.split(":").map(Number) as [number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const budgetRows: Cell[][] = [];
  for (const [cc, acc] of keys) {
    const factor = acc === A.salaries || acc === A.rent ? 1 : int(90, 115) / 100;
    const monthly = Math.max(10_000, Math.round((plan.get(`${cc}:${acc}`)! * factor) / 10_000) * 10_000); // nearest 100.00
    for (let m = 0; m < 12; m++) budgetRows.push([budgetRows.length + 1, cc, acc, day(monthStart(m)), money(monthly)]);
  }

  // ---- Expected outcomes, in integer cents; re-checked on PGlite by the dataset test. ----
  const cents = (v: Cell) => Math.round(Number(v) * 100);
  const entryById = new Map(entries.map((e) => [e.id!, e]));
  const monthly = Array.from({ length: 12 }, () => ({ rev: 0, exp: 0 }));
  let totalDr = 0;
  let totalCr = 0;
  const budgeted = new Set(budgetRows.map((b) => b[2] as number));
  const actualByCc = new Map<number, number>();
  for (const [, eid, acc, d, c] of lineRows) {
    const e = entryById.get(eid as number)!;
    const dr = cents(d);
    const cr = cents(c);
    totalDr += dr;
    totalCr += cr;
    const m = new Date(DAY0 + e.date * 86400000).getUTCMonth();
    if (isRevenue(acc as number)) monthly[m].rev += cr - dr;
    if (isExpense(acc as number)) {
      monthly[m].exp += dr - cr;
      if (budgeted.has(acc as number)) actualByCc.set(e.cc!, (actualByCc.get(e.cc!) ?? 0) + dr - cr);
    }
  }
  const budgetByCc = new Map<number, number>();
  for (const b of budgetRows) budgetByCc.set(b[1] as number, (budgetByCc.get(b[1] as number) ?? 0) + cents(b[4]));
  const unmatched = bankRows.filter((b) => b[5] === null);
  const refCount = new Map<string, number>();
  for (const b of bankRows) refCount.set(b[4] as string, (refCount.get(b[4] as string) ?? 0) + 1);
  const receiptRefs = new Set(entries.filter((e) => e.source === "receipt").map((e) => e.ref));
  const openInv = entries.filter((e) => e.source === "invoice" && !receiptRefs.has(e.ref));
  const openArCents = openInv.reduce((s, e) => s + e.lines[0][1], 0);
  const arBalance = lineRows.filter((l) => l[2] === A.ar).reduce((s, l) => s + cents(l[3]) - cents(l[4]), 0);
  if (arBalance !== openArCents) throw new Error("finance: receivable balance does not equal open invoices");
  // Outstanding items: cash postings in the books that the bank had not posted by year end.
  const matchedIds = new Set(bankRows.map((b) => b[5]).filter((v) => v !== null));
  const cashOf = (e: Entry) => e.lines.filter((l) => l[0] === A.cash).reduce((s, l) => s + l[1] - l[2], 0);
  const outstanding = entries.filter((e) => e.source !== "opening" && cashOf(e) !== 0 && !matchedIds.has(e.id!));
  const outstandingCents = outstanding.reduce((s, e) => s + cashOf(e), 0);
  if (outstanding.length === 0) throw new Error("finance: expected at least one outstanding item at year end");
  // Reconciliation identity: opening + de-duplicated feed = book cash - outstanding items + unrecorded fees.
  const bookCash = entries.reduce((s, e) => s + cashOf(e), 0);
  const firstRef = new Set<string>();
  let feedCash = cashOf(entries[0]);
  for (const b of bankRows) {
    if (firstRef.has(b[4] as string)) continue;
    firstRef.add(b[4] as string);
    feedCash += cents(b[2]);
  }
  const unrecordedCents = unrecordedFees.reduce((s, f) => s - f.cents, 0);
  if (feedCash !== bookCash - outstandingCents + unrecordedCents) throw new Error("finance: bank reconciliation does not close");

  const tables: DatasetTable[] = [
    {
      name: "cost_centres",
      description: "Internal cost centres. Every revenue and expense posting belongs to one; balance-sheet-only postings have none.",
      columns: [
        { name: "cost_centre_id", type: "int", nullable: false, pk: true, description: "Cost centre identifier." },
        { name: "name", type: "text", nullable: false, description: "Cost centre name." },
        { name: "division", type: "text", nullable: false, description: "Commercial, Delivery or Corporate." },
      ],
      rows: CENTRES.map(([name, division], i) => [i + 1, name, division]),
    },
    {
      name: "accounts",
      description: "Chart of accounts for the general ledger.",
      columns: [
        { name: "account_id", type: "int", nullable: false, pk: true, description: "Account identifier." },
        { name: "code", type: "text", nullable: false, description: "Four-digit account code: 1xxx assets, 2xxx liabilities, 3xxx equity, 4xxx revenue, 5xxx expenses." },
        { name: "name", type: "text", nullable: false, description: "Account name." },
        { name: "account_type", type: "text", nullable: false, description: "asset, liability, equity, revenue or expense." },
        { name: "normal_balance", type: "text", nullable: false, description: "debit or credit: the side that increases the account. Balance = debits - credits for debit accounts, credits - debits for credit accounts." },
      ],
      rows: ACCOUNTS.map(([code, name, type, normal], i) => [i + 1, code, name, type, normal]),
    },
    {
      name: "journal_entries",
      description: "Journal entry headers, one per business event in calendar year 2025, numbered in date order.",
      columns: [
        { name: "entry_id", type: "int", nullable: false, pk: true, description: "Journal entry identifier." },
        { name: "entry_date", type: "date", nullable: false, description: "Date the entry was posted in the books." },
        { name: "source", type: "text", nullable: false, description: "opening, invoice, receipt, bill, payment, card, payroll or bank_fee." },
        { name: "document_ref", type: "text", nullable: true, description: "Source document. A receipt carries the INV- number it settles and a payment the BILL- number it pays; NULL for card spend and bank fees." },
        { name: "counterparty", type: "text", nullable: true, description: "Client, supplier or card merchant (invented names); NULL for payroll, bank fees and the opening balance." },
        { name: "cost_centre_id", type: "int", nullable: true, ref: { table: "cost_centres", column: "cost_centre_id" }, description: "Cost centre charged; NULL for receipts, payments and the opening balance, which touch only balance-sheet accounts." },
      ],
      rows: entryRows,
    },
    {
      name: "journal_lines",
      description: "Double-entry lines. Each line is a debit or a credit (the other side is 0.00); every entry's debits equal its credits.",
      columns: [
        { name: "line_id", type: "int", nullable: false, pk: true, description: "Journal line identifier." },
        { name: "entry_id", type: "int", nullable: false, ref: { table: "journal_entries", column: "entry_id" }, description: "Journal entry this line belongs to." },
        { name: "account_id", type: "int", nullable: false, ref: { table: "accounts", column: "account_id" }, description: "Account posted to." },
        { name: "debit", type: "money", nullable: false, description: "Debit amount in dollars, 0.00 on credit lines." },
        { name: "credit", type: "money", nullable: false, description: "Credit amount in dollars, 0.00 on debit lines." },
      ],
      rows: lineRows,
    },
    {
      name: "bank_transactions",
      description: "Imported bank feed for the operating account (2025). Money in is positive, money out negative. The account held 400000.00 on 2025-01-01 (the opening entry). Cash postings made in the last days of December may not have cleared yet.",
      columns: [
        { name: "bank_txn_id", type: "int", nullable: false, pk: true, description: "Feed line identifier." },
        { name: "posted_date", type: "date", nullable: false, description: "Date the bank posted the transaction (0 to 5 days after the ledger entry)." },
        { name: "amount", type: "money", nullable: false, description: "Signed amount in dollars: positive deposits, negative withdrawals." },
        { name: "description", type: "text", nullable: false, description: "Bank narrative, e.g. DEPOSIT <client>, TRANSFER <supplier>, CARD <merchant>, PAYROLL <cost centre>, SERVICE FEE." },
        { name: "reference", type: "text", nullable: false, description: "Bank reference. Should be unique; a repeated reference is a line the feed import duplicated." },
        { name: "matched_entry_id", type: "int", nullable: true, ref: { table: "journal_entries", column: "entry_id" }, description: "Ledger entry this line was reconciled to; NULL when nothing in the books matches (unrecorded bank fees, duplicated feed lines)." },
      ],
      rows: bankRows,
    },
    {
      name: "budgets",
      description: "Approved monthly expense budget per cost centre and expense account for 2025.",
      columns: [
        { name: "budget_id", type: "int", nullable: false, pk: true, description: "Budget line identifier." },
        { name: "cost_centre_id", type: "int", nullable: false, ref: { table: "cost_centres", column: "cost_centre_id" }, description: "Cost centre the budget belongs to." },
        { name: "account_id", type: "int", nullable: false, ref: { table: "accounts", column: "account_id" }, description: "Expense account budgeted." },
        { name: "budget_month", type: "date", nullable: false, description: "First day of the budgeted month." },
        { name: "amount", type: "money", nullable: false, description: "Budgeted spend for the month in dollars." },
      ],
      rows: budgetRows,
    },
  ];

  const ccName = (cc: number) => CENTRES[cc - 1][0];
  return {
    id: "finance",
    version: 1,
    title: "Finance and reconciliation",
    description: "A year of double-entry bookkeeping for a small software and consulting studio: chart of accounts, cost centres, journal entries and lines, the bank feed and monthly budgets.",
    context:
      "You are the finance analyst for a small, fictional software and consulting studio. The month-end pack needs revenue and expense by month, a check that the ledger balances, budget against actual by cost centre, and a bank reconciliation that explains every difference between the books and the bank feed.",
    objectives: [
      "Read a double-entry ledger: debits, credits, account types and normal balances.",
      "Build a monthly revenue and expense report from journal lines.",
      "Prove the trial balance balances and find entries that do not.",
      "Compare actual spend with budget by cost centre (LEFT JOIN and COALESCE for NULL cost centres).",
      "Reconcile the bank feed to the ledger: unmatched lines, duplicated imports and items not yet cleared.",
    ],
    licence: { kind: "original", text: "Original synthetic data generated by DataForge from a fixed seed. Client, supplier and merchant names are invented; no real company, bank, person or record." },
    provenance: { generator: "src/site/lib/lab/datasets/generate/finance.ts", seed, generatedAt: "deterministic" },
    related: ["sql:150", "sql:152", "py:fuzzy-match-bank-payments", "py:reconcile-sources", "py:validate-transactions", "case:finance-bank-reconciliation#unmatched-lines", "case:finance-bank-reconciliation#duplicate-references", "case:finance-bank-reconciliation#classify-unmatched", "case:finance-bank-reconciliation#outstanding-items", "case:finance-bank-reconciliation#reconciliation-proof", "case:finance-budget-variance#monthly-revenue", "case:finance-budget-variance#loss-months", "case:finance-budget-variance#budget-vs-actual", "case:finance-budget-variance#overspend-lines"],
    ddl: ddlOf(tables),
    sample: Object.fromEntries(tables.map((t) => [t.name, t.rows.slice(0, 3)])),
    tables,
    outcomes: [
      {
        id: "monthly-pnl",
        question: "Revenue, expenses and net result per month of 2025 (revenue = credits - debits on revenue accounts, expenses = debits - credits on expense accounts).",
        sql: "SELECT to_char(e.entry_date, 'YYYY-MM') AS month, SUM(CASE WHEN a.account_type = 'revenue' THEN l.credit - l.debit ELSE 0 END)::numeric(12,2) AS revenue, SUM(CASE WHEN a.account_type = 'expense' THEN l.debit - l.credit ELSE 0 END)::numeric(12,2) AS expenses, SUM(CASE WHEN a.account_type IN ('revenue', 'expense') THEN l.credit - l.debit ELSE 0 END)::numeric(12,2) AS net FROM journal_lines l JOIN journal_entries e ON e.entry_id = l.entry_id JOIN accounts a ON a.account_id = l.account_id GROUP BY 1 ORDER BY 1",
        answer: monthly.map((x, m) => [`2025-${pad(m + 1, 2)}`, money(x.rev), money(x.exp), money(x.rev - x.exp)]),
      },
      {
        id: "trial-balance",
        question: "Total debits, total credits, and the number of journal entries whose debits do not equal their credits.",
        sql: "SELECT SUM(debit)::numeric(12,2) AS total_debits, SUM(credit)::numeric(12,2) AS total_credits, (SELECT COUNT(*) FROM (SELECT entry_id FROM journal_lines GROUP BY entry_id HAVING SUM(debit) <> SUM(credit)) u) AS unbalanced_entries FROM journal_lines",
        answer: [[money(totalDr), money(totalCr), "0"]],
      },
      {
        id: "budget-vs-actual",
        question: "2025 budget, actual spend and variance (actual - budget) per cost centre, over the expense accounts that have a budget.",
        sql: "WITH b AS (SELECT cost_centre_id, SUM(amount) AS budget FROM budgets GROUP BY cost_centre_id), a AS (SELECT e.cost_centre_id, SUM(l.debit - l.credit) AS actual FROM journal_lines l JOIN journal_entries e ON e.entry_id = l.entry_id JOIN accounts ac ON ac.account_id = l.account_id WHERE ac.account_type = 'expense' AND l.account_id IN (SELECT account_id FROM budgets) GROUP BY e.cost_centre_id) SELECT c.name, b.budget::numeric(12,2) AS budget, COALESCE(a.actual, 0)::numeric(12,2) AS actual, (COALESCE(a.actual, 0) - b.budget)::numeric(12,2) AS variance FROM cost_centres c JOIN b ON b.cost_centre_id = c.cost_centre_id LEFT JOIN a ON a.cost_centre_id = c.cost_centre_id ORDER BY c.cost_centre_id",
        answer: [...budgetByCc.keys()].sort((x, y) => x - y).map((cc) => {
          const bud = budgetByCc.get(cc)!;
          const act = actualByCc.get(cc) ?? 0;
          return [ccName(cc), money(bud), money(act), money(act - bud)];
        }),
      },
      {
        id: "unmatched-bank-lines",
        question: "How many bank feed lines have no matching ledger entry, and what do they total?",
        sql: "SELECT COUNT(*) AS lines, SUM(amount)::numeric(12,2) AS total FROM bank_transactions WHERE matched_entry_id IS NULL",
        answer: [[String(unmatched.length), money(unmatched.reduce((s, b) => s + cents(b[2]), 0))]],
      },
      {
        id: "duplicate-bank-references",
        question: "Bank references that appear more than once in the feed (duplicated imports), with how many times each appears.",
        sql: "SELECT reference, COUNT(*) AS times FROM bank_transactions GROUP BY reference HAVING COUNT(*) > 1 ORDER BY reference",
        answer: [...refCount.entries()].filter(([, n]) => n > 1).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([ref, n]) => [ref, String(n)]),
      },
      {
        id: "open-receivables",
        question: "Invoices still unpaid at 2025-12-31 (no receipt carries their number): how many, and their total. It equals the Accounts receivable balance.",
        sql: "SELECT COUNT(*) AS open_invoices, SUM(l.debit)::numeric(12,2) AS open_amount FROM journal_entries i JOIN journal_lines l ON l.entry_id = i.entry_id AND l.account_id = 2 WHERE i.source = 'invoice' AND NOT EXISTS (SELECT 1 FROM journal_entries p WHERE p.source = 'receipt' AND p.document_ref = i.document_ref)",
        answer: [[String(openInv.length), money(openArCents)]],
      },
      {
        id: "outstanding-items",
        question: "Cash postings in the ledger (other than the opening balance) that the bank had not posted by 2025-12-31: how many, and their net effect on cash.",
        sql: "SELECT COUNT(*) AS items, SUM(l.debit - l.credit)::numeric(12,2) AS net_cash FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.entry_id AND l.account_id = 1 WHERE e.source <> 'opening' AND NOT EXISTS (SELECT 1 FROM bank_transactions b WHERE b.matched_entry_id = e.entry_id)",
        answer: [[String(outstanding.length), money(outstandingCents)]],
      },
    ],
  };
}

/** Registry hook: every generator module exports `generate()` (the dataset test discovers generators by file name). */
export const generate = (): DatasetDoc => generateFinance();
