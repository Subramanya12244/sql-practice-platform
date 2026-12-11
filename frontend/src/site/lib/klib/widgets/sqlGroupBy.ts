/**
 * sql-group-by: rows drop one by one into their group while COUNT(*), SUM(amount) and MAX(amount) update, then each group
 * collapses to one output row (optionally filtered by WHERE before grouping or HAVING after). Pure TS; every step that shows
 * group aggregates carries `verify` with an equivalent query over the rows read so far, checked against PGlite.
 */
import type { Cell, Scenario, SimTable, WidgetStep } from "./core";

export interface Sale { id: number; region: string | null; amount: number }

export const SALES: Sale[] = [
  { id: 1, region: "North", amount: 120 },
  { id: 2, region: "South", amount: 80 },
  { id: 3, region: "North", amount: 45 },
  { id: 4, region: "East", amount: 200 },
  { id: 5, region: "South", amount: 60 },
  { id: 6, region: null, amount: 30 },
  { id: 7, region: "North", amount: 90 },
  { id: 8, region: "East", amount: 15 },
];

export const SALES_SETUP = `CREATE TABLE sales (id int PRIMARY KEY, region text, amount int NOT NULL);
INSERT INTO sales VALUES ${SALES.map((s) => `(${s.id}, ${s.region === null ? "NULL" : `'${s.region}'`}, ${s.amount})`).join(", ")};`;

export interface GroupStep extends WidgetStep {
  source: SimTable;
  groups: SimTable;
  lines: number[];
  verify?: { sql: string; rows: Cell[][] };
}
export interface GroupScenario extends Scenario<GroupStep> { sql: string }

interface Bucket { region: string | null; ids: number[]; count: number; sum: number; max: number }
const label = (r: string | null) => (r === null ? "NULL" : r);
const GROUP_COLS = ["region", "rows in group", "COUNT(*)", "SUM(amount)", "MAX(amount)"];
const OUT_COLS = ["region", "orders", "total", "biggest"];
const bucketCells = (b: Bucket): Cell[] => [b.region, b.ids.map((i) => `#${i}`).join(" "), b.count, b.sum, b.max];
const outCells = (b: Bucket): Cell[] => [b.region, b.count, b.sum, b.max];
const SELECT_LIST = "SELECT region, COUNT(*) AS orders, SUM(amount) AS total, MAX(amount) AS biggest";

interface Variant { id: string; label: string; blurb: string; where?: { sql: string; test: (s: Sale) => boolean }; having?: { sql: string; test: (b: Bucket) => boolean } }

