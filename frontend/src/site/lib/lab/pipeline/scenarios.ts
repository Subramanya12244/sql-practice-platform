/**
 * The bundled pipeline scenarios. Each takes one lab dataset table, turns it into a raw CSV-like export with injected faults
 * (generate.ts), and asks the learner to clean it (Transform), load it (typed table with PK, NOT NULL and FK in the run schema)
 * and answer one question about it (Analyse). The target table has the source's columns, typed; reference tables are copied
 * clean from the dataset so foreign keys and joins work.
 */
import type { ColumnType } from "../contract";
import type { PipelineScenario, ScenarioSummary, SourceColumn, TargetColumn } from "./types";

const col = (name: string, type: ColumnType, required = true, ref?: { table: string; column: string }): SourceColumn => ({ name, type, required, ...(ref ? { ref } : {}) });

/** Target columns are the source columns, typed: required = NOT NULL, the key = PRIMARY KEY, a referential rule = FOREIGN KEY. */
export const targetOf = (cols: SourceColumn[], key: string): TargetColumn[] =>
  cols.map((c) => ({ name: c.name, type: c.type, notNull: c.required, ...(c.name === key ? { pk: true } : {}), ...(c.ref ? { ref: c.ref } : {}) }));

/** SQL that trims every column and casts it to its type; money also turns a decimal comma into a point. */
function referenceSql(cols: SourceColumn[], from: string): string {
  const cast: Record<ColumnType, string> = { int: "::int", money: "::numeric(12,2)", date: "::date", text: "" };
  const expr = (c: SourceColumn) => {
    const trimmed = `NULLIF(trim(${c.name}), '')`;
    const base = c.type === "money" ? `replace(${trimmed}, ',', '.')` : trimmed;
    return `  ${base}${cast[c.type]} AS ${c.name}`;
  };
  return `SELECT\n${cols.map(expr).join(",\n")}\nFROM ${from}`;
}

function referencePy(cols: SourceColumn[], file: string): string {
  const money = cols.filter((c) => c.type === "money").map((c) => c.name);
  return [
    "import pandas as pd",
    "",
    `df = pd.read_csv("${file}", dtype=str, keep_default_na=False)`,
    "# Trim spaces in every column; an empty cell stays empty (it is loaded as NULL).",
    "df = df.apply(lambda s: s.str.strip())",
    ...money.map((m) => `df["${m}"] = df["${m}"].str.replace(",", ".", regex=False)`),
    `result = df[[${cols.map((c) => `"${c.name}"`).join(", ")}]]`,
    "",
  ].join("\n");
}

const starterSql = (cols: SourceColumn[], from: string) =>
  `-- Every column of ${from} is raw text. Return one row per source row with the target columns, cleaned and typed.\n-- Look at the Validate report: which values need repairing before they can be loaded?\nSELECT\n${cols.map((c) => `  ${c.name}`).join(",\n")}\nFROM ${from}`;

const starterPy = (cols: SourceColumn[], file: string) =>
  [
    "import pandas as pd",
    "",
    `df = pd.read_csv("${file}", dtype=str, keep_default_na=False)`,
    "# Every column is text. Clean the values the Validate report flags as repairable,",
    `# then assign a DataFrame with the columns ${cols.map((c) => c.name).join(", ")} to result.`,
    "result = df",
    "",
  ].join("\n");

function scenario(
  s: ScenarioSummary & {
    source: string;
    key: string;
    positive: string[];
    total: string;
    columns: SourceColumn[];
    refTables: string[];
    analyse: PipelineScenario["analyse"];
    notes: string[];
  },
): PipelineScenario {
  const file = `${s.source}.csv`;
  return {
    id: s.id,
    title: s.title,
    dataset: s.dataset,
    table: s.table,
    brief: s.brief,
    source: { name: s.source, columns: s.columns, key: s.key, positive: s.positive },
    target: { table: s.table, columns: targetOf(s.columns, s.key), key: s.key, total: s.total },
    refTables: s.refTables,
    maxRejectRate: 0.1,
    starter: { sql: starterSql(s.columns, s.source), python: starterPy(s.columns, file) },
    reference: { sql: referenceSql(s.columns, s.source), python: referencePy(s.columns, file) },
    analyse: s.analyse,
    notes: s.notes,
  };
}

const NOTES = [
  "Rows with a missing required value, a duplicate key, a value that cannot be read as its type, an impossible date or a key that points nowhere are quarantined by Validate and never reach the Transform.",
  "Spaces around values and decimal commas in money columns are repairable: those rows go on to the Transform, which must clean them so Load can type them.",
];

export const SCENARIOS: readonly PipelineScenario[] = [
  scenario({
    id: "orders",
    title: "Orders export from the shop system",
    dataset: "sales",
    table: "orders",
    brief:
      "The sales team exports orders from the shop system every night as a CSV. Finance wants them in the warehouse with a reliable order total, but the export is hand-patched and nobody trusts it.",
    source: "orders_raw",
    key: "order_id",
    positive: ["order_total"],
    total: "order_total",
    columns: [
      col("order_id", "int"),
      col("customer_id", "int", true, { table: "customers", column: "customer_id" }),
      col("order_date", "date"),
      col("status", "text"),
      col("order_total", "money"),
    ],
    refTables: ["customers"],
    analyse: {
      prompt: "For each order status, return status, the number of orders (orders) and the summed order total (revenue), highest revenue first.",
      starter: "SELECT status\nFROM orders\nGROUP BY status",
      reference: "SELECT status, count(*) AS orders, sum(order_total) AS revenue\nFROM orders\nGROUP BY status\nORDER BY revenue DESC",
      compare: { ordered: true, orderBy: [{ column: "revenue", desc: true }] },
    },
    notes: NOTES,
  }),
  scenario({
    id: "shipments",
    title: "Carrier shipment feed",
    dataset: "logistics",
    table: "shipments",
    brief:
      "Each carrier sends a shipment feed that operations merge by hand into one CSV. Before the monthly carrier review, the feed has to be loaded with its lanes and carriers checked.",
    source: "shipments_raw",
    key: "shipment_id",
    positive: ["weight_kg", "freight_cost"],
    total: "freight_cost",
    columns: [
      col("shipment_id", "int"),
      col("lane_id", "int", true, { table: "lanes", column: "lane_id" }),
      col("carrier_id", "int", true, { table: "carriers", column: "carrier_id" }),
      col("ship_date", "date"),
      col("delivered_date", "date", false),
      col("status", "text"),
      col("weight_kg", "int"),
      col("freight_cost", "money"),
    ],
    refTables: ["carriers", "lanes"],
    analyse: {
      prompt: "For each carrier, return the carrier name (carrier), the number of shipments (shipments) and the total freight cost (freight), ordered by carrier name.",
      starter: "SELECT carrier_id, count(*) AS shipments\nFROM shipments\nGROUP BY carrier_id",
      reference:
        "SELECT c.name AS carrier, count(*) AS shipments, sum(s.freight_cost) AS freight\nFROM shipments s\nJOIN carriers c ON c.carrier_id = s.carrier_id\nGROUP BY c.name\nORDER BY carrier",
      compare: { ordered: true, orderBy: [{ column: "carrier", desc: false }] },
    },
    notes: NOTES,
  }),
  scenario({
    id: "transactions",
    title: "Bank statement download",
    dataset: "finance",
    table: "bank_transactions",
    brief:
      "Treasury downloads the bank statement as CSV and pastes in corrections before reconciliation. The controller wants the month-by-month net movement, from data that has been checked against the ledger.",
    source: "bank_transactions_raw",
    key: "bank_txn_id",
    positive: [],
    total: "amount",
    columns: [
      col("bank_txn_id", "int"),
      col("posted_date", "date"),
      col("amount", "money"),
      col("description", "text"),
      col("reference", "text"),
      col("matched_entry_id", "int", false, { table: "journal_entries", column: "entry_id" }),
    ],
    refTables: ["journal_entries"],
    analyse: {
      prompt: "For each month (YYYY-MM, as month), return the number of transactions (transactions) and the net amount (net), in month order.",
      starter: "SELECT posted_date, amount\nFROM bank_transactions",
      reference:
        "SELECT to_char(posted_date, 'YYYY-MM') AS month, count(*) AS transactions, sum(amount) AS net\nFROM bank_transactions\nGROUP BY month\nORDER BY month",
      compare: { ordered: true, orderBy: [{ column: "month", desc: false }] },
    },
    notes: NOTES,
  }),
];

/** Sync list of the bundled scenarios (metadata only). */
export const scenarios = (): ScenarioSummary[] => SCENARIOS.map(({ id, title, dataset, table, brief }) => ({ id, title, dataset, table, brief }));

export function scenarioById(id: string): PipelineScenario {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown pipeline scenario "${id}"`);
  return s;
}