function build(v: Variant): GroupScenario {
  const lines = [SELECT_LIST, "FROM sales"];
  if (v.where) lines.push(`WHERE ${v.where.sql}`);
  lines.push("GROUP BY region");
  if (v.having) lines.push(`HAVING ${v.having.sql}`);
  lines.push("ORDER BY region NULLS LAST;");
  const sql = lines.join("\n");
  const ln = (prefix: string) => lines.findIndex((l) => l.startsWith(prefix)) + 1;
  const whereSql = v.where ? ` AND ${v.where.sql}` : "";

  const buckets: Bucket[] = [];
  const placed = new Map<number, string>();
  const steps: GroupStep[] = [];
  const source = (cur?: number): SimTable => ({
    caption: "sales", columns: ["id", "region", "amount"],
    rows: SALES.map((s) => {
      const rejected = v.where && !v.where.test(s);
      const st = placed.get(s.id);
      return { cells: [s.id, s.region, s.amount], active: s.id === cur, dim: rejected || undefined, tone: rejected ? "bad" : st ? "ok" : undefined, status: rejected ? `removed by WHERE ${v.where!.sql}` : st ?? (s.id === cur ? "" : "not read yet") };
    }),
  });
  const groups = (hotRegion?: string | null, caption = "Groups being built"): SimTable => ({
    caption, columns: GROUP_COLS,
    rows: buckets.map((b) => ({ cells: bucketCells(b), active: hotRegion !== undefined && b.region === hotRegion, hot: hotRegion !== undefined && b.region === hotRegion ? [2, 3, 4] : undefined })),
  });

  steps.push({
    title: "GROUP BY region: one bucket per distinct region",
    text: `PostgreSQL reads the rows${v.where ? " that pass WHERE" : ""} and puts each one into the bucket for its region. Aggregates are kept per bucket. Rows whose region is NULL form one group of their own: for grouping, NULLs count as equal.`,
    source: source(), groups: groups(undefined), lines: [ln("GROUP BY")],
  });
  if (v.where) {
    const out = SALES.filter((s) => !v.where!.test(s));
    steps.push({
      title: `WHERE ${v.where.sql} removes ${out.length} rows first`,
      text: `WHERE filters individual rows before any group exists, so rows ${out.map((s) => `#${s.id} (${s.amount})`).join(", ")} never reach a bucket. If a whole group's rows are removed, that group simply does not appear.`,
      source: source(), groups: groups(undefined), lines: [ln("WHERE")],
    });
  }
  for (const s of SALES) {
    if (v.where && !v.where.test(s)) continue;
    let b = buckets.find((x) => x.region === s.region);
    const isNew = !b;
    if (!b) { b = { region: s.region, ids: [], count: 0, sum: 0, max: -Infinity }; buckets.push(b); }
    b.ids.push(s.id); b.count += 1; b.sum += s.amount; b.max = Math.max(b.max, s.amount);
    placed.set(s.id, `in group ${label(s.region)}`);
    steps.push({
      title: `Row #${s.id} → ${isNew ? "new " : ""}group ${label(s.region)}`,
      text: `${isNew ? `No bucket for ${label(s.region)} yet, so one is created. ` : ""}COUNT(*) becomes ${b.count}, SUM(amount) ${b.sum - s.amount} + ${s.amount} = ${b.sum}, MAX(amount) ${b.max}.${s.region === null ? " The NULL region gets its own group." : ""}`,
      source: source(s.id), groups: groups(s.region), lines: [ln("GROUP BY")],
      verify: { sql: `SELECT region, string_agg('#' || id, ' ' ORDER BY id), COUNT(*), SUM(amount), MAX(amount) FROM sales WHERE id <= ${s.id}${whereSql} GROUP BY region ORDER BY min(id)`, rows: buckets.map(bucketCells) },
    });
  }
  steps.push({
    title: `Each group collapses to one row (${placed.size} rows → ${buckets.length} groups)`,
    text: `After the last row, every bucket becomes a single output row. Only grouped columns (region) and aggregates may appear in SELECT; amount on its own would be an error because a group has many amounts.`,
    source: source(), lines: [1],
    groups: { caption: "One row per group (SELECT list evaluated)", columns: OUT_COLS, rows: buckets.map((b) => ({ cells: outCells(b) })) },
  });
  let kept = buckets;
  if (v.having) {
    kept = buckets.filter(v.having.test);
    steps.push({
      title: `HAVING ${v.having.sql} keeps ${kept.length} of ${buckets.length} groups`,
      text: `HAVING runs after grouping, so it can test aggregates. ${buckets.filter((b) => !v.having!.test(b)).map((b) => `${label(b.region)} (total ${b.sum})`).join(", ")} ${buckets.length - kept.length === 1 ? "is" : "are"} removed. WHERE could not do this: when WHERE runs, SUM does not exist yet.`,
      source: source(), lines: [ln("HAVING")],
      groups: { caption: "Groups tested by HAVING", columns: OUT_COLS, rows: buckets.map((b) => ({ cells: outCells(b), tone: v.having!.test(b) ? "ok" : "bad", status: v.having!.test(b) ? "kept" : `removed: total ${b.sum}` })) },
    });
  }
  const sorted = [...kept].sort((a, b) => (a.region === null ? 1 : b.region === null ? -1 : a.region.localeCompare(b.region)));
  steps.push({
    title: `Result: ${sorted.length} rows`,
    text: `ORDER BY region NULLS LAST sorts the groups: ${sorted.map((b) => `${label(b.region)} ${b.count} orders, total ${b.sum}`).join("; ")}.`,
    source: source(), lines: [ln("ORDER BY")],
    groups: { caption: "Final result", columns: OUT_COLS, rows: sorted.map((b) => ({ cells: outCells(b), tone: "ok" as const, status: "returned" })) },
    verify: { sql, rows: sorted.map(outCells) },
  });
  return { id: v.id, label: v.label, blurb: v.blurb, sql, steps };
}

export const GROUP_SCENARIOS: GroupScenario[] = [
  build({ id: "plain", label: "GROUP BY", blurb: "COUNT, SUM and MAX per region, including a NULL region." }),
  build({ id: "having", label: "+ HAVING", blurb: "Keep only groups whose total is above 150.", having: { sql: "SUM(amount) > 150", test: (b) => b.sum > 150 } }),
  build({ id: "where", label: "WHERE first", blurb: "Filter rows before grouping: small orders never reach a group.", where: { sql: "amount >= 50", test: (s) => s.amount >= 50 } }),
];
